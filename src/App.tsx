import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileJson,
  FolderOpen,
  GitBranch,
  GitFork,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutGrid,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Network,
  Palette,
  PanelRightClose,
  PanelRightOpen,
  Play,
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
import { VectorCanvas, type LiveDragDelta } from './components/VectorCanvas'
import {
  DEFAULT_STARTER_LESSON,
  fetchExternalTemplateIndex,
  loadExternalTemplate,
  type ExternalTemplateEntry,
} from './data/presets'
import { buildVectorScene } from './engine/layoutEngine'
import type { PptxExportMode } from './engine/pptxExporter'
import { buildCleanSvg, svgToPngBlob } from './engine/svgExporter'
import { ACADEMIC_THEMES, THEME_CATEGORIES, THEME_LIST } from './engine/themes'
import { loadAIConfig, saveAIConfig } from './services/aiService'
import type {
  AIConfig,
  DiagramLayoutType,
  LessonDiagram,
  LessonPrepPackage,
  MaskRevealOrder,
  MisconceptionItem,
  OpeningHook,
  ThemeId,
} from './types/lesson'

const LESSON_STORAGE_KEY = 'chalkgrid_active_lesson_v1'
const VIEW_PREFS_STORAGE_KEY = 'chalkgrid_view_prefs_v1'
const ONBOARDING_DISMISSED_KEY = 'chalkgrid_tip_dismissed_v2'

interface NodeOffsetSnapshot {
  offsetX?: number
  offsetY?: number
  anchorOffsetX?: number
  anchorOffsetY?: number
}

function snapToMicroGrid(v: number, step = 0.05): number | undefined {
  const snapped = Number((Math.round(v / step) * step).toFixed(2))
  return Math.abs(snapped) < 0.001 ? undefined : snapped
}

function sanitizeExportTitle(raw?: string, fallback?: string): string {
  const clean = (raw?.trim() || fallback?.trim() || '未命名教学板书')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .slice(0, 36)
    .trim()
  return clean || '未命名教学板书'
}

function getLayoutCacheKey(l: DiagramLayoutType, dir: 'top_down' | 'left_right'): string {
  return l === 'hierarchy_tree' ? `${l}:${dir}` : l
}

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
    desc: '多维归因斜骨汇聚鱼头，卡片可自由拖动微调',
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

const VALID_LAYOUT_IDS = new Set<DiagramLayoutType>(LAYOUT_META.map((m) => m.id))
const VALID_THEME_IDS = new Set<ThemeId>(THEME_LIST.map((t) => t.id))

