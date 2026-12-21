import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Columns3,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  GitBranch,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Network,
  Printer,
  RotateCcw,
  Settings2,
  Sparkles,
  Table2,
  Timer,
  Upload,
  Workflow,
} from 'lucide-react'
import { AISettingsModal } from './components/AISettingsModal'
import { NodeInspector } from './components/NodeInspector'
import { PrepWorkbench } from './components/PrepWorkbench'
import { VectorCanvas } from './components/VectorCanvas'
import { PRESET_LESSONS } from './data/presets'
import { buildVectorScene } from './engine/layoutEngine'
import {
  generatePatchedPptxBytes,
  triggerBrowserDownload,
  type PptxExportMode,
} from './engine/pptxExporter'
import { buildCleanSvg, svgToPngBlob } from './engine/svgExporter'
import { THEME_LIST } from './engine/themes'
import { loadAIConfig, saveAIConfig } from './services/aiService'
import type {
  AIConfig,
  DiagramLayoutType,
  LessonDiagram,
  LessonPrepPackage,
  MisconceptionItem,
  OpeningHook,
  ThemeId,
} from './types/lesson'

const LESSON_STORAGE_KEY = 'chalkgrid_active_lesson_v1'

const LAYOUT_META: Array<{
  id: DiagramLayoutType
  label: string
  hint: string
  icon: typeof GitBranch
}> = [
  { id: 'reasoning_tree', label: 'XMind 逻辑推理', hint: '红排除/绿成立多分支归谬与分类推导树', icon: Network },
  { id: 'board_layout', label: '课堂主板书', hint: '左主板书 + 右副板书公式/易错', icon: Columns3 },
  { id: 'hierarchy_tree', label: '知识层级树', hint: '母概念向下/向右正交拆解', icon: GitBranch },
  { id: 'logic_flow', label: '因果推导链', hint: '带编号与连接词的步骤机制链', icon: Workflow },
  { id: 'compare_matrix', label: '概念辨析矩阵', hint: '多维对照瑞士网格', icon: Table2 },
  { id: 'timeline_evo', label: '演进时间轴', hint: '年代主轴 + 上下交替里程碑', icon: Timer },
]

