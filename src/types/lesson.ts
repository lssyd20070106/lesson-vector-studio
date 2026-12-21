export type EducationStage = 'high_school' | 'university'
export type ClassLevel = 'foundation' | 'standard' | 'honors'

export type DiagramLayoutType =
  | 'reasoning_tree'
  | 'xmind_right'
  | 'xmind_org'
  | 'fishbone'
  | 'hierarchy_tree'
  | 'logic_flow'
  | 'compare_matrix'
  | 'timeline_evo'
  | 'board_layout'

export type ThemeId =
  | 'swiss_editorial'
  | 'oxford_academic'
  | 'sage_science'
  | 'imperial_plum'
  | 'nordic_frost'
  | 'warm_parchment'
  | 'matcha_cream'
  | 'rose_clay'
  | 'obsidian_board'
  | 'chalk_green'
  | 'midnight_indigo'
  | 'mono_print'

export type NodeColorId =
  | 'auto'
  | 'crimson'
  | 'emerald'
  | 'cobalt'
  | 'amber'
  | 'violet'
  | 'teal'
  | 'slate'
  | 'terracotta'

export type NodeEmphasis = 'normal' | 'key' | 'warning'

export interface DiagramNode {
  id: string
  title: string
  summary?: string
  points: string[]
  tag?: string
  formula?: string
  emphasis?: NodeEmphasis
  /** 单张卡片自定义专属色（'auto' 或未填时跟随主题与 emphasis） */
  color?: NodeColorId
  /** 整卡课堂挖空开关（当 maskedFields 未设置时生效） */
  masked?: boolean
  /** 精确挖空位置列表：支持 'formula' | 'conclusion' | 'point.0'..'point.4' | 'all' */
  maskedFields?: string[]
  /** 用于 timeline 的时间/阶段标签，或用于 matrix 的对比对象名 */
  stageLabel?: string
  /** 用于 logic_flow 的步骤间连接词（指向下一节点） */
  nextLabel?: string
  /** 用于 reasoning_tree 的实心终局结论框（留空时自动取 points 最后一条） */
  conclusion?: string
  /** 用户在画布上手动拖动卡片微调的自由位置偏移（英寸），导出 PPTX/SVG 同步生效 */
  offsetX?: number
  offsetY?: number
  /** 用户手动拖动连接线触点/交点的自由偏移（英寸），导出 PPTX/SVG 同步生效 */
  anchorOffsetX?: number
  anchorOffsetY?: number
}

export interface BoardSideNote {
  id: string
  kind: 'formula' | 'warning' | 'example'
  title: string
  content: string
}

export interface LessonDiagram {
  title: string
  subtitle: string
  rootConcept: string
  nodes: DiagramNode[]
  boardSideNotes: BoardSideNote[]
  footerNote?: string
}

export interface MisconceptionItem {
  id: string
  tag: string
  mistake: string
  why: string
  correction: string
}

export interface OpeningHook {
  id: string
  type: 'conflict' | 'case' | 'history'
  title: string
  script: string
  questionChain: string[]
}

export interface QuizItem {
  id: string
  tier: 'foundation' | 'standard' | 'challenge'
  targetConcept: string
  question: string
  answer: string
  analysis: string
}

export interface LessonMeta {
  title: string
  subject: string
  stage: EducationStage
  classLevel: ClassLevel
  duration: string
  bigIdea: string
}

export interface LessonPrepPackage {
  id: string
  meta: LessonMeta
  recommendedLayout: DiagramLayoutType
  diagram: LessonDiagram
  misconceptions: MisconceptionItem[]
  openingHooks: OpeningHook[]
  quizItems: QuizItem[]
}

/* ---------- 确定性 16:9 矢量排版原语（SVG 与原生 PPTX 共享同一套坐标） ---------- */

/** 标准 16:9 幻灯片画幅（英寸）：13.333 x 7.5 */
export const SLIDE_W = 13.333
export const SLIDE_H = 7.5

