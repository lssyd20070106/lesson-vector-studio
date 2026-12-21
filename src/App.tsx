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
  GitFork,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Minus,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Scan,
  Share2,
  Sparkles,
  Table2,
  Timer,
  Undo2,
  Upload,
  Workflow,
  X,
} from 'lucide-react'
import { AISettingsModal } from './components/AISettingsModal'
import { InlineFieldPopover, type InlineEditAnchor } from './components/InlineFieldPopover'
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
const ONBOARDING_DISMISSED_KEY = 'chalkgrid_tip_dismissed_v1'

interface LayoutStyleMeta {
  id: DiagramLayoutType
  label: string
  shortLabel: string
  category: '思维导图与逻辑型' | '因果与演进型' | '课堂与对比型'
  desc: string
  icon: typeof GitBranch
  quick?: boolean
}

const LAYOUT_META: LayoutStyleMeta[] = [
  {
    id: 'reasoning_tree',
    label: 'XMind 归谬逻辑树',
    shortLabel: '归谬逻辑',
    category: '思维导图与逻辑型',
    desc: '红排除 / 绿成立，适合反证法与真假话推演',
    icon: Network,
    quick: true,
  },
  {
    id: 'xmind_right',
    label: 'XMind 向右逻辑图',
    shortLabel: '向右逻辑图',
    category: '思维导图与逻辑型',
    desc: '左根向右展开枝干，经典思维导图梳理全章',
    icon: Share2,
    quick: true,
  },
  {
    id: 'xmind_org',
    label: '经典组织架构树',
    shortLabel: '组织树形',
    category: '思维导图与逻辑型',
    desc: '自上而下分支 + 左侧竖枝缩进列出要点',
    icon: GitFork,
    quick: true,
  },
  {
    id: 'fishbone',
    label: '因果鱼骨图',
    shortLabel: '因果鱼骨',
    category: '因果与演进型',
    desc: '多维归因斜骨汇聚鱼头，适合历史/经管归因',
    icon: GitBranch,
    quick: true,
  },
  {
    id: 'logic_flow',
    label: '步骤推导链',
    shortLabel: '推导链',
    category: '因果与演进型',
    desc: '带 01/02 编号与箭头连接词的先后步骤',
    icon: Workflow,
  },
  {
    id: 'timeline_evo',
    label: '演进时间轴',
    shortLabel: '时间轴',
    category: '因果与演进型',
    desc: '年代主轴 + 上下交替里程碑',
    icon: Timer,
  },
  {
    id: 'board_layout',
    label: '课堂主板书',
    shortLabel: '主板书',
    category: '课堂与对比型',
    desc: '左主板书 + 右副板书（公式/易错/典例）',
    icon: Columns3,
    quick: true,
  },
  {
    id: 'hierarchy_tree',
    label: '知识层级卡片树',
    shortLabel: '层级卡片',
    category: '课堂与对比型',
    desc: '母概念下挂大卡片，支持上下 / 左右切换',
    icon: LayoutGrid,
  },
  {
    id: 'compare_matrix',
    label: '概念辨析矩阵',
    shortLabel: '辨析矩阵',
    category: '课堂与对比型',
    desc: '多维对照网格，攻克易混概念对比',
    icon: Table2,
  },
]