export function App() {
  const [lesson, setLesson] = useState<LessonPrepPackage>(() => {
    try {
      const saved = localStorage.getItem(LESSON_STORAGE_KEY)
      if (saved) return JSON.parse(saved) as LessonPrepPackage
    } catch {
      // ignore
    }
    return PRESET_LESSONS[0]
  })

  const [activeView, setActiveView] = useState<'canvas' | 'prep'>('canvas')
  const [layout, setLayout] = useState<DiagramLayoutType>(lesson.recommendedLayout)
  const [themeId, setThemeId] = useState<ThemeId>('swiss_editorial')
  const [fontScale, setFontScale] = useState<number>(1.0)
  const [treeDirection, setTreeDirection] = useState<'top_down' | 'left_right'>('top_down')

  // 课堂挖空演练与全屏状态
  const [maskMode, setMaskMode] = useState<boolean>(false)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set())
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    lesson.diagram.nodes[0]?.id ?? null,
  )
  const [editingFieldKey, setEditingFieldKey] = useState<string | null>(null)

  // AI 与菜单状态
  const [aiConfig, setAiConfig] = useState<AIConfig>(() => loadAIConfig())
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const jsonUploadRef = useRef<HTMLInputElement | null>(null)

  const notify = useCallback((msg: string) => {
    setToast(msg)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    try {
      localStorage.setItem(LESSON_STORAGE_KEY, JSON.stringify(lesson))
    } catch {
      // ignore
    }
  }, [lesson])

  // 实时编译 16:9 矢量场景（与 PPTX 导出 100% 共享同一套坐标引擎）
  const scene = useMemo(
    () =>
      buildVectorScene(lesson.diagram, lesson.meta, {
        layout,
        themeId,
        maskMode,
        revealedIds,
        fontScale,
        treeDirection,
      }),
    [lesson.diagram, lesson.meta, layout, themeId, maskMode, revealedIds, fontScale, treeDirection],
  )

  const maskedNodeIds = useMemo(
    () => lesson.diagram.nodes.filter((n) => n.masked).map((n) => n.id),
    [lesson.diagram.nodes],
  )

  const handleSelectPreset = (presetId: string) => {
    const found = PRESET_LESSONS.find((p) => p.id === presetId)
    if (!found) return
    setLesson(found)
    setLayout(found.recommendedLayout)
    setSelectedNodeId(found.diagram.nodes[0]?.id ?? null)
    setRevealedIds(new Set())
    notify(`已切换示范课：《${found.meta.title}》`)
  }

  const handleApplyGeneratedLesson = (next: LessonPrepPackage) => {
    setLesson(next)
    setLayout(next.recommendedLayout)
    setSelectedNodeId(next.diagram.nodes[0]?.id ?? null)
    setRevealedIds(new Set())
  }

  const handleUpdateDiagram = (nextDiagram: LessonDiagram) => {
    setLesson((prev) => ({ ...prev, diagram: nextDiagram }))
  }

  const handleToggleReveal = useCallback((nodeId: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(nodeId)) next.delete(nodeId)
      else next.add(nodeId)
      return next
    })
  }, [])

  // 导出下拉菜单支持 Esc 快速关闭
  useEffect(() => {
    if (!exportMenuOpen) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false)
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [exportMenuOpen])

  // 全屏演示键盘快捷键：Space / ArrowRight 逐个揭示下一个挖空，R 重置遮罩，Escape 退出全屏
  useEffect(() => {
    if (!isFullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false)
      } else if (e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault()
        if (!maskMode) {
          setMaskMode(true)
          setRevealedIds(new Set())
          return
        }
        const nextHidden = maskedNodeIds.find((id) => !revealedIds.has(id))
        if (nextHidden) {
          setRevealedIds((prev) => new Set(prev).add(nextHidden))
        }
      } else if (e.key.toLowerCase() === 'r') {
        setRevealedIds(new Set())
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFullscreen, maskMode, maskedNodeIds, revealedIds])

  // 方向 2 -> 方向 1 一键联动：将认知误区推入副板书 warning 卡
  const handlePushMisconceptionToBoard = (item: MisconceptionItem) => {
    const newNote = {
      id: `sn_m_${Date.now()}`,
      kind: 'warning' as const,
      title: `误区 · ${item.tag}`,
      content: `错法：${item.mistake}\n纠偏：${item.correction}`,
    }
    setLesson((prev) => ({
      ...prev,
      diagram: {
        ...prev.diagram,
        boardSideNotes: [newNote, ...prev.diagram.boardSideNotes].slice(0, 4),
      },
    }))
    setLayout('board_layout')
    notify(`已推入副板书警示卡「${item.tag}」，上方矢量板书已切换至「课堂主板书」预览`)
  }

  // 方向 2 -> 方向 1 一键联动：将破题案例推入副板书 example 卡
  const handlePushHookToBoard = (hook: OpeningHook) => {
    const newNote = {
      id: `sn_h_${Date.now()}`,
      kind: 'example' as const,
      title: hook.title,
      content: hook.questionChain[0]
        ? `${hook.script.slice(0, 48)}…\n追问：${hook.questionChain[0]}`
        : hook.script.slice(0, 80),
    }
    setLesson((prev) => ({
      ...prev,
      diagram: {
        ...prev.diagram,
        boardSideNotes: [newNote, ...prev.diagram.boardSideNotes].slice(0, 4),
      },
    }))
    setLayout('board_layout')
    notify(`已推入副板书思考例题「${hook.title}」`)
  }

  // 导出原生 PPTX（经过 R2 OOXML 后处理修复层）
  const handleExportPptx = async (mode: PptxExportMode) => {
    setExportMenuOpen(false)
    setExporting(true)
    try {
      const { bytes, filename, slideCount } = await generatePatchedPptxBytes(lesson, {
        mode,
        layout,
        themeId,
        fontScale,
        treeDirection,
        includeMasksInSingle: maskMode,
      })
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      })
      triggerBrowserDownload(blob, filename)
      notify(`导出成功：${filename}（${slideCount} 页全原生矢量，已修复字体与边距）`)
    } catch (err) {
      notify(`PPTX 导出失败：${err instanceof Error ? err.message : '未知错误'}`)
    } finally {
      setExporting(false)
    }
  }

  const handleExportSvg = () => {
    setExportMenuOpen(false)
    const svg = buildCleanSvg(scene)
    const cleanTitle = lesson.meta.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 36)
    triggerBrowserDownload(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `${cleanTitle}_纯净矢量.svg`,
    )
    notify('已导出零 foreignObject 纯净分组 SVG')
  }

  const handleExportPng = async () => {
    setExportMenuOpen(false)
    try {
      const svg = buildCleanSvg(scene)
      const blob = await svgToPngBlob(svg, 2)
      const cleanTitle = lesson.meta.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 36)
      triggerBrowserDownload(blob, `${cleanTitle}_2x高清.png`)
      notify('已导出 2x 高清 PNG（2666×1500）')
    } catch (err) {
      notify(`PNG 导出失败：${err instanceof Error ? err.message : '未知错误'}`)
    }
  }

  const handleExportJson = () => {
    setExportMenuOpen(false)
    const cleanTitle = lesson.meta.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 36)
    triggerBrowserDownload(
      new Blob([JSON.stringify(lesson, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${cleanTitle}_备课工程.json`,
    )
    notify('已保存本地备课工程 JSON（下次可随时重新导入继续改）')
  }

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as LessonPrepPackage
      if (!parsed.diagram?.nodes?.length) throw new Error('无效的 ChalkGrid 工程文件')
      handleApplyGeneratedLesson(parsed)
      notify(`已载入本地备课工程：《${parsed.meta.title}》`)
    } catch (err) {
      notify(`导入失败：${err instanceof Error ? err.message : 'JSON 格式错误'}`)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EE] text-[#1C1917]">
      {/* 全局顶栏：新瑞士极简高效率导航 */}
      <header className="sticky top-0 z-30 border-b border-[#DFD9CE] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-3 px-4">
          {/* 左侧：品牌 + 示范课切换 */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1C1917] text-white">
                <LayoutGrid className="h-4 w-4 text-[#F3EFE7]" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight text-[#1C1917]">
                  析课图谱 <span className="font-mono text-xs font-normal text-[#C44D34]">ChalkGrid</span>
                </div>
                <div className="hidden text-[10px] text-[#78716C] sm:block">
                  高中/大学备课拆解 · 真原生可编辑 PPTX 矢量工坊
                </div>
              </div>
            </div>

            <div className="hidden h-5 w-px bg-[#E3DDD3] md:block" />

            <select
              aria-label="切换高中/大学示范课"
              value={PRESET_LESSONS.some((p) => p.id === lesson.id) ? lesson.id : '__custom'}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="hidden h-8 max-w-[260px] rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 text-xs font-medium text-[#1C1917] focus:border-[#C44D34] focus:outline-none md:block"
            >
              {!PRESET_LESSONS.some((p) => p.id === lesson.id) && (
                <option value="__custom">当前自定义：{lesson.meta.title}</option>
              )}
              {PRESET_LESSONS.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.meta.stage === 'high_school' ? '高中' : '大学'}·{p.meta.subject}] {p.meta.title}
                </option>
              ))}
            </select>
          </div>

          {/* 中央：双核心工作模式切换 */}
          <nav className="flex items-center rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveView('prep')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                activeView === 'prep'
                  ? 'bg-white font-semibold text-[#1C1917] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5 text-[#C44D34]" />
              备课前拆解工作台
            </button>
            <button
              type="button"
              onClick={() => setActiveView('canvas')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                activeView === 'canvas'
                  ? 'bg-white font-semibold text-[#1C1917] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#C44D34]" />
              矢量板书画布与导出
            </button>
          </nav>

          {/* 右侧：AI 配置 + 导出主菜单 */}
          <div className="flex items-center gap-2">
            <input
              ref={jsonUploadRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void handleImportJson(file)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-medium text-[#44403C] transition hover:border-[#1C1917] hover:text-[#1C1917]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#C44D34]" />
              <span className="hidden sm:inline">
                {aiConfig.apiKey ? `AI · ${aiConfig.model}` : 'AI 模型配置'}
              </span>
            </button>

            <div className="relative">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#332E2A] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{exporting ? '生成中...' : '导出原生 PPTX'}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>

              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-[#DFD9CE] bg-white py-1.5 shadow-xl">
                    <div className="px-3 py-1.5 text-[10px] font-semibold tracking-wider text-[#78716C] uppercase">
                      PowerPoint / WPS 全原生可编辑导出
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleExportPptx('dual_board')}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#C44D34]" />
                      <div>
                        <div className="text-xs font-bold text-[#1C1917]">
                          双页互动板书 .pptx <span className="text-[10px] font-semibold text-[#C44D34]">推荐</span>
                        </div>
                        <div className="text-[11px] text-[#78716C]">
                          第1页课堂挖空提问 + 第2页完整揭晓（翻页笔即用）
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPptx('single_board')}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <LayoutGrid className="mt-0.5 h-4 w-4 shrink-0 text-[#1B365D]" />
                      <div>
                        <div className="text-xs font-semibold text-[#1C1917]">单页矢量板书 .pptx</div>
                        <div className="text-[11px] text-[#78716C]">
                          仅导出当前画布 1 页，方便直接复制到现有课件
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPptx('full_pack')}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5B4C]" />
                      <div>
                        <div className="text-xs font-semibold text-[#1C1917]">完整备课决策包 .pptx (5页)</div>
                        <div className="text-[11px] text-[#78716C]">
                          封面 + 双页板书 + 误区辨析 + 破题与检测（答案入备注）
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPptx('mono_worksheet')}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <Printer className="mt-0.5 h-4 w-4 shrink-0 text-[#44403C]" />
                      <div>
                        <div className="text-xs font-semibold text-[#1C1917]">极简黑白导学案 .pptx</div>
                        <div className="text-[11px] text-[#78716C]">
                          强制黑白高对比线框：挖空板书 + 随堂题，打印零失真
                        </div>
                      </div>
                    </button>

                    <div className="my-1 border-t border-[#EFEAE0]" />
                    <div className="px-3 py-1 text-[10px] font-semibold tracking-wider text-[#78716C] uppercase">
                      矢量图 / 位图 / 工程备份
                    </div>
                    <button
                      type="button"
                      onClick={handleExportSvg}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-[#44403C] hover:bg-[#FAF8F4]"
                    >
                      <FileCode2 className="h-3.5 w-3.5 text-[#78716C]" />
                      纯净分组矢量图 .svg（零 foreignObject）
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPng()}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-xs text-[#44403C] hover:bg-[#FAF8F4]"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[#78716C]" />
                      2x 高清大图 .png（2666 × 1500）
                    </button>
                    <div className="grid grid-cols-2 gap-1 px-2 pt-1.5">
                      <button
                        type="button"
                        onClick={handleExportJson}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#E3DDD3] py-1 text-[11px] text-[#44403C] hover:bg-[#FAF8F4]"
                      >
                        <FileJson className="h-3 w-3" /> 保存 JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false)
                          jsonUploadRef.current?.click()
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#E3DDD3] py-1 text-[11px] text-[#44403C] hover:bg-[#FAF8F4]"
                      >
                        <Upload className="h-3 w-3" /> 载入 JSON
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* 主体内容区 */}
      {activeView === 'prep' ? (
        <main className="flex-1">
          <PrepWorkbench
            lesson={lesson}
            previewScene={scene}
            aiConfig={aiConfig}
            onApplyLesson={handleApplyGeneratedLesson}
            onPushMisconceptionToBoard={handlePushMisconceptionToBoard}
            onPushHookToBoard={handlePushHookToBoard}
            onGoToCanvas={() => setActiveView('canvas')}
            onOpenAISettings={() => setAiModalOpen(true)}
            onNotify={notify}
          />
        </main>
      ) : (
        <main className="flex flex-1 flex-col lg:h-[calc(100vh-56px)] lg:flex-row lg:overflow-hidden">
          {/* 左侧：工具栏 + 16:9 实时矢量画布 */}
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* 二级排版与演练控制栏 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DDD3] bg-[#FAF8F4] px-4 py-2">
              {/* 5 类教学图型一键切换 */}
              <div className="flex flex-wrap items-center gap-1">
                {LAYOUT_META.map((item) => {
                  const Icon = item.icon
                  const active = layout === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.hint}
                      onClick={() => setLayout(item.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? 'border-[#1C1917] bg-[#1C1917] text-white'
                          : 'border-[#E3DDD3] bg-white text-[#44403C] hover:border-[#B9B0A2]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {item.label}
                    </button>
                  )
                })}

                {layout === 'hierarchy_tree' && (
                  <button
                    type="button"
                    onClick={() =>
                      setTreeDirection((d) => (d === 'top_down' ? 'left_right' : 'top_down'))
                    }
                    className="ml-1 rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] font-medium text-[#C44D34] hover:border-[#C44D34]"
                  >
                    {treeDirection === 'top_down' ? '方向：自上而下 ↕' : '方向：从左到右 ↔'}
                  </button>
                )}
              </div>

              {/* 5 套学术主题 + 字号缩放 + 课堂挖空演练 */}
              <div className="flex flex-wrap items-center gap-2.5">
                {/* 主题色板 */}
                <div className="flex items-center gap-1 rounded-md border border-[#E3DDD3] bg-white px-2 py-1">
                  {THEME_LIST.map((t) => {
                    const active = themeId === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        title={`${t.name}：${t.tagline}`}
                        onClick={() => setThemeId(t.id)}
                        className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition ${
                          active
                            ? 'bg-[#F5F3EE] font-bold text-[#1C1917] ring-1 ring-[#C44D34]'
                            : 'text-[#78716C] hover:bg-[#FAF8F4]'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/15"
                          style={{
                            background: `linear-gradient(135deg, ${t.swatches[0]} 50%, ${t.swatches[2]} 50%)`,
                          }}
                        />
                        <span className="hidden xl:inline">{t.name.slice(0, 4)}</span>
                      </button>
                    )
                  })}
                </div>

                {/* 字号微调 */}
                <div className="flex items-center gap-1.5 rounded-md border border-[#E3DDD3] bg-white px-2 py-1 text-[11px] text-[#57534E]">
                  <Settings2 className="h-3 w-3 text-[#78716C]" />
                  <input
                    type="range"
                    min={0.85}
                    max={1.12}
                    step={0.03}
                    value={fontScale}
                    onChange={(e) => setFontScale(Number(e.target.value))}
                    className="w-14 accent-[#C44D34]"
                  />
                  <span className="font-mono text-[10px]">{Math.round(fontScale * 100)}%</span>
                </div>

                {/* 课堂挖空开关 */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMaskMode((m) => !m)
                      setRevealedIds(new Set())
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                      maskMode
                        ? 'border-[#C44D34] bg-[#FBECE8] text-[#A63A24]'
                        : 'border-[#DFD9CE] bg-white text-[#44403C] hover:border-[#1C1917]'
                    }`}
                  >
                    {maskMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {maskMode ? `挖空演练中 (${maskedNodeIds.length - revealedIds.size}待揭)` : '课堂挖空预览'}
                  </button>

                  {maskMode && revealedIds.size > 0 && (
                    <button
                      type="button"
                      title="重新全部遮盖"
                      onClick={() => setRevealedIds(new Set())}
                      className="rounded-md border border-[#DFD9CE] bg-white p-1 text-[#57534E] hover:text-[#1C1917]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    title="全屏黑板演示（支持 Space / → 逐空揭示）"
                    onClick={() => setIsFullscreen(true)}
                    className="rounded-md border border-[#DFD9CE] bg-white p-1.5 text-[#44403C] hover:border-[#1C1917] hover:text-[#1C1917]"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 中央 16:9 画布舞台 */}
            <div className="swiss-grid-bg flex flex-1 flex-col items-center justify-center overflow-auto p-4 sm:p-6">
              <div className="w-full max-w-[1100px] overflow-hidden rounded-xl border border-[#D8D1C5] bg-white shadow-lg">
                <VectorCanvas
                  scene={scene}
                  selectedNodeId={selectedNodeId}
                  activeFieldKey={editingFieldKey}
                  onSelectNode={(id) => setSelectedNodeId(id)}
                  onToggleRevealMask={handleToggleReveal}
                />
              </div>

              {/* 底部引擎实时健康指标条 */}
              <div className="mt-3 flex w-full max-w-[1100px] flex-wrap items-center justify-between gap-2 text-[11px] text-[#78716C]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-medium text-[#1D5B4C]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {scene.metrics.outOfBoundsCount === 0
                      ? '16:9 边界校验通过（0 越界）'
                      : `检测到 ${scene.metrics.outOfBoundsCount} 处边界挤压，建议调小字号或精简要点`}
                  </span>
                  <span className="font-mono">
                    自适应缩放 {Math.round(scene.metrics.scaleFactor * 100)}% · {scene.metrics.primitiveCount} 原生矢量图元
                  </span>
                </div>
                <div>
                  {maskMode
                    ? '提示：直接点击画布上的虚线挖空框可逐个翻开答案'
                    : '提示：点击画布上任意卡片可在右侧直接改字、加公式或设为挖空'}
                </div>
              </div>
            </div>
          </div>

          {/* 右侧：节点与副板书精修侧栏 */}
          <div className="w-full shrink-0 lg:w-[340px] xl:w-[368px]">
            <NodeInspector
              diagram={lesson.diagram}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onFocusField={setEditingFieldKey}
              onUpdateDiagram={handleUpdateDiagram}
            />
          </div>
        </main>
      )}

      {/* 全屏课堂黑板演示浮层 */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0C1015] p-4">
          <div className="mb-3 flex w-full max-w-[1360px] items-center justify-between text-xs text-slate-300">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-white">{lesson.meta.title}</span>
              <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px]">
                快捷键：Space / → 逐个揭示 · R 重置遮罩 · Esc 退出
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMaskMode((m) => !m)
                  setRevealedIds(new Set())
                }}
                className="rounded-md bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
              >
                {maskMode ? '切回完整板书' : '开启挖空提问'}
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="inline-flex items-center gap-1 rounded-md bg-[#C44D34] px-2.5 py-1 font-semibold text-white"
              >
                <Minimize2 className="h-3.5 w-3.5" /> 退出全屏
              </button>
            </div>
          </div>
          <div className="w-full max-w-[1360px] overflow-hidden rounded-xl shadow-2xl">
            <VectorCanvas
              scene={scene}
              interactive={false}
              onToggleRevealMask={handleToggleReveal}
            />
          </div>
        </div>
      )}

      {/* AI 配置弹窗 */}
      <AISettingsModal
        open={aiModalOpen}
        config={aiConfig}
        onClose={() => setAiModalOpen(false)}
        onSave={(next) => {
          setAiConfig(next)
          saveAIConfig(next)
          notify(`已保存 AI 配置：${next.model}`)
        }}
      />

      {/* 轻量 Toast 通知 */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#332E2A] bg-[#1C1917] px-4 py-2 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