export interface RectPrimitive {
  kind: 'rect'
  id: string
  nodeId?: string
  fieldKey?: string
  x: number
  y: number
  w: number
  h: number
  radius?: number
  fill: string
  stroke?: string
  strokeWidth?: number // pt
  dash?: 'solid' | 'dash'
  opacity?: number
}

export interface LinePrimitive {
  kind: 'line'
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  stroke: string
  strokeWidth: number // pt
  dash?: 'solid' | 'dash'
  arrowEnd?: boolean
}

export interface TextPrimitive {
  kind: 'text'
  id: string
  nodeId?: string
  fieldKey?: string
  x: number
  y: number
  w: number
  h: number
  text: string
  lines: string[]
  fontSize: number // pt
  bold?: boolean
  italic?: boolean
  mono?: boolean
  color: string
  align?: 'left' | 'center' | 'right'
  valign?: 'top' | 'middle' | 'bottom'
  lineSpacing?: number
}

export interface CirclePrimitive {
  kind: 'circle'
  id: string
  nodeId?: string
  cx: number
  cy: number
  r: number
  fill: string
  stroke?: string
  strokeWidth?: number
}

export interface MaskOverlayPrimitive {
  kind: 'mask'
  id: string
  nodeId: string
  /** 精确挖空项唯一键，如 "n1::point.1" 或 "n1::formula" 或 "n1::all" */
  maskKey: string
  fieldKey?: string
  x: number
  y: number
  w: number
  h: number
  radius?: number
  label: string
  /** 逐层消失序号（1-based，由排版引擎按当前揭示顺序自动分配） */
  order?: number
  /** 逻辑层级深度（0 = 第一层/公式/首步，1 = 第二层，依次递增） */
  layer?: number
}

export type VectorPrimitive =
  | RectPrimitive
  | LinePrimitive
  | TextPrimitive
  | CirclePrimitive
  | MaskOverlayPrimitive

export interface InteractiveHitbox {
  nodeId: string
  x: number
  y: number
  w: number
  h: number
  masked: boolean
}

/** 连接处可拖动触点（如鱼骨脊柱交点、时间轴圆点、树图/逻辑图分叉接点） */
export interface DragHandle {
  id: string
  nodeId: string
  axis: 'x' | 'y' | 'xy'
  x: number
  y: number
  color: string
  label: string
  /** 是否始终可见小圆点（如鱼骨交点/时间轴圆点）；false 则悬停/选中时柔和显现 */
  alwaysVisible?: boolean
}

export interface VectorScene {
  width: number
  height: number
  background: string
  layout: DiagramLayoutType
  themeId: ThemeId
  primitives: VectorPrimitive[]
  hitboxes: InteractiveHitbox[]
  handles: DragHandle[]
  /** 排版自检报告（溢出/缩放系数等） */
  metrics: {
    scaleFactor: number
    nodeCount: number
    primitiveCount: number
    outOfBoundsCount: number
  }
}

export type MaskRevealOrder = 'branch_first' | 'layer_first'

export interface LayoutOptions {
  layout: DiagramLayoutType
  themeId: ThemeId
  maskMode: boolean
  revealedIds?: Set<string>
  /** 是否在遮挡块下方同时渲染真实答案内容（用于网页平滑淡出消失 & PPTX 单击退出动画） */
  keepContentUnderMasks?: boolean
  /** 全图逐层遮挡模式：自动遮住所有要点/公式/结论，保留标题作为提问提示 */
  maskAllLayers?: boolean
  /** 逐层消失顺序：按分支逐个揭晓 vs 按层级自上而下推进 */
  maskRevealOrder?: MaskRevealOrder
  fontScale?: number // 0.85 ~ 1.15
  treeDirection?: 'top_down' | 'left_right'
  compact?: boolean
}

export interface AIConfig {
  providerId: string
  endpoint: string
  apiKey: string
  model: string
}