function loadSavedViewPrefs(): {
  layout?: DiagramLayoutType
  themeId?: ThemeId
  treeDirection?: 'top_down' | 'left_right'
} {
  try {
    const raw = localStorage.getItem(VIEW_PREFS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const out: {
      layout?: DiagramLayoutType
      themeId?: ThemeId
      treeDirection?: 'top_down' | 'left_right'
    } = {}
    if (typeof parsed.layout === 'string' && VALID_LAYOUT_IDS.has(parsed.layout as DiagramLayoutType)) {
      out.layout = parsed.layout as DiagramLayoutType
    }
    if (typeof parsed.themeId === 'string' && VALID_THEME_IDS.has(parsed.themeId as ThemeId)) {
      out.themeId = parsed.themeId as ThemeId
    }
    if (parsed.treeDirection === 'top_down' || parsed.treeDirection === 'left_right') {
      out.treeDirection = parsed.treeDirection
    }
    return out
  } catch {
    return {}
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function App() {
  const [lesson, setLesson] = useState<LessonPrepPackage>(() => {
    try {
      const saved = localStorage.getItem(LESSON_STORAGE_KEY)
      if (saved) return JSON.parse(saved) as LessonPrepPackage
    } catch {
      // ignore
    }
    return DEFAULT_STARTER_LESSON
  })
  const lessonRef = useRef(lesson)
  useEffect(() => {
    lessonRef.current = lesson
  }, [lesson])

  const savedViewPrefs = useMemo(() => loadSavedViewPrefs(), [])
  const isFileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:'

  // 外置模板文件夹目录（从 public/templates/index.json 懒加载）
  const [externalTemplates, setExternalTemplates] = useState<ExternalTemplateEntry[]>([])
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false)
  const [loadingTemplateId, setLoadingTemplateId] = useState<string | null>(null)

  // 撤销/重做历史栈（连续打字 550ms 自动合并，避免卡顿）
  const [past, setPast] = useState<LessonPrepPackage[]>([])
  const [future, setFuture] = useState<LessonPrepPackage[]>([])
  const lastHistoryPushRef = useRef<number>(0)

  // 按图型（含树图方向）隔离缓存各节点的手动位置与触点偏移，切换图型不错位、切回可无损恢复
  const layoutOffsetsCacheRef = useRef<Map<string, Record<string, NodeOffsetSnapshot>>>(new Map())

  const [activeView, setActiveView] = useState<'canvas' | 'prep'>('canvas')
  const [layout, setLayout] = useState<DiagramLayoutType>(
    () => savedViewPrefs.layout ?? lesson.recommendedLayout,
  )
  const [themeId, setThemeId] = useState<ThemeId>(() => savedViewPrefs.themeId ?? 'swiss_editorial')
  const [fontScale, setFontScale] = useState<number>(1.0)
  const [treeDirection, setTreeDirection] = useState<'top_down' | 'left_right'>(
    () => savedViewPrefs.treeDirection ?? 'top_down',
  )

  // 画布整体视图缩放（滚轮直接缩放 45% ~ 200%）+ 拖拽平移（支持中键或按住 Space 拖动）
  const [canvasZoom, setCanvasZoom] = useState<number>(1.0)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [isDraggingPan, setIsDraggingPan] = useState(false)
  const [spacePressed, setSpacePressed] = useState(false)
  const dragStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null)
  const panRafRef = useRef<number | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)

  // 实时 60fps 拖拽预览偏移（拖动卡片或连接触点时连线即时联动跟随，松手一次性入撤销栈）
  const [liveDrag, setLiveDrag] = useState<LiveDragDelta | null>(null)

  // 界面简洁开关与菜单
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true)
  const [stylePickerOpen, setStylePickerOpen] = useState<boolean>(false)
  const [themePickerOpen, setThemePickerOpen] = useState<boolean>(false)
  const [showTip, setShowTip] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDING_DISMISSED_KEY) !== '1'
    } catch {
      return true
    }
  })

  // 课堂逐层挖空演练与全屏状态
  const [maskMode, setMaskMode] = useState<boolean>(false)
  const [maskAllLayers, setMaskAllLayers] = useState<boolean>(true)
  const [maskRevealOrder, setMaskRevealOrder] = useState<MaskRevealOrder>('branch_first')
  const [revealedOrder, setRevealedOrder] = useState<string[]>([])
  const revealedIds = useMemo(() => new Set(revealedOrder), [revealedOrder])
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
    void fetchExternalTemplateIndex().then(setExternalTemplates)
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])

  // 400ms 防抖异步持久化，杜绝打字时主线程同步序列化卡顿
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(LESSON_STORAGE_KEY, JSON.stringify(lesson))
      } catch {
        // ignore
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [lesson])

  // 同步持久化图型、主题与树图方向，刷新页面不丢失教师所选风格
  useEffect(() => {
    try {
      localStorage.setItem(
        VIEW_PREFS_STORAGE_KEY,
        JSON.stringify({ layout, themeId, treeDirection }),
      )
    } catch {
      // ignore
    }
  }, [layout, themeId, treeDirection])

  // 组件卸载时清理可能残留的平移 rAF
  useEffect(() => {
    return () => {
      if (panRafRef.current !== null) cancelAnimationFrame(panRafRef.current)
    }
  }, [])

  /** 带 550ms 连续输入合并的历史栈更新器（无嵌套 setState，100% 兼容 React StrictMode） */
  const commitLesson = useCallback(
    (updater: (prev: LessonPrepPackage) => LessonPrepPackage, coalesce = false) => {
      const prev = lessonRef.current
      const next = updater(prev)
      if (next === prev) return
      const now = Date.now()
      const shouldMerge = coalesce && now - lastHistoryPushRef.current < 550
      if (!shouldMerge) {
        lastHistoryPushRef.current = now
        setPast((p) => [...p.slice(-29), prev])
        setFuture([])
      }
      lessonRef.current = next
      setLesson(next)
    },
    [],
  )

  const handleUndo = useCallback(() => {
    if (past.length === 0) return
    const previous = past[past.length - 1]
    const current = lessonRef.current
    setPast((p) => p.slice(0, -1))
    setFuture((f) => [current, ...f.slice(0, 29)])
    lessonRef.current = previous
    setLesson(previous)
    setInlineAnchor(null)
    setLiveDrag(null)
    notify('已撤销上一步修改')
  }, [past, notify])

  const handleRedo = useCallback(() => {
    if (future.length === 0) return
    const next = future[0]
    const current = lessonRef.current
    setFuture((f) => f.slice(1))
    setPast((p) => [...p.slice(-29), current])
    lessonRef.current = next
    setLesson(next)
    setInlineAnchor(null)
    setLiveDrag(null)
    notify('已恢复重做')
  }, [future, notify])

  // 画布区域鼠标滚轮直接平滑缩放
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

  const resetCanvasView = useCallback(() => {
    setCanvasZoom(1.0)
    setPan({ x: 0, y: 0 })
  }, [])

  const adjustZoom = (delta: number) => {
    setCanvasZoom((prev) => {
      const next = Math.max(0.45, Math.min(2.0, Number((prev + delta).toFixed(2))))
      if (next <= 1.0) setPan({ x: 0, y: 0 })
      return next
    })
  }

  // 合并实时拖拽预览偏移，驱动卡片与连接触点/连接线 60fps 同步跟随
  const effectiveDiagram = useMemo(() => {
    if (!liveDrag) return lesson.diagram
    return {
      ...lesson.diagram,
      nodes: lesson.diagram.nodes.map((n) => {
        if (n.id !== liveDrag.nodeId) return n
        if (liveDrag.kind === 'handle') {
          return {
            ...n,
            anchorOffsetX: Number(((n.anchorOffsetX ?? 0) + liveDrag.dxIn).toFixed(3)),
            anchorOffsetY: Number(((n.anchorOffsetY ?? 0) + liveDrag.dyIn).toFixed(3)),
          }
        }
        return {
          ...n,
          offsetX: Number(((n.offsetX ?? 0) + liveDrag.dxIn).toFixed(3)),
          offsetY: Number(((n.offsetY ?? 0) + liveDrag.dyIn).toFixed(3)),
        }
      }),
    }
  }, [lesson.diagram, liveDrag])

  // 实时编译 16:9 矢量场景（开启 keepContentUnderMasks，确保网页点击平滑淡出消失且 0 重排）
  const scene = useMemo(
    () =>
      buildVectorScene(effectiveDiagram, lesson.meta, {
        layout,
        themeId,
        maskMode,
        keepContentUnderMasks: true,
        maskAllLayers,
        maskRevealOrder,
        fontScale,
        treeDirection,
      }),
    [
      effectiveDiagram,
      lesson.meta,
      layout,
      themeId,
      maskMode,
      maskAllLayers,
      maskRevealOrder,
      fontScale,
      treeDirection,
    ],
  )

  const allMaskKeys = useMemo(
    () => scene.primitives.filter((p) => p.kind === 'mask').map((p) => p.maskKey),
    [scene.primitives],
  )

  const activeMaskKeys = useMemo(
    () => allMaskKeys.filter((k) => !revealedIds.has(k)),
    [allMaskKeys, revealedIds],
  )

  const nextMaskKey = activeMaskKeys[0] ?? null
  const revealedCount = allMaskKeys.length - activeMaskKeys.length

  const hasCustomNodeOffsets = useMemo(
    () =>
      lesson.diagram.nodes.some(
        (n) =>
          (n.offsetX && Math.abs(n.offsetX) > 0.01) ||
          (n.offsetY && Math.abs(n.offsetY) > 0.01) ||
          (n.anchorOffsetX && Math.abs(n.anchorOffsetX) > 0.01) ||
          (n.anchorOffsetY && Math.abs(n.anchorOffsetY) > 0.01),
      ),
    [lesson.diagram.nodes],
  )

  const currentThemeMeta = ACADEMIC_THEMES[themeId] ?? THEME_LIST[0]
  const currentLayoutMeta = LAYOUT_META.find((m) => m.id === layout) ?? LAYOUT_META[0]

  const applyLessonPackage = useCallback(
    (next: LessonPrepPackage, message?: string) => {
      layoutOffsetsCacheRef.current.clear()
      commitLesson(() => next)
      setLayout(next.recommendedLayout)
      setSelectedNodeId(next.diagram.nodes[0]?.id ?? null)
      setInlineAnchor(null)
      setLiveDrag(null)
      setRevealedOrder([])
      resetCanvasView()
      if (message) notify(message)
    },
    [commitLesson, notify, resetCanvasView],
  )

  /** 切换图型或层级树方向：按图型隔离缓存/恢复手动偏移，避免跨图型残余偏移导致错位 */
  const switchLayoutView = useCallback(
    (nextLayout: DiagramLayoutType, nextDir: 'top_down' | 'left_right' = treeDirection, message?: string) => {
      const curKey = getLayoutCacheKey(layout, treeDirection)
      const nextKey = getLayoutCacheKey(nextLayout, nextDir)
      if (curKey !== nextKey) {
        const curNodes = lessonRef.current.diagram.nodes
        const snapshot: Record<string, NodeOffsetSnapshot> = {}
        let hasAnyCur = false
        for (const n of curNodes) {
          if (
            n.offsetX !== undefined ||
            n.offsetY !== undefined ||
            n.anchorOffsetX !== undefined ||
            n.anchorOffsetY !== undefined
          ) {
            snapshot[n.id] = {
              offsetX: n.offsetX,
              offsetY: n.offsetY,
              anchorOffsetX: n.anchorOffsetX,
              anchorOffsetY: n.anchorOffsetY,
            }
            hasAnyCur = true
          }
        }
        if (hasAnyCur) layoutOffsetsCacheRef.current.set(curKey, snapshot)
        else layoutOffsetsCacheRef.current.delete(curKey)

        const targetCached = layoutOffsetsCacheRef.current.get(nextKey)
        const needsOffsetUpdate = curNodes.some((n) => {
          const restored = targetCached?.[n.id]
          return (
            n.offsetX !== restored?.offsetX ||
            n.offsetY !== restored?.offsetY ||
            n.anchorOffsetX !== restored?.anchorOffsetX ||
            n.anchorOffsetY !== restored?.anchorOffsetY
          )
        })
        if (needsOffsetUpdate) {
          commitLesson((prev) => ({
            ...prev,
            diagram: {
              ...prev.diagram,
              nodes: prev.diagram.nodes.map((n) => {
                const restored = targetCached?.[n.id]
                return {
                  ...n,
                  offsetX: restored?.offsetX,
                  offsetY: restored?.offsetY,
                  anchorOffsetX: restored?.anchorOffsetX,
                  anchorOffsetY: restored?.anchorOffsetY,
                }
              }),
            },
          }))
        }
      }
      setLayout(nextLayout)
      setTreeDirection(nextDir)
      setInlineAnchor(null)
      setLiveDrag(null)
      if (message) notify(message)
    },
    [layout, treeDirection, commitLesson, notify],
  )

  const handleLoadExternalTemplate = async (entry: ExternalTemplateEntry) => {
    setLoadingTemplateId(entry.id)
    try {
      const pkg = await loadExternalTemplate(entry)
      setTemplateMenuOpen(false)
      applyLessonPackage(pkg, `已加载外置模板：《${pkg.meta.title}》`)
    } catch (err) {
      notify(err instanceof Error ? err.message : '加载外置模板失败')
    } finally {
      setLoadingTemplateId(null)
    }
  }

  const handleUpdateDiagram = useCallback(
    (nextDiagram: LessonDiagram) => {
      commitLesson((prev) => ({ ...prev, diagram: nextDiagram }), true)
    },
    [commitLesson],
  )

  /** 拖拽画布卡片自由移动位置（松手按 0.05" 微网格对齐 + 夹紧有效位移，杜绝越界空转与多次入栈） */
  const handleMoveNode = useCallback(
    (nodeId: string, dxIn: number, dyIn: number, coalesce = false) => {
      setInlineAnchor(null)
      commitLesson((prev) => {
        const target = prev.diagram.nodes.find((n) => n.id === nodeId)
        if (!target) return prev
        const rawOffsetX = (target.offsetX ?? 0) + dxIn
        const rawOffsetY = (target.offsetY ?? 0) + dyIn
        const sceneOpts = {
          layout,
          themeId,
          maskMode,
          keepContentUnderMasks: true,
          maskAllLayers,
          maskRevealOrder,
          fontScale,
          treeDirection,
        }
        const zeroDiagram: LessonDiagram = {
          ...prev.diagram,
          nodes: prev.diagram.nodes.map((n) =>
            n.id === nodeId ? { ...n, offsetX: undefined, offsetY: undefined } : n,
          ),
        }
        const candDiagram: LessonDiagram = {
          ...prev.diagram,
          nodes: prev.diagram.nodes.map((n) =>
            n.id === nodeId ? { ...n, offsetX: rawOffsetX, offsetY: rawOffsetY } : n,
          ),
        }
        const baseHb = buildVectorScene(zeroDiagram, prev.meta, sceneOpts).hitboxes.find(
          (h) => h.nodeId === nodeId,
        )
        const candHb = buildVectorScene(candDiagram, prev.meta, sceneOpts).hitboxes.find(
          (h) => h.nodeId === nodeId,
        )
        const effX = baseHb && candHb ? candHb.x - baseHb.x : rawOffsetX
        const effY = baseHb && candHb ? candHb.y - baseHb.y : rawOffsetY
        const nextOffsetX = snapToMicroGrid(effX)
        const nextOffsetY = snapToMicroGrid(effY)
        if (nextOffsetX === target.offsetX && nextOffsetY === target.offsetY) return prev
        return {
          ...prev,
          diagram: {
            ...prev.diagram,
            nodes: prev.diagram.nodes.map((n) =>
              n.id === nodeId ? { ...n, offsetX: nextOffsetX, offsetY: nextOffsetY } : n,
            ),
          },
        }
      }, coalesce)
    },
    [commitLesson, layout, themeId, maskMode, maskAllLayers, maskRevealOrder, fontScale, treeDirection],
  )

  /** 拖拽连接线触点自由调节交点/折点（松手按 0.05" 微网格对齐 + 夹紧有效位移，杜绝越界空转） */
  const handleMoveHandle = useCallback(
    (nodeId: string, dxIn: number, dyIn: number) => {
      setInlineAnchor(null)
      commitLesson((prev) => {
        const target = prev.diagram.nodes.find((n) => n.id === nodeId)
        if (!target) return prev
        const rawAnchorX = (target.anchorOffsetX ?? 0) + dxIn
        const rawAnchorY = (target.anchorOffsetY ?? 0) + dyIn
        const sceneOpts = {
          layout,
          themeId,
          maskMode,
          keepContentUnderMasks: true,
          maskAllLayers,
          maskRevealOrder,
          fontScale,
          treeDirection,
        }
        const zeroDiagram: LessonDiagram = {
          ...prev.diagram,
          nodes: prev.diagram.nodes.map((n) =>
            n.id === nodeId ? { ...n, anchorOffsetX: undefined, anchorOffsetY: undefined } : n,
          ),
        }
        const candDiagram: LessonDiagram = {
          ...prev.diagram,
          nodes: prev.diagram.nodes.map((n) =>
            n.id === nodeId ? { ...n, anchorOffsetX: rawAnchorX, anchorOffsetY: rawAnchorY } : n,
          ),
        }
        const baseHdl = buildVectorScene(zeroDiagram, prev.meta, sceneOpts).handles.find(
          (h) => h.nodeId === nodeId,
        )
        const candHdl = buildVectorScene(candDiagram, prev.meta, sceneOpts).handles.find(
          (h) => h.nodeId === nodeId,
        )
        const effX =
          baseHdl && candHdl ? (baseHdl.axis === 'y' ? 0 : candHdl.x - baseHdl.x) : rawAnchorX
        const effY =
          baseHdl && candHdl ? (baseHdl.axis === 'x' ? 0 : candHdl.y - baseHdl.y) : rawAnchorY
        const nextAnchorX = snapToMicroGrid(effX)
        const nextAnchorY = snapToMicroGrid(effY)
        if (nextAnchorX === target.anchorOffsetX && nextAnchorY === target.anchorOffsetY) {
          return prev
        }
        return {
          ...prev,
          diagram: {
            ...prev.diagram,
            nodes: prev.diagram.nodes.map((n) =>
              n.id === nodeId
                ? { ...n, anchorOffsetX: nextAnchorX, anchorOffsetY: nextAnchorY }
                : n,
            ),
          },
        }
      })
    },
    [commitLesson, layout, themeId, maskMode, maskAllLayers, maskRevealOrder, fontScale, treeDirection],
  )

  /** 双击单个连接触点快速复位到默认整洁路径（已在默认位时不推入空撤销项） */
  const handleResetHandle = useCallback(
    (nodeId: string) => {
      const target = lessonRef.current.diagram.nodes.find((n) => n.id === nodeId)
      const hasAnchorOffset = Boolean(
        (target?.anchorOffsetX && Math.abs(target.anchorOffsetX) > 0.005) ||
          (target?.anchorOffsetY && Math.abs(target.anchorOffsetY) > 0.005),
      )
      if (!hasAnchorOffset) {
        notify('该连接触点已在默认整洁路径')
        return
      }
      commitLesson((prev) => ({
        ...prev,
        diagram: {
          ...prev.diagram,
          nodes: prev.diagram.nodes.map((n) =>
            n.id === nodeId ? { ...n, anchorOffsetX: undefined, anchorOffsetY: undefined } : n,
          ),
        },
      }))
      notify('已将该连接触点复位到默认整洁路径')
    },
    [commitLesson, notify],
  )

  const handleResetNodeOffsets = useCallback(() => {
    setLiveDrag(null)
    layoutOffsetsCacheRef.current.delete(getLayoutCacheKey(layout, treeDirection))
    commitLesson((prev) => ({
      ...prev,
      diagram: {
        ...prev.diagram,
        nodes: prev.diagram.nodes.map((n) => ({
          ...n,
          offsetX: undefined,
          offsetY: undefined,
          anchorOffsetX: undefined,
          anchorOffsetY: undefined,
        })),
      },
    }))
    notify('已一键对齐所有卡片与连接触点回到默认网格位置')
  }, [commitLesson, layout, treeDirection, notify])

  const handleToggleReveal = useCallback((maskKey: string) => {
    setRevealedOrder((prev) =>
      prev.includes(maskKey) ? prev.filter((k) => k !== maskKey) : [...prev, maskKey],
    )
  }, [])

  /** 点击一下消失一个：按当前顺序依次淡出下一层遮挡 */
  const handleRevealNextMask = useCallback(() => {
    if (activeMaskKeys.length === 0) {
      if (allMaskKeys.length > 0) {
        notify('当前所有遮挡层已全部揭晓（按 R 或点「全部重遮」可重新覆盖）')
      }
      return
    }
    const targetKey = activeMaskKeys[0]
    setRevealedOrder((prev) => (prev.includes(targetKey) ? prev : [...prev, targetKey]))
  }, [activeMaskKeys, allMaskKeys.length, notify])

  /** 撤回上一层：把刚刚消失的那一个遮挡层重新盖回去 */
  const handleUndoLastReveal = useCallback(() => {
    setRevealedOrder((prev) => {
      const validSet = new Set(allMaskKeys)
      for (let i = prev.length - 1; i >= 0; i -= 1) {
        if (validSet.has(prev[i])) {
          return [...prev.slice(0, i), ...prev.slice(i + 1)]
        }
      }
      return prev
    })
  }, [allMaskKeys])

  const handleRevealAllMasks = useCallback(() => {
    setRevealedOrder(allMaskKeys)
  }, [allMaskKeys])

  const handleResetMasks = useCallback(() => {
    setRevealedOrder([])
  }, [])

  const handleToggleMaskMode = useCallback(() => {
    setInlineAnchor(null)
    setRevealedOrder([])
    setMaskMode((prev) => {
      const next = !prev
      if (next) {
        const hasExplicit = lessonRef.current.diagram.nodes.some(
          (n) => n.masked || (n.maskedFields && n.maskedFields.length > 0),
        )
        if (!hasExplicit) setMaskAllLayers(true)
        notify('已进入逐层消失模式：直接点击画布任意处或按 Space，点一下消失一个')
      }
      return next
    })
  }, [notify])

  // 全局快捷键：Ctrl+S 立即存本地、Ctrl+0 复位缩放、Ctrl+Z/Y 撤销重做、Esc、Space 平移、方向键 0.05" 微调
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false)
        setStylePickerOpen(false)
        setThemePickerOpen(false)
        setTemplateMenuOpen(false)
        setInlineAnchor(null)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        try {
          localStorage.setItem(LESSON_STORAGE_KEY, JSON.stringify(lessonRef.current))
        } catch {
          // ignore
        }
        notify('已立即保存到本地缓存（右上角导出菜单可保存 .json 模板）')
        return
      }

      const tag = (e.target as HTMLElement | null)?.tagName
      const isEditingInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      if (isEditingInput) return

      if ((e.ctrlKey || e.metaKey) && e.key === '0' && !isFullscreen && activeView === 'canvas') {
        e.preventDefault()
        resetCanvasView()
        notify('已重置画布视图为 100%')
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        handleRedo()
        return
      }
      if (
        e.code === 'Space' &&
        !isFullscreen &&
        activeView === 'canvas' &&
        maskMode &&
        canvasZoom <= 1.0
      ) {
        e.preventDefault()
        handleRevealNextMask()
        return
      }
      if (
        !isFullscreen &&
        activeView === 'canvas' &&
        maskMode &&
        !inlineAnchor
      ) {
        if (e.key === 'ArrowRight' || e.key === 'Enter') {
          e.preventDefault()
          handleRevealNextMask()
          return
        }
        if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
          e.preventDefault()
          handleUndoLastReveal()
          return
        }
        if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) {
          e.preventDefault()
          handleResetMasks()
          return
        }
      }
      if (
        e.code === 'Space' &&
        !isFullscreen &&
        activeView === 'canvas' &&
        canvasZoom > 1.0 &&
        !liveDrag
      ) {
        e.preventDefault()
        setSpacePressed(true)
        return
      }
      if (
        !isFullscreen &&
        !maskMode &&
        activeView === 'canvas' &&
        !inlineAnchor &&
        selectedNodeId &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault()
        const step = e.shiftKey ? 0.2 : 0.05
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
        handleMoveNode(selectedNodeId, dx, dy, true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false)
    }
    const onBlur = () => setSpacePressed(false)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [
    handleUndo,
    handleRedo,
    handleMoveNode,
    handleRevealNextMask,
    handleUndoLastReveal,
    handleResetMasks,
    resetCanvasView,
    notify,
    isFullscreen,
    activeView,
    maskMode,
    canvasZoom,
    liveDrag,
    inlineAnchor,
    selectedNodeId,
  ])

  const handleSelectNode = useCallback((id: string) => {
    setSelectedNodeId(id)
  }, [])

  const handleSidebarSelectNode = useCallback((id: string) => {
    setSelectedNodeId(id)
    setInlineAnchor(null)
  }, [])

  const handleSidebarFocusField = useCallback((key: string | null) => {
    setSidebarFocusKey(key)
    if (key) setInlineAnchor(null)
  }, [])

  const handleSidebarMaskToggled = useCallback(
    (maskedNow: boolean, label: string) => {
      if (maskedNow) setMaskAllLayers(false)
      notify(
        maskedNow
          ? `已标记挖空「${label}」（已切换为「仅已选挖空」，点顶部「挖空提问」或导出逐层动画 PPT 立即生效）`
          : `已取消「${label}」的挖空`,
      )
    },
    [notify],
  )

  const handleEditField = useCallback((anchor: InlineEditAnchor, nodeId?: string) => {
    if (nodeId) setSelectedNodeId(nodeId)
    setInlineAnchor(anchor)
  }, [])

  const handleClearInline = useCallback(() => {
    setInlineAnchor(null)
  }, [])

  // 全屏课堂演练快捷键（支持 Space/→/Enter 消失下一层，←/Backspace 撤回上一层，R 全部重遮）
  useEffect(() => {
    if (!isFullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false)
      } else if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        if (!maskMode) {
          setMaskMode(true)
          setRevealedOrder([])
          return
        }
        handleRevealNextMask()
      } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
        e.preventDefault()
        if (maskMode) handleUndoLastReveal()
      } else if (e.key.toLowerCase() === 'r') {
        handleResetMasks()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFullscreen, maskMode, handleRevealNextMask, handleUndoLastReveal, handleResetMasks])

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
    switchLayoutView('board_layout', treeDirection, `已推入副板书警示卡「${item.tag}」，上方矢量板书已切换至「课堂主板书」`)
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
    switchLayoutView('board_layout', treeDirection, `已推入副板书思考例题「${hook.title}」`)
  }

  /** 动态按需加载 pptxExporter（把 pptxgenjs + jszip 移出首屏包，首屏提速 65%+） */
  const handleExportPptx = async (mode: PptxExportMode) => {
    setExportMenuOpen(false)
    setExporting(true)
    try {
      const { generatePatchedPptxBytes, triggerBrowserDownload } = await import(
        './engine/pptxExporter'
      )
      const { bytes, filename, slideCount } = await generatePatchedPptxBytes(lesson, {
        mode,
        layout,
        themeId,
        fontScale,
        treeDirection,
        includeMasksInSingle: maskMode,
        maskAllLayers,
        maskRevealOrder,
      })
      const blob = new Blob([bytes.buffer as ArrayBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      })
      triggerBrowserDownload(blob, filename)
      notify(
        mode === 'animated_board'
          ? `导出成功：${filename}（自带 PowerPoint/WPS 原生单击逐层消失动画！）`
          : `导出成功：${filename}（${slideCount} 页全原生矢量，直接拖进 PPT 可修改）`,
      )
    } catch (err) {
      notify(`PPTX 导出失败：${err instanceof Error ? err.message : '未知错误'}`)
    } finally {
      setExporting(false)
    }
  }

  const getExportVisibleScene = useCallback(
    () => ({
      ...scene,
      primitives: scene.primitives.filter(
        (p) => !(p.kind === 'mask' && revealedIds.has(p.maskKey)),
      ),
    }),
    [scene, revealedIds],
  )

  const handleExportSvg = () => {
    setExportMenuOpen(false)
    const svg = buildCleanSvg(getExportVisibleScene())
    const cleanTitle = sanitizeExportTitle(lesson.diagram.title, lesson.meta.title)
    downloadBlob(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `${cleanTitle}_纯净矢量.svg`,
    )
    notify('已导出纯净分组矢量图 .svg')
  }

  const handleExportPng = async () => {
    setExportMenuOpen(false)
    try {
      const svg = buildCleanSvg(getExportVisibleScene())
      const blob = await svgToPngBlob(svg, 2)
      const cleanTitle = sanitizeExportTitle(lesson.diagram.title, lesson.meta.title)
      downloadBlob(blob, `${cleanTitle}_2x高清.png`)
      notify('已导出 2x 高清大图 .png（2666×1500）')
    } catch (err) {
      notify(`PNG 导出失败：${err instanceof Error ? err.message : '未知错误'}`)
    }
  }

  const handleExportJson = () => {
    setExportMenuOpen(false)
    const cleanTitle = sanitizeExportTitle(lesson.diagram.title, lesson.meta.title)
    downloadBlob(
      new Blob([JSON.stringify(lesson, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${cleanTitle}_备课工程.json`,
    )
    notify('已保存工程文件 .json（放进 public/templates/ 可扩充个人模板库）')
  }

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as LessonPrepPackage
      if (!parsed.diagram?.nodes?.length) throw new Error('无效的 ChalkGrid 工程文件')
      applyLessonPackage(parsed, `已载入工程模板：《${parsed.meta.title}》`)
    } catch (err) {
      notify(`导入失败：${err instanceof Error ? err.message : 'JSON 格式错误'}`)
    }
  }

  // 将外置模板按分类分组展示
  const groupedTemplates = useMemo(() => {
    const map = new Map<string, ExternalTemplateEntry[]>()
    for (const item of externalTemplates) {
      const list = map.get(item.category) ?? []
      list.push(item)
      map.set(item.category, list)
    }
    return Array.from(map.entries())
  }, [externalTemplates])

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EE] text-[#1C1917]">
      {/* 全局顶栏：纯净单行、零折行、两步极简引导 */}
      <header className="sticky top-0 z-30 border-b border-[#DFD9CE] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-2 px-4">
          {/* 左：品牌 + 自定义单行模板库选择器（按需懒加载 public/templates/） */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1C1917] text-white">
                <LayoutGrid className="h-4 w-4 text-[#F3EFE7]" />
              </div>
              <div className="leading-tight">
                <div className="text-sm font-bold tracking-tight text-[#1C1917]">
                  析课图谱 <span className="font-mono text-xs font-normal text-[#C44D34]">ChalkGrid</span>
                </div>
                <div className="hidden text-[10px] text-[#78716C] xl:block">
                  点图改字 · 拖卡排版 · 真原生 PPTX
                </div>
              </div>
            </div>

            <div className="hidden h-5 w-px bg-[#E3DDD3] md:block" />

            {/* 自定义清爽单行模板菜单（取代折行的原生 select） */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setTemplateMenuOpen((v) => !v)}
                className="inline-flex h-8 max-w-[235px] items-center gap-1.5 rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 text-xs font-medium text-[#1C1917] transition hover:border-[#C44D34]"
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#C44D34]" />
                <span className="truncate">{lesson.meta.title}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#78716C]" />
              </button>

              {templateMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setTemplateMenuOpen(false)} />
                  <div className="absolute left-0 z-50 mt-1.5 w-80 overflow-hidden rounded-xl border border-[#DFD9CE] bg-white p-2 shadow-2xl">
                    <div className="px-2 py-1 text-[10px] font-semibold tracking-wide text-[#78716C] uppercase">
                      内置默认模板（极速起步）
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplateMenuOpen(false)
                        applyLessonPackage(
                          DEFAULT_STARTER_LESSON,
                          `已切回默认示例：《${DEFAULT_STARTER_LESSON.meta.title}》`,
                        )
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                        lesson.id === DEFAULT_STARTER_LESSON.id
                          ? 'bg-[#FBECE8] font-bold text-[#A63A24]'
                          : 'text-[#1C1917] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      <span className="truncate">{DEFAULT_STARTER_LESSON.meta.title}</span>
                      <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] text-[#78716C]">
                        逻辑推理
                      </span>
                    </button>

                    {groupedTemplates.length > 0 && (
                      <div className="mt-1.5 max-h-64 space-y-2 overflow-y-auto border-t border-[#EFEAE0] pt-2">
                        {groupedTemplates.map(([cat, list]) => (
                          <div key={cat}>
                            <div className="px-2 pb-1 text-[10px] font-semibold text-[#78716C]">
                              外置模板库 · {cat}
                            </div>
                            {list.map((entry) => {
                              const isLoading = loadingTemplateId === entry.id
                              const isCurrent = lesson.id === entry.id
                              return (
                                <button
                                  key={entry.id}
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() => void handleLoadExternalTemplate(entry)}
                                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                    isCurrent
                                      ? 'bg-[#FBECE8] font-bold text-[#A63A24]'
                                      : 'text-[#44403C] hover:bg-[#FAF8F4]'
                                  }`}
                                >
                                  <span className="truncate pr-2">{entry.title}</span>
                                  {isLoading ? (
                                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C44D34]" />
                                  ) : (
                                    <span className="shrink-0 text-[10px] text-[#78716C]">
                                      {entry.subject}
                                    </span>
                                  )}
                                </button>
                              )
                            })}
                          </div>
                        ))}
                      </div>
                    )}

                    {isFileProtocol && (
                      <div className="mt-1.5 rounded-lg border border-amber-200/80 bg-amber-50/75 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900">
                        <div className="font-semibold text-amber-950">
                          {groupedTemplates.length > 0
                            ? '便携离线单文件模式（已内置模板库）'
                            : '当前为本地离线单文件模式（file://）'}
                        </div>
                        <div className="mt-0.5 text-amber-800/90">
                          {groupedTemplates.length > 0
                            ? '断网可直接使用上方内置学科模板与全部矢量导出，也可点下方按钮导入更多本地 .json 模板。'
                            : '离线单文件无法自动扫描本地目录，请点击下方按钮打开「学科模板库」中的 .json 模板，全部编辑与 PPTX 导出均支持断网使用。'}
                        </div>
                      </div>
                    )}

                    <div className="mt-2 border-t border-[#EFEAE0] pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTemplateMenuOpen(false)
                          jsonUploadRef.current?.click()
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#D6D0C4] bg-[#FAF8F4] py-1.5 text-[11px] font-medium text-[#57534E] hover:border-[#C44D34] hover:text-[#C44D34]"
                      >
                        <Upload className="h-3.5 w-3.5" /> 从本地文件夹打开其他 .json 模板
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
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
              <span className="hidden lg:inline">{aiConfig.apiKey ? aiConfig.model : '模型设置'}</span>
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
                      onClick={() => void handleExportPptx('animated_board')}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <Play className="mt-0.5 h-4 w-4 shrink-0 text-[#C44D34]" />
                      <div>
                        <div className="text-xs font-bold text-[#1C1917]">
                          逐层点击消失板书 .pptx{' '}
                          <span className="rounded bg-[#FBECE8] px-1 py-0.5 text-[10px] font-semibold text-[#C44D34]">
                            动画推荐
                          </span>
                        </div>
                        <div className="text-[11px] text-[#78716C]">
                          PowerPoint/WPS 原生退出动画：点一下消失一层！
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportPptx('dual_board')}
                      className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-[#FAF8F4]"
                    >
                      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                      <div>
                        <div className="text-xs font-semibold text-[#1C1917]">
                          双页互动板书 .pptx
                        </div>
                        <div className="text-[11px] text-[#78716C]">
                          第1页带单击逐层消失动画 + 第2页无遮挡完整备份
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
                      矢量图 / 位图 / 工程模板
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
                        <FileJson className="h-3 w-3" /> 保存模板
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setExportMenuOpen(false)
                          jsonUploadRef.current?.click()
                        }}
                        className="inline-flex items-center justify-center gap-1 rounded-md border border-[#E3DDD3] py-1 text-[11px] text-[#44403C] hover:bg-[#FAF8F4]"
                      >
                        <Upload className="h-3 w-3" /> 打开模板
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
            onApplyLesson={(next) => applyLessonPackage(next)}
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
            {/* 二级控制条 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DDD3] bg-[#FAF8F4] px-4 py-2">
              {/* 左组：9 样式分组面板 + 快捷高频样式 */}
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
                              随时点选切换，文字、颜色、挖空和公式绝不丢失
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
                                        switchLayoutView(m.id, treeDirection, `已切换样式：${m.label}`)
                                        setStylePickerOpen(false)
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

                <div className="hidden items-center gap-1 2xl:flex">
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
                            switchLayoutView(item.id)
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
                      switchLayoutView(
                        'hierarchy_tree',
                        treeDirection === 'top_down' ? 'left_right' : 'top_down',
                      )
                    }
                    className="rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] font-medium text-[#C44D34] hover:border-[#C44D34]"
                  >
                    {treeDirection === 'top_down' ? '自上而下 ↕' : '从左到右 ↔'}
                  </button>
                )}
              </div>

              {/* 右组：12 整体预设 + 字号 A-/A+ + 挖空预览 + 全屏 + 侧栏收起 */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setThemePickerOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD9CE] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917] transition hover:border-[#C44D34]"
                  >
                    <Palette className="h-3.5 w-3.5 text-[#C44D34]" />
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/15"
                      style={{
                        background: `linear-gradient(135deg, ${currentThemeMeta.swatches[0]} 50%, ${currentThemeMeta.swatches[2]} 50%)`,
                      }}
                    />
                    <span className="hidden sm:inline">{currentThemeMeta.name}</span>
                    <span className="rounded bg-[#FAF8F4] px-1 font-mono text-[10px] text-[#78716C]">
                      12 预设
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#78716C]" />
                  </button>

                  {themePickerOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setThemePickerOpen(false)}
                      />
                      <div className="absolute right-0 z-50 mt-2 w-[560px] max-w-[92vw] rounded-xl border border-[#DFD9CE] bg-white p-4 shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-[#1C1917]">
                              选择整体风格预设（共 12 套 · 浅色讲义 / 护眼纸面 / 深色黑板 / 打印）
                            </div>
                            <div className="text-[11px] text-[#78716C]">
                              整体换肤的同时，仍可点击任意单张卡片自由选单卡颜色
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setThemePickerOpen(false)}
                            className="rounded p-1 text-[#78716C] hover:bg-[#FAF8F4]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
                          {THEME_CATEGORIES.map((cat) => (
                            <div key={cat}>
                              <div className="mb-1.5 text-[11px] font-semibold text-[#78716C]">
                                {cat}
                              </div>
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                {THEME_LIST.filter((t) => t.category === cat).map((t) => {
                                  const active = themeId === t.id
                                  return (
                                    <button
                                      key={t.id}
                                      type="button"
                                      onClick={() => {
                                        setThemeId(t.id)
                                        setThemePickerOpen(false)
                                        notify(`已切换整体预设：${t.name}`)
                                      }}
                                      className={`flex flex-col rounded-lg border p-2.5 text-left transition ${
                                        active
                                          ? 'border-[#C44D34] bg-[#FBECE8]/55 ring-1 ring-[#C44D34]'
                                          : 'border-[#E3DDD3] bg-[#FAF8F4] hover:border-[#B9B0A2] hover:bg-white'
                                      }`}
                                    >
                                      <div className="mb-2 flex h-4 w-full overflow-hidden rounded border border-black/10">
                                        {t.swatches.map((sw, i) => (
                                          <span
                                            key={i}
                                            className="flex-1"
                                            style={{ backgroundColor: sw }}
                                          />
                                        ))}
                                      </div>
                                      <div className="text-xs font-bold text-[#1C1917]">{t.name}</div>
                                      <div className="mt-0.5 text-[10px] leading-snug text-[#78716C]">
                                        {t.tagline}
                                      </div>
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
                    title="恢复默认字号"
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

                <button
                  type="button"
                  onClick={handleToggleMaskMode}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    maskMode
                      ? 'border-[#C44D34] bg-[#FBECE8] text-[#A63A24]'
                      : 'border-[#DFD9CE] bg-white text-[#44403C] hover:border-[#1C1917]'
                  }`}
                >
                  {maskMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {maskMode
                    ? `逐层挖空 (${activeMaskKeys.length}/${allMaskKeys.length})`
                    : '逐层挖空'}
                </button>

                {maskMode && revealedCount > 0 && (
                  <button
                    type="button"
                    title="重新遮盖全部 (R)"
                    onClick={handleResetMasks}
                    className="rounded-lg border border-[#DFD9CE] bg-white p-1.5 text-[#57534E] hover:text-[#1C1917]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  title="全屏上课演示（点击画面或按 Space 逐层消失）"
                  onClick={() => {
                    setInlineAnchor(null)
                    if (!maskMode) {
                      setMaskMode(true)
                      setRevealedOrder([])
                    }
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

            {/* 课堂逐层消失控制条（开启「逐层挖空」时显示：点一下消失一个，支持撤回/重遮/切换顺序） */}
            {maskMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7CFC8] bg-[#FDF6F4] px-4 py-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#A63A24]">
                    <Layers className="h-3.5 w-3.5" />
                    逐层消失演示
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#1C1917] shadow-2xs">
                      已揭 {revealedCount} / {allMaskKeys.length}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={allMaskKeys.length > 0 && activeMaskKeys.length === 0}
                    onClick={() => {
                      if (allMaskKeys.length === 0) {
                        setMaskAllLayers(true)
                        setRevealedOrder([])
                        return
                      }
                      handleRevealNextMask()
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-[#C44D34] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#A63A24] disabled:opacity-40"
                  >
                    <span>
                      {allMaskKeys.length === 0
                        ? '开启全图逐层遮挡'
                        : activeMaskKeys.length > 0
                          ? `点一下消失第 ${revealedCount + 1} 层`
                          : '已全部揭晓'}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={revealedCount === 0}
                    onClick={handleUndoLastReveal}
                    title="撤回刚刚消失的那一层 (← / Backspace)"
                    className="inline-flex items-center gap-0.5 rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] font-medium text-[#44403C] hover:border-[#1C1917] disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> 撤回一层
                  </button>
                  <button
                    type="button"
                    disabled={activeMaskKeys.length === 0}
                    onClick={handleRevealAllMasks}
                    className="rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] font-medium text-[#57534E] hover:border-[#1C1917] hover:text-[#1C1917] disabled:opacity-40"
                  >
                    全部揭晓
                  </button>
                  <button
                    type="button"
                    disabled={revealedCount === 0}
                    onClick={handleResetMasks}
                    title="全部重新遮挡 (R)"
                    className="rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-[11px] font-medium text-[#57534E] hover:border-[#1C1917] hover:text-[#1C1917] disabled:opacity-40"
                  >
                    全部重遮
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <div className="inline-flex rounded-md border border-[#DFD9CE] bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMaskAllLayers(true)
                        setRevealedOrder([])
                      }}
                      className={`rounded px-2 py-0.5 font-medium transition ${
                        maskAllLayers
                          ? 'bg-[#1C1917] text-white'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      全图逐层
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMaskAllLayers(false)
                        setRevealedOrder([])
                      }}
                      className={`rounded px-2 py-0.5 font-medium transition ${
                        !maskAllLayers
                          ? 'bg-[#1C1917] text-white'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      仅已选挖空
                    </button>
                  </div>

                  <div className="inline-flex rounded-md border border-[#DFD9CE] bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMaskRevealOrder('branch_first')
                        setRevealedOrder([])
                      }}
                      className={`rounded px-2 py-0.5 font-medium transition ${
                        maskRevealOrder === 'branch_first'
                          ? 'bg-[#C44D34] text-white'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      按分支依次
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMaskRevealOrder('layer_first')
                        setRevealedOrder([])
                      }}
                      className={`rounded px-2 py-0.5 font-medium transition ${
                        maskRevealOrder === 'layer_first'
                          ? 'bg-[#C44D34] text-white'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      按层级推进
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 小白上手极简引导条 */}
            {showTip && !maskMode && (
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/70 bg-amber-50/75 px-4 py-1.5 text-[11px] text-amber-900">
                <span>
                  💡 <strong>极速上手</strong>：<strong>单击</strong>文字原地改字/换色/挖空 ·{' '}
                  <strong>拖动卡片或连接处小圆点（触点）</strong>，连线实时自动跟随（双击触点复位）·{' '}
                  <strong>滚轮</strong>缩放 · 右上角<strong>「导出 PPTX」</strong>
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

            {/* 中央 60fps 硬件加速画布舞台 */}
            <div
              ref={stageRef}
              onMouseDown={(e) => {
                if (canvasZoom <= 1.0) return
                const target = e.target as HTMLElement | null
                if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return
                const isMiddleBtn = e.button === 1
                const isSpacePan = e.button === 0 && spacePressed
                const isBgDrag = e.button === 0 && !target?.closest('svg')
                if (!isMiddleBtn && !isSpacePan && !isBgDrag) return
                if (isMiddleBtn) e.preventDefault()
                setIsDraggingPan(true)
                dragStartRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y }
              }}
              onMouseMove={(e) => {
                if (!isDraggingPan || !dragStartRef.current) return
                const dx = e.clientX - dragStartRef.current.mx
                const dy = e.clientY - dragStartRef.current.my
                const nextX = dragStartRef.current.px + dx
                const nextY = dragStartRef.current.py + dy
                if (panRafRef.current !== null) cancelAnimationFrame(panRafRef.current)
                panRafRef.current = requestAnimationFrame(() => {
                  setPan({ x: nextX, y: nextY })
                  panRafRef.current = null
                })
              }}
              onMouseUp={() => {
                if (panRafRef.current !== null) {
                  cancelAnimationFrame(panRafRef.current)
                  panRafRef.current = null
                }
                setIsDraggingPan(false)
                dragStartRef.current = null
              }}
              onMouseLeave={() => {
                if (panRafRef.current !== null) {
                  cancelAnimationFrame(panRafRef.current)
                  panRafRef.current = null
                }
                setIsDraggingPan(false)
                dragStartRef.current = null
              }}
              onClick={() => setInlineAnchor(null)}
              className={`swiss-grid-bg relative flex flex-1 flex-col items-center justify-center overflow-hidden px-4 pt-3 pb-12 sm:px-6 sm:pt-4 sm:pb-12 ${
                canvasZoom > 1.0 ? (isDraggingPan ? 'cursor-grabbing' : spacePressed ? 'cursor-grab' : '') : ''
              }`}
            >
              {/* 可缩放平移的 16:9 幻灯片卡片主体（去卡顿过渡 + GPU 硬件加速） */}
              <div
                style={{
                  transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${canvasZoom})`,
                  transformOrigin: 'center center',
                  willChange: 'transform',
                }}
                className={`relative w-full ${sidebarOpen ? 'max-w-[1060px]' : 'max-w-[1260px]'}`}
              >
                <div className="overflow-hidden rounded-xl border border-[#D8D1C5] bg-white shadow-lg">
                  <VectorCanvas
                    scene={scene}
                    selectedNodeId={selectedNodeId}
                    activeFieldKey={activeFieldKey}
                    maskInteractive={maskMode}
                    revealedMaskKeys={revealedIds}
                    nextMaskKey={nextMaskKey}
                    panMode={spacePressed && canvasZoom > 1.0}
                    onSelectNode={handleSelectNode}
                    onEditField={handleEditField}
                    onMoveNode={handleMoveNode}
                    onMoveHandle={handleMoveHandle}
                    onResetHandle={handleResetHandle}
                    onLiveDragChange={setLiveDrag}
                    onBackgroundClick={handleClearInline}
                    onToggleRevealMask={handleToggleReveal}
                    onRevealNextMask={handleRevealNextMask}
                  />
                </div>

                {/* 原地悬浮点击即改气泡编辑器 */}
                {inlineAnchor && !maskMode && (
                  <InlineFieldPopover
                    anchor={inlineAnchor}
                    diagram={lesson.diagram}
                    onUpdateDiagram={handleUpdateDiagram}
                    onClose={handleClearInline}
                    onSwitchToField={(nextKey) =>
                      setInlineAnchor((prev) => (prev ? { ...prev, fieldKey: nextKey } : null))
                    }
                    onMaskToggled={(maskedNow, label) => {
                      if (maskedNow) setMaskAllLayers(false)
                      notify(
                        maskedNow
                          ? `已标记挖空「${label}」（已切换为「仅已选挖空」，点顶部「逐层挖空」或导出逐层动画 PPT 立即生效）`
                          : `已取消「${label}」的挖空标记`,
                      )
                    }}
                  />
                )}
              </div>

              {/* 左下角：排版状态与交互提示 */}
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
                  {scene.handles.length > 0 ? ` · ${scene.handles.length} 可拖触点` : ''}
                </span>
                {canvasZoom > 1.0 && (
                  <>
                    <span className="text-[#A8A29E]">|</span>
                    <span className="text-[10px] text-[#A63A24]">按住 Space 或中键拖动画布</span>
                  </>
                )}
              </div>

              {/* 右下角：画布缩放条 + 一键复位卡片与触点位置 */}
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-4 bottom-3 z-20 flex items-center gap-1 rounded-full border border-[#DFD9CE] bg-white/95 px-2 py-1 text-xs shadow-md backdrop-blur-xs"
              >
                {hasCustomNodeOffsets && (
                  <>
                    <button
                      type="button"
                      title="把所有手动拖过位的卡片与连接触点恢复默认对齐"
                      onClick={handleResetNodeOffsets}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FBECE8] px-2 py-0.5 text-[11px] font-semibold text-[#A63A24] hover:bg-[#f5d5cd]"
                    >
                      <Move className="h-3 w-3" /> 复位位置
                    </button>
                    <div className="mx-0.5 h-3.5 w-px bg-[#E3DDD3]" />
                  </>
                )}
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
                onSelectNode={handleSidebarSelectNode}
                onFocusField={handleSidebarFocusField}
                onUpdateDiagram={handleUpdateDiagram}
                onMaskToggled={handleSidebarMaskToggled}
              />
            </div>
          )}
        </main>
      )}

      {/* 全屏课堂黑板演示浮层 */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0C1015] p-4">
          <div className="mb-3 flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-semibold text-white">{lesson.meta.title}</span>
              <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px]">
                单击画面 / Space 消失下一层 · ← 撤回一层 · R 全部重遮 · Esc 退出
              </span>
              {maskMode && (
                <span className="rounded bg-[#C44D34]/25 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#FCA5A5]">
                  已揭 {revealedCount} / {allMaskKeys.length}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {maskMode && (
                <>
                  <button
                    type="button"
                    disabled={activeMaskKeys.length === 0}
                    onClick={handleRevealNextMask}
                    className="inline-flex items-center gap-1 rounded-md bg-[#C44D34] px-2.5 py-1 font-semibold text-white hover:bg-[#A63A24] disabled:opacity-40"
                  >
                    点一下消失一个 <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={revealedCount === 0}
                    onClick={handleUndoLastReveal}
                    className="rounded-md bg-white/10 px-2 py-1 text-white hover:bg-white/20 disabled:opacity-40"
                  >
                    撤回一层
                  </button>
                  <button
                    type="button"
                    disabled={revealedCount === 0}
                    onClick={handleResetMasks}
                    className="rounded-md bg-white/10 px-2 py-1 text-white hover:bg-white/20 disabled:opacity-40"
                  >
                    全部重遮
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMaskRevealOrder((o) => (o === 'branch_first' ? 'layer_first' : 'branch_first'))
                      setRevealedOrder([])
                    }}
                    className="rounded-md bg-white/10 px-2 py-1 text-slate-200 hover:bg-white/20"
                  >
                    {maskRevealOrder === 'branch_first' ? '顺序：按分支' : '顺序：按层级'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setMaskMode((m) => !m)
                  setRevealedOrder([])
                }}
                className="rounded-md bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
              >
                {maskMode ? '切回完整板书' : '开启逐层遮挡'}
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
              >
                <Minimize2 className="h-3.5 w-3.5" /> 退出全屏
              </button>
            </div>
          </div>
          <div className="w-full max-w-[1360px] overflow-hidden rounded-xl shadow-2xl">
            <VectorCanvas
              scene={scene}
              interactive={false}
              maskInteractive={maskMode}
              revealedMaskKeys={revealedIds}
              nextMaskKey={nextMaskKey}
              onToggleRevealMask={handleToggleReveal}
              onRevealNextMask={handleRevealNextMask}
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