const LAYOUT_CATEGORIES: Array<LayoutStyleMeta['category']> = [
  '思维导图与逻辑型',
  '因果与演进型',
  '课堂与对比型',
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

  // 撤销/重做历史栈（最多 30 步，小白放心随便改）
  const [past, setPast] = useState<LessonPrepPackage[]>([])
  const [future, setFuture] = useState<LessonPrepPackage[]>([])

  const [activeView, setActiveView] = useState<'canvas' | 'prep'>('canvas')
  const [layout, setLayout] = useState<DiagramLayoutType>(lesson.recommendedLayout)
  const [themeId, setThemeId] = useState<ThemeId>('swiss_editorial')
  const [fontScale, setFontScale] = useState<number>(1.0)
  const [treeDirection, setTreeDirection] = useState<'top_down' | 'left_right'>('top_down')

  // 画布整体视图缩放（滚轮直接缩放 45% ~ 200%）+ 拖拽平移
  const [canvasZoom, setCanvasZoom] = useState<number>(1.0)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isDraggingPan, setIsDraggingPan] = useState(false)
  const dragStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  // 界面简洁开关与菜单
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true)
  const [stylePickerOpen, setStylePickerOpen] = useState<boolean>(false)
  const [showTip, setShowTip] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_DISMISSED_KEY) !== '1'
    } catch {
      return true
    }
  })

  // 课堂挖空演练与全屏状态
  const [maskMode, setMaskMode] = useState<boolean>(false)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set())
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    lesson.diagram.nodes[0]?.id ?? null,
  )

  // 双向编辑高亮 + 画布原地悬浮编辑气泡
  const [sidebarFocusKey, setSidebarFocusKey] = useState<string | null>(null)
  const [inlineAnchor, setInlineAnchor] = useState<InlineEditAnchor | null>(null)

  const activeFieldKey = inlineAnchor?.fieldKey ?? sidebarFocusKey

  // AI 与导出菜单状态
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
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    try {
      localStorage.setItem(LESSON_STORAGE_KEY, JSON.stringify(lesson))
    } catch {
      // ignore
    }
  }, [lesson])

  /** 带撤销记录的状态更新器 */
  const commitLesson = useCallback((updater: (prev: LessonPrepPackage) => LessonPrepPackage) => {
    setLesson((prev) => {
      const next = updater(prev)
      if (next === prev) return prev
      setPast((p) => [...p.slice(-29), prev])
      setFuture([])
      return next
    })
  }, [])

  const handleUndo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p
      const previous = p[p.length - 1]
      setFuture((f) => [lesson, ...f.slice(0, 29)])
      setLesson(previous)
      setInlineAnchor(null)
      notify('已撤销上一步修改')
      return p.slice(0, -1)
    })
  }, [lesson, notify])

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f
      const next = f[0]
      setPast((p) => [...p.slice(-29), lesson])
      setLesson(next)
      setInlineAnchor(null)
      notify('已恢复重做')
      return f.slice(1)
    })
  }, [lesson, notify])

  // 全局 Ctrl+Z / Ctrl+Y 与 Esc 快捷关闭浮层
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false)
        setStylePickerOpen(false)
        setInlineAnchor(null)
        return
      }
      const tag = (e.target as HTMLElement | null)?.tagName
      const isEditingInput = tag === 'INPUT' || tag === 'TEXTAREA'
      if (!isEditingInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
      } else if (!isEditingInput && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        handleRedo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleUndo, handleRedo])

  // 画布区域绑定非被动 wheel 监听：鼠标在画布上滚轮直接平滑放大/缩小（不拦截编辑框内部滚动）
  useEffect(() => {
    const el = stageRef.current
    if (!el || activeView !== 'canvas') return
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return
      }
      e.preventDefault()
      const delta = e.deltaY < 0 ? 0.08 : -0.08
      setCanvasZoom((prev) => {
        const next = Math.max(0.45, Math.min(2.0, Number((prev + delta).toFixed(2))))
        if (next <= 1.0) setPan({ x: 0, y: 0 })
        return next
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [activeView])

  const resetCanvasView = () => {
    setCanvasZoom(1.0)
    setPan({ x: 0, y: 0 })
  }

  const adjustZoom = (delta: number) => {
    setCanvasZoom((prev) => {
      const next = Math.max(0.45, Math.min(2.0, Number((prev + delta).toFixed(2))))
      if (next <= 1.0) setPan({ x: 0, y: 0 })
      return next
    })
  }

  // 实时编译 16:9 矢量场景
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

  const currentLayoutMeta =
    LAYOUT_META.find((m) => m.id === layout) ?? LAYOUT_META[0]

  const handleSelectPreset = (presetId: string) => {
    const found = PRESET_LESSONS.find((p) => p.id === presetId)
    if (!found) return
    commitLesson(() => found)
    setLayout(found.recommendedLayout)
    setSelectedNodeId(found.diagram.nodes[0]?.id ?? null)
    setInlineAnchor(null)
    setRevealedIds(new Set())
    resetCanvasView()
    notify(`已切换示范课：《${found.meta.title}》`)
  }

  const handleApplyGeneratedLesson = (next: LessonPrepPackage) => {
    commitLesson(() => next)
    setLayout(next.recommendedLayout)
    setSelectedNodeId(next.diagram.nodes[0]?.id ?? null)
    setInlineAnchor(null)
    setRevealedIds(new Set())
    resetCanvasView()
  }

  const handleUpdateDiagram = useCallback(
    (nextDiagram: LessonDiagram) => {
      commitLesson((prev) => ({ ...prev, diagram: nextDiagram }))
    },
    [commitLesson],
  )

  const handleToggleReveal = useCallback((nodeId: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(nodeId)) next.delete(nodeId)
      else next.add(nodeId)
      return next
    })
  }, [])

  // 全屏课堂演练快捷键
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

  const handlePushMisconceptionToBoard = (item: MisconceptionItem) => {
    const newNote = {
      id: `sn_m_${Date.now()}`,
      kind: 'warning' as const,
      title: `误区 · ${item.tag}`,
      content: `错法：${item.mistake}\n纠偏：${item.correction}`,
    }
    commitLesson((prev) => ({
      ...prev,
      diagram: {
        ...prev.diagram,
        boardSideNotes: [newNote, ...prev.diagram.boardSideNotes].slice(0, 4),
      },
    }))
    setLayout('board_layout')
    notify(`已推入副板书警示卡「${item.tag}」，上方矢量板书已切换至「课堂主板书」`)
  }

  const handlePushHookToBoard = (hook: OpeningHook) => {
    const newNote = {
      id: `sn_h_${Date.now()}`,
      kind: 'example' as const,
      title: hook.title,
      content: hook.questionChain[0]
        ? `${hook.script.slice(0, 48)}…\n追问：${hook.questionChain[0]}`
        : hook.script.slice(0, 80),
    }
    commitLesson((prev) => ({
      ...prev,
      diagram: {
        ...prev.diagram,
        boardSideNotes: [newNote, ...prev.diagram.boardSideNotes].slice(0, 4),
      },
    }))
    setLayout('board_layout')
    notify(`已推入副板书思考例题「${hook.title}」`)
  }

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
      notify(`导出成功：${filename}（${slideCount} 页全原生矢量，直接拖进 PPT 可修改）`)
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
    notify('已导出纯净分组矢量图 .svg')
  }

  const handleExportPng = async () => {
    setExportMenuOpen(false)
    try {
      const svg = buildCleanSvg(scene)
      const blob = await svgToPngBlob(svg, 2)
      const cleanTitle = lesson.meta.title.replace(/[\\/:*?"<>|]/g, '_').slice(0, 36)
      triggerBrowserDownload(blob, `${cleanTitle}_2x高清.png`)
      notify('已导出 2x 高清大图 .png（2666×1500）')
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
    notify('已保存工程文件 .json')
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
      {/* 全局顶栏：两步极简引导 + 撤销重做 + 一键导出 */}
      <header className="sticky top-0 z-30 border-b border-[#DFD9CE] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-2 px-4">
          {/* 左：品牌 + 示例切换 */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1C1917] text-white">
                <LayoutGrid className="h-4 w-4 text-[#F3EFE7]" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight text-[#1C1917]">
                  析课图谱 <span className="font-mono text-xs font-normal text-[#C44D34]">ChalkGrid</span>
                </div>
                <div className="hidden text-[10px] text-[#78716C] xl:block">
                  点图直接改字 · 原生可编辑 PPTX 工坊
                </div>
              </div>
            </div>

            <div className="hidden h-5 w-px bg-[#E3DDD3] md:block" />

            <select
              aria-label="切换高中/大学示范课"
              value={PRESET_LESSONS.some((p) => p.id === lesson.id) ? lesson.id : '__custom'}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="hidden h-8 max-w-[230px] rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 text-xs font-medium text-[#1C1917] focus:border-[#C44D34] focus:outline-none md:block"
            >
              {!PRESET_LESSONS.some((p) => p.id === lesson.id) && (
                <option value="__custom">当前自定义：{lesson.meta.title}</option>
              )}
              {PRESET_LESSONS.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.meta.stage === 'high_school' ? '高中' : '大学'}] {p.meta.title}
                </option>
              ))}
            </select>
          </div>

          {/* 中：两步直白主流程 */}
          <nav className="flex shrink-0 items-center rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveView('prep')
                setInlineAnchor(null)
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                activeView === 'prep'
                  ? 'bg-white font-semibold text-[#1C1917] shadow-2xs'
                  : 'text-[#78716C] hover:text-[#1C1917]'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5 text-[#C44D34]" />
              ① 导入 / AI 拆课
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
              ② 点图改字与导出
            </button>
          </nav>

          {/* 右：撤销/重做 + AI 设置 + 导出主按钮 */}
          <div className="flex shrink-0 items-center gap-1.5">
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

            {/* 撤销 / 重做 */}
            <div className="hidden items-center rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] p-0.5 sm:flex">
              <button
                type="button"
                title="撤销 (Ctrl+Z)"
                disabled={past.length === 0}
                onClick={handleUndo}
                className="rounded p-1.5 text-[#44403C] hover:bg-white hover:text-[#1C1917] disabled:opacity-30"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="重做 (Ctrl+Y)"
                disabled={future.length === 0}
                onClick={handleRedo}
                className="rounded p-1.5 text-[#44403C] hover:bg-white hover:text-[#1C1917] disabled:opacity-30"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-medium text-[#44403C] transition hover:border-[#1C1917] hover:text-[#1C1917]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#C44D34]" />
              <span className="hidden lg:inline">
                {aiConfig.apiKey ? aiConfig.model : '模型设置'}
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
                <span>{exporting ? '生成中...' : '导出 PPTX'}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>

              {exportMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setExportMenuOpen(false)} />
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
                          双页互动板书 .pptx{' '}
                          <span className="text-[10px] font-semibold text-[#C44D34]">推荐</span>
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
                          仅导出当前画布 1 页，直接复制到现有课件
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
                        <div className="text-xs font-semibold text-[#1C1917]">
                          完整备课决策包 .pptx (5页)
                        </div>
                        <div className="text-[11px] text-[#78716C]">
                          封面 + 双页板书 + 误区辨析 + 破题检测（答案入备注）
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
                          高对比黑白线框：挖空板书 + 随堂题，打印零失真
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
                      纯净分组矢量图 .svg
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
                        <FileJson className="h-3 w-3" /> 保存工程
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false)
                          jsonUploadRef.current?.click()
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#E3DDD3] py-1 text-[11px] text-[#44403C] hover:bg-[#FAF8F4]"
                      >
                        <Upload className="h-3 w-3" /> 打开工程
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
          {/* 左侧主舞台区 */}
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* 清爽单行小白友好控制条：常用样式 + 9 样式面板 + 配色 + 字号 + 挖空 + 侧栏开关 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DDD3] bg-[#FAF8F4] px-4 py-2">
              {/* 左组：常用样式快捷切换 + 「全部 9 种样式」可视化网格选择器 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setStylePickerOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C44D34] bg-[#FBECE8] px-2.5 py-1 text-xs font-bold text-[#A63A24] transition hover:bg-[#f7dfd9]"
                  >
                    <currentLayoutMeta.icon className="h-3.5 w-3.5" />
                    <span>{currentLayoutMeta.label}</span>
                    <span className="rounded bg-[#C44D34]/15 px-1 font-mono text-[10px]">9 样式</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>

                  {stylePickerOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setStylePickerOpen(false)}
                      />
                      <div className="absolute left-0 z-50 mt-2 w-[620px] max-w-[92vw] rounded-xl border border-[#DFD9CE] bg-white p-4 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-[#1C1917]">
                              选择逻辑图 / 思维导图结构样式（数据 100% 无损通用）
                            </div>
                            <div className="text-[11px] text-[#78716C]">
                              随时点选切换，文字和公式绝不丢失
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setStylePickerOpen(false)}
                            className="rounded p-1 text-[#78716C] hover:bg-[#FAF8F4]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="space-y-3">
                          {LAYOUT_CATEGORIES.map((cat) => (
                            <div key={cat}>
                              <div className="mb-1.5 text-[11px] font-semibold text-[#78716C]">
                                {cat}
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                {LAYOUT_META.filter((m) => m.category === cat).map((m) => {
                                  const Icon = m.icon
                                  const active = layout === m.id
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        setLayout(m.id)
                                        setInlineAnchor(null)
                                        setStylePickerOpen(false)
                                        notify(`已切换样式：${m.label}`)
                                      }}
                                      className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition ${
                                        active
                                          ? 'border-[#C44D34] bg-[#FBECE8]/65 ring-1 ring-[#C44D34]'
                                          : 'border-[#E3DDD3] bg-[#FAF8F4] hover:border-[#B9B0A2] hover:bg-white'
                                      }`}
                                    >
                                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#1C1917]">
                                        <Icon
                                          className={`h-3.5 w-3.5 ${
                                            active ? 'text-[#C44D34]' : 'text-[#57534E]'
                                          }`}
                                        />
                                        <span>{m.label}</span>
                                      </div>
                                      <p className="mt-1 text-[10px] leading-snug text-[#78716C]">
                                        {m.desc}
                                      </p>
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* 快捷直点 4 个高频常用样式 */}
                <div className="hidden items-center gap-1 xl:flex">
                  {LAYOUT_META.filter((m) => m.quick && m.id !== layout)
                    .slice(0, 4)
                    .map((item) => {
                      const Icon = item.icon
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={item.desc}
                          onClick={() => {
                            setLayout(item.id)
                            setInlineAnchor(null)
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-[#E3DDD3] bg-white px-2 py-1 text-[11px] font-medium text-[#57534E] transition hover:border-[#1C1917] hover:text-[#1C1917]"
                        >
                          <Icon className="h-3 w-3" />
                          {item.shortLabel}
                        </button>
                      )
                    })}
                </div>

                {layout === 'hierarchy_tree' && (
                  <button
                    type="button"
                    onClick={() =>
                      setTreeDirection((d) => (d === 'top_down' ? 'left_right' : 'top_down'))
                    }
                    className="rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] font-medium text-[#C44D34] hover:border-[#C44D34]"
                  >
                    {treeDirection === 'top_down' ? '自上而下 ↕' : '从左到右 ↔'}
                  </button>
                )}
              </div>

              {/* 右组：配色主题 + 图内字号 A-/A+ + 挖空预览 + 全屏 + 侧栏收起开关 */}
              <div className="flex flex-wrap items-center gap-2">
                {/* 5 套学术配色圆点 */}
                <div className="flex items-center gap-1 rounded-lg border border-[#E3DDD3] bg-white px-2 py-1">
                  <span className="mr-0.5 hidden text-[10px] text-[#78716C] sm:inline">配色</span>
                  {THEME_LIST.map((t) => {
                    const active = themeId === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        title={`${t.name}：${t.tagline}`}
                        onClick={() => setThemeId(t.id)}
                        className={`flex items-center rounded p-0.5 transition ${
                          active ? 'ring-2 ring-[#C44D34] ring-offset-1' : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{
                            background: `linear-gradient(135deg, ${t.swatches[0]} 50%, ${t.swatches[2]} 50%)`,
                          }}
                        />
                      </button>
                    )
                  })}
                </div>

                {/* 图内文字大小 A- / A+ */}
                <div
                  title="调节图内文字大小（导出的 PPT 字号同步变化）"
                  className="flex items-center rounded-lg border border-[#E3DDD3] bg-white text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => setFontScale((s) => Math.max(0.84, Number((s - 0.04).toFixed(2))))}
                    className="px-2 py-1 font-semibold text-[#57534E] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    title="点此恢复默认字号"
                    onClick={() => setFontScale(1.0)}
                    className="border-x border-[#EFEAE0] px-1.5 py-1 font-mono text-[10px] text-[#78716C] hover:text-[#1C1917]"
                  >
                    {Math.round(fontScale * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale((s) => Math.min(1.16, Number((s + 0.04).toFixed(2))))}
                    className="px-2 py-1 font-semibold text-[#57534E] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
                  >
                    A+
                  </button>
                </div>

                {/* 课堂挖空演练 */}
                <button
                  type="button"
                  onClick={() => {
                    setMaskMode((m) => !m)
                    setInlineAnchor(null)
                    setRevealedIds(new Set())
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    maskMode
                      ? 'border-[#C44D34] bg-[#FBECE8] text-[#A63A24]'
                      : 'border-[#DFD9CE] bg-white text-[#44403C] hover:border-[#1C1917]'
                  }`}
                >
                  {maskMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {maskMode ? `挖空中 (${maskedNodeIds.length - revealedIds.size})` : '挖空提问'}
                </button>

                {maskMode && revealedIds.size > 0 && (
                  <button
                    type="button"
                    title="重新遮盖全部"
                    onClick={() => setRevealedIds(new Set())}
                    className="rounded-lg border border-[#DFD9CE] bg-white p-1.5 text-[#57534E] hover:text-[#1C1917]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  title="全屏上课演示（Space 逐个揭晓）"
                  onClick={() => {
                    setInlineAnchor(null)
                    setIsFullscreen(true)
                  }}
                  className="rounded-lg border border-[#DFD9CE] bg-white p-1.5 text-[#44403C] hover:border-[#1C1917]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  title={sidebarOpen ? '收起右侧栏，让画布更大' : '展开右侧详细编辑栏'}
                  onClick={() => setSidebarOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition ${
                    sidebarOpen
                      ? 'border-[#DFD9CE] bg-white text-[#44403C] hover:border-[#1C1917]'
                      : 'border-[#1C1917] bg-[#1C1917] text-white'
                  }`}
                >
                  {sidebarOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">{sidebarOpen ? '收起侧栏' : '详细编辑'}</span>
                </button>
              </div>
            </div>

            {/* 温柔可关闭的小白上手指引条 */}
            {showTip && (
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/70 bg-amber-50/75 px-4 py-1.5 text-[11px] text-amber-900">
                <span>
                  💡 <strong>小白上手</strong>：直接<strong>点击图上任意文字或卡片</strong>
                  即可原地修改 · <strong>鼠标滚轮</strong>直接放大/缩小画布 · 放大后按住空白处可拖动 · 改完点右上角
                  <strong>「导出 PPTX」</strong>即可在 PowerPoint / WPS 里自由编辑
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowTip(false)
                    try {
                      localStorage.setItem(ONBOARDING_DISMISSED_KEY, '1')
                    } catch {
                      // ignore
                    }
                  }}
                  className="shrink-0 rounded p-0.5 text-amber-800/70 hover:bg-amber-200/50 hover:text-amber-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* 中央可滚轮缩放 + 拖拽平移 + 点击即改的 16:9 画布舞台 */}
            <div
              ref={stageRef}
              onMouseDown={(e) => {
                if (e.button !== 0 || canvasZoom <= 1.0) return
                const tag = (e.target as HTMLElement | null)?.tagName
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return
                setIsDraggingPan(true)
                dragStartRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y }
              }}
              onMouseMove={(e) => {
                if (!isDraggingPan || !dragStartRef.current) return
                const dx = e.clientX - dragStartRef.current.mx
                const dy = e.clientY - dragStartRef.current.my
                setPan({ x: dragStartRef.current.px + dx, y: dragStartRef.current.py + dy })
              }}
              onMouseUp={() => {
                setIsDraggingPan(false)
                dragStartRef.current = null
              }}
              onMouseLeave={() => {
                setIsDraggingPan(false)
                dragStartRef.current = null
              }}
              onClick={() => setInlineAnchor(null)}
              className={`swiss-grid-bg relative flex flex-1 flex-col items-center justify-center overflow-hidden p-4 sm:p-6 ${
                canvasZoom > 1.0 ? (isDraggingPan ? 'cursor-grabbing' : 'cursor-grab') : ''
              }`}
            >
              {/* 可缩放平移的 16:9 幻灯片卡片主体 */}
              <div
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${canvasZoom})`,
                  transformOrigin: 'center center',
                }}
                className={`relative w-full transition-transform duration-75 ${
                  sidebarOpen ? 'max-w-[1060px]' : 'max-w-[1260px]'
                }`}
              >
                <div className="overflow-hidden rounded-xl border border-[#D8D1C5] bg-white shadow-lg">
                  <VectorCanvas
                    scene={scene}
                    selectedNodeId={selectedNodeId}
                    activeFieldKey={activeFieldKey}
                    onSelectNode={(id) => setSelectedNodeId(id)}
                    onEditField={(anchor, nodeId) => {
                      if (nodeId) setSelectedNodeId(nodeId)
                      setInlineAnchor(anchor)
                    }}
                    onBackgroundClick={() => setInlineAnchor(null)}
                    onToggleRevealMask={handleToggleReveal}
                  />
                </div>

                {/* 原地悬浮点击即改气泡编辑器 */}
                {inlineAnchor && !maskMode && (
                  <InlineFieldPopover
                    anchor={inlineAnchor}
                    diagram={lesson.diagram}
                    onUpdateDiagram={handleUpdateDiagram}
                    onClose={() => setInlineAnchor(null)}
                    onSwitchToField={(nextKey) =>
                      setInlineAnchor((prev) => (prev ? { ...prev, fieldKey: nextKey } : null))
                    }
                  />
                )}
              </div>

              {/* 左下角：实时排版健康徽章 */}
              <div className="pointer-events-none absolute bottom-3 left-4 hidden items-center gap-2 rounded-full border border-[#DFD9CE] bg-white/90 px-3 py-1 text-[11px] text-[#57534E] shadow-xs backdrop-blur-xs sm:flex">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#1D5B4C]" />
                <span>
                  {scene.metrics.outOfBoundsCount === 0
                    ? '排版正常 · 0 越界'
                    : `检测到 ${scene.metrics.outOfBoundsCount} 处挤压，建议调小字号`}
                </span>
                <span className="text-[#A8A29E]">|</span>
                <span className="font-mono text-[10px] text-[#78716C]">
                  {scene.metrics.primitiveCount} 原生矢量
                </span>
              </div>

              {/* 右下角：小白专属悬浮画布缩放控制条（像 Figma / Canva 一样顺手） */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-4 bottom-3 z-20 flex items-center gap-1 rounded-full border border-[#DFD9CE] bg-white/95 px-2 py-1 text-xs shadow-md backdrop-blur-xs"
              >
                <button
                  type="button"
                  title="缩小画布（或向下滚动滚轮）"
                  onClick={() => adjustZoom(-0.12)}
                  className="rounded-full p-1 text-[#44403C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="点此重置为 100%"
                  onClick={resetCanvasView}
                  className="min-w-[44px] rounded px-1 py-0.5 text-center font-mono text-[11px] font-semibold text-[#1C1917] hover:bg-[#FAF8F4]"
                >
                  {Math.round(canvasZoom * 100)}%
                </button>
                <button
                  type="button"
                  title="放大画布（或向上滚动滚轮）"
                  onClick={() => adjustZoom(0.12)}
                  className="rounded-full p-1 text-[#44403C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <div className="mx-0.5 h-3.5 w-px bg-[#E3DDD3]" />
                <button
                  type="button"
                  title="一键适配屏幕居中"
                  onClick={resetCanvasView}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium text-[#57534E] hover:bg-[#FAF8F4] hover:text-[#C44D34]"
                >
                  <Scan className="h-3 w-3" /> 适合屏幕
                </button>
              </div>
            </div>
          </div>

          {/* 右侧：可折叠的自适应精简侧栏 */}
          {sidebarOpen && (
            <div className="w-full shrink-0 lg:w-[328px] xl:w-[356px]">
              <NodeInspector
                diagram={lesson.diagram}
                layout={layout}
                selectedNodeId={selectedNodeId}
                onSelectNode={(id) => {
                  setSelectedNodeId(id)
                  setInlineAnchor(null)
                }}
                onFocusField={(key) => {
                  setSidebarFocusKey(key)
                  if (key) setInlineAnchor(null)
                }}
                onUpdateDiagram={handleUpdateDiagram}
              />
            </div>
          )}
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
        <div className="fixed bottom-14 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-[#332E2A] bg-[#1C1917] px-4 py-2 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
