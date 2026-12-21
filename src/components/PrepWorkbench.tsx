import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  FileUp,
  ImagePlus,
  Lightbulb,
  Loader2,
  Pin,
  Sigma,
  Sparkles,
  Trash2,
  Wand2,
  Zap,
} from 'lucide-react'
import { VectorCanvas } from './VectorCanvas'
import { parseMarkdownOutlineToLesson } from '../engine/markdownFormula'
import {
  buildCopyableExternalPrompt,
  buildCopyableFormulaSplitPrompt,
  extractAndSplitFormulasFromImage,
  formulaSplitToLessonPackage,
  generateLessonPrepViaAI,
  parseFormulaSplitJson,
  parseLessonJsonResponse,
  type FormulaSplitResult,
  type PrepRequestInput,
} from '../services/aiService'
import type {
  AIConfig,
  ClassLevel,
  EducationStage,
  LessonPrepPackage,
  MisconceptionItem,
  OpeningHook,
  VectorScene,
} from '../types/lesson'

interface PrepWorkbenchProps {
  lesson: LessonPrepPackage
  previewScene: VectorScene
  aiConfig: AIConfig
  onApplyLesson: (next: LessonPrepPackage) => void
  onPushMisconceptionToBoard: (item: MisconceptionItem) => void
  onPushHookToBoard: (hook: OpeningHook) => void
  onGoToCanvas: () => void
  onOpenAISettings: () => void
  onNotify: (msg: string) => void
}

const SAMPLE_MARKDOWN_LOGIC = `# 小李的排名变化
> 归谬排除法：以核心变量二元分叉，验证条件 $\\neg(A \\land B) \\Leftrightarrow \\neg A \\lor \\neg B$

## 假设上升 ❌
- **①②全部为真**
- ①真 -> 推出自己下降
- 结论：产生矛盾，排除

## 确定下降 ✅
- ①②至少一假（由 $\\neg(① \\land ②)$ 得）
- ①真 => 所以②假
- 结论：小赵排名下降`

/** 内置高质量跨学科公式拆解示例（无需截图与 API Key 即可一键体验拆解与转板书） */
const DEMO_FORMULA_SPLIT: FormulaSplitResult = {
  topic: '经典公式拆解示例（Attention & 杜邦 ROE）',
  summary: '展示单张截图拆解后的符号释义、推导步骤与易错预警，支持一键转为 16:9 原生矢量推导板书',
  formulas: [
    {
      id: 'demo_f1',
      name: '自注意力机制 · 缩放点积',
      latex: '\\text{Attention}(Q,K,V)=\\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V',
      unicodeDisplay: 'Attention(Q, K, V) = softmax(QKᵀ / √dₖ) · V',
      role: '权重缩放核心式',
      parts: [
        { symbol: 'Q, K, V', meaning: '查询、键、值矩阵', unitOrCondition: '维度 n×dₖ / n×dᵥ' },
        { symbol: '√dₖ', meaning: '维数平方根缩放因子', unitOrCondition: '抑制高维点积方差膨胀' },
        { symbol: 'softmax', meaning: '按行归一化概率权重', unitOrCondition: '每行权重和恒为 1' },
      ],
      derivationSteps: [
        '计算 QKᵀ 得到序列词元两两相关性打分矩阵',
        '同除 √dₖ 将点积方差稳定回 1，避免 softmax 进入梯度饱和区',
        '按行做 softmax 归一化后再与 V 加权求和，输出上下文表征',
      ],
      pitfall: '高维下漏除 √dₖ 会使点积幅值激增，softmax 退化为近似 one-hot，导致反向传播梯度消失。',
    },
    {
      id: 'demo_f2',
      name: '杜邦分析体系 · ROE 拆解',
      latex: '\\text{ROE}=\\frac{\\text{净利润}}{\\text{营业收入}}\\times\\frac{\\text{营业收入}}{\\text{总资产}}\\times\\frac{\\text{总资产}}{\\text{净资产}}',
      unicodeDisplay: 'ROE = 销售净利率 × 总资产周转率 × 权益乘数',
      role: '盈利杠杆三因子',
      parts: [
        { symbol: '销售净利率', meaning: '净利润 / 营业收入', unitOrCondition: '衡量盈利能力（%）' },
        { symbol: '资产周转率', meaning: '营业收入 / 平均总资产', unitOrCondition: '衡量营运效率（次）' },
        { symbol: '权益乘数', meaning: '平均总资产 / 平均净资产', unitOrCondition: '衡量财务杠杆（倍）' },
      ],
      derivationSteps: [
        '从定义式 ROE = 净利润 / 平均净资产出发，分子分母同乘营业收入与平均总资产',
        '分子分母重组，拆出盈利（净利率）、效率（周转率）与杠杆（权益乘数）三因子',
        '配合连环替代法逐项归因，定位 ROE 变动的核心驱动力与风险点',
      ],
      pitfall: '高 ROE 未必等于强盈利：仅靠拉高权益乘数（高负债）推高 ROE 会放大偿债风险；且存量指标应取期初期末均值。',
    },
  ],
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // file:// 或非 HTTPS 环境回落到临时 textarea 复制
    }
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    textarea.style.top = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}

function isFileProtocol(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'file:'
}

