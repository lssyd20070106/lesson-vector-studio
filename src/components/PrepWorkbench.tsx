import { useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  FileUp,
  Lightbulb,
  Loader2,
  Pin,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { VectorCanvas } from './VectorCanvas'
import { extractPdfText } from '../services/pdfService'
import {
  buildCopyableExternalPrompt,
  generateLessonPrepViaAI,
  parseLessonJsonResponse,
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

const SAMPLE_SNIPPET = `【高中化学 · 原电池原理】
将锌片和铜片用导线连接后平行插入稀硫酸溶液中，观察到铜片表面产生大量气泡，电流表指针发生偏转。
本质上，锌的金属活动性强于铜，锌片失去电子发生氧化反应（Zn - 2e⁻ = Zn²⁺）作负极；电子经外电路导线流向铜片，溶液中的 H⁺ 在铜片表面得到电子发生还原反应（2H⁺ + 2e⁻ = H₂↑）作正极。
内电路中，阳离子向正极移动，阴离子向负极移动，形成闭合回路。
常见易错点：学生误以为“电子通过电解质溶液从正极回到负极”，或误以为“较活泼金属永远作负极（忽略电解质性质如 Al/Mg 在 NaOH 溶液中）”。`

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
  const [inputMode, setInputMode] = useState<'text' | 'pdf' | 'zero_key'>('text')
  const [sourceText, setSourceText] = useState('')
  const [subject, setSubject] = useState(lesson.meta.subject)
  const [stage, setStage] = useState<EducationStage>(lesson.meta.stage)
  const [classLevel, setClassLevel] = useState<ClassLevel>(lesson.meta.classLevel)
  const [duration, setDuration] = useState(lesson.meta.duration)

  // PDF 提取状态
  const [pdfPageRange, setPdfPageRange] = useState('1-4')
  const [pdfLoading, setPdfLoading] = useState(false)
  const [pdfMeta, setPdfMeta] = useState<string | null>(null)
  const pdfInputRef = useRef<HTMLInputElement | null>(null)

  // 零 Key 外部 AI JSON 粘贴
  const [pastedJson, setPastedJson] = useState('')
  const [copiedPrompt, setCopiedPrompt] = useState(false)

  // AI 调用状态
  const [generating, setGenerating] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // 随堂题答案折叠状态
  const [revealedQuizIds, setRevealedQuizIds] = useState<Record<string, boolean>>({})

  const currentInput: PrepRequestInput = {
    sourceText: sourceText.trim() || SAMPLE_SNIPPET,
    subject: subject.trim() || '综合学科',
    stage,
    classLevel,
    duration,
  }

  const handlePdfSelect = async (file: File) => {
    setPdfLoading(true)
    setErrorMsg(null)
    try {
      const res = await extractPdfText(file, pdfPageRange)
      setSourceText(res.text)
      setPdfMeta(
        `已提取《${file.name}》共 ${res.totalPages} 页中的第 ${res.extractedPages.join(', ')} 页（${res.text.length} 字）${
          res.isLikelyScanned ? ' · 检测到文字极少，疑似扫描版 PDF，建议复制 OCR 文字后粘贴' : ''
        }`,
      )
      setInputMode('text')
      onNotify(`已本地解析 PDF 第 ${res.extractedPages.join(', ')} 页文本`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF 解析失败')
    } finally {
      setPdfLoading(false)
    }
  }

  const handleGenerateViaAI = async () => {
    if (!sourceText.trim()) {
      setErrorMsg('请先粘贴教材/讲义片段，或点击下方“填入示例材料”快速体验。')
      return
    }
    setGenerating(true)
    setErrorMsg(null)
    try {
      const result = await generateLessonPrepViaAI(aiConfig, currentInput)
      onApplyLesson(result)
      onNotify(`已生成《${result.meta.title}》备课决策包并同步矢量图`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '生成失败')
    } finally {
      setGenerating(false)
    }
  }

  const handleCopyPrompt = async () => {
    const prompt = buildCopyableExternalPrompt(currentInput)
    await navigator.clipboard.writeText(prompt)
    setCopiedPrompt(true)
    onNotify('已复制专用反废话拆解提示词，贴给网页版 DeepSeek / Kimi / 豆包即可')
    setTimeout(() => setCopiedPrompt(false), 2200)
  }

  const handleParsePastedJson = () => {
    setErrorMsg(null)
    try {
      const parsed = parseLessonJsonResponse(pastedJson, currentInput)
      onApplyLesson(parsed)
      setPastedJson('')
      onNotify(`零 Key 导入成功：已生成《${parsed.meta.title}》`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'JSON 解析失败')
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
                <h2 className="text-sm font-bold text-[#1C1917]">备课前 10 分钟 · 材料输入</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSourceText(SAMPLE_SNIPPET)
                  setSubject('化学')
                  setStage('high_school')
                  setInputMode('text')
                }}
                className="text-[11px] font-medium text-[#C44D34] hover:underline"
              >
                填入示例材料
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[#78716C]">
              丢入 1~4 页教材/讲义原文，反废话拆出知识骨架、易错纠偏与破题链
            </p>
          </div>

          {/* 3 种输入切换 */}
          <div className="grid grid-cols-3 gap-1 border-b border-[#EFEAE0] bg-[#FAF8F4] p-1.5 text-xs">
            <button
              type="button"
              onClick={() => setInputMode('text')}
              className={`rounded-md py-1.5 font-medium transition ${
                inputMode === 'text'
                  ? 'bg-white font-semibold text-[#1C1917] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              粘贴文本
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
                  ? 'bg-white font-semibold text-[#C44D34] shadow-2xs'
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
                  placeholder="物理 / 历史 / 财务管理..."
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
                    <span>教材 / 讲义原文</span>
                    <span className="font-mono text-[10px]">{sourceText.length} 字</span>
                  </span>
                  <textarea
                    rows={9}
                    value={sourceText}
                    onChange={(e) => setSourceText(e.target.value)}
                    placeholder="粘贴教材段落、教案草稿、PPT 大纲或论文摘要……"
                    className="w-full resize-y rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-2.5 text-xs leading-relaxed text-[#1C1917] focus:border-[#C44D34] focus:bg-white focus:outline-none"
                  />
                </label>

                {pdfMeta && (
                  <div className="rounded-md border border-[#CFE0D8] bg-[#F4F7F5] px-2.5 py-1.5 text-[11px] text-[#1D5B4C]">
                    {pdfMeta}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={handleGenerateViaAI}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#332E2A] disabled:opacity-50"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> 正在拆解教材与排版...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" /> AI 拆解生成备课包 + 矢量图
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenAISettings}
                    className="rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-3 py-2.5 text-xs font-medium text-[#44403C] hover:border-[#1C1917]"
                  >
                    {aiConfig.apiKey ? aiConfig.model.slice(0, 12) : '配 Key'}
                  </button>
                </div>
              </>
            )}

            {inputMode === 'pdf' && (
              <div className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    指定提取页码（如 1-4 或 12, 14-15；留空默认前 6 页）
                  </span>
                  <input
                    type="text"
                    value={pdfPageRange}
                    onChange={(e) => setPdfPageRange(e.target.value)}
                    className="w-full rounded-lg border border-[#DFD9CE] px-2.5 py-1.5 font-mono text-xs focus:border-[#C44D34] focus:outline-none"
                  />
                </label>

                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf"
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
                  onClick={() => pdfInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#D6D0C4] bg-[#FAF8F4] px-4 py-8 text-center transition hover:border-[#C44D34] hover:bg-[#FBECE8]/30"
                >
                  {pdfLoading ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#C44D34]" />
                  ) : (
                    <FileUp className="h-6 w-6 text-[#78716C]" />
                  )}
                  <div className="text-xs font-semibold text-[#1C1917]">
                    {pdfLoading ? '正在浏览器本地解析 PDF...' : '点击选择本地教材 / 讲义 PDF'}
                  </div>
                  <div className="text-[11px] text-[#78716C]">
                    100% 浏览器本地提取文字，不上传至任何第三方服务器
                  </div>
                </button>
              </div>
            )}

            {inputMode === 'zero_key' && (
              <div className="space-y-3">
                <div className="rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-3 text-[11px] leading-relaxed text-[#57534E]">
                  <strong>零 API Key 免费模式</strong>：不用花钱配 Key，直接把专用反废话提示词复制给你平时用的网页版
                  DeepSeek / Kimi / 豆包 / ChatGPT，再把返回的 JSON 粘贴到下方即可 1 秒生成全套矢量板书！
                </div>

                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#C44D34] bg-[#FBECE8] px-3 py-2 text-xs font-semibold text-[#A63A24] transition hover:bg-[#f7dfd9]"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> 已复制专用拆解提示词
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="h-3.5 w-3.5" /> 第 1 步：复制专用拆解 Prompt（含当前文本）
                    </>
                  )}
                </button>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    第 2 步：粘贴网页版 AI 返回的 JSON 结果
                  </span>
                  <textarea
                    rows={6}
                    value={pastedJson}
                    onChange={(e) => setPastedJson(e.target.value)}
                    placeholder='直接粘贴包含 { "meta": ..., "diagram": ... } 的回复内容（带 ```json 也可以）'
                    className="w-full resize-none rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-2.5 font-mono text-[11px] focus:border-[#C44D34] focus:bg-white focus:outline-none"
                  />
                </label>

                <button
                  type="button"
                  disabled={!pastedJson.trim()}
                  onClick={handleParsePastedJson}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E2A] disabled:opacity-40"
                >
                  <Wand2 className="h-3.5 w-3.5" /> 解析并渲染矢量板书
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {errorMsg}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 右栏：4 大反废话备课决策包（占 8 列） */}
      <section className="lg:col-span-8 space-y-4">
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
                点击画布切图型 / 换主题 / 挖空演练 →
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
          </div>
        </div>

        {/* 决策卡 4：分层随堂检测 */}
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
      </section>
    </div>
  )
}