function formatFriendlyAIError(err: unknown, mode: 'prep' | 'vision'): string {
  const raw = err instanceof Error ? err.message : String(err || '')
  if (/Failed to fetch|NetworkError|Load failed|CORS/i.test(raw)) {
    return isFileProtocol()
      ? '直连模型接口失败（本地 file:// 离线单文件模式下，部分厂商会拒绝无来源跨域请求）。建议：① 切到「零 Key 直转」免费使用；② 或在「AI 模型配置」改用本地 Ollama（开启 OLLAMA_ORIGINS=*）或支持跨域的中转接口。'
      : '无法直连模型接口（常见原因：静态网页模式下该厂商未开启浏览器跨域 CORS，或网络受限）。建议：① 在「AI 模型配置」切换支持跨域的厂商（如 DeepSeek / 通义千问 / OpenRouter / Gemini）；② 或改用「零 Key 直转」免 Key 体验。'
  }
  if (mode === 'vision' && /image|vision|multimodal|content.*array|unsupported/i.test(raw)) {
    return `${raw}（当前模型可能不支持图片识图，请在「AI 模型配置」切换带 👁 视觉图标的模型，或改用「零 Key 直转」）`
  }
  return raw || (mode === 'vision' ? '公式识别失败，请确认当前所选模型带“视觉”支持' : '生成失败，请检查模型配置后重试')
}

function formatFriendlyPdfError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '')
  if (/password/i.test(raw)) {
    return '该 PDF 已加密受密码保护，请先解除密码后再导入。'
  }
  if (/InvalidPDF|invalid pdf/i.test(raw)) {
    return '无法读取该 PDF，请确认文件未损坏且为标准 PDF 格式。'
  }
  if (isFileProtocol() || /worker|CORS|SecurityError|origin|import/i.test(raw)) {
    return '本地 PDF 解析受限（浏览器在 file:// 离线单文件模式下可能阻止 PDF Worker 启动）。可直接复制教材正文到「文本 / MD」，或截图后按 Ctrl+V 使用「截图拆公式」。'
  }
  return `PDF 解析失败：${raw || '请确认文件可正常打开，或改用文本/截图方式输入'}`
}

function formatFriendlyJsonError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '')
  if (err instanceof SyntaxError || /Unexpected|JSON|position/i.test(raw)) {
    return 'JSON 格式不完整或语法有误：请确认已完整复制 AI 输出的大括号 {...} 内容（不要漏掉结尾括号），重新粘贴后再试。'
  }
  return raw || 'JSON 解析失败，请检查粘贴内容是否为完整 JSON'
}

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

export function PrepWorkbench({
  lesson,
  previewScene,
  aiConfig,
  onApplyLesson,
  onPushMisconceptionToBoard,
  onPushHookToBoard,
  onGoToCanvas,
  onOpenAISettings,
  onNotify,
}: PrepWorkbenchProps) {
  const [inputMode, setInputMode] = useState<'text' | 'image' | 'pdf' | 'zero_key'>('text')
  const [sourceText, setSourceText] = useState('')
  const [subject, setSubject] = useState(lesson.meta.subject)
  const [stage, setStage] = useState<EducationStage>(lesson.meta.stage)
  const [classLevel, setClassLevel] = useState<ClassLevel>(lesson.meta.classLevel)
  const [duration, setDuration] = useState(lesson.meta.duration)

  // 截图上传与公式拆分状态
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [imageName, setImageName] = useState<string>('')
  const [imageHint, setImageHint] = useState<string>('')
  const [splittingFormula, setSplittingFormula] = useState(false)
  const [formulaResult, setFormulaResult] = useState<FormulaSplitResult | null>(null)
  const [isDemoFormula, setIsDemoFormula] = useState(false)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const formulaPanelRef = useRef<HTMLDivElement | null>(null)

  // PDF 提取状态
  const [pdfPageRange, setPdfPageRange] = useState('1-4')
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfMeta, setPdfMeta] = useState<string | null>(null)
  const pdfInputRef = useRef<HTMLInputElement | null>(null)

  // 零 Key 外部 AI JSON 粘贴
  const [pastedJson, setPastedJson] = useState('')
  const [copiedKey, setCopiedKey] = useState<'prep' | 'formula' | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  // AI 调用状态
  const [generating, setGenerating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorHintAction, setErrorHintAction] = useState<'ai' | null>(null)

  // 随堂题答案折叠状态
  const [revealedQuizIds, setRevealedQuizIds] = useState<Record<string, boolean>>({})

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  // 支持在工作台全局 Ctrl+V 直接粘贴剪贴板截图！
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            try {
              const url = await readImageAsDataUrl(file)
              const ts = new Date().toLocaleTimeString().replace(/:/g, '-')
              setImageDataUrl(url)
              setImageName(`剪贴板截图_${ts}.png`)
              setInputMode('image')
              setErrorMsg(null)
              setErrorHintAction(null)
              onNotify('已直接粘贴剪贴板截图！可一键拆分公式或整图生成逻辑图')
            } catch {
              setErrorMsg('读取剪贴板图片失败，请重新截图后再按 Ctrl+V 粘贴。')
              setErrorHintAction(null)
            }
          }
          break
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [onNotify])

  const currentInput: PrepRequestInput = {
    sourceText: sourceText.trim() || SAMPLE_MARKDOWN_LOGIC,
    subject: subject.trim() || '逻辑/综合',
    stage,
    classLevel,
    duration,
    imageDataUrl: imageDataUrl ?? undefined,
  }

  const handleImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('请选择 PNG / JPG / WebP 格式的截图或照片。')
      setErrorHintAction(null)
      return
    }
    setErrorMsg(null)
    setErrorHintAction(null)
    try {
      const url = await readImageAsDataUrl(file)
      setImageDataUrl(url)
      setImageName(file.name)
      onNotify(`已载入截图：${file.name}`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '读取图片失败')
      setErrorHintAction(null)
    }
  }

  const handleLoadDemoFormulaSplit = () => {
    setErrorMsg(null)
    setErrorHintAction(null)
    setFormulaResult(DEMO_FORMULA_SPLIT)
    setIsDemoFormula(true)
    onNotify('已载入公式拆解示例（Transformer 自注意力 + 杜邦 ROE），可点右侧「一键转为矢量推导板书」测试')
    window.requestAnimationFrame(() => {
      formulaPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  const handlePdfSelect = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setErrorMsg('请选择 .pdf 格式的教材或讲义文件。')
      setErrorHintAction(null)
      return
    }
    setPdfLoading(true)
    setErrorMsg(null)
    setErrorHintAction(null)
    try {
      const { extractPdfText } = await import('../services/pdfService')
      const res = await extractPdfText(file, pdfPageRange)
      setSourceText(res.text)
      setPdfMeta(
        `已提取《${file.name}》共 ${res.totalPages} 页中的第 ${res.extractedPages.join(', ')} 页（${res.text.length} 字）${
          res.isLikelyScanned ? ' · 检测到文字极少（可能是扫描版），建议截图后用「截图拆公式」识别' : ''
        }`,
      )
      setInputMode('text')
      onNotify(`已本地解析 PDF 第 ${res.extractedPages.join(', ')} 页文本`)
    } catch (err) {
      setErrorMsg(formatFriendlyPdfError(err))
      setErrorHintAction(null)
    } finally {
      setPdfLoading(false)
    }
  }

  const handleMarkdownInstantConvert = () => {
    setErrorMsg(null)
    setErrorHintAction(null)
    const usedSample = !sourceText.trim()
    const md = usedSample ? SAMPLE_MARKDOWN_LOGIC : sourceText.trim()
    if (usedSample) {
      setSourceText(SAMPLE_MARKDOWN_LOGIC)
    }
    try {
      const pkg = parseMarkdownOutlineToLesson(md, {
        subject,
        stage,
        classLevel,
        duration,
      })
      onApplyLesson(pkg)
      onNotify(
        usedSample
          ? `已自动填入推理示例并 0 秒直转：《${pkg.meta.title}》（兼容 Markdown 与 LaTeX 公式）`
          : `0 秒本地直转完成：《${pkg.meta.title}》（已自动兼容 Markdown 与 LaTeX 公式）`,
      )
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Markdown 解析失败，请检查是否包含「## 分支标题」或「- 列表要点」。')
      setErrorHintAction(null)
    }
  }

  const handleGenerateViaAI = async (withImage = false) => {
    if (!withImage && !sourceText.trim()) {
      setErrorMsg('请先粘贴教材/Markdown 文本，或点击右上角“填入 MD 推理示例”直接体验。')
      setErrorHintAction(null)
      return
    }
    if (withImage && !imageDataUrl) {
      setErrorMsg('请先上传或 Ctrl+V 粘贴一张题目/教材/公式截图，也可点击“体验公式拆解示例”先看效果。')
      setErrorHintAction(null)
      return
    }
    setGenerating(true)
    setErrorMsg(null)
    setErrorHintAction(null)
    try {
      const result = await generateLessonPrepViaAI(aiConfig, {
        ...currentInput,
        sourceText: withImage ? imageHint.trim() : sourceText.trim(),
        imageDataUrl: withImage ? imageDataUrl ?? undefined : undefined,
      })
      onApplyLesson(result)
      onNotify(`已生成《${result.meta.title}》备课决策包并同步矢量图`)
    } catch (err) {
      setErrorMsg(formatFriendlyAIError(err, withImage ? 'vision' : 'prep'))
      setErrorHintAction('ai')
    } finally {
      setGenerating(false)
    }
  }

  const handleSplitFormulaFromImage = async () => {
    if (!imageDataUrl) {
      setErrorMsg('请先上传或直接 Ctrl+V 粘贴包含公式的截图，也可点击“体验公式拆解示例”免截图试用。')
      setErrorHintAction(null)
      return
    }
    setSplittingFormula(true)
    setErrorMsg(null)
    setErrorHintAction(null)
    try {
      const res = await extractAndSplitFormulasFromImage(aiConfig, imageDataUrl, imageHint)
      setFormulaResult(res)
      setIsDemoFormula(false)
      onNotify(`截图公式拆分完成：共识别 ${res.formulas.length} 个核心公式`)
      window.requestAnimationFrame(() => {
        formulaPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    } catch (err) {
      setErrorMsg(formatFriendlyAIError(err, 'vision'))
      setErrorHintAction('ai')
    } finally {
      setSplittingFormula(false)
    }
  }

  const handleCopyPrompt = async (kind: 'prep' | 'formula') => {
    setErrorMsg(null)
    setErrorHintAction(null)
    const prompt =
      kind === 'prep' ? buildCopyableExternalPrompt(currentInput) : buildCopyableFormulaSplitPrompt()
    const ok = await copyTextSafe(prompt)
    if (!ok) {
      setErrorMsg('浏览器拦截了剪贴板写入，请检查浏览器权限或改用 HTTPS / 本地服务打开。')
      return
    }
    setCopiedKey(kind)
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 2200)

    if (kind === 'prep') {
      onNotify(
        sourceText.trim()
          ? '已复制整课/逻辑图拆解 Prompt（含当前教材材料），贴给网页版 AI 即可'
          : '未填教材文本，已附带示例材料复制整课 Prompt；也可先到「文本 / MD」粘贴教材后再复制',
      )
    } else {
      onNotify('已复制截图拆公式专用 Prompt，连同公式截图贴给网页版 AI 即可')
    }
  }

  const handleParsePastedJson = () => {
    setErrorMsg(null)
    setErrorHintAction(null)
    if (!pastedJson.trim()) {
      setErrorMsg('请先将网页版 AI 返回的 JSON 内容粘贴到上方输入框。')
      return
    }
    try {
      if (pastedJson.includes('"formulas"') && !pastedJson.includes('"diagram"')) {
        const res = parseFormulaSplitJson(pastedJson)
        setFormulaResult(res)
        setIsDemoFormula(false)
        setPastedJson('')
        onNotify(`零 Key 公式拆分导入成功：共 ${res.formulas.length} 个公式，可一键转为矢量推导板书`)
        window.requestAnimationFrame(() => {
          formulaPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        })
        return
      }
      const parsed = parseLessonJsonResponse(pastedJson, currentInput)
      onApplyLesson(parsed)
      setPastedJson('')
      onNotify(`零 Key 导入成功：已生成《${parsed.meta.title}》`)
    } catch (err) {
      setErrorMsg(formatFriendlyJsonError(err))
    }
  }

  const tierStyles = {
    foundation: { label: '保底巩固', cls: 'bg-[#ECE7DF] text-[#1C1917]' },
    standard: { label: '标准达标', cls: 'bg-[#FBECE8] text-[#A63A24]' },
    challenge: { label: '拔高思辨', cls: 'bg-[#FEF3E2] text-[#92400E]' },
  } as const

  const hookTypeMap = {
    conflict: '认知冲突',
    case: '盲猜 / 现实案例',
    history: '学科史悬念',
  } as const

  return (
    <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 p-5 lg:grid-cols-12">
      {/* 左栏：备课前 4 要素输入台（占 4 列，大屏吸顶防留白） */}
      <section className="lg:col-span-4 lg:sticky lg:top-[76px] lg:self-start space-y-4">
        <div className="rounded-xl border border-[#DFD9CE] bg-white shadow-xs">
          <div className="border-b border-[#EFEAE0] px-4 py-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#C44D34]" />
                <h2 className="text-sm font-bold text-[#1C1917]">备课前 10 分钟 · 材料与截图输入</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSourceText(SAMPLE_MARKDOWN_LOGIC)
                  setSubject('逻辑推理')
                  setStage('university')
                  setInputMode('text')
                }}
                className="text-[11px] font-medium text-[#C44D34] hover:underline"
              >
                填入 MD 推理示例
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#78716C]">
              支持直接 <kbd className="rounded border border-[#DFD9CE] bg-[#FAF8F4] px-1 font-mono text-[10px]">Ctrl+V</kbd> 粘贴截图拆公式，或粘贴 Markdown / <code className="font-mono">$LaTeX$</code> 秒出图
            </p>
          </div>

          {/* 4 种直白输入切换 */}
          <div className="grid grid-cols-4 gap-1 border-b border-[#EFEAE0] bg-[#FAF8F4] p-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`rounded-md py-1.5 font-medium transition ${
                inputMode === 'text'
                  ? 'bg-white font-semibold text-[#1C1917] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              文本 / MD
            </button>
            <button
              type="button"
              onClick={() => setInputMode('image')}
              className={`inline-flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition ${
                inputMode === 'image'
                  ? 'bg-white font-semibold text-[#C44D34] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              <Camera className="h-3 w-3" />
              截图拆公式
            </button>
            <button
              type="button"
              onClick={() => setInputMode('pdf')}
              className={`rounded-md py-1.5 font-medium transition ${
                inputMode === 'pdf'
                  ? 'bg-white font-semibold text-[#1C1917] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              本地 PDF
            </button>
            <button
              type="button"
              onClick={() => setInputMode('zero_key')}
              className={`rounded-md py-1.5 font-medium transition ${
                inputMode === 'zero_key'
                  ? 'bg-white font-semibold text-[#1D5B4C] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              零 Key 直转
            </button>
          </div>

          <div className="space-y-3.5 p-4">
            {/* 4 要素选择 */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#78716C]">学段</span>
                <select
                  value={stage}
                  onChange={(e) => {
                    const next = e.target.value as EducationStage
                    setStage(next)
                    setDuration(next === 'university' ? '90 分钟' : '45 分钟')
                  }}
                  className="w-full rounded-lg border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs focus:border-[#C44D34] focus:outline-none"
                >
                  <option value="high_school">高中教学（考纲/模型）</option>
                  <option value="university">大学课程（边界/推导）</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#78716C]">学科</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="物理 / 逻辑 / 财务管理..."
                  className="w-full rounded-lg border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#C44D34] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#78716C]">班级学情</span>
                <select
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
                  className="w-full rounded-lg border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs focus:border-[#C44D34] focus:outline-none"
                >
                  <option value="foundation">基础夯实（精简保底）</option>
                  <option value="standard">标准进阶（骨架+易错）</option>
                  <option value="honors">拔尖思辨（反例/迁移）</option>
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#78716C]">课时</span>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="w-full rounded-lg border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#C44D34] focus:outline-none"
                />
              </label>
            </div>

            {inputMode === 'text' && (
              <>
                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-[11px] font-medium text-[#78716C]">
                    <span>教材原文或 Markdown 大纲（自动美化 $公式$、-&gt;、=&gt;）</span>
                    <span className="font-mono text-[10px]">{sourceText.length} 字</span>
                  </span>
                  <textarea
                    rows={8}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    placeholder={'粘贴教材正文，或直接写 Markdown 大纲：\n# 根节点\n## 假设上升 ❌\n- ①②全部为真\n- 结论：产生矛盾，排除'}
                    className="w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-2.5 font-mono text-xs leading-relaxed text-[#1C1917] focus:border-[#C44D34] focus:bg-white focus:outline-none"
                  />
                </label>

                {pdfMeta && (
                  <div className="rounded-md border border-[#CFE0D8] bg-[#F4F7F5] px-2.5 py-1.5 text-[11px] text-[#1D5B4C]">
                    {pdfMeta}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleMarkdownInstantConvert}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C44D34] bg-[#FBECE8] px-3 py-2 text-xs font-semibold text-[#A63A24] transition hover:bg-[#f7dfd9]"
                  >
                    <Zap className="h-3.5 w-3.5" /> MD 0 秒直转图
                  </button>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void handleGenerateViaAI(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#332E2A] disabled:opacity-50"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> 拆解中...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" /> AI 深度拆解
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#78716C]">
                  <span>当前模型：{aiConfig.model}</span>
                  <button
                    type="button"
                    onClick={onOpenAISettings}
                    className="font-semibold text-[#C44D34] hover:underline"
                  >
                    切换最新模型 / 配 Key
                  </button>
                </div>
              </>
            )}

            {inputMode === 'image' && (
              <div className="space-y-3">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void handleImageFile(file)
                    e.target.value = ''
                  }}
                />

                {!imageDataUrl ? (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      const file = e.dataTransfer.files?.[0]
                      if (file) void handleImageFile(file)
                    }}
                    onClick={() => imageInputRef.current?.click()}
                    className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#D6D0C4] bg-[#FAF8F4] px-4 py-7 text-center transition hover:border-[#C44D34] hover:bg-[#FBECE8]/30"
                  >
                    <ImagePlus className="h-7 w-7 text-[#C44D34]" />
                    <div className="text-xs font-semibold text-[#1C1917]">
                      点击上传、拖入，或直接按 Ctrl+V 粘贴截图
                    </div>
                    <div className="text-[11px] text-[#78716C]">
                      拍公式推导、拍逻辑推理题、拍教材页都能一键拆分
                    </div>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-lg border border-[#DFD9CE] bg-[#FAF8F4]">
                    <div className="flex items-center justify-between border-b border-[#EFEAE0] px-2.5 py-1.5 text-[11px]">
                      <span className="truncate font-medium text-[#44403C]">{imageName || '已载入截图'}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => imageInputRef.current?.click()}
                          className="text-[#C44D34] hover:underline"
                        >
                          换一张
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setImageDataUrl(null)
                            setImageName('')
                          }}
                          className="text-[#78716C] hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <img
                      src={imageDataUrl}
                      alt="上传的教材或公式截图"
                      className="max-h-44 w-full bg-white object-contain p-1"
                    />
                  </div>
                )}

                {/* 免截图快速体验公式拆解示例 */}
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E7D8C8] bg-[#FCF9F4] px-3 py-2">
                  <span className="text-[11px] leading-snug text-[#57534E]">
                    手边暂无截图？一键看符号拆解与推导板书效果
                  </span>
                  <button
                    type="button"
                    onClick={handleLoadDemoFormulaSplit}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#C44D34]/45 bg-[#FBECE8] px-2.5 py-1 text-[11px] font-semibold text-[#A63A24] transition hover:border-[#C44D34] hover:bg-[#f7dfd9]"
                  >
                    <Sparkles className="h-3 w-3" />
                    体验公式拆解示例
                  </button>
                </div>

                <input
                  type="text"
                  value={imageHint}
                  onChange={(e) => setImageHint(e.target.value)}
                  placeholder="可选补充提示：如“拆成归谬逻辑推理图”或“重点拆出第 2 个推导公式”"
                  className="w-full rounded-lg border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#C44D34] focus:outline-none"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!imageDataUrl || splittingFormula}
                    onClick={() => void handleSplitFormulaFromImage()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C44D34] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#A63A24] disabled:opacity-45"
                  >
                    {splittingFormula ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> 拆分公式中...
                      </>
                    ) : (
                      <>
                        <Sigma className="h-3.5 w-3.5" /> 拆分公式与符号
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!imageDataUrl || generating}
                    onClick={() => void handleGenerateViaAI(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#332E2A] disabled:opacity-45"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> 识图生成中...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" /> 整图生成逻辑图
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#78716C]">
                  <span>当前视觉模型：{aiConfig.model}</span>
                  <button
                    type="button"
                    onClick={onOpenAISettings}
                    className="font-semibold text-[#C44D34] hover:underline"
                  >
                    切换视觉模型
                  </button>
                </div>
              </div>
            )}

            {inputMode === 'pdf' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    指定提取页码（如 1-4 或 12, 14-15；留空默认前 6 页，单次最多 12 页）
                  </span>
                  <input
                    type="text"
                    value={pdfPageRange}
                    onChange={(e) => setPdfPageRange(e.target.value)}
                    placeholder="如：1-4 或 12, 14-15"
                    className="w-full rounded-lg border border-[#DFD9CE] px-2.5 py-1.5 font-mono text-xs focus:border-[#C44D34] focus:outline-none"
                  />
                </label>

                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void handlePdfSelect(file)
                    e.target.value = ''
                  }}
                />
                <button
                  type="button"
                  disabled={pdfLoading}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (pdfLoading) return
                    const file = e.dataTransfer.files?.[0]
                    if (file) void handlePdfSelect(file)
                  }}
                  onClick={() => pdfInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#D6D0C4] bg-[#FAF8F4] px-4 py-8 text-center transition hover:border-[#C44D34] hover:bg-[#FBECE8]/30 disabled:opacity-60"
                >
                  {pdfLoading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#C44D34]" />
                  ) : (
                    <FileUp className="h-6 w-6 text-[#78716C]" />
                  )}
                  <div className="text-xs font-semibold text-[#1C1917]">
                    {pdfLoading ? '正在浏览器本地解析 PDF...' : '点击选择或拖入本地教材 / 讲义 PDF'}
                  </div>
                  <div className="text-[11px] text-[#78716C]">
                    100% 浏览器本地提取文字，不上传至任何第三方服务器（扫描版请用「截图拆公式」）
                  </div>
                </button>
                {isFileProtocol() && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/75 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-900">
                    提示：当前为本地 <code className="font-mono">file://</code> 离线单文件模式，部分浏览器会限制 PDF
                    Worker 加载；若解析失败，可直接复制 PDF 文字到「文本 / MD」或截图按 Ctrl+V 识图。
                  </div>
                )}
              </div>
            )}

            {inputMode === 'zero_key' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-3 text-[11px] leading-relaxed text-[#57534E]">
                  <strong>零 API Key 免费模式</strong>：点下面任一按钮复制专用 Prompt，连同文字或截图贴给网页版
                  DeepSeek / Kimi / 豆包 / Gemini，把返回的 JSON 粘回来即可 1 秒出矢量图或公式拆分卡。
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt('prep')}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#C44D34] bg-[#FBECE8] px-2.5 py-2 text-[11px] font-semibold text-[#A63A24] hover:bg-[#f7dfd9]"
                  >
                    {copiedKey === 'prep' ? <Check className="h-3.5 w-3.5" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                    复制整课/逻辑图 Prompt
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPrompt('formula')}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#1D5B4C] bg-[#F4F7F5] px-2.5 py-2 text-[11px] font-semibold text-[#1D5B4C] hover:bg-[#e5f0ea]"
                  >
                    {copiedKey === 'formula' ? <Check className="h-3.5 w-3.5" /> : <Sigma className="h-3.5 w-3.5" />}
                    复制截图拆公式 Prompt
                  </button>
                </div>

                <label className="block">
                  <span className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-[#78716C]">
                    <span>粘贴网页版 AI 返回的 JSON（自动识别整课包或公式拆分包）</span>
                    {pastedJson.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPastedJson('')
                          setErrorMsg(null)
                        }}
                        className="shrink-0 text-[10px] font-medium text-[#C44D34] hover:underline"
                      >
                        清空
                      </button>
                    )}
                  </span>
                  <textarea
                    rows={6}
                    value={pastedJson}
                    onChange={(e) => setPastedJson(e.target.value)}
                    placeholder='直接粘贴 AI 返回的 JSON 内容（带 ```json 或 <think> 也能自动剥离）'
                    className="w-full resize-none rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-2.5 font-mono text-[11px] focus:border-[#C44D34] focus:bg-white focus:outline-none"
                  />
                </label>

                <button
                  type="button"
                  disabled={!pastedJson.trim()}
                  onClick={handleParsePastedJson}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E2A] disabled:opacity-40"
                >
                  <Wand2 className="h-3.5 w-3.5" /> 自动识别并导入渲染
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="space-y-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-800">
                <div>{errorMsg}</div>
                {errorHintAction === 'ai' && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={onOpenAISettings}
                      className="font-semibold text-[#A63A24] underline underline-offset-2 hover:text-[#7C2D12]"
                    >
                      打开 AI 模型配置
                    </button>
                    <span className="text-red-300">|</span>
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('zero_key')
                        setErrorMsg(null)
                        setErrorHintAction(null)
                      }}
                      className="font-semibold text-[#1D5B4C] underline underline-offset-2 hover:text-[#134E4A]"
                    >
                      切到「零 Key 直转」免费使用
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 右栏：公式拆分结果卡片（若有） + 4 大反废话备课决策包（占 8 列） */}
      <section className="lg:col-span-8 space-y-4">
        {/* 截图公式拆分展示板 */}
        {formulaResult && (
          <div
            ref={formulaPanelRef}
            className="overflow-hidden rounded-xl border-2 border-[#C44D34]/45 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FBECE8]/55 px-4 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Sigma className="h-4 w-4 shrink-0 text-[#C44D34]" />
                  <h3 className="text-sm font-bold text-[#1C1917]">
                    公式拆解结果：{formulaResult.topic}（共 {formulaResult.formulas.length} 式）
                  </h3>
                  {isDemoFormula && (
                    <span className="rounded-full border border-[#C44D34]/35 bg-white px-2 py-0.5 text-[10px] font-semibold text-[#A63A24]">
                      内置演示示例
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#57534E]">{formulaResult.summary}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const pkg = formulaSplitToLessonPackage(formulaResult, {
                      subject,
                      stage,
                      classLevel,
                      duration,
                    })
                    onApplyLesson(pkg)
                    onGoToCanvas()
                    onNotify('已把拆分后的公式转为 16:9 原生矢量推导板书')
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#C44D34] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#A63A24]"
                >
                  一键转为矢量推导板书 <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormulaResult(null)
                    setIsDemoFormula(false)
                  }}
                  className="shrink-0 whitespace-nowrap rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] text-[#78716C] hover:text-[#1C1917]"
                >
                  收起
                </button>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 gap-3 p-4 ${
                formulaResult.formulas.length > 1 ? 'md:grid-cols-2' : ''
              }`}
            >
              {formulaResult.formulas.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2.5 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-xs font-bold text-[#1C1917]">
                      {item.name}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafe(item.unicodeDisplay)
                          onNotify(ok ? `已复制公式：${item.unicodeDisplay}` : '复制失败，请手动选中复制')
                        }}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#DFD9CE] bg-white px-2 py-0.5 text-[10px] font-medium text-[#44403C] hover:border-[#C44D34]"
                      >
                        <ClipboardCopy className="h-3 w-3" /> 复制式子
                      </button>
                      {item.latex && (
                        <button
                          type="button"
                          title="复制原始 LaTeX 代码"
                          onClick={async () => {
                            const ok = await copyTextSafe(item.latex)
                            onNotify(ok ? '已复制 LaTeX 源码' : '复制失败，请手动选中复制')
                          }}
                          className="shrink-0 whitespace-nowrap rounded border border-[#DFD9CE] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#57534E] hover:border-[#C44D34] hover:text-[#C44D34]"
                        >
                          LaTeX
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-md border border-[#DFD9CE] bg-white px-3 py-2 text-center font-mono text-sm font-bold text-[#1B365D]">
                    {item.unicodeDisplay}
                  </div>
                  {item.latex && (
                    <div className="truncate font-mono text-[10px] text-[#78716C]" title={item.latex}>
                      LaTeX: {item.latex}
                    </div>
                  )}

                  {item.parts.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold text-[#78716C]">符号拆解</div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.parts.map((p, idx) => (
                          <span
                            key={idx}
                            className="rounded border border-[#DFD9CE] bg-white px-2 py-0.5 text-[11px] text-[#44403C]"
                          >
                            <strong className="font-mono text-[#C44D34]">{p.symbol}</strong>：{p.meaning}
                            {p.unitOrCondition ? ` (${p.unitOrCondition})` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.derivationSteps.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-semibold text-[#78716C]">推导拆步</div>
                      {item.derivationSteps.map((st, idx) => (
                        <div key={idx} className="text-[11px] leading-relaxed text-[#44403C]">
                          <span className="font-mono font-bold text-[#1D5B4C]">{idx + 1}.</span> {st}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded bg-[#FEF3E2] px-2.5 py-1.5 text-[11px] text-[#92400E]">
                    <strong>易错点：</strong>
                    {item.pitfall}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 决策卡 1：核心命题 + 16:9 矢量板书实时预览联动 */}
        <div className="overflow-hidden rounded-xl border border-[#DFD9CE] bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FAF8F4] px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#1C1917] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  01
                </span>
                <h3 className="text-sm font-bold text-[#1C1917]">{lesson.meta.title}</h3>
                <span className="rounded-full border border-[#DFD9CE] bg-white px-2 py-0.5 text-[11px] text-[#57534E]">
                  {lesson.meta.stage === 'high_school' ? '高中' : '大学'} · {lesson.meta.subject} ·{' '}
                  {lesson.meta.duration}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#57534E]">
                <strong className="text-[#C44D34]">核心命题：</strong>
                {lesson.meta.bigIdea}
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToCanvas}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C44D34] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#A63A24]"
            >
              进入矢量板书精修与导出 <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            onClick={onGoToCanvas}
            className="swiss-grid-bg group relative cursor-pointer p-4 transition"
          >
            <div className="mx-auto max-w-3xl overflow-hidden rounded-lg border border-[#DFD9CE] shadow-md transition group-hover:border-[#C44D34]">
              <VectorCanvas scene={previewScene} interactive={false} />
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#78716C]">
              <span>
                预览即所导：16:9 绝对坐标确定性排版（当前 {previewScene.metrics.nodeCount} 节点 ·{' '}
                {previewScene.metrics.primitiveCount} 个原生矢量对象 · 0 位图）
              </span>
              <span className="font-semibold text-[#C44D34] group-hover:underline">
                点击画布切 9 类图型 / 换主题 / 拖触点 / 挖空演练 →
              </span>
            </div>
          </div>
        </div>

        {/* 决策卡 2 & 3：高频认知误区 + 课堂破题导入 */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* 认知误区与纠偏 */}
          <div className="rounded-xl border border-[#DFD9CE] bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] px-4 py-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#B45309]" />
                <h3 className="text-sm font-bold text-[#1C1917]">
                  02 · 高频认知误区与讲台纠偏 ({lesson.misconceptions.length})
                </h3>
              </div>
              <span className="text-[11px] text-[#78716C]">可一键推入副板书警示卡</span>
            </div>
            {lesson.misconceptions.length === 0 ? (
              <div className="p-5 text-xs text-[#78716C]">
                当前为 Markdown 快速直转模式；点击左侧「AI 深度拆解」即可自动生成误区预警与讲台纠偏话术。
              </div>
            ) : (
              <div className="divide-y divide-[#EFEAE0]">
                {lesson.misconceptions.map((m) => (
                  <div key={m.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded bg-[#FEF3E2] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                        {m.tag}
                      </span>
                      <button
                        type="button"
                        onClick={() => onPushMisconceptionToBoard(m)}
                        className="inline-flex items-center gap-1 rounded border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#44403C] transition hover:border-[#C44D34] hover:text-[#C44D34]"
                      >
                        <Pin className="h-3 w-3" /> 推入副板书
                      </button>
                    </div>
                    <div className="text-xs font-bold text-[#1C1917]">错法：{m.mistake}</div>
                    <div className="text-[11px] leading-relaxed text-[#78716C]">
                      <span className="font-semibold text-[#57534E]">根源：</span>
                      {m.why}
                    </div>
                    <div className="rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-2.5 text-xs leading-relaxed text-[#1C1917]">
                      <span className="font-semibold text-[#1D5B4C]">讲台纠偏话术：</span>
                      {m.correction}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 破题导入与阶梯提问链 */}
          <div className="rounded-xl border border-[#DFD9CE] bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-[#EFEAE0] px-4 py-3">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-[#C44D34]" />
                <h3 className="text-sm font-bold text-[#1C1917]">
                  03 · 课堂破题导入与阶梯追问链 ({lesson.openingHooks.length})
                </h3>
              </div>
              <span className="text-[11px] text-[#78716C]">3 分钟开场直击痛点</span>
            </div>
            {lesson.openingHooks.length === 0 ? (
              <div className="p-5 text-xs text-[#78716C]">
                当前未生成课堂导入脚本；使用左侧「AI 深度拆解」即可一键产出 3 分钟开场与阶梯追问链。
              </div>
            ) : (
              <div className="divide-y divide-[#EFEAE0]">
                {lesson.openingHooks.map((h) => (
                  <div key={h.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#FBECE8] px-2 py-0.5 text-[11px] font-semibold text-[#A63A24]">
                          {hookTypeMap[h.type]}
                        </span>
                        <span className="text-xs font-bold text-[#1C1917]">{h.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onPushHookToBoard(h)}
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#44403C] transition hover:border-[#C44D34] hover:text-[#C44D34]"
                      >
                        <Pin className="h-3 w-3" /> 推入副板书
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-[#44403C]">{h.script}</p>
                    {h.questionChain.length > 0 && (
                      <div className="space-y-1.5 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-2.5">
                        <div className="text-[11px] font-semibold text-[#78716C]">阶梯式追问链</div>
                        {h.questionChain.map((q, idx) => (
                          <div key={idx} className="flex items-start gap-2 text-xs text-[#1C1917]">
                            <span className="mt-0.5 rounded bg-[#1C1917] px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                              Q{idx + 1}
                            </span>
                            <span className="leading-relaxed">{q}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 决策卡 4：分层随堂检测 */}
        {lesson.quizItems.length > 0 && (
          <div className="rounded-xl border border-[#DFD9CE] bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#1D5B4C] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                  04
                </span>
                <h3 className="text-sm font-bold text-[#1C1917]">
                  分层随堂检测（保底 / 达标 / 拔高）
                </h3>
              </div>
              <span className="text-[11px] text-[#78716C]">
                导出完整决策包 / 黑白学案 PPTX 时，答案自动写入「演讲者备注」，大屏仅显题目
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-3">
              {lesson.quizItems.map((q) => {
                const st = tierStyles[q.tier]
                const open = Boolean(revealedQuizIds[q.id])
                return (
                  <div
                    key={q.id}
                    className="flex flex-col justify-between rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-3"
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                        <span className="truncate text-[11px] font-medium text-[#78716C]">
                          {q.targetConcept}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#1C1917]">{q.question}</p>
                    </div>

                    <div className="mt-3 border-t border-[#E3DDD3] pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedQuizIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="flex w-full items-center justify-between text-[11px] font-semibold text-[#C44D34]"
                      >
                        <span>{open ? '收起答案与讲评' : '查看参考答案与讲评'}</span>
                        {open ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {open && (
                        <div className="mt-2 space-y-1 rounded bg-white p-2 text-[11px] leading-relaxed text-[#44403C]">
                          <div>
                            <strong className="text-[#1C1917]">答案：</strong>
                            {q.answer}
                          </div>
                          <div>
                            <strong className="text-[#1D5B4C]">讲评：</strong>
                            {q.analysis}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
