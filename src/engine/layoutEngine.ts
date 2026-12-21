import { normalizeAcademicText } from './markdownFormula'
import { ACADEMIC_THEMES, NODE_COLOR_SPECS, type AcademicTheme } from './themes'
import {
  SLIDE_H,
  SLIDE_W,
  type BoardSideNote,
  type DiagramNode,
  type DragHandle,
  type InteractiveHitbox,
  type LayoutOptions,
  type LessonDiagram,
  type LessonMeta,
  type VectorPrimitive,
  type VectorScene,
} from '../types/lesson'

const MARGIN_X = 0.46
const HEADER_Y = 0.3
const CONTENT_TOP = 1.28
const CONTENT_BOTTOM = 7.0
const CONTENT_W = SLIDE_W - MARGIN_X * 2 // 12.413 in
const CONTENT_H = CONTENT_BOTTOM - CONTENT_TOP // 5.72 in

let primSeq = 0
function nextId(prefix: string): string {
  primSeq += 1
  return `${prefix}_${primSeq}`
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

/** 安全夹紧卡片自由拖动偏移，确保任何拖动都不会越出 16:9 安全版心 */
function clampBoxOffset(
  baseX: number,
  baseY: number,
  w: number,
  h: number,
  node: DiagramNode,
  bounds?: { minX?: number; maxX?: number; minY?: number; maxY?: number },
): { x: number; y: number; dx: number; dy: number } {
  const minX = bounds?.minX ?? 0.24
  const maxX = Math.max(minX, (bounds?.maxX ?? SLIDE_W - 0.24) - w)
  const minY = bounds?.minY ?? 1.22
  const maxY = Math.max(minY, (bounds?.maxY ?? CONTENT_BOTTOM) - h)
  const x = clamp(baseX + (node.offsetX ?? 0), minX, maxX)
  const y = clamp(baseY + (node.offsetY ?? 0), minY, maxY)
  return { x, y, dx: x - baseX, dy: y - baseY }
}

/** 绘制安全非零长度线段（避免拖动重合产生零长度畸形箭头） */
function addSafeLine(
  primitives: VectorPrimitive[],
  params: {
    prefix: string
    x1: number
    y1: number
    x2: number
    y2: number
    stroke: string
    strokeWidth: number
    dash?: 'solid' | 'dash'
    arrowEnd?: boolean
  },
): void {
  if (Math.hypot(params.x2 - params.x1, params.y2 - params.y1) < 0.01) return
  primitives.push({
    kind: 'line',
    id: nextId(params.prefix),
    x1: params.x1,
    y1: params.y1,
    x2: params.x2,
    y2: params.y2,
    stroke: params.stroke,
    strokeWidth: params.strokeWidth,
    dash: params.dash,
    arrowEnd: params.arrowEnd,
  })
}

/** 竖向总线 -> 卡片顶部的动态正交连接线（支持拖动触点自由调整横纵折点） */
function addVerticalDropConnector(
  primitives: VectorPrimitive[],
  prefix: string,
  busY: number,
  jointX: number,
  jointY: number,
  attachX: number,
  targetY: number,
  stroke: string,
  strokeWidth: number,
  arrowEnd = false,
): void {
  const isStraight = Math.abs(jointX - attachX) <= 0.012
  if (isStraight) {
    addSafeLine(primitives, {
      prefix,
      x1: attachX,
      y1: busY,
      x2: attachX,
      y2: targetY,
      stroke,
      strokeWidth,
      arrowEnd,
    })
    return
  }
  addSafeLine(primitives, {
    prefix: `${prefix}_a`,
    x1: jointX,
    y1: busY,
    x2: jointX,
    y2: jointY,
    stroke,
    strokeWidth,
  })
  addSafeLine(primitives, {
    prefix: `${prefix}_b`,
    x1: jointX,
    y1: jointY,
    x2: attachX,
    y2: jointY,
    stroke,
    strokeWidth,
  })
  addSafeLine(primitives, {
    prefix: `${prefix}_c`,
    x1: attachX,
    y1: jointY,
    x2: attachX,
    y2: targetY,
    stroke,
    strokeWidth,
    arrowEnd,
  })
}

/** 水平总线 -> 卡片左侧的动态正交连接线（支持拖动触点自由调整横纵折点） */
function addHorizontalBranchConnector(
  primitives: VectorPrimitive[],
  prefix: string,
  busX: number,
  jointX: number,
  jointY: number,
  targetX: number,
  attachY: number,
  stroke: string,
  strokeWidth: number,
  arrowEnd = false,
): void {
  const isStraight = Math.abs(jointY - attachY) <= 0.012
  if (isStraight) {
    addSafeLine(primitives, {
      prefix,
      x1: busX,
      y1: attachY,
      x2: targetX,
      y2: attachY,
      stroke,
      strokeWidth,
      arrowEnd,
    })
    return
  }
  addSafeLine(primitives, {
    prefix: `${prefix}_a`,
    x1: busX,
    y1: jointY,
    x2: jointX,
    y2: jointY,
    stroke,
    strokeWidth,
  })
  addSafeLine(primitives, {
    prefix: `${prefix}_b`,
    x1: jointX,
    y1: jointY,
    x2: jointX,
    y2: attachY,
    stroke,
    strokeWidth,
  })
  addSafeLine(primitives, {
    prefix: `${prefix}_c`,
    x1: jointX,
    y1: attachY,
    x2: targetX,
    y2: attachY,
    stroke,
    strokeWidth,
    arrowEnd,
  })
}

interface BoxRect {
  x: number
  y: number
  w: number
  h: number
}

/** 两张卡片之间的动态正交连接箭头（卡片拖位或触点拖位时自动绕边跟随，绝不穿卡） */
function addBetweenBoxesConnector(
  primitives: VectorPrimitive[],
  params: {
    prefix: string
    from: BoxRect
    to: BoxRect
    anchorOffsetX?: number
    anchorOffsetY?: number
    preferAxis: 'h' | 'v'
    stroke: string
    strokeWidth: number
    dash?: 'solid' | 'dash'
    arrowEnd?: boolean
  },
): { hx: number; hy: number; labelX: number; labelY: number } {
  const { from, to, prefix, stroke, strokeWidth, dash, arrowEnd = true } = params
  const offX = params.anchorOffsetX ?? 0
  const offY = params.anchorOffsetY ?? 0

  const horizNormal = to.x >= from.x + from.w + 0.06
  const horizReverse = from.x >= to.x + to.w + 0.06
  const vertNormal = to.y >= from.y + from.h + 0.06
  const vertReverse = from.y >= to.y + to.h + 0.06

  const useHoriz =
    params.preferAxis === 'h'
      ? horizNormal || horizReverse
      : !(vertNormal || vertReverse) && (horizNormal || horizReverse)

  if (useHoriz && (horizNormal || horizReverse)) {
    const x1 = horizNormal ? from.x + from.w + 0.03 : from.x - 0.03
    const x2 = horizNormal ? to.x - 0.03 : to.x + to.w + 0.03
    const minX = Math.min(x1, x2)
    const maxX = Math.max(x1, x2)
    const spanX = maxX - minX
    const baseJx = (x1 + x2) / 2
    const jx =
      spanX >= 0.18
        ? horizNormal
          ? clamp(baseJx + offX, minX + 0.04, maxX - 0.09)
          : clamp(baseJx + offX, minX + 0.09, maxX - 0.04)
        : spanX > 0.08
          ? clamp(baseJx + offX, minX + 0.03, maxX - 0.03)
          : clamp(baseJx, 0.3, SLIDE_W - 0.3)

    const baseJy = (from.y + from.h / 2 + to.y + to.h / 2) / 2
    const jy = clamp(baseJy + offY, CONTENT_TOP + 0.08, CONTENT_BOTTOM - 0.08)
    const startY = clamp(jy, from.y + 0.18, from.y + from.h - 0.18)
    const endY = clamp(jy, to.y + 0.18, to.y + to.h - 0.18)

    if (Math.abs(startY - endY) <= 0.014) {
      addSafeLine(primitives, {
        prefix,
        x1,
        y1: startY,
        x2,
        y2: endY,
        stroke,
        strokeWidth,
        dash,
        arrowEnd,
      })
    } else {
      addSafeLine(primitives, { prefix: `${prefix}_a`, x1, y1: startY, x2: jx, y2: startY, stroke, strokeWidth, dash })
      addSafeLine(primitives, { prefix: `${prefix}_b`, x1: jx, y1: startY, x2: jx, y2: endY, stroke, strokeWidth, dash })
      addSafeLine(primitives, {
        prefix: `${prefix}_c`,
        x1: jx,
        y1: endY,
        x2,
        y2: endY,
        stroke,
        strokeWidth,
        dash,
        arrowEnd,
      })
    }
    const hy = (startY + endY) / 2
    return { hx: jx, hy, labelX: jx, labelY: Math.min(startY, endY) - 0.28 }
  }

  if (vertNormal || vertReverse) {
    // 竖向衔接（上->下 或 下->上）
    const goingDown = vertNormal
    const y1 = goingDown ? from.y + from.h + 0.02 : from.y - 0.02
    const y2 = goingDown ? to.y - 0.03 : to.y + to.h + 0.03
    const minY = Math.min(y1, y2)
    const maxY = Math.max(y1, y2)
    const spanY = maxY - minY
    const baseJy = (y1 + y2) / 2
    const jy =
      spanY >= 0.18
        ? goingDown
          ? clamp(baseJy + offY, minY + 0.04, maxY - 0.09)
          : clamp(baseJy + offY, minY + 0.09, maxY - 0.04)
        : spanY > 0.08
          ? clamp(baseJy + offY, minY + 0.03, maxY - 0.03)
          : clamp(baseJy, CONTENT_TOP + 0.08, CONTENT_BOTTOM - 0.08)

    const baseJx = (from.x + from.w / 2 + to.x + to.w / 2) / 2
    const jx = clamp(baseJx + offX, 0.35, SLIDE_W - 0.35)
    const startX = clamp(jx, from.x + 0.2, from.x + from.w - 0.2)
    const endX = clamp(jx, to.x + 0.2, to.x + to.w - 0.2)

    if (Math.abs(startX - endX) <= 0.014) {
      addSafeLine(primitives, {
        prefix,
        x1: startX,
        y1,
        x2: endX,
        y2,
        stroke,
        strokeWidth,
        dash,
        arrowEnd,
      })
    } else {
      addSafeLine(primitives, { prefix: `${prefix}_a`, x1: startX, y1, x2: startX, y2: jy, stroke, strokeWidth, dash })
      addSafeLine(primitives, { prefix: `${prefix}_b`, x1: startX, y1: jy, x2: endX, y2: jy, stroke, strokeWidth, dash })
      addSafeLine(primitives, {
        prefix: `${prefix}_c`,
        x1: endX,
        y1: jy,
        x2: endX,
        y2,
        stroke,
        strokeWidth,
        dash,
        arrowEnd,
      })
    }
    const hx = (startX + endX) / 2
    return { hx, hy: jy, labelX: hx, labelY: jy - 0.22 }
  }

  // 两张卡片被拖到紧贴/重叠时的兜底安全正交路径（垫在卡片之下，绝不产生反向畸形箭头）
  const fromCx = from.x + from.w / 2
  const fromCy = from.y + from.h / 2
  const toCx = to.x + to.w / 2
  const toCy = to.y + to.h / 2
  const jx = clamp((fromCx + toCx) / 2 + offX, 0.35, SLIDE_W - 0.35)
  const jy = clamp((fromCy + toCy) / 2 + offY, CONTENT_TOP + 0.08, CONTENT_BOTTOM - 0.08)
  addSafeLine(primitives, { prefix: `${prefix}_ov_a`, x1: fromCx, y1: fromCy, x2: jx, y2: fromCy, stroke, strokeWidth, dash })
  addSafeLine(primitives, { prefix: `${prefix}_ov_b`, x1: jx, y1: fromCy, x2: jx, y2: jy, stroke, strokeWidth, dash })
  addSafeLine(primitives, { prefix: `${prefix}_ov_c`, x1: jx, y1: jy, x2: toCx, y2: jy, stroke, strokeWidth, dash })
  addSafeLine(primitives, { prefix: `${prefix}_ov_d`, x1: toCx, y1: jy, x2: toCx, y2: toCy, stroke, strokeWidth, dash, arrowEnd })
  return { hx: jx, hy: jy, labelX: jx, labelY: Math.max(CONTENT_TOP, jy - 0.24) }
}

/** 估算单个字符在指定字号(pt)下的安全英寸宽度 */
export function estimateCharWidthIn(ch: string, fontSizePt: number): number {
  const code = ch.charCodeAt(0)
  // CJK 汉字与全角标点
  if (
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3400 && code <= 0x4dbf)
  ) {
    return (fontSizePt * 1.03) / 72
  }
  if (ch === ' ' || ch === '\t') {
    return (fontSizePt * 0.34) / 72
  }
  if (/[ilI1.,;:'"|!()[\]{}]/.test(ch)) {
    return (fontSizePt * 0.36) / 72
  }
  if (/[A-Z0-9MW%@#&+=]/.test(ch)) {
    return (fontSizePt * 0.68) / 72
  }
  return (fontSizePt * 0.54) / 72
}

export function measureTextWidthIn(text: string, fontSizePt: number): number {
  let w = 0
  for (const ch of text) {
    w += estimateCharWidthIn(ch, fontSizePt)
  }
  return w
}

/**
 * 安全中英文混排折行（按 R2 三端实测收紧为 0.90 安全宽度系数，
 * 并修复窄框下界，确保 Windows 微软雅黑 / macOS 苹方 / WPS 思源黑体均不溢框）
 */
export function wrapText(text: string, maxWidthIn: number, fontSizePt: number): string[] {
  const safeMax = Math.max(0.12, maxWidthIn * 0.9)
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n')
  const result: string[] = []

  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('')
      continue
    }
    let currentLine = ''
    let currentWidth = 0

    // 将连续拉丁单词作为整体或按字符切分
    const tokens = para.match(/[A-Za-z0-9_.\-/+]+|\s+|./g) ?? [para]
    for (const token of tokens) {
      const tokenW = measureTextWidthIn(token, fontSizePt)
      if (currentWidth + tokenW <= safeMax) {
        currentLine += token
        currentWidth += tokenW
      } else if (tokenW > safeMax) {
        // 超长英文/公式按字符硬切
        for (const ch of token) {
          const cw = estimateCharWidthIn(ch, fontSizePt)
          if (currentWidth + cw > safeMax && currentLine.length > 0) {
            result.push(currentLine.trimEnd())
            currentLine = ch
            currentWidth = cw
          } else {
            currentLine += ch
            currentWidth += cw
          }
        }
      } else {
        // 避头点保护：闭合标点（右括号/逗号/句号等）绝不单独掉到下一行行首
        if (/^[）)\]】》}，。；：、,.!?;:]+$/.test(token) && currentLine.length > 0) {
          currentLine += token
          currentWidth += tokenW
          continue
        }
        if (currentLine.trim().length > 0) {
          result.push(currentLine.trimEnd())
        }
        const trimmed = token.trimStart()
        currentLine = trimmed
        currentWidth = measureTextWidthIn(trimmed, fontSizePt)
      }
    }
    if (currentLine.length > 0) {
      result.push(currentLine.trimEnd())
    }
  }

  return result.length > 0 ? result : ['']
}

export function lineHeightIn(fontSizePt: number, lineSpacing = 1.35): number {
  return (fontSizePt / 72) * lineSpacing
}

function addText(
  primitives: VectorPrimitive[],
  params: {
    x: number
    y: number
    w: number
    h?: number
    text: string
    fontSize: number
    color: string
    bold?: boolean
    italic?: boolean
    mono?: boolean
    align?: 'left' | 'center' | 'right'
    valign?: 'top' | 'middle' | 'bottom'
    lineSpacing?: number
    nodeId?: string
    fieldKey?: string
    maxLines?: number
  },
): number {
  const cleanText = normalizeAcademicText(params.text)
  const ls = params.lineSpacing ?? 1.35
  let lines = wrapText(cleanText, params.w, params.fontSize)
  if (params.maxLines && lines.length > params.maxLines) {
    lines = lines.slice(0, params.maxLines)
    const last = lines[lines.length - 1]
    lines[lines.length - 1] = last.length > 2 ? `${last.slice(0, -1)}…` : `${last}…`
  }
  const computedH = Math.max(
    params.h ?? 0,
    lines.length * lineHeightIn(params.fontSize, ls) + 0.06,
  )
  primitives.push({
    kind: 'text',
    id: nextId('txt'),
    nodeId: params.nodeId,
    fieldKey: params.fieldKey,
    x: params.x,
    y: params.y,
    w: params.w,
    h: computedH,
    text: lines.join('\n'),
    lines,
    fontSize: params.fontSize,
    bold: params.bold,
    italic: params.italic,
    mono: params.mono,
    color: params.color,
    align: params.align ?? 'left',
    valign: params.valign ?? 'top',
    lineSpacing: ls,
  })
  return computedH
}

function addBadge(
  primitives: VectorPrimitive[],
  params: {
    x: number
    y: number
    text: string
    bg: string
    color: string
    border?: string
    fontSize?: number
    alignRightFrom?: number
    nodeId?: string
    fieldKey?: string
  },
): { x: number; w: number; h: number } {
  const fs = params.fontSize ?? 8.5
  const textW = measureTextWidthIn(params.text, fs)
  const w = Math.min(3.8, Math.max(0.68, textW + 0.34))
  const h = (fs / 72) * 1.9 + 0.04
  const x = params.alignRightFrom !== undefined ? params.alignRightFrom - w : params.x
  primitives.push({
    kind: 'rect',
    id: nextId('badge_bg'),
    nodeId: params.nodeId,
    fieldKey: params.fieldKey,
    x,
    y: params.y,
    w,
    h,
    radius: h / 2,
    fill: params.bg,
    stroke: params.border,
    strokeWidth: params.border ? 0.6 : 0,
  })
  addText(primitives, {
    x: x + 0.04,
    y: params.y,
    w: w - 0.08,
    h,
    text: params.text,
    fontSize: fs,
    bold: true,
    color: params.color,
    align: 'center',
    valign: 'middle',
    lineSpacing: 1.1,
    nodeId: params.nodeId,
    fieldKey: params.fieldKey,
    maxLines: 1,
  })
  return { x, w, h }
}

function getEmphasisAccent(node: DiagramNode, theme: AcademicTheme): {
  bar: string
  soft: string
  tagText: string
  border: string
  hasCustomColor: boolean
} {
  if (node.color && node.color !== 'auto' && theme.id !== 'mono_print') {
    const spec = NODE_COLOR_SPECS[node.color]
    const mode = theme.isDark ? spec.dark : spec.light
    return {
      bar: mode.bar,
      soft: mode.soft,
      tagText: mode.text,
      border: mode.border,
      hasCustomColor: true,
    }
  }
  if (node.emphasis === 'warning') {
    return {
      bar: theme.warning,
      soft: theme.warningSoft,
      tagText: theme.warningText,
      border: theme.warning,
      hasCustomColor: false,
    }
  }
  if (node.emphasis === 'key') {
    return {
      bar: theme.accent,
      soft: theme.accentSoft,
      tagText: theme.accent,
      border: theme.accent,
      hasCustomColor: false,
    }
  }
  return {
    bar: theme.primary,
    soft: theme.primarySoft,
    tagText: theme.isDark ? theme.primary : theme.primary,
    border: theme.border,
    hasCustomColor: false,
  }
}

function hasCustomMaskFields(node: DiagramNode): boolean {
  return Boolean(node.maskedFields && node.maskedFields.length > 0)
}

/** 判断某卡片是否处于「整卡正文挖空」状态 */
function isWholeCardMasked(node: DiagramNode, opts: LayoutOptions): boolean {
  if (!opts.maskMode) return false
  // 全图逐层遮挡模式下拆分为逐条遮挡，不再合并成一整块，确保点一下消失一层
  if (opts.maskAllLayers) return false
  const wholeKey = `${node.id}::all`
  if (opts.revealedIds?.has(wholeKey) || opts.revealedIds?.has(node.id)) return false
  if (hasCustomMaskFields(node)) {
    return node.maskedFields!.includes('all')
  }
  return Boolean(node.masked)
}

/**
 * 判断卡片内某个精确子项（如 'formula' | 'conclusion' | 'point.0'）是否应挖空。
 * - 若开启全图逐层遮挡（maskAllLayers），所有正文要点/公式/结论均逐条遮挡；
 * - 若老师手动配置了 maskedFields，只挖空选中的精确位置；
 * - 若未配 maskedFields 且 legacyDefault 为 true，则跟随整卡 masked 开关。
 */
function isSlotMasked(
  node: DiagramNode,
  slot: string,
  opts: LayoutOptions,
  legacyDefault = false,
): boolean {
  if (!opts.maskMode) return false
  const maskKey = `${node.id}::${slot}`
  if (opts.revealedIds?.has(maskKey) || opts.revealedIds?.has(node.id)) return false
  if (opts.maskAllLayers) return true
  if (hasCustomMaskFields(node)) {
    return node.maskedFields!.includes('all') || node.maskedFields!.includes(slot)
  }
  return legacyDefault && Boolean(node.masked)
}

function isNodeMasked(node: DiagramNode, opts: LayoutOptions): boolean {
  if (!opts.maskMode) return false
  if (opts.maskAllLayers) return true
  if (hasCustomMaskFields(node)) {
    return node.maskedFields!.some((slot) => isSlotMasked(node, slot, opts))
  }
  return isWholeCardMasked(node, opts)
}

/** 渲染单张结构化学术节点卡片（公共积木，确保所有图型视觉语言高度统一） */
function renderAcademicCard(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  node: DiagramNode,
  box: { x: number; y: number; w: number; h: number },
  theme: AcademicTheme,
  opts: LayoutOptions,
  scale: number,
  extra?: { indexNumber?: number; stripePosition?: 'top' | 'left' },
): void {
  const emp = getEmphasisAccent(node, theme)
  const wholeMasked = isWholeCardMasked(node, opts)
  const masked = isNodeMasked(node, opts)
  const stripe = extra?.stripePosition ?? 'top'
  const padX = 0.16
  const padY = 0.13

  hitboxes.push({
    nodeId: node.id,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    masked,
  })

  const highlightBorder = emp.hasCustomColor || node.emphasis !== 'normal'
  // 卡片主底板
  primitives.push({
    kind: 'rect',
    id: nextId('card'),
    nodeId: node.id,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    radius: 0.08,
    fill: theme.surface,
    stroke: highlightBorder ? emp.border : theme.border,
    strokeWidth: highlightBorder ? 1.35 : 0.9,
  })

  // 强调色带（顶部或左侧极简几何线；按 R2 实证强制纯直角 rect，防 roundRect 细条畸形）
  if (stripe === 'top') {
    primitives.push({
      kind: 'rect',
      id: nextId('stripe'),
      nodeId: node.id,
      x: box.x + 0.08,
      y: box.y,
      w: Math.max(0.2, box.w - 0.16),
      h: 0.055,
      fill: emp.bar,
    })
  } else {
    primitives.push({
      kind: 'rect',
      id: nextId('stripe'),
      nodeId: node.id,
      x: box.x,
      y: box.y + 0.08,
      w: 0.06,
      h: Math.max(0.2, box.h - 0.16),
      fill: emp.bar,
    })
  }

  let curY = box.y + (stripe === 'top' ? padY + 0.04 : padY)
  const innerX = box.x + (stripe === 'left' ? padX + 0.06 : padX)
  const innerW = box.w - padX * 2 - (stripe === 'left' ? 0.06 : 0)

  // 顶部行：可选编号圆标 + 标签胶囊
  const titleFs = 12.5 * scale
  let titleLeftX = innerX
  let titleAvailW = innerW

  if (extra?.indexNumber !== undefined) {
    const r = 0.135 * Math.min(1, scale + 0.06)
    const cx = innerX + r
    const cy = curY + r + 0.01
    primitives.push({
      kind: 'circle',
      id: nextId('num_c'),
      nodeId: node.id,
      cx,
      cy,
      r,
      fill: emp.bar,
    })
    addText(primitives, {
      x: cx - r,
      y: cy - r,
      w: r * 2,
      h: r * 2,
      text: String(extra.indexNumber).padStart(2, '0'),
      fontSize: 8.5 * scale,
      bold: true,
      mono: true,
      color: theme.isDark && emp.bar === theme.primary ? '#0B1219' : '#FFFFFF',
      align: 'center',
      valign: 'middle',
      lineSpacing: 1,
      nodeId: node.id,
      maxLines: 1,
    })
    titleLeftX = innerX + r * 2 + 0.1
    titleAvailW -= r * 2 + 0.1
  }

  if (node.tag) {
    const badge = addBadge(primitives, {
      x: innerX,
      y: curY - 0.01,
      alignRightFrom: innerX + innerW,
      text: node.tag,
      bg: emp.soft,
      color: emp.tagText,
      fontSize: 8 * scale,
      nodeId: node.id,
      fieldKey: `node.${node.id}.tag`,
    })
    titleAvailW = Math.max(0.9, titleAvailW - badge.w - 0.08)
  }

  const titleH = addText(primitives, {
    x: titleLeftX,
    y: curY,
    w: titleAvailW,
    text: node.title,
    fontSize: titleFs,
    bold: true,
    color: theme.text,
    lineSpacing: 1.25,
    nodeId: node.id,
    fieldKey: `node.${node.id}.title`,
    maxLines: 2,
  })
  curY += Math.max(titleH, extra?.indexNumber !== undefined ? 0.28 : 0.22) + 0.05

  // 细分割线
  primitives.push({
    kind: 'line',
    id: nextId('card_div'),
    x1: innerX,
    y1: curY,
    x2: innerX + innerW,
    y2: curY,
    stroke: theme.border,
    strokeWidth: 0.6,
  })
  curY += 0.08

  const bodyTopY = curY
  const remainH = box.y + box.h - bodyTopY - 0.1
  const keepUnder = Boolean(opts.keepContentUnderMasks)

  if (wholeMasked && !keepUnder) {
    primitives.push({
      kind: 'mask',
      id: nextId('mask'),
      nodeId: node.id,
      maskKey: `${node.id}::all`,
      x: innerX,
      y: bodyTopY,
      w: innerW,
      h: Math.max(0.45, remainH),
      radius: 0.06,
      label: '课堂挖空 · 点击揭示要点',
      layer: 0,
    })
    return
  }

  // 公式栏（若有，支持单独精确挖空 'formula'）
  if (node.formula && remainH > 0.35) {
    const formulaFs = 9.5 * scale
    const fLines = wrapText(normalizeAcademicText(node.formula), innerW - 0.18, formulaFs)
    const fh = Math.min(remainH * 0.42, fLines.length * lineHeightIn(formulaFs, 1.25) + 0.1)
    const formulaMasked = !wholeMasked && isSlotMasked(node, 'formula', opts)
    if (!formulaMasked || keepUnder) {
      primitives.push({
        kind: 'rect',
        id: nextId('formula_bg'),
        nodeId: node.id,
        fieldKey: `node.${node.id}.formula`,
        x: innerX,
        y: curY,
        w: innerW,
        h: fh,
        radius: 0.04,
        fill: theme.surfaceAlt,
        stroke: theme.border,
        strokeWidth: 0.5,
      })
      addText(primitives, {
        x: innerX + 0.08,
        y: curY + 0.02,
        w: innerW - 0.16,
        h: fh - 0.04,
        text: node.formula,
        fontSize: formulaFs,
        bold: true,
        mono: true,
        color: theme.isDark ? theme.primary : theme.primary,
        align: 'center',
        valign: 'middle',
        lineSpacing: 1.2,
        nodeId: node.id,
        fieldKey: `node.${node.id}.formula`,
        maxLines: 2,
      })
    }
    if (formulaMasked) {
      primitives.push({
        kind: 'mask',
        id: nextId('mask_formula'),
        nodeId: node.id,
        maskKey: `${node.id}::formula`,
        fieldKey: `node.${node.id}.formula`,
        x: innerX,
        y: curY,
        w: innerW,
        h: Math.max(0.28, fh),
        radius: 0.05,
        label: '公式挖空 · 点击消失',
        layer: 0,
      })
    }
    curY += fh + 0.07
  }

  // 副说明（若有且空间足够）
  if (node.summary && box.y + box.h - curY > 0.35) {
    const sumFs = 9.5 * scale
    const sh = addText(primitives, {
      x: innerX,
      y: curY,
      w: innerW,
      text: node.summary,
      fontSize: sumFs,
      italic: false,
      color: theme.textMuted,
      lineSpacing: 1.28,
      nodeId: node.id,
      fieldKey: `node.${node.id}.summary`,
      maxLines: 2,
    })
    curY += sh + 0.05
  }

  // 分点要点列表（支持单条要点精确挖空 'point.0' / 'point.1'...）
  const bodyFs = 10 * scale
  const bottomLimit = box.y + box.h - 0.08
  const pointLayerBase = node.formula ? 1 : 0
  node.points.forEach((pt, pIdx) => {
    const avail = bottomLimit - curY
    if (avail < lineHeightIn(bodyFs, 1.2)) return
    const maxLines = Math.max(1, Math.floor(avail / lineHeightIn(bodyFs, 1.32)))
    const slot = `point.${pIdx}`
    const ptMasked = !wholeMasked && isSlotMasked(node, slot, opts)
    // 极简几何圆点
    primitives.push({
      kind: 'circle',
      id: nextId('dot'),
      nodeId: node.id,
      cx: innerX + 0.05,
      cy: curY + lineHeightIn(bodyFs, 1.3) * 0.45,
      r: 0.028,
      fill: emp.bar,
    })
    let stepH = 0
    if (!ptMasked || keepUnder) {
      stepH = addText(primitives, {
        x: innerX + 0.13,
        y: curY,
        w: innerW - 0.13,
        text: pt,
        fontSize: bodyFs,
        color: theme.textSecondary,
        lineSpacing: 1.3,
        nodeId: node.id,
        fieldKey: `node.${node.id}.point.${pIdx}`,
        maxLines,
      })
    }
    if (ptMasked) {
      const estLines = Math.min(maxLines, wrapText(normalizeAcademicText(pt), innerW - 0.13, bodyFs).length)
      const mh = keepUnder
        ? Math.min(avail + 0.02, Math.max(0.24, stepH + 0.02))
        : Math.min(avail, Math.max(0.24, estLines * lineHeightIn(bodyFs, 1.3) + 0.04))
      primitives.push({
        kind: 'mask',
        id: nextId('mask_pt'),
        nodeId: node.id,
        maskKey: `${node.id}::${slot}`,
        fieldKey: `node.${node.id}.point.${pIdx}`,
        x: innerX + 0.12,
        y: curY - 0.015,
        w: innerW - 0.12,
        h: mh,
        radius: 0.04,
        label: `要点 ${pIdx + 1} · 点击消失`,
        layer: pointLayerBase + pIdx,
      })
      curY += (keepUnder ? stepH : mh) + 0.045
    } else {
      curY += stepH + 0.045
    }
  })

  if (wholeMasked && keepUnder) {
    primitives.push({
      kind: 'mask',
      id: nextId('mask'),
      nodeId: node.id,
      maskKey: `${node.id}::all`,
      x: innerX - 0.02,
      y: bodyTopY - 0.02,
      w: innerW + 0.04,
      h: Math.max(0.45, remainH + 0.04),
      radius: 0.06,
      label: '课堂挖空 · 点击消失',
      layer: 0,
    })
  }
}

/** 估算一张卡片在给定宽度与缩放下的理想内容高度 */
function estimateCardHeight(node: DiagramNode, w: number, scale: number, hasIndex = false): number {
  const innerW = w - 0.34
  let h = 0.24 // 上下 padding + stripe + divider
  const titleW = node.tag ? Math.max(0.9, innerW - 1.0) : innerW
  const titleLines = wrapText(normalizeAcademicText(node.title), titleW - (hasIndex ? 0.35 : 0), 12.5 * scale)
  h += Math.max(titleLines.length * lineHeightIn(12.5 * scale, 1.25), hasIndex ? 0.28 : 0.22) + 0.12

  if (node.formula) {
    const fl = wrapText(normalizeAcademicText(node.formula), innerW - 0.18, 9.5 * scale)
    h += Math.min(2, fl.length) * lineHeightIn(9.5 * scale, 1.25) + 0.18
  }
  if (node.summary) {
    const sl = wrapText(normalizeAcademicText(node.summary), innerW, 9.5 * scale)
    h += Math.min(2, sl.length) * lineHeightIn(9.5 * scale, 1.28) + 0.08
  }
  for (const pt of node.points) {
    const pl = wrapText(normalizeAcademicText(pt), innerW - 0.14, 10 * scale)
    h += pl.length * lineHeightIn(10 * scale, 1.3) + 0.055
  }
  return Math.max(1.35, h + 0.1)
}

/** 通用顶部标题栏与底部注释 */
function renderHeaderAndFooter(
  primitives: VectorPrimitive[],
  diagram: LessonDiagram,
  meta: LessonMeta,
  theme: AcademicTheme,
  layoutLabel: string,
): void {
  // 左侧瑞士强调竖条（纯直角 rect）
  primitives.push({
    kind: 'rect',
    id: nextId('hdr_bar'),
    x: MARGIN_X,
    y: HEADER_Y + 0.04,
    w: 0.065,
    h: 0.64,
    fill: theme.accent,
  })

  // 右上角元信息胶囊
  const stageText = meta.stage === 'high_school' ? '高中教学' : '大学课程'
  const b1 = addBadge(primitives, {
    x: SLIDE_W - MARGIN_X,
    y: HEADER_Y + 0.06,
    alignRightFrom: SLIDE_W - MARGIN_X,
    text: layoutLabel,
    bg: theme.primarySoft,
    color: theme.isDark ? theme.primary : theme.primary,
    border: theme.border,
    fontSize: 8.5,
  })
  addBadge(primitives, {
    x: b1.x - 0.1,
    y: HEADER_Y + 0.06,
    alignRightFrom: b1.x - 0.1,
    text: `${stageText} · ${meta.subject}`,
    bg: theme.surfaceAlt,
    color: theme.textSecondary,
    border: theme.border,
    fontSize: 8.5,
  })

  // 主标题（长标题自动微调字号，保证完整一行不截断）
  const titleLen = measureTextWidthIn(diagram.title, 20)
  const headerTitleFs = titleLen > 8.6 ? 17 : 20
  addText(primitives, {
    x: MARGIN_X + 0.17,
    y: HEADER_Y + (headerTitleFs < 20 ? 0.04 : 0),
    w: 8.8,
    text: diagram.title,
    fontSize: headerTitleFs,
    bold: true,
    color: theme.text,
    lineSpacing: 1.15,
    fieldKey: 'diagram.title',
    maxLines: 1,
  })

  // 副标题
  addText(primitives, {
    x: MARGIN_X + 0.17,
    y: HEADER_Y + 0.42,
    w: 10.6,
    text: diagram.subtitle,
    fontSize: 10.5,
    color: theme.textMuted,
    lineSpacing: 1.2,
    fieldKey: 'diagram.subtitle',
    maxLines: 1,
  })

  // 顶部分割线
  primitives.push({
    kind: 'line',
    id: nextId('hdr_line'),
    x1: MARGIN_X,
    y1: HEADER_Y + 0.82,
    x2: SLIDE_W - MARGIN_X,
    y2: HEADER_Y + 0.82,
    stroke: theme.border,
    strokeWidth: 0.8,
  })

  // 底部学术注脚
  const footer = diagram.footerNote || `核心命题：${meta.bigIdea}`
  primitives.push({
    kind: 'line',
    id: nextId('ftr_line'),
    x1: MARGIN_X,
    y1: 7.08,
    x2: SLIDE_W - MARGIN_X,
    y2: 7.08,
    stroke: theme.border,
    strokeWidth: 0.5,
  })
  addText(primitives, {
    x: MARGIN_X,
    y: 7.13,
    w: CONTENT_W - 1.8,
    text: footer,
    fontSize: 8.5,
    color: theme.textMuted,
    fieldKey: 'diagram.footerNote',
    maxLines: 1,
  })
  addText(primitives, {
    x: SLIDE_W - MARGIN_X - 1.7,
    y: 7.13,
    w: 1.7,
    text: 'ChalkGrid · 原生矢量',
    fontSize: 8,
    mono: true,
    color: theme.textMuted,
    align: 'right',
    maxLines: 1,
  })
}

/* ======================== 布局 1：知识层级树 ======================== */
function layoutHierarchyTree(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes
  if (nodes.length === 0) return baseScale
  const dir = opts.treeDirection ?? 'top_down'

  if (dir === 'left_right') {
    const rootW = 2.45
    const rootH = Math.min(2.4, Math.max(1.25, CONTENT_H * 0.34))
    const rootX = MARGIN_X
    const rootY = CONTENT_TOP + (CONTENT_H - rootH) / 2

    // 左侧根节点
    primitives.push({
      kind: 'rect',
      id: nextId('root_box'),
      fieldKey: 'diagram.rootConcept',
      x: rootX,
      y: rootY,
      w: rootW,
      h: rootH,
      radius: 0.1,
      fill: theme.primary,
    })
    addText(primitives, {
      x: rootX + 0.16,
      y: rootY + 0.14,
      w: rootW - 0.32,
      h: rootH - 0.28,
      text: diagram.rootConcept || diagram.title,
      fontSize: 14 * baseScale,
      bold: true,
      color: theme.primaryText,
      align: 'center',
      valign: 'middle',
      lineSpacing: 1.3,
      fieldKey: 'diagram.rootConcept',
    })

    const busX = rootX + rootW + 0.36
    const rightX = busX + 0.36
    const rightW = SLIDE_W - MARGIN_X - rightX

    // 决定右侧列数（超过 4 个用 2 列，否则单列）
    const cols = nodes.length > 4 ? 2 : 1
    const rows = Math.ceil(nodes.length / cols)
    const gapX = 0.24
    const gapY = 0.2
    const cardW = (rightW - gapX * (cols - 1)) / cols
    const cardH = (CONTENT_H - gapY * (rows - 1)) / rows

    // 自动适配字体缩放
    let scale = baseScale
    while (scale > 0.72) {
      const maxNeed = Math.max(...nodes.map((n) => estimateCardHeight(n, cardW, scale)))
      if (maxNeed <= cardH + 0.08) break
      scale -= 0.05
    }

    const rootMidY = rootY + rootH / 2
    const placed = nodes.map((node, idx) => {
      const row = Math.floor(idx / cols)
      const col = idx % cols
      const baseCx = rightX + col * (cardW + gapX)
      const baseCy = CONTENT_TOP + row * (cardH + gapY)
      const pos = clampBoxOffset(baseCx, baseCy, cardW, cardH, node, {
        minX: busX + 0.22,
        maxX: SLIDE_W - 0.24,
        minY: CONTENT_TOP,
        maxY: CONTENT_BOTTOM,
      })
      return { node, row, col, x: pos.x, y: pos.y, w: cardW, h: cardH }
    })

    const col0Joints = placed
      .filter((p) => p.col === 0)
      .map((p) => {
        const attachY = p.y + p.h / 2
        const jointX = clamp(
          (busX + p.x) / 2 + (p.node.anchorOffsetX ?? 0),
          busX + 0.05,
          Math.max(busX + 0.06, p.x - 0.12),
        )
        const jointY = clamp(
          attachY + (p.node.anchorOffsetY ?? 0),
          CONTENT_TOP + 0.1,
          CONTENT_BOTTOM - 0.1,
        )
        return { p, attachY, jointX, jointY }
      })

    // 根引出水平线到总线
    addSafeLine(primitives, {
      prefix: 'bus_root',
      x1: rootX + rootW,
      y1: rootMidY,
      x2: busX,
      y2: rootMidY,
      stroke: theme.connector,
      strokeWidth: 1.4,
    })

    // 总线垂直跨度自动跟随所有首列连接触点纵坐标
    const busYs = [rootMidY, ...col0Joints.map((j) => j.jointY)]
    addSafeLine(primitives, {
      prefix: 'bus_v',
      x1: busX,
      y1: Math.min(...busYs),
      x2: busX,
      y2: Math.max(...busYs),
      stroke: theme.connector,
      strokeWidth: 1.4,
    })

    // 渲染首列连接线与触点
    for (const item of col0Joints) {
      addHorizontalBranchConnector(
        primitives,
        'bus_branch',
        busX,
        item.jointX,
        item.jointY,
        item.p.x - 0.03,
        item.attachY,
        theme.connector,
        1.3,
        true,
      )
      handles.push({
        id: `hdl_${item.p.node.id}`,
        nodeId: item.p.node.id,
        axis: 'xy',
        x: item.jointX,
        y: item.jointY,
        color: getEmphasisAccent(item.p.node, theme).bar,
        label: '拖动连接触点调整折线（双击复位）',
      })
    }

    // 渲染第二列与首列之间的动态虚线连接与触点
    placed.forEach((p, idx) => {
      if (p.col > 0 && idx > 0) {
        const prev = placed[idx - 1]
        const conn = addBetweenBoxesConnector(primitives, {
          prefix: 'bus_col',
          from: prev,
          to: p,
          anchorOffsetX: p.node.anchorOffsetX,
          anchorOffsetY: p.node.anchorOffsetY,
          preferAxis: 'h',
          stroke: theme.connector,
          strokeWidth: 1.15,
          dash: 'dash',
          arrowEnd: true,
        })
        handles.push({
          id: `hdl_${p.node.id}`,
          nodeId: p.node.id,
          axis: 'xy',
          x: conn.hx,
          y: conn.hy,
          color: getEmphasisAccent(p.node, theme).bar,
          label: '拖动虚线衔接触点（双击复位）',
        })
      }
    })

    // 最后渲染卡片保证连线干净垫在卡片下方
    for (const p of placed) {
      renderAcademicCard(
        primitives,
        hitboxes,
        p.node,
        { x: p.x, y: p.y, w: p.w, h: p.h },
        theme,
        opts,
        scale,
        { stripePosition: 'left' },
      )
    }

    return scale
  }

  // 默认：自上而下树（Top-Down）
  const rootW = Math.min(5.2, Math.max(3.1, measureTextWidthIn(diagram.rootConcept, 14) + 0.9))
  const rootH = 0.68
  const rootX = (SLIDE_W - rootW) / 2
  const rootY = CONTENT_TOP + 0.04

  primitives.push({
    kind: 'rect',
    id: nextId('root_box'),
    fieldKey: 'diagram.rootConcept',
    x: rootX,
    y: rootY,
    w: rootW,
    h: rootH,
    radius: 0.1,
    fill: theme.primary,
  })
  addText(primitives, {
    x: rootX + 0.18,
    y: rootY + 0.04,
    w: rootW - 0.36,
    h: rootH - 0.08,
    text: diagram.rootConcept || diagram.title,
    fontSize: 13.5 * baseScale,
    bold: true,
    color: theme.primaryText,
    align: 'center',
    valign: 'middle',
    fieldKey: 'diagram.rootConcept',
    maxLines: 2,
  })

  // 节点网格：<=4 单行，5~6 两行
  const rowCount = nodes.length > 4 ? 2 : 1
  const topRowCount = rowCount === 1 ? nodes.length : Math.ceil(nodes.length / 2)
  const botRowCount = rowCount === 1 ? 0 : nodes.length - topRowCount

  const busY = rootY + rootH + 0.24
  const cardsTopY = busY + 0.26
  const availH = CONTENT_BOTTOM - cardsTopY
  const gapX = 0.22
  const gapY = 0.28
  const cardH = rowCount === 1 ? Math.min(4.3, availH) : (availH - gapY) / 2

  const topCardW = (CONTENT_W - gapX * (topRowCount - 1)) / topRowCount
  let scale = baseScale
  while (scale > 0.72) {
    const maxNeed = Math.max(...nodes.map((n) => estimateCardHeight(n, topCardW, scale)))
    if (maxNeed <= cardH + 0.1) break
    scale -= 0.05
  }

  // 根向下连总线
  const rootMidX = SLIDE_W / 2
  addSafeLine(primitives, {
    prefix: 'tree_stem',
    x1: rootMidX,
    y1: rootY + rootH,
    x2: rootMidX,
    y2: busY,
    stroke: theme.connector,
    strokeWidth: 1.5,
  })

  // 第一行位置与动态总线
  const row1Items = Array.from({ length: topRowCount }, (_, i) => {
    const node = nodes[i]
    const baseCx = MARGIN_X + i * (topCardW + gapX)
    const pos = clampBoxOffset(baseCx, cardsTopY, topCardW, cardH, node, {
      minX: 0.24,
      maxX: SLIDE_W - 0.24,
      minY: busY + 0.18,
      maxY: CONTENT_BOTTOM,
    })
    const attachX = pos.x + topCardW / 2
    const jointX = clamp(attachX + (node.anchorOffsetX ?? 0), 0.35, SLIDE_W - 0.35)
    const jointY = clamp(
      (busY + pos.y) / 2 + (node.anchorOffsetY ?? 0),
      busY + 0.04,
      Math.max(busY + 0.05, pos.y - 0.12),
    )
    return { node, x: pos.x, y: pos.y, w: topCardW, h: cardH, attachX, jointX, jointY }
  })

  const row1Xs = [rootMidX, ...row1Items.map((it) => it.jointX)]
  addSafeLine(primitives, {
    prefix: 'tree_bus_1',
    x1: Math.min(...row1Xs),
    y1: busY,
    x2: Math.max(...row1Xs),
    y2: busY,
    stroke: theme.connector,
    strokeWidth: 1.4,
  })

  for (const it of row1Items) {
    addVerticalDropConnector(
      primitives,
      'tree_drop_1',
      busY,
      it.jointX,
      it.jointY,
      it.attachX,
      it.y - 0.03,
      theme.connector,
      1.3,
      true,
    )
    handles.push({
      id: `hdl_${it.node.id}`,
      nodeId: it.node.id,
      axis: 'xy',
      x: it.jointX,
      y: it.jointY,
      color: getEmphasisAccent(it.node, theme).bar,
      label: '拖动连接触点调整折线（双击复位）',
    })
  }

  // 若有第二行（5~6 节点），先绘制第二行总线与连线再渲染第一行卡片，避免中轴虚线压在第一行中卡文字上
  let row2Items: typeof row1Items = []
  if (botRowCount > 0) {
    const botY = cardsTopY + cardH + gapY
    const botCardW = (CONTENT_W - gapX * (botRowCount - 1)) / botRowCount
    const midBusY = cardsTopY + cardH + gapY / 2

    row2Items = Array.from({ length: botRowCount }, (_, j) => {
      const node = nodes[topRowCount + j]
      const baseCx = MARGIN_X + j * (botCardW + gapX)
      const pos = clampBoxOffset(baseCx, botY, botCardW, cardH, node, {
        minX: 0.24,
        maxX: SLIDE_W - 0.24,
        minY: midBusY + 0.12,
        maxY: CONTENT_BOTTOM,
      })
      const attachX = pos.x + botCardW / 2
      const jointX = clamp(attachX + (node.anchorOffsetX ?? 0), 0.35, SLIDE_W - 0.35)
      const jointY = clamp(
        (midBusY + pos.y) / 2 + (node.anchorOffsetY ?? 0),
        midBusY + 0.02,
        Math.max(midBusY + 0.025, pos.y - 0.07),
      )
      return { node, x: pos.x, y: pos.y, w: botCardW, h: cardH, attachX, jointX, jointY }
    })

    // 从中央向下延伸至第二行总线（干净垫在第一行卡片下方）
    addSafeLine(primitives, {
      prefix: 'tree_mid_stem',
      x1: rootMidX,
      y1: busY,
      x2: rootMidX,
      y2: midBusY,
      stroke: theme.connector,
      strokeWidth: 1.1,
      dash: 'dash',
    })

    const row2Xs = [rootMidX, ...row2Items.map((it) => it.jointX)]
    addSafeLine(primitives, {
      prefix: 'tree_bus_2',
      x1: Math.min(...row2Xs),
      y1: midBusY,
      x2: Math.max(...row2Xs),
      y2: midBusY,
      stroke: theme.connector,
      strokeWidth: 1.3,
    })

    for (const it of row2Items) {
      addVerticalDropConnector(
        primitives,
        'tree_drop_2',
        midBusY,
        it.jointX,
        it.jointY,
        it.attachX,
        it.y - 0.03,
        theme.connector,
        1.3,
        true,
      )
      handles.push({
        id: `hdl_${it.node.id}`,
        nodeId: it.node.id,
        axis: 'xy',
        x: it.jointX,
        y: it.jointY,
        color: getEmphasisAccent(it.node, theme).bar,
        label: '拖动连接触点调整折线（双击复位）',
      })
    }
  }

  for (const it of row1Items) {
    renderAcademicCard(
      primitives,
      hitboxes,
      it.node,
      { x: it.x, y: it.y, w: it.w, h: it.h },
      theme,
      opts,
      scale,
      { stripePosition: 'top' },
    )
  }

  for (const it of row2Items) {
    renderAcademicCard(
      primitives,
      hitboxes,
      it.node,
      { x: it.x, y: it.y, w: it.w, h: it.h },
      theme,
      opts,
      scale,
      { stripePosition: 'top' },
    )
  }

  return scale
}

/* ======================== 布局 2：因果/机制推导链 ======================== */
function layoutLogicFlow(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes
  if (nodes.length === 0) return baseScale

  const twoRows = nodes.length > 4
  const row1Count = twoRows ? Math.ceil(nodes.length / 2) : nodes.length
  const row2Count = twoRows ? nodes.length - row1Count : 0

  const arrowGap = 0.44
  const rowGap = 0.48
  const cardW1 = (CONTENT_W - arrowGap * (row1Count - 1)) / row1Count
  const cardH = twoRows ? (CONTENT_H - rowGap - 0.16) / 2 : Math.min(4.7, CONTENT_H - 0.4)
  const startY = twoRows ? CONTENT_TOP + 0.08 : CONTENT_TOP + (CONTENT_H - cardH) / 2
  const row2Y = startY + cardH + rowGap
  const cardW2 = row2Count > 0 ? (CONTENT_W - arrowGap * (row2Count - 1)) / row2Count : cardW1

  let scale = baseScale
  while (scale > 0.72) {
    const maxNeed = Math.max(...nodes.map((n) => estimateCardHeight(n, cardW1, scale, true)))
    if (maxNeed <= cardH + 0.08) break
    scale -= 0.05
  }

  // 先计算全部卡片自由拖拽后的绝对位置
  const placed = nodes.map((node, idx) => {
    const isRow1 = idx < row1Count
    const colIdx = isRow1 ? idx : idx - row1Count
    const w = isRow1 ? cardW1 : cardW2
    const baseCx = MARGIN_X + colIdx * (w + arrowGap)
    const baseCy = isRow1 ? startY : row2Y
    const pos = clampBoxOffset(baseCx, baseCy, w, cardH, node)
    return { node, idx, row: isRow1 ? 0 : 1, x: pos.x, y: pos.y, w, h: cardH }
  })

  // 先绘制动态连接箭头与可拖触点（垫在卡片之下）
  for (let i = 0; i < placed.length - 1; i += 1) {
    const prev = placed[i]
    const curr = placed[i + 1]

    if (prev.row === curr.row) {
      const conn = addBetweenBoxesConnector(primitives, {
        prefix: prev.row === 0 ? 'flow_arr' : 'flow_arr2',
        from: prev,
        to: curr,
        anchorOffsetX: prev.node.anchorOffsetX,
        anchorOffsetY: prev.node.anchorOffsetY,
        preferAxis: 'h',
        stroke: theme.accent,
        strokeWidth: 1.8,
        arrowEnd: true,
      })
      handles.push({
        id: `hdl_${prev.node.id}`,
        nodeId: prev.node.id,
        axis: 'xy',
        x: conn.hx,
        y: conn.hy,
        color: theme.accent,
        label: '拖动箭头连接触点（双击复位）',
      })
      if (prev.node.nextLabel) {
        const lblW = Math.max(arrowGap + 0.24, measureTextWidthIn(prev.node.nextLabel, 8 * scale) + 0.16)
        const lx = clamp(conn.labelX - lblW / 2, 0.24, SLIDE_W - 0.24 - lblW)
        const ly = clamp(conn.labelY, CONTENT_TOP, CONTENT_BOTTOM - 0.24)
        addText(primitives, {
          x: lx,
          y: ly,
          w: lblW,
          text: prev.node.nextLabel,
          fontSize: 8 * scale,
          bold: true,
          color: theme.accent,
          align: 'center',
          nodeId: prev.node.id,
          fieldKey: `node.${prev.node.id}.nextLabel`,
          maxLines: 1,
        })
      }
    } else {
      // 上行末卡 -> 下行首卡的正交换行桥（支持拖触点上下移动折桥、左右移动连接词）
      const lastTopMidX = prev.x + prev.w / 2
      const firstBotMidX = curr.x + curr.w / 2
      const gapTop = prev.y + prev.h + 0.08
      const gapBot = curr.y - 0.14
      const baseBridgeY = (prev.y + prev.h + curr.y) / 2
      const bridgeY =
        gapBot >= gapTop
          ? clamp(baseBridgeY + (prev.node.anchorOffsetY ?? 0), gapTop, gapBot)
          : clamp(baseBridgeY, CONTENT_TOP + 0.14, CONTENT_BOTTOM - 0.14)
      const minBx = Math.min(lastTopMidX, firstBotMidX)
      const maxBx = Math.max(lastTopMidX, firstBotMidX)
      const bridgeMidX =
        maxBx - minBx > 0.5
          ? clamp((minBx + maxBx) / 2 + (prev.node.anchorOffsetX ?? 0), minBx + 0.2, maxBx - 0.2)
          : clamp((minBx + maxBx) / 2 + (prev.node.anchorOffsetX ?? 0), 0.5, SLIDE_W - 0.5)

      const bridgeStartY = bridgeY >= prev.y + prev.h / 2 ? prev.y + prev.h : prev.y
      const bridgeEndY = bridgeY <= curr.y + curr.h / 2 ? curr.y - 0.03 : curr.y + curr.h + 0.03

      addSafeLine(primitives, {
        prefix: 'flow_turn_1',
        x1: lastTopMidX,
        y1: bridgeStartY,
        x2: lastTopMidX,
        y2: bridgeY,
        stroke: theme.accent,
        strokeWidth: 1.6,
      })
      addSafeLine(primitives, {
        prefix: 'flow_turn_2',
        x1: lastTopMidX,
        y1: bridgeY,
        x2: firstBotMidX,
        y2: bridgeY,
        stroke: theme.accent,
        strokeWidth: 1.6,
      })
      addSafeLine(primitives, {
        prefix: 'flow_turn_3',
        x1: firstBotMidX,
        y1: bridgeY,
        x2: firstBotMidX,
        y2: bridgeEndY,
        stroke: theme.accent,
        strokeWidth: 1.6,
        arrowEnd: true,
      })
      let handleX = bridgeMidX
      if (prev.node.nextLabel) {
        const estBadgeW = Math.min(3.8, Math.max(0.68, measureTextWidthIn(prev.node.nextLabel, 8 * scale) + 0.34))
        const badgeX = clamp(bridgeMidX - estBadgeW / 2, 0.24, SLIDE_W - 0.24 - estBadgeW)
        addBadge(primitives, {
          x: badgeX,
          y: clamp(bridgeY - 0.12, CONTENT_TOP, CONTENT_BOTTOM - 0.3),
          text: prev.node.nextLabel,
          bg: theme.accentSoft,
          color: theme.accent,
          border: theme.accent,
          fontSize: 8 * scale,
          nodeId: prev.node.id,
          fieldKey: `node.${prev.node.id}.nextLabel`,
        })
        // 触点错开连接词胶囊左侧，避免与点图改字热区重叠
        handleX = clamp(badgeX - 0.16, 0.35, SLIDE_W - 0.35)
      }
      handles.push({
        id: `hdl_${prev.node.id}`,
        nodeId: prev.node.id,
        axis: 'xy',
        x: handleX,
        y: bridgeY,
        color: theme.accent,
        label: '拖动调整换行连接桥位置（双击复位）',
      })
    }
  }

  // 再绘制全部卡片
  for (const p of placed) {
    renderAcademicCard(
      primitives,
      hitboxes,
      p.node,
      { x: p.x, y: p.y, w: p.w, h: p.h },
      theme,
      opts,
      scale,
      { indexNumber: p.idx + 1, stripePosition: 'top' },
    )
  }

  return scale
}

/* ======================== 布局 3：概念辨析矩阵 ======================== */
function parsePointDim(pt: string): { dim: string | null; val: string } {
  const m = pt.match(/^([^：:]{1,10})[：:]\s*(.+)$/)
  if (m) {
    return { dim: m[1].trim(), val: m[2].trim() }
  }
  return { dim: null, val: pt }
}

function layoutCompareMatrix(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes.slice(0, 6)
  if (nodes.length === 0) return baseScale

  // 检测是否适合结构化行列矩阵
  const parsedCols = nodes.map((n) => n.points.map(parsePointDim))
  const dimOrder: string[] = []
  let hasExplicitDims = false
  for (const col of parsedCols) {
    for (const item of col) {
      if (item.dim) {
        hasExplicitDims = true
        if (!dimOrder.includes(item.dim)) dimOrder.push(item.dim)
      }
    }
  }

  const rowLabels = hasExplicitDims
    ? dimOrder.slice(0, 5)
    : Array.from(
        { length: Math.min(4, Math.max(2, ...nodes.map((n) => n.points.length))) },
        (_, i) => `核心维度 0${i + 1}`,
      )

  const dimColW = nodes.length >= 6 ? 1.48 : 1.68
  const colGap = 0.08
  const dataW = CONTENT_W - dimColW - colGap
  const colW = (dataW - colGap * (nodes.length - 1)) / nodes.length

  const headerH = 0.88
  const bodyTop = CONTENT_TOP + headerH + 0.08
  const bodyH = CONTENT_BOTTOM - bodyTop - 0.08
  const rowCount = rowLabels.length
  const rowH = bodyH / Math.max(1, rowCount)

  let scale = Math.min(baseScale, nodes.length >= 6 ? 0.86 : 1.0)
  while (scale > 0.72) {
    const minRowNeed = 0.65 * scale
    if (rowH >= minRowNeed) break
    scale -= 0.05
  }

  // 左上角表头角块
  primitives.push({
    kind: 'rect',
    id: nextId('mtx_corner'),
    x: MARGIN_X,
    y: CONTENT_TOP,
    w: dimColW,
    h: headerH,
    radius: 0.06,
    fill: theme.surfaceAlt,
    stroke: theme.border,
    strokeWidth: 0.8,
  })
  addText(primitives, {
    x: MARGIN_X + 0.1,
    y: CONTENT_TOP + 0.1,
    w: dimColW - 0.2,
    h: headerH - 0.2,
    text: '辨析维度',
    fontSize: 11 * scale,
    bold: true,
    color: theme.textSecondary,
    align: 'center',
    valign: 'middle',
  })

  // 计算各列位置（支持安全横向/纵向微调）
  const colFullH = CONTENT_BOTTOM - CONTENT_TOP - 0.08
  const colPositions = nodes.map((node, cIdx) => {
    const baseCx = MARGIN_X + dimColW + colGap + cIdx * (colW + colGap)
    return clampBoxOffset(baseCx, CONTENT_TOP, colW, colFullH, node, {
      minX: MARGIN_X + dimColW + 0.04,
      maxX: SLIDE_W - 0.24,
      minY: CONTENT_TOP,
      maxY: CONTENT_BOTTOM,
    })
  })

  // 各对比对象列头
  nodes.forEach((node, cIdx) => {
    const emp = getEmphasisAccent(node, theme)
    const { x: cx, y: colTopY } = colPositions[cIdx]
    const masked = isNodeMasked(node, opts)

    hitboxes.push({
      nodeId: node.id,
      x: cx,
      y: colTopY,
      w: colW,
      h: colFullH,
      masked,
    })

    const isAccentCol = emp.hasCustomColor || node.emphasis !== 'normal'
    primitives.push({
      kind: 'rect',
      id: nextId('mtx_col_hdr'),
      nodeId: node.id,
      x: cx,
      y: colTopY,
      w: colW,
      h: headerH,
      radius: 0.06,
      fill: isAccentCol ? emp.bar : theme.primary,
    })

    const hdrTextColor =
      theme.isDark && (isAccentCol ? emp.bar === theme.primary : true)
        ? '#0B1219'
        : '#FFFFFF'

    addText(primitives, {
      x: cx + 0.12,
      y: colTopY + 0.1,
      w: colW - 0.24,
      text: node.title,
      fontSize: 12.5 * scale,
      bold: true,
      color: hdrTextColor,
      align: 'center',
      maxLines: 1,
      nodeId: node.id,
      fieldKey: `node.${node.id}.title`,
    })
    const sub = node.formula || node.summary || node.tag || ''
    const subFieldKey = node.formula
      ? `node.${node.id}.formula`
      : node.summary
        ? `node.${node.id}.summary`
        : `node.${node.id}.tag`
    if (sub) {
      addText(primitives, {
        x: cx + 0.12,
        y: colTopY + 0.46,
        w: colW - 0.24,
        text: sub,
        fontSize: 8.8 * scale,
        mono: Boolean(node.formula),
        color: hdrTextColor,
        align: 'center',
        maxLines: 1,
        nodeId: node.id,
        fieldKey: subFieldKey,
      })
    }
  })

  // 逐行渲染网格单元
  rowLabels.forEach((label, rIdx) => {
    const ry = bodyTop + rIdx * rowH
    const rowBg = rIdx % 2 === 0 ? theme.surface : theme.surfaceAlt

    // 行维度标签
    primitives.push({
      kind: 'rect',
      id: nextId('mtx_dim'),
      x: MARGIN_X,
      y: ry + 0.02,
      w: dimColW,
      h: rowH - 0.06,
      radius: 0.05,
      fill: theme.primarySoft,
      stroke: theme.border,
      strokeWidth: 0.7,
    })
    addText(primitives, {
      x: MARGIN_X + 0.1,
      y: ry + 0.06,
      w: dimColW - 0.2,
      h: rowH - 0.14,
      text: label,
      fontSize: 10.5 * scale,
      bold: true,
      color: theme.isDark ? theme.primary : theme.primary,
      align: 'center',
      valign: 'middle',
      maxLines: 2,
    })

    // 各列数据单元
    nodes.forEach((node, cIdx) => {
      const { x: cx, dy: colDy } = colPositions[cIdx]
      const cellY = ry + colDy

      let cellText = '—'
      let cellPointIdx = rIdx
      if (hasExplicitDims) {
        const hitIdx = parsedCols[cIdx].findIndex((p) => p.dim === label)
        if (hitIdx !== -1) {
          cellText = parsedCols[cIdx][hitIdx].val
          cellPointIdx = hitIdx
        } else if (parsedCols[cIdx][rIdx]) {
          cellText = parsedCols[cIdx][rIdx].val
          cellPointIdx = rIdx
        }
      } else if (node.points[rIdx]) {
        cellText = node.points[rIdx]
      }

      const cellFieldKey = `node.${node.id}.point.${cellPointIdx}`

      primitives.push({
        kind: 'rect',
        id: nextId('mtx_cell'),
        nodeId: node.id,
        fieldKey: cellFieldKey,
        x: cx,
        y: cellY + 0.02,
        w: colW,
        h: rowH - 0.06,
        radius: 0.05,
        fill: rowBg,
        stroke: theme.border,
        strokeWidth: 0.7,
      })

      const cellSlot = `point.${cellPointIdx}`
      const cellMasked = isSlotMasked(node, cellSlot, opts, true)
      const keepUnder = Boolean(opts.keepContentUnderMasks)
      if (!cellMasked || keepUnder) {
        addText(primitives, {
          x: cx + 0.14,
          y: cellY + 0.08,
          w: colW - 0.28,
          h: rowH - 0.18,
          text: cellText,
          fontSize: 10 * scale,
          color: theme.textSecondary,
          valign: 'middle',
          lineSpacing: 1.3,
          nodeId: node.id,
          fieldKey: cellFieldKey,
          maxLines: Math.max(2, Math.floor((rowH - 0.18) / lineHeightIn(10 * scale, 1.3))),
        })
      }
      if (cellMasked) {
        primitives.push({
          kind: 'mask',
          id: nextId('mtx_mask'),
          nodeId: node.id,
          maskKey: `${node.id}::${cellSlot}`,
          fieldKey: cellFieldKey,
          x: cx + 0.05,
          y: cellY + 0.05,
          w: colW - 0.1,
          h: Math.max(0.32, rowH - 0.12),
          radius: 0.04,
          label: '点击消失',
          layer: rIdx,
        })
      }
    })
  })

  return scale
}

/* ======================== 布局 4：演进时间轴 ======================== */
function layoutTimelineEvo(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes.slice(0, 6)
  if (nodes.length === 0) return baseScale

  const axisY = CONTENT_TOP + CONTENT_H / 2
  // 水平主轴线
  primitives.push({
    kind: 'line',
    id: nextId('tl_axis'),
    x1: MARGIN_X,
    y1: axisY,
    x2: SLIDE_W - MARGIN_X,
    y2: axisY,
    stroke: theme.primary,
    strokeWidth: 2.2,
    arrowEnd: true,
  })

  const n = nodes.length
  const usableW = CONTENT_W - 0.4
  const stepX = n === 1 ? 0 : usableW / n
  // 上下交错，卡片宽度可比步距更宽（因为上下错开不会碰撞！）
  const cardW = Math.min(3.55, Math.max(2.3, n <= 3 ? usableW / n - 0.22 : (usableW / Math.ceil(n / 2)) - 0.28))
  const cardH = (CONTENT_H - 0.92) / 2 // 约 2.4 in

  let scale = baseScale
  while (scale > 0.72) {
    const maxNeed = Math.max(...nodes.map((nd) => estimateCardHeight(nd, cardW, scale)))
    if (maxNeed <= cardH + 0.1) break
    scale -= 0.05
  }

  const placed = nodes.map((node, idx) => {
    const baseCenterX = MARGIN_X + 0.2 + stepX * (idx + 0.5)
    const isTop = idx % 2 === 0
    const baseCx = clamp(baseCenterX - cardW / 2, MARGIN_X, SLIDE_W - MARGIN_X - cardW)
    const baseCy = isTop ? CONTENT_TOP + 0.04 : axisY + 0.44
    const pos = clampBoxOffset(baseCx, baseCy, cardW, cardH, node)
    const defaultAttachOffset = clamp(baseCenterX - baseCx, 0.2, cardW - 0.2)
    const jointX = clamp(
      baseCenterX + (node.anchorOffsetX ?? 0),
      MARGIN_X + 0.2,
      SLIDE_W - MARGIN_X - 0.34,
    )
    return { node, idx, x: pos.x, y: pos.y, jointX, defaultAttachOffset }
  })

  // 先绘制引导连线、主轴圆点与年代胶囊
  for (const item of placed) {
    const { node, idx, x: cx, y: cy, jointX, defaultAttachOffset } = item
    const emp = getEmphasisAccent(node, theme)
    const isAboveAxis = cy + cardH / 2 <= axisY
    const cardAttachX = clamp(cx + defaultAttachOffset, cx + 0.2, cx + cardW - 0.2)
    const cardEdgeY = isAboveAxis ? cy + cardH : cy

    // 动态引导虚线（卡片横移或拖动时间轴圆点时自动正交折线跟随）
    if (Math.abs(cardAttachX - jointX) <= 0.015) {
      addSafeLine(primitives, {
        prefix: 'tl_stem',
        x1: jointX,
        y1: cardEdgeY,
        x2: jointX,
        y2: axisY,
        stroke: emp.bar,
        strokeWidth: 1.35,
        dash: 'dash',
      })
    } else {
      const midY = (cardEdgeY + axisY) / 2
      addSafeLine(primitives, {
        prefix: 'tl_stem_a',
        x1: cardAttachX,
        y1: cardEdgeY,
        x2: cardAttachX,
        y2: midY,
        stroke: emp.bar,
        strokeWidth: 1.35,
        dash: 'dash',
      })
      addSafeLine(primitives, {
        prefix: 'tl_stem_b',
        x1: cardAttachX,
        y1: midY,
        x2: jointX,
        y2: midY,
        stroke: emp.bar,
        strokeWidth: 1.35,
        dash: 'dash',
      })
      addSafeLine(primitives, {
        prefix: 'tl_stem_c',
        x1: jointX,
        y1: midY,
        x2: jointX,
        y2: axisY,
        stroke: emp.bar,
        strokeWidth: 1.35,
        dash: 'dash',
      })
    }

    // 主轴可拖动里程碑圆点
    primitives.push({
      kind: 'circle',
      id: nextId('tl_dot_outer'),
      nodeId: node.id,
      cx: jointX,
      cy: axisY,
      r: 0.11,
      fill: theme.bg,
      stroke: emp.bar,
      strokeWidth: 2.2,
    })
    primitives.push({
      kind: 'circle',
      id: nextId('tl_dot_inner'),
      nodeId: node.id,
      cx: jointX,
      cy: axisY,
      r: 0.048,
      fill: emp.bar,
    })

    handles.push({
      id: `hdl_${node.id}`,
      nodeId: node.id,
      axis: 'x',
      x: jointX,
      y: axisY,
      color: emp.bar,
      label: '左右拖动时间轴里程碑触点（双击复位）',
      alwaysVisible: true,
    })

    // 年代/阶段胶囊（跟随里程碑触点沿轴移动，留足与里程碑触点热区的安全间距）
    const stageText = node.stageLabel || `阶段 0${idx + 1}`
    const pillW = Math.min(1.6, Math.max(0.92, measureTextWidthIn(stageText, 8.8 * scale) + 0.26))
    const pillY = isAboveAxis ? axisY + 0.18 : axisY - 0.44
    addBadge(primitives, {
      x: clamp(jointX - pillW / 2, MARGIN_X, SLIDE_W - MARGIN_X - pillW),
      y: pillY,
      text: stageText,
      bg: emp.bar,
      color: theme.isDark && emp.bar === theme.primary ? '#0B1219' : '#FFFFFF',
      fontSize: 8.8 * scale,
      nodeId: node.id,
      fieldKey: `node.${node.id}.stageLabel`,
    })
  }

  for (const item of placed) {
    renderAcademicCard(
      primitives,
      hitboxes,
      item.node,
      { x: item.x, y: item.y, w: cardW, h: cardH },
      theme,
      opts,
      scale,
      { stripePosition: 'top' },
    )
  }

  return scale
}

/* ======================== 布局 5：课堂主板书结构 ======================== */
function layoutBoardStructure(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes
  const sideNotes: BoardSideNote[] = diagram.boardSideNotes ?? []

  const gapCols = 0.26
  const leftW = CONTENT_W * 0.66
  const rightX = MARGIN_X + leftW + gapCols
  const rightW = CONTENT_W - leftW - gapCols

  // 左侧主板书外框架
  primitives.push({
    kind: 'rect',
    id: nextId('board_main_frame'),
    x: MARGIN_X,
    y: CONTENT_TOP,
    w: leftW,
    h: CONTENT_H,
    radius: 0.1,
    fill: theme.surfaceAlt,
    stroke: theme.border,
    strokeWidth: 0.9,
  })
  addBadge(primitives, {
    x: MARGIN_X + 0.16,
    y: CONTENT_TOP + 0.12,
    text: `主板书 · ${diagram.rootConcept || '核心脉络'}`,
    bg: theme.primary,
    color: theme.primaryText,
    fontSize: 9,
    fieldKey: 'diagram.rootConcept',
  })

  // 右侧副板书外框架
  primitives.push({
    kind: 'rect',
    id: nextId('board_side_frame'),
    x: rightX,
    y: CONTENT_TOP,
    w: rightW,
    h: CONTENT_H,
    radius: 0.1,
    fill: theme.surfaceAlt,
    stroke: theme.border,
    strokeWidth: 0.9,
    dash: 'dash',
  })
  addBadge(primitives, {
    x: rightX + 0.16,
    y: CONTENT_TOP + 0.12,
    text: '副板书 · 公式 / 易错 / 典例',
    bg: theme.accentSoft,
    color: theme.accent,
    border: theme.accent,
    fontSize: 9,
  })

  // 左侧内部卡片排版（<=3 竖排递进带箭头；>=4 两列网格带序号）
  const innerTop = CONTENT_TOP + 0.54
  const innerH = CONTENT_H - 0.68
  const innerX = MARGIN_X + 0.16
  const innerW = leftW - 0.32

  const cols = nodes.length >= 4 ? 2 : 1
  const rows = Math.ceil(nodes.length / cols)
  const cGapX = cols === 2 ? 0.24 : 0.18
  const cGapY = cols === 1 ? 0.24 : 0.2
  const cardW = (innerW - cGapX * (cols - 1)) / cols
  const cardH = (innerH - cGapY * (rows - 1)) / Math.max(1, rows)

  let scale = baseScale
  while (scale > 0.72) {
    const maxNeed = Math.max(...nodes.map((n) => estimateCardHeight(n, cardW, scale, true)))
    if (maxNeed <= cardH + 0.12) break
    scale -= 0.05
  }

  const placed = nodes.map((node, idx) => {
    const r = Math.floor(idx / cols)
    const c = idx % cols
    const baseCx = innerX + c * (cardW + cGapX)
    const baseCy = innerTop + r * (cardH + cGapY)
    const pos = clampBoxOffset(baseCx, baseCy, cardW, cardH, node, {
      minX: MARGIN_X + 0.08,
      maxX: MARGIN_X + leftW - 0.08,
      minY: innerTop - 0.04,
      maxY: CONTENT_BOTTOM - 0.08,
    })
    return { node, idx, x: pos.x, y: pos.y, w: cardW, h: cardH }
  })

  // 卡片间动态递进箭头 + 可拖触点（单列竖向递进；双列行内横向递进 + 末行单卡竖向衔接）
  if (cols === 1) {
    for (let idx = 0; idx < placed.length - 1; idx += 1) {
      const prev = placed[idx]
      const curr = placed[idx + 1]
      const conn = addBetweenBoxesConnector(primitives, {
        prefix: 'board_arr',
        from: prev,
        to: curr,
        anchorOffsetX: prev.node.anchorOffsetX,
        anchorOffsetY: prev.node.anchorOffsetY,
        preferAxis: 'v',
        stroke: theme.connector,
        strokeWidth: 1.5,
        arrowEnd: true,
      })
      handles.push({
        id: `hdl_${prev.node.id}`,
        nodeId: prev.node.id,
        axis: 'xy',
        x: conn.hx,
        y: conn.hy,
        color: theme.connector,
        label: '拖动板书箭头的连接触点（双击复位）',
      })
    }
  } else {
    for (let idx = 0; idx < placed.length; idx += 2) {
      if (idx + 1 < placed.length) {
        const leftCard = placed[idx]
        const rightCard = placed[idx + 1]
        const conn = addBetweenBoxesConnector(primitives, {
          prefix: 'board_arr_h',
          from: leftCard,
          to: rightCard,
          anchorOffsetX: leftCard.node.anchorOffsetX,
          anchorOffsetY: leftCard.node.anchorOffsetY,
          preferAxis: 'h',
          stroke: theme.connector,
          strokeWidth: 1.4,
          arrowEnd: true,
        })
        handles.push({
          id: `hdl_${leftCard.node.id}`,
          nodeId: leftCard.node.id,
          axis: 'xy',
          x: conn.hx,
          y: conn.hy,
          color: theme.connector,
          label: '拖动板书箭头的连接触点（双击复位）',
        })
      } else if (idx >= 2) {
        const upperCard = placed[idx - 2]
        const loneCard = placed[idx]
        const conn = addBetweenBoxesConnector(primitives, {
          prefix: 'board_arr_v',
          from: upperCard,
          to: loneCard,
          anchorOffsetX: loneCard.node.anchorOffsetX,
          anchorOffsetY: loneCard.node.anchorOffsetY,
          preferAxis: 'v',
          stroke: theme.connector,
          strokeWidth: 1.4,
          arrowEnd: true,
        })
        handles.push({
          id: `hdl_${loneCard.node.id}`,
          nodeId: loneCard.node.id,
          axis: 'xy',
          x: conn.hx,
          y: conn.hy,
          color: theme.connector,
          label: '拖动板书箭头的连接触点（双击复位）',
        })
      }
    }
  }

  for (const p of placed) {
    renderAcademicCard(
      primitives,
      hitboxes,
      p.node,
      { x: p.x, y: p.y, w: p.w, h: p.h },
      theme,
      opts,
      scale,
      { indexNumber: p.idx + 1, stripePosition: 'left' },
    )
  }

  // 右侧副板书卡片
  const sideX = rightX + 0.16
  const sideW = rightW - 0.32
  const notesToDraw = sideNotes.slice(0, 4)
  if (notesToDraw.length > 0) {
    const sGap = 0.16
    const sCardH = (innerH - sGap * (notesToDraw.length - 1)) / notesToDraw.length
    notesToDraw.forEach((sn, idx) => {
      const sy = innerTop + idx * (sCardH + sGap)
      const isWarn = sn.kind === 'warning'
      const isFormula = sn.kind === 'formula'
      const barColor = isWarn ? theme.warning : isFormula ? theme.primary : theme.accent
      const tagLabel = isWarn ? '易错警示' : isFormula ? '核心公式' : '思考例题'

      primitives.push({
        kind: 'rect',
        id: nextId('sn_card'),
        x: sideX,
        y: sy,
        w: sideW,
        h: sCardH,
        radius: 0.07,
        fill: theme.surface,
        stroke: isWarn ? theme.warning : theme.border,
        strokeWidth: isWarn ? 1.2 : 0.85,
      })
      primitives.push({
        kind: 'rect',
        id: nextId('sn_bar'),
        x: sideX,
        y: sy + 0.08,
        w: 0.055,
        h: Math.max(0.2, sCardH - 0.16),
        fill: barColor,
      })

      addBadge(primitives, {
        x: sideX + 0.14,
        y: sy + 0.1,
        text: tagLabel,
        bg: isWarn ? theme.warningSoft : isFormula ? theme.primarySoft : theme.accentSoft,
        color: isWarn ? theme.warningText : barColor,
        fontSize: 7.8 * scale,
      })
      addText(primitives, {
        x: sideX + 0.94,
        y: sy + 0.1,
        w: sideW - 1.06,
        text: sn.title,
        fontSize: 10.5 * scale,
        bold: true,
        color: theme.text,
        fieldKey: `sideNote.${sn.id}.title`,
        maxLines: 1,
      })
      const snBodyFs = (isFormula ? 9.6 : 9.2) * scale * (notesToDraw.length >= 4 ? 0.92 : 1)
      addText(primitives, {
        x: sideX + 0.15,
        y: sy + 0.4,
        w: sideW - 0.26,
        h: Math.max(0.3, sCardH - 0.48),
        text: sn.content,
        fontSize: snBodyFs,
        mono: isFormula,
        color: theme.textSecondary,
        lineSpacing: 1.28,
        fieldKey: `sideNote.${sn.id}.content`,
        maxLines: Math.max(2, Math.floor((sCardH - 0.46) / lineHeightIn(snBodyFs, 1.28))),
      })
    })
  }

  return scale
}

/* ======================== 布局 6：XMind 风格多分支逻辑推理图 ======================== */
interface ReasoningBranchPalette {
  headBg: string
  headBorder: string
  headText: string
  midNeutralBg: string
  midNeutralText: string
  midTintBg: string
  midTintText: string
  finalBg: string
  finalText: string
}

function getReasoningPalette(node: DiagramNode, theme: AcademicTheme): ReasoningBranchPalette {
  if (theme.id === 'mono_print') {
    const isWarn = node.emphasis === 'warning'
    const isKey = node.emphasis === 'key'
    return {
      headBg: '#FFFFFF',
      headBorder: '#111111',
      headText: '#111111',
      midNeutralBg: '#F4F4F5',
      midNeutralText: '#18181B',
      midTintBg: isWarn ? '#E4E4E7' : '#EFEFEF',
      midTintText: '#111111',
      finalBg: isKey ? '#111111' : isWarn ? '#3F3F46' : '#27272A',
      finalText: '#FFFFFF',
    }
  }

  // 若用户单独为该卡片/分支指定了专属色板，优先使用单卡自选色！
  if (node.color && node.color !== 'auto') {
    const spec = NODE_COLOR_SPECS[node.color]
    const mode = theme.isDark ? spec.dark : spec.light
    return {
      headBg: mode.soft,
      headBorder: mode.border,
      headText: mode.text,
      midNeutralBg: theme.isDark ? '#1F2937' : '#F1F3F5',
      midNeutralText: theme.isDark ? '#E2E8F0' : '#1E293B',
      midTintBg: mode.tint,
      midTintText: mode.text,
      finalBg: mode.finalBg,
      finalText: mode.finalText,
    }
  }

  if (theme.isDark) {
    if (node.emphasis === 'warning') {
      return {
        headBg: '#3B181E',
        headBorder: '#F87171',
        headText: '#FCA5A5',
        midNeutralBg: '#1F2937',
        midNeutralText: '#E2E8F0',
        midTintBg: '#351B20',
        midTintText: '#FCA5A5',
        finalBg: '#DC2626',
        finalText: '#FFFFFF',
      }
    }
    if (node.emphasis === 'key') {
      return {
        headBg: '#133224',
        headBorder: '#34D399',
        headText: '#6EE7B7',
        midNeutralBg: '#1F2937',
        midNeutralText: '#E2E8F0',
        midTintBg: '#152E23',
        midTintText: '#6EE7B7',
        finalBg: '#15803D',
        finalText: '#FFFFFF',
      }
    }
    return {
      headBg: '#172A45',
      headBorder: '#60A5FA',
      headText: '#93C5FD',
      midNeutralBg: '#1F2937',
      midNeutralText: '#E2E8F0',
      midTintBg: '#1A2B42',
      midTintText: '#93C5FD',
      finalBg: '#2563EB',
      finalText: '#FFFFFF',
    }
  }

  // 浅色主题：还原经典 XMind 归谬/分类推理图的红（矛盾排除）/ 绿（确定成立）/ 蓝（中性讨论）语义阶梯
  if (node.emphasis === 'warning') {
    return {
      headBg: '#FEF2F2',
      headBorder: '#DC2626',
      headText: '#DC2626',
      midNeutralBg: '#F1F3F5',
      midNeutralText: '#1E293B',
      midTintBg: '#FCECEC',
      midTintText: '#C81E1E',
      finalBg: '#D92323',
      finalText: '#FFFFFF',
    }
  }
  if (node.emphasis === 'key') {
    return {
      headBg: '#ECFDF5',
      headBorder: '#16A34A',
      headText: '#15803D',
      midNeutralBg: '#F1F3F5',
      midNeutralText: '#1E293B',
      midTintBg: '#EBF8EE',
      midTintText: '#15803D',
      finalBg: '#16803C',
      finalText: '#FFFFFF',
    }
  }
  return {
    headBg: '#EFF6FF',
    headBorder: '#2563EB',
    headText: '#1D4ED8',
    midNeutralBg: '#F1F3F5',
    midNeutralText: '#1E293B',
    midTintBg: '#E8F1FE',
    midTintText: '#1D4ED8',
    finalBg: '#1E40AF',
    finalText: '#FFFFFF',
  }
}

function layoutReasoningTree(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const branches = diagram.nodes.slice(0, 6)
  if (branches.length === 0) return baseScale

  // 外部素雅画板容器框（还原参考图简洁白/微底外框质感）
  primitives.push({
    kind: 'rect',
    id: nextId('rt_frame'),
    x: MARGIN_X,
    y: CONTENT_TOP,
    w: CONTENT_W,
    h: CONTENT_H,
    radius: 0.14,
    fill: theme.surface,
    stroke: theme.border,
    strokeWidth: 0.85,
  })

  const padX = branches.length >= 6 ? 0.28 : 0.45
  const padTop = 0.24
  const padBot = 0.28
  const innerW = CONTENT_W - padX * 2
  const n = branches.length

  // 解析每条分支的纵向步骤列表（保留精准 fieldKey + 挖空 slot 映射）：[分支假设头, ...中间推理步, 终局结论框]
  const branchSteps = branches.map((node) => {
    const rawMid: Array<{ text: string; fieldKey: string; slot: string }> = []
    if (node.formula) {
      rawMid.push({ text: node.formula, fieldKey: `node.${node.id}.formula`, slot: 'formula' })
    }
    node.points.forEach((pt, idx) => {
      rawMid.push({ text: pt, fieldKey: `node.${node.id}.point.${idx}`, slot: `point.${idx}` })
    })

    let conclusionText = node.conclusion?.trim() || ''
    let conclusionKey = `node.${node.id}.conclusion`
    let conclusionSlot = 'conclusion'
    let intermediates = rawMid
    if (!conclusionText && rawMid.length >= 2) {
      const last = rawMid[rawMid.length - 1]
      conclusionText = last.text
      conclusionKey = last.fieldKey
      conclusionSlot = last.slot
      intermediates = rawMid.slice(0, -1)
    } else if (!conclusionText && rawMid.length === 1) {
      conclusionText = rawMid[0].text
      conclusionKey = rawMid[0].fieldKey
      conclusionSlot = rawMid[0].slot
      intermediates = []
    }
    if (intermediates.length > 4) {
      intermediates = intermediates.slice(0, 4)
    }
    return {
      node,
      head: node.title,
      intermediates,
      conclusion: conclusionText || '得出结论',
      conclusionKey,
      conclusionSlot,
    }
  })

  const maxDepth = Math.max(...branchSteps.map((b) => 2 + b.intermediates.length))

  // 顶部根节点胶囊（浅灰蓝底 + 中灰蓝描边 + 居中大字）
  const rootText = diagram.rootConcept || diagram.title
  const rootW = Math.min(5.4, Math.max(3.6, measureTextWidthIn(rootText, 15.5) + 1.1))
  const rootH = 0.66
  const rootX = (SLIDE_W - rootW) / 2
  const rootY = CONTENT_TOP + padTop

  const rootBg = theme.isDark ? '#1E293B' : '#F1F4F8'
  const rootStroke = theme.isDark ? '#64748B' : '#64748B'
  const connectorColor = theme.isDark ? '#64748B' : '#8596AC'

  primitives.push({
    kind: 'rect',
    id: nextId('rt_root'),
    fieldKey: 'diagram.rootConcept',
    x: rootX,
    y: rootY,
    w: rootW,
    h: rootH,
    radius: 0.12,
    fill: rootBg,
    stroke: rootStroke,
    strokeWidth: 1.5,
  })
  addText(primitives, {
    x: rootX + 0.18,
    y: rootY + 0.04,
    w: rootW - 0.36,
    h: rootH - 0.08,
    text: rootText,
    fontSize: 15 * Math.min(1.05, baseScale),
    bold: true,
    color: theme.text,
    align: 'center',
    valign: 'middle',
    fieldKey: 'diagram.rootConcept',
    maxLines: 2,
  })

  // 计算分支列几何（2 列时聚拢居中，像 XMind 原图一样舒展不拉太长！）
  const maxColW = n === 2 ? 4.35 : n === 3 ? 3.55 : n === 4 ? 2.72 : n === 5 ? 2.18 : 1.84
  const colGap = n === 2 ? 0.92 : n === 3 ? 0.42 : n === 4 ? 0.26 : 0.18
  const colW = Math.min(maxColW, (innerW - colGap * (n - 1)) / n)
  const totalColsW = colW * n + colGap * (n - 1)
  const startColsX = (SLIDE_W - totalColsW) / 2

  const busY = rootY + rootH + 0.22
  const baseBranchTopY = busY + 0.24
  const branchAvailH = CONTENT_TOP + CONTENT_H - padBot - baseBranchTopY

  // 自适应缩放字号与胶囊高度
  const stepGap = maxDepth >= 5 ? 0.22 : 0.32
  const idealBoxH = (branchAvailH - stepGap * (maxDepth - 1)) / maxDepth
  const boxH = Math.min(0.84, Math.max(0.54, idealBoxH))
  const scale = Math.min(baseScale, n >= 6 ? 0.78 : n >= 5 ? 0.84 : n >= 4 ? 0.88 : maxDepth >= 5 ? 0.9 : 1.0)

  // 先计算各分支自由拖拽后的位置与连接触点，以便动态伸缩水平总总线
  const placedBranches = branchSteps.map((branch, colIdx) => {
    const { node, intermediates } = branch
    const totalBoxes = 2 + intermediates.length
    const localGap =
      totalBoxes > 1
        ? Math.min(0.42, (branchAvailH - boxH * totalBoxes) / (totalBoxes - 1))
        : 0
    const branchTotalH = boxH * totalBoxes + localGap * (totalBoxes - 1)
    const baseCx = startColsX + colIdx * (colW + colGap)
    const pos = clampBoxOffset(baseCx, baseBranchTopY, colW, branchTotalH, node, {
      minX: MARGIN_X + 0.14,
      maxX: SLIDE_W - MARGIN_X - 0.14,
      minY: busY + 0.14,
      maxY: CONTENT_TOP + CONTENT_H - 0.12,
    })
    const centerX = pos.x + colW / 2
    const jointX = clamp(
      centerX + (node.anchorOffsetX ?? 0),
      MARGIN_X + 0.25,
      SLIDE_W - MARGIN_X - 0.25,
    )
    const jointY = clamp(
      (busY + pos.y) / 2 + (node.anchorOffsetY ?? 0),
      busY + 0.04,
      Math.max(busY + 0.05, pos.y - 0.05),
    )
    return {
      branch,
      cx: pos.x,
      topY: pos.y,
      centerX,
      localGap,
      branchTotalH,
      jointX,
      jointY,
    }
  })

  // 顶部正交 T 型分叉总线（随卡片或触点移动自动动态延长/缩短）
  const rootMidX = SLIDE_W / 2
  addSafeLine(primitives, {
    prefix: 'rt_stem',
    x1: rootMidX,
    y1: rootY + rootH,
    x2: rootMidX,
    y2: busY,
    stroke: connectorColor,
    strokeWidth: 1.8,
  })
  const busXs = [rootMidX, ...placedBranches.map((b) => b.jointX)]
  addSafeLine(primitives, {
    prefix: 'rt_bus',
    x1: Math.min(...busXs),
    y1: busY,
    x2: Math.max(...busXs),
    y2: busY,
    stroke: connectorColor,
    strokeWidth: 1.8,
  })

  // 先绘制全部分支动态正交入线与可拖触点，再渲染各分支步骤框（确保连线始终干净垫在卡片下方）
  for (const pb of placedBranches) {
    const { branch, topY, centerX, jointX, jointY } = pb
    const { node } = branch
    const pal = getReasoningPalette(node, theme)
    addVerticalDropConnector(
      primitives,
      'rt_drop',
      busY,
      jointX,
      jointY,
      centerX,
      topY,
      connectorColor,
      1.8,
    )
    handles.push({
      id: `hdl_${node.id}`,
      nodeId: node.id,
      axis: 'xy',
      x: jointX,
      y: jointY,
      color: pal.headBorder,
      label: '拖动分支连接触点调整折线（双击复位）',
    })
  }

  for (const pb of placedBranches) {
    const { branch, cx, topY, centerX, localGap, branchTotalH } = pb
    const { node, head, intermediates, conclusion, conclusionKey, conclusionSlot } = branch
    const pal = getReasoningPalette(node, theme)
    const masked = isNodeMasked(node, opts)

    hitboxes.push({
      nodeId: node.id,
      x: cx,
      y: topY,
      w: colW,
      h: branchTotalH,
      masked,
    })

    const drawStepBox = (
      stepIdx: number,
      text: string,
      fieldKey: string,
      maskSlot: string,
      style: {
        fill: string
        stroke?: string
        strokeWidth?: number
        color: string
        bold?: boolean
        fontSize: number
      },
      isMaskedBox = false,
    ) => {
      const y = topY + stepIdx * (boxH + localGap)

      // 与上一步的垂直中心连接线
      if (stepIdx > 0) {
        const prevBottom = topY + (stepIdx - 1) * (boxH + localGap) + boxH
        addSafeLine(primitives, {
          prefix: 'rt_vlink',
          x1: centerX,
          y1: prevBottom,
          x2: centerX,
          y2: y,
          stroke: connectorColor,
          strokeWidth: 1.8,
        })
      }

      const keepUnder = Boolean(opts.keepContentUnderMasks)
      if (!isMaskedBox || keepUnder) {
        primitives.push({
          kind: 'rect',
          id: nextId('rt_box'),
          nodeId: node.id,
          fieldKey,
          x: cx,
          y,
          w: colW,
          h: boxH,
          radius: 0.1,
          fill: style.fill,
          stroke: style.stroke,
          strokeWidth: style.strokeWidth,
        })

        addText(primitives, {
          x: cx + 0.14,
          y: y + 0.04,
          w: colW - 0.28,
          h: boxH - 0.08,
          text,
          fontSize: style.fontSize,
          bold: style.bold,
          color: style.color,
          align: 'center',
          valign: 'middle',
          lineSpacing: 1.24,
          nodeId: node.id,
          fieldKey,
          maxLines: 2,
        })
      }

      if (isMaskedBox) {
        primitives.push({
          kind: 'mask',
          id: nextId('rt_mask'),
          nodeId: node.id,
          maskKey: `${node.id}::${maskSlot}`,
          fieldKey,
          x: cx,
          y,
          w: colW,
          h: boxH,
          radius: 0.1,
          label: '课堂提问 · 点击消失',
          layer: Math.max(0, stepIdx - 1),
        })
      }
    }

    // 1. 分支假设头（浅语义底 + 语义边框 + 语义粗字）
    drawStepBox(0, head, `node.${node.id}.title`, 'title', {
      fill: pal.headBg,
      stroke: pal.headBorder,
      strokeWidth: 1.5,
      color: pal.headText,
      bold: true,
      fontSize: 13.5 * scale,
    })

    // 2. 中间推理步骤（精确支持单独勾选某一步挖空）
    intermediates.forEach((stepItem, i) => {
      const isLastMid = i === intermediates.length - 1 && intermediates.length >= 2
      drawStepBox(
        i + 1,
        stepItem.text,
        stepItem.fieldKey,
        stepItem.slot,
        isLastMid
          ? {
              fill: pal.midTintBg,
              color: pal.midTintText,
              bold: false,
              fontSize: 11.5 * scale,
            }
          : {
              fill: pal.midNeutralBg,
              color: pal.midNeutralText,
              bold: false,
              fontSize: 11.5 * scale,
            },
        isSlotMasked(node, stepItem.slot, opts, isLastMid),
      )
    })

    // 3. 终局结论框（精确支持单独挖空结论框）
    drawStepBox(
      1 + intermediates.length,
      conclusion,
      conclusionKey,
      conclusionSlot,
      {
        fill: pal.finalBg,
        color: pal.finalText,
        bold: true,
        fontSize: 13.5 * scale,
      },
      isSlotMasked(node, conclusionSlot, opts, true),
    )
  }

  return scale
}

/* ======================== 布局 7：XMind 经典向右逻辑图 ======================== */
function layoutXmindRight(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes.slice(0, 6)
  if (nodes.length === 0) return baseScale

  const rootX = MARGIN_X
  const rootW = 2.35
  const rootH = 0.88
  const rootY = CONTENT_TOP + (CONTENT_H - rootH) / 2
  const rootMidY = rootY + rootH / 2
  const connColor = theme.connector

  // 左侧主根节点
  primitives.push({
    kind: 'rect',
    id: nextId('xr_root'),
    fieldKey: 'diagram.rootConcept',
    x: rootX,
    y: rootY,
    w: rootW,
    h: rootH,
    radius: 0.12,
    fill: theme.primary,
  })
  addText(primitives, {
    x: rootX + 0.14,
    y: rootY + 0.06,
    w: rootW - 0.28,
    h: rootH - 0.12,
    text: diagram.rootConcept || diagram.title,
    fontSize: 13.5 * baseScale,
    bold: true,
    color: theme.primaryText,
    align: 'center',
    valign: 'middle',
    fieldKey: 'diagram.rootConcept',
    maxLines: 3,
  })

  // 汇总每条分支的右侧子项（公式 + 要点 + 结论，带 slot 支持精确单条挖空）
  const branchItems = nodes.map((node) => {
    const items: Array<{ text: string; fieldKey: string; slot: string; isFinal?: boolean; isFormula?: boolean }> = []
    if (node.formula) items.push({ text: node.formula, fieldKey: `node.${node.id}.formula`, slot: 'formula', isFormula: true })
    node.points.slice(0, 4).forEach((pt, i) => {
      items.push({ text: pt, fieldKey: `node.${node.id}.point.${i}`, slot: `point.${i}` })
    })
    if (node.conclusion?.trim()) {
      items.push({ text: node.conclusion.trim(), fieldKey: `node.${node.id}.conclusion`, slot: 'conclusion', isFinal: true })
    }
    if (items.length === 0) {
      items.push({ text: '点击补充子要点', fieldKey: `node.${node.id}.point.0`, slot: 'point.0' })
    }
    return { node, items }
  })

  const totalLeaves = branchItems.reduce((sum, b) => sum + b.items.length, 0)
  const branchGap = 0.16
  const leafGap = 0.07
  const usableH = CONTENT_H - branchGap * (nodes.length - 1)
  const leafH = Math.min(0.52, Math.max(0.28, (usableH - leafGap * Math.max(0, totalLeaves - nodes.length)) / Math.max(1, totalLeaves)))
  const scale = Math.min(baseScale, leafH < 0.34 ? 0.84 : leafH < 0.42 ? 0.92 : 1.0)

  const bus1X = rootX + rootW + 0.32
  const midX = bus1X + 0.32
  const midW = 2.52
  const bus2X = midX + midW + 0.28
  const leafX = bus2X + 0.28
  const leafW = SLIDE_W - MARGIN_X - leafX
  const branchSpanW = SLIDE_W - MARGIN_X - midX

  // 根连一级总线
  addSafeLine(primitives, {
    prefix: 'xr_root_stem',
    x1: rootX + rootW,
    y1: rootMidY,
    x2: bus1X,
    y2: rootMidY,
    stroke: connColor,
    strokeWidth: 1.6,
  })

  // 计算每条分支纵向占据高度并居中分配，同时应用自由拖拽偏移与触点偏移
  const heights = branchItems.map(
    (b) => Math.max(0.56, b.items.length * leafH + Math.max(0, b.items.length - 1) * leafGap),
  )
  const sumH = heights.reduce((a, b) => a + b, 0) + branchGap * (nodes.length - 1)
  let baseCurY = CONTENT_TOP + Math.max(0, (CONTENT_H - sumH) / 2)

  const placedBranches = branchItems.map((b, bIdx) => {
    const bh = heights[bIdx]
    const pos = clampBoxOffset(midX, baseCurY, branchSpanW, bh, b.node, {
      minX: bus1X + 0.16,
      maxX: SLIDE_W - 0.24,
      minY: CONTENT_TOP,
      maxY: CONTENT_BOTTOM,
    })
    baseCurY += bh + branchGap
    const bMidX = pos.x
    const bTopY = pos.y
    const bMidY = bTopY + bh / 2
    const dx = bMidX - midX
    const jointX = clamp(
      (bus1X + bMidX) / 2 + (b.node.anchorOffsetX ?? 0),
      bus1X + 0.04,
      Math.max(bus1X + 0.05, bMidX - 0.04),
    )
    const jointY = clamp(
      bMidY + (b.node.anchorOffsetY ?? 0),
      CONTENT_TOP + 0.12,
      CONTENT_BOTTOM - 0.12,
    )
    return {
      ...b,
      bh,
      bMidX,
      bTopY,
      bMidY,
      bBus2X: bus2X + dx,
      bLeafX: leafX + dx,
      jointX,
      jointY,
    }
  })

  // 一级竖向主总线（动态跟随所有一级连接触点纵坐标）
  const bus1Ys = [rootMidY, ...placedBranches.map((pb) => pb.jointY)]
  addSafeLine(primitives, {
    prefix: 'xr_b1_bus',
    x1: bus1X,
    y1: Math.min(...bus1Ys),
    x2: bus1X,
    y2: Math.max(...bus1Ys),
    stroke: connColor,
    strokeWidth: 1.6,
  })

  // 先绘制全部一级分支动态正交进线与触点，再绘制胶囊与叶子（连线始终垫在卡片之下）
  for (const pb of placedBranches) {
    const { node, bMidX, bMidY, jointX, jointY } = pb
    const pal = getReasoningPalette(node, theme)
    addHorizontalBranchConnector(
      primitives,
      'xr_b1_in',
      bus1X,
      jointX,
      jointY,
      bMidX,
      bMidY,
      pal.headBorder,
      1.5,
    )
    handles.push({
      id: `hdl_${node.id}`,
      nodeId: node.id,
      axis: 'xy',
      x: jointX,
      y: jointY,
      color: pal.headBorder,
      label: '拖动一级分支连接触点（双击复位）',
    })
  }

  for (const pb of placedBranches) {
    const { node, items, bh, bMidX, bTopY, bMidY, bBus2X, bLeafX } = pb
    const pal = getReasoningPalette(node, theme)
    const masked = isNodeMasked(node, opts)

    hitboxes.push({
      nodeId: node.id,
      x: bMidX,
      y: bTopY,
      w: branchSpanW,
      h: bh,
      masked,
    })

    // 一级分支胶囊框
    const boxH = Math.min(0.62, bh)
    const boxY = bMidY - boxH / 2
    primitives.push({
      kind: 'rect',
      id: nextId('xr_b1_box'),
      nodeId: node.id,
      fieldKey: `node.${node.id}.title`,
      x: bMidX,
      y: boxY,
      w: midW,
      h: boxH,
      radius: 0.09,
      fill: pal.headBg,
      stroke: pal.headBorder,
      strokeWidth: 1.4,
    })
    addText(primitives, {
      x: bMidX + 0.12,
      y: boxY + 0.03,
      w: midW - 0.24,
      h: boxH - 0.06,
      text: node.title,
      fontSize: 11.5 * scale,
      bold: true,
      color: pal.headText,
      align: 'center',
      valign: 'middle',
      nodeId: node.id,
      fieldKey: `node.${node.id}.title`,
      maxLines: 2,
    })

    // 一级分支引出二级总线
    addSafeLine(primitives, {
      prefix: 'xr_b2_stem',
      x1: bMidX + midW,
      y1: bMidY,
      x2: bBus2X,
      y2: bMidY,
      stroke: pal.headBorder,
      strokeWidth: 1.3,
    })

    const wholeMasked = isWholeCardMasked(node, opts)
    const keepUnder = Boolean(opts.keepContentUnderMasks)
    if (wholeMasked && !keepUnder) {
      addSafeLine(primitives, {
        prefix: 'xr_mask_line',
        x1: bBus2X,
        y1: bMidY,
        x2: bLeafX,
        y2: bMidY,
        stroke: pal.headBorder,
        strokeWidth: 1.2,
        dash: 'dash',
      })
      primitives.push({
        kind: 'mask',
        id: nextId('xr_mask'),
        nodeId: node.id,
        maskKey: `${node.id}::all`,
        x: bLeafX,
        y: bTopY,
        w: leafW,
        h: bh,
        radius: 0.08,
        label: '课堂挖空 · 点击消失',
        layer: 0,
      })
    } else {
      const firstLeafMidY = bTopY + leafH / 2
      const lastLeafMidY = bTopY + (items.length - 1) * (leafH + leafGap) + leafH / 2
      if (items.length > 1) {
        addSafeLine(primitives, {
          prefix: 'xr_b2_bus',
          x1: bBus2X,
          y1: Math.min(firstLeafMidY, bMidY),
          x2: bBus2X,
          y2: Math.max(lastLeafMidY, bMidY),
          stroke: pal.headBorder,
          strokeWidth: 1.2,
        })
      }

      items.forEach((leaf, lIdx) => {
        const ly = bTopY + lIdx * (leafH + leafGap)
        const lMidY = ly + leafH / 2
        addSafeLine(primitives, {
          prefix: 'xr_leaf_in',
          x1: bBus2X,
          y1: lMidY,
          x2: bLeafX,
          y2: lMidY,
          stroke: pal.headBorder,
          strokeWidth: 1.15,
        })

        const leafMasked = !wholeMasked && isSlotMasked(node, leaf.slot, opts)
        if (!leafMasked || keepUnder) {
          primitives.push({
            kind: 'rect',
            id: nextId('xr_leaf_box'),
            nodeId: node.id,
            fieldKey: leaf.fieldKey,
            x: bLeafX,
            y: ly,
            w: leafW,
            h: leafH,
            radius: 0.06,
            fill: leaf.isFinal ? pal.finalBg : leaf.isFormula ? theme.surfaceAlt : theme.surface,
            stroke: leaf.isFinal ? undefined : theme.border,
            strokeWidth: leaf.isFinal ? 0 : 0.75,
          })
          addText(primitives, {
            x: bLeafX + 0.14,
            y: ly + 0.02,
            w: leafW - 0.28,
            h: leafH - 0.04,
            text: leaf.text,
            fontSize: (leaf.isFinal ? 10.5 : 9.8) * scale,
            bold: Boolean(leaf.isFinal || leaf.isFormula),
            mono: Boolean(leaf.isFormula),
            color: leaf.isFinal ? pal.finalText : theme.textSecondary,
            valign: 'middle',
            lineSpacing: 1.2,
            nodeId: node.id,
            fieldKey: leaf.fieldKey,
            maxLines: leafH >= 0.44 ? 2 : 1,
          })
        }

        if (leafMasked) {
          primitives.push({
            kind: 'mask',
            id: nextId('xr_leaf_mask'),
            nodeId: node.id,
            maskKey: `${node.id}::${leaf.slot}`,
            fieldKey: leaf.fieldKey,
            x: bLeafX,
            y: ly,
            w: leafW,
            h: leafH,
            radius: 0.06,
            label: '点击消失',
            layer: lIdx,
          })
        }
      })

      if (wholeMasked && keepUnder) {
        primitives.push({
          kind: 'mask',
          id: nextId('xr_mask'),
          nodeId: node.id,
          maskKey: `${node.id}::all`,
          x: bLeafX - 0.02,
          y: bTopY - 0.02,
          w: leafW + 0.04,
          h: bh + 0.04,
          radius: 0.08,
          label: '课堂挖空 · 点击消失',
          layer: 0,
        })
      }
    }
  }

  return scale
}

/* ======================== 布局 8：经典组织架构树（树形缩进） ======================== */
function layoutXmindOrg(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes.slice(0, 6)
  if (nodes.length === 0) return baseScale

  const rootText = diagram.rootConcept || diagram.title
  const rootW = Math.min(5.2, Math.max(3.2, measureTextWidthIn(rootText, 14.5) + 1.0))
  const rootH = 0.64
  const rootX = (SLIDE_W - rootW) / 2
  const rootY = CONTENT_TOP + 0.04

  primitives.push({
    kind: 'rect',
    id: nextId('org_root'),
    fieldKey: 'diagram.rootConcept',
    x: rootX,
    y: rootY,
    w: rootW,
    h: rootH,
    radius: 0.1,
    fill: theme.primary,
  })
  addText(primitives, {
    x: rootX + 0.16,
    y: rootY + 0.04,
    w: rootW - 0.32,
    h: rootH - 0.08,
    text: rootText,
    fontSize: 14 * baseScale,
    bold: true,
    color: theme.primaryText,
    align: 'center',
    valign: 'middle',
    fieldKey: 'diagram.rootConcept',
    maxLines: 2,
  })

  const busY = rootY + rootH + 0.22
  const baseHeadY = busY + 0.24
  const headH = 0.62
  const colGap = nodes.length >= 6 ? 0.16 : 0.24
  const colW = (CONTENT_W - colGap * (nodes.length - 1)) / nodes.length
  const scale = Math.min(
    baseScale,
    nodes.length >= 6 ? 0.78 : nodes.length >= 5 ? 0.85 : nodes.length === 4 ? 0.92 : 1.0,
  )

  const childrenGapTop = 0.22
  const baseChildrenTopY = baseHeadY + headH + childrenGapTop
  const childrenAvailH = CONTENT_BOTTOM - baseChildrenTopY - 0.06
  const cGap = 0.14

  // 先计算每列自由拖拽后的边界与连接触点，以便动态伸缩水平总总线
  const placedCols = nodes.map((node, idx) => {
    const children: Array<{ text: string; fieldKey: string; slot: string; isFinal?: boolean; isFormula?: boolean }> = []
    if (node.formula) children.push({ text: node.formula, fieldKey: `node.${node.id}.formula`, slot: 'formula', isFormula: true })
    node.points.slice(0, 4).forEach((pt, pIdx) => {
      children.push({ text: pt, fieldKey: `node.${node.id}.point.${pIdx}`, slot: `point.${pIdx}` })
    })
    if (node.conclusion?.trim()) {
      children.push({ text: node.conclusion.trim(), fieldKey: `node.${node.id}.conclusion`, slot: 'conclusion', isFinal: true })
    }

    const wholeMasked = isWholeCardMasked(node, opts)
    const keepUnder = Boolean(opts.keepContentUnderMasks)
    const itemH =
      children.length > 0
        ? Math.min(0.95, (childrenAvailH - cGap * (children.length - 1)) / children.length)
        : 0
    const childrenSpanH =
      children.length > 0 ? children.length * itemH + (children.length - 1) * cGap : 0
    const colFullH =
      wholeMasked && !keepUnder
        ? headH + childrenGapTop + Math.min(2.2, childrenAvailH)
        : children.length > 0
          ? headH + childrenGapTop + childrenSpanH
          : headH

    const baseCx = MARGIN_X + idx * (colW + colGap)
    const pos = clampBoxOffset(baseCx, baseHeadY, colW, colFullH, node, {
      minX: 0.24,
      maxX: SLIDE_W - 0.24,
      minY: busY + 0.14,
      maxY: CONTENT_BOTTOM - 0.04,
    })
    const midX = pos.x + colW / 2
    const jointX = clamp(midX + (node.anchorOffsetX ?? 0), 0.35, SLIDE_W - 0.35)
    const jointY = clamp(
      (busY + pos.y) / 2 + (node.anchorOffsetY ?? 0),
      busY + 0.04,
      Math.max(busY + 0.05, pos.y - 0.05),
    )

    return {
      node,
      children,
      wholeMasked,
      itemH,
      colFullH,
      cx: pos.x,
      headY: pos.y,
      midX,
      jointX,
      jointY,
    }
  })

  // 主干与动态水平分叉总线
  const rootMidX = SLIDE_W / 2
  addSafeLine(primitives, {
    prefix: 'org_stem',
    x1: rootMidX,
    y1: rootY + rootH,
    x2: rootMidX,
    y2: busY,
    stroke: theme.connector,
    strokeWidth: 1.6,
  })
  const busXs = [rootMidX, ...placedCols.map((c) => c.jointX)]
  addSafeLine(primitives, {
    prefix: 'org_bus',
    x1: Math.min(...busXs),
    y1: busY,
    x2: Math.max(...busXs),
    y2: busY,
    stroke: theme.connector,
    strokeWidth: 1.6,
  })

  // 先绘制全部动态正交入线与触点，再渲染各列组织头与缩进子树
  for (const col of placedCols) {
    const { node, headY, midX, jointX, jointY } = col
    const pal = getReasoningPalette(node, theme)
    addVerticalDropConnector(
      primitives,
      'org_drop',
      busY,
      jointX,
      jointY,
      midX,
      headY,
      theme.connector,
      1.5,
    )
    handles.push({
      id: `hdl_${node.id}`,
      nodeId: node.id,
      axis: 'xy',
      x: jointX,
      y: jointY,
      color: pal.headBorder,
      label: '拖动组织分支连接触点（双击复位）',
    })
  }

  for (const col of placedCols) {
    const { node, children, wholeMasked, itemH, colFullH, cx, headY } = col
    const pal = getReasoningPalette(node, theme)
    const masked = isNodeMasked(node, opts)

    hitboxes.push({
      nodeId: node.id,
      x: cx,
      y: headY,
      w: colW,
      h: colFullH,
      masked,
    })

    // 一级分支头（实心/描边语义框）
    primitives.push({
      kind: 'rect',
      id: nextId('org_head'),
      nodeId: node.id,
      fieldKey: `node.${node.id}.title`,
      x: cx,
      y: headY,
      w: colW,
      h: headH,
      radius: 0.09,
      fill: pal.headBg,
      stroke: pal.headBorder,
      strokeWidth: 1.5,
    })
    addText(primitives, {
      x: cx + 0.1,
      y: headY + 0.03,
      w: colW - 0.2,
      h: headH - 0.06,
      text: node.title,
      fontSize: 12 * scale,
      bold: true,
      color: pal.headText,
      align: 'center',
      valign: 'middle',
      nodeId: node.id,
      fieldKey: `node.${node.id}.title`,
      maxLines: 2,
    })

    const childrenTopY = headY + headH + childrenGapTop
    const trunkX = cx + 0.16
    const itemX = trunkX + 0.2
    const itemW = colW - 0.36

    const keepUnder = Boolean(opts.keepContentUnderMasks)
    if (wholeMasked && !keepUnder) {
      addSafeLine(primitives, {
        prefix: 'org_m_stem',
        x1: trunkX,
        y1: headY + headH,
        x2: trunkX,
        y2: childrenTopY + 0.6,
        stroke: pal.headBorder,
        strokeWidth: 1.3,
        dash: 'dash',
      })
      primitives.push({
        kind: 'mask',
        id: nextId('org_mask'),
        nodeId: node.id,
        maskKey: `${node.id}::all`,
        x: itemX,
        y: childrenTopY,
        w: itemW,
        h: Math.min(2.2, childrenAvailH),
        radius: 0.08,
        label: '点击消失',
        layer: 0,
      })
      continue
    }

    if (children.length === 0) continue
    const lastCenterY = childrenTopY + (children.length - 1) * (itemH + cGap) + itemH / 2

    // 左侧垂直树形主干线
    addSafeLine(primitives, {
      prefix: 'org_trunk',
      x1: trunkX,
      y1: headY + headH,
      x2: trunkX,
      y2: lastCenterY,
      stroke: pal.headBorder,
      strokeWidth: 1.35,
    })

    children.forEach((child, cIdx) => {
      const iy = childrenTopY + cIdx * (itemH + cGap)
      const iMidY = iy + itemH / 2

      // 横向树枝短连线
      addSafeLine(primitives, {
        prefix: 'org_twig',
        x1: trunkX,
        y1: iMidY,
        x2: itemX,
        y2: iMidY,
        stroke: pal.headBorder,
        strokeWidth: 1.25,
      })

      const childMasked = !wholeMasked && isSlotMasked(node, child.slot, opts)
      if (!childMasked || keepUnder) {
        primitives.push({
          kind: 'rect',
          id: nextId('org_child'),
          nodeId: node.id,
          fieldKey: child.fieldKey,
          x: itemX,
          y: iy,
          w: itemW,
          h: itemH,
          radius: 0.07,
          fill: child.isFinal ? pal.finalBg : child.isFormula ? theme.surfaceAlt : theme.surface,
          stroke: child.isFinal ? undefined : theme.border,
          strokeWidth: child.isFinal ? 0 : 0.8,
        })
        addText(primitives, {
          x: itemX + 0.1,
          y: iy + 0.04,
          w: itemW - 0.2,
          h: itemH - 0.08,
          text: child.text,
          fontSize: (child.isFinal ? 10.2 : 9.6) * scale,
          bold: Boolean(child.isFinal || child.isFormula),
          mono: Boolean(child.isFormula),
          color: child.isFinal ? pal.finalText : theme.textSecondary,
          align: child.isFinal ? 'center' : 'left',
          valign: 'middle',
          lineSpacing: 1.26,
          nodeId: node.id,
          fieldKey: child.fieldKey,
          maxLines: Math.max(1, Math.floor((itemH - 0.08) / lineHeightIn(9.8 * scale, 1.26))),
        })
      }

      if (childMasked) {
        primitives.push({
          kind: 'mask',
          id: nextId('org_child_mask'),
          nodeId: node.id,
          maskKey: `${node.id}::${child.slot}`,
          fieldKey: child.fieldKey,
          x: itemX,
          y: iy,
          w: itemW,
          h: itemH,
          radius: 0.07,
          label: '点击消失',
          layer: cIdx,
        })
      }
    })

    if (wholeMasked && keepUnder) {
      const totalSpan = children.length * itemH + (children.length - 1) * cGap
      primitives.push({
        kind: 'mask',
        id: nextId('org_mask'),
        nodeId: node.id,
        maskKey: `${node.id}::all`,
        x: itemX - 0.02,
        y: childrenTopY - 0.02,
        w: itemW + 0.04,
        h: Math.min(childrenAvailH, totalSpan) + 0.04,
        radius: 0.08,
        label: '课堂挖空 · 点击消失',
        layer: 0,
      })
    }
  }

  return scale
}

/* ======================== 布局 9：因果鱼骨图（Fishbone） ======================== */
function layoutFishbone(
  primitives: VectorPrimitive[],
  hitboxes: InteractiveHitbox[],
  handles: DragHandle[],
  diagram: LessonDiagram,
  theme: AcademicTheme,
  opts: LayoutOptions,
  baseScale: number,
): number {
  const nodes = diagram.nodes.slice(0, 6)
  if (nodes.length === 0) return baseScale

  const spineY = CONTENT_TOP + CONTENT_H / 2
  const headW = 2.48
  const headH = 1.68
  const headX = SLIDE_W - MARGIN_X - headW
  const headY = spineY - headH / 2

  // 鱼尾双斜翼 + 主脊柱粗箭头指向右侧「核心结果鱼头」
  const tailX = MARGIN_X + 0.24
  primitives.push({
    kind: 'line',
    id: nextId('fb_tail_top'),
    x1: MARGIN_X,
    y1: spineY - 0.34,
    x2: tailX,
    y2: spineY,
    stroke: theme.primary,
    strokeWidth: 2.2,
  })
  primitives.push({
    kind: 'line',
    id: nextId('fb_tail_bot'),
    x1: MARGIN_X,
    y1: spineY + 0.34,
    x2: tailX,
    y2: spineY,
    stroke: theme.primary,
    strokeWidth: 2.2,
  })
  primitives.push({
    kind: 'line',
    id: nextId('fb_spine'),
    x1: tailX,
    y1: spineY,
    x2: headX - 0.06,
    y2: spineY,
    stroke: theme.primary,
    strokeWidth: 2.6,
    arrowEnd: true,
  })

  // 右侧结果鱼头大框（带左侧高光竖条增强层次）
  primitives.push({
    kind: 'rect',
    id: nextId('fb_head'),
    fieldKey: 'diagram.rootConcept',
    x: headX,
    y: headY,
    w: headW,
    h: headH,
    radius: 0.16,
    fill: theme.primary,
  })
  primitives.push({
    kind: 'rect',
    id: nextId('fb_head_accent'),
    x: headX + 0.12,
    y: headY + 0.2,
    w: 0.055,
    h: headH - 0.4,
    fill: theme.accent,
  })
  addText(primitives, {
    x: headX + 0.26,
    y: headY + 0.12,
    w: headW - 0.42,
    h: headH - 0.24,
    text: diagram.rootConcept || diagram.title,
    fontSize: 13.5 * baseScale,
    bold: true,
    color: theme.primaryText,
    align: 'center',
    valign: 'middle',
    lineSpacing: 1.3,
    fieldKey: 'diagram.rootConcept',
    maxLines: 4,
  })

  // 上下交替排列鱼骨归因卡片（支持自由拖动卡片位置 + 拖动脊柱交点触点，鱼骨斜刺动态跟随！）
  const topNodes = nodes.filter((_, i) => i % 2 === 0)
  const botNodes = nodes.filter((_, i) => i % 2 === 1)
  const boneAreaW = headX - (MARGIN_X + 0.3) - 0.32
  const maxPerRow = Math.max(topNodes.length, botNodes.length, 1)
  const colGap = 0.22
  const cardW = Math.min(3.1, (boneAreaW - colGap * (maxPerRow - 1)) / maxPerRow)
  const cardH = (CONTENT_H - 0.72) / 2

  let scale = baseScale
  while (scale > 0.72) {
    const maxNeed = Math.max(...nodes.map((n) => estimateCardHeight(n, cardW, scale)))
    if (maxNeed <= cardH + 0.12) break
    scale -= 0.05
  }

  const placedFishNodes: Array<{ node: DiagramNode; cx: number; cy: number }> = []

  const placeRow = (rowNodes: DiagramNode[], isTop: boolean) => {
    const offsetX = isTop ? 0 : Math.min(0.32, boneAreaW * 0.04)
    const rowSpan = rowNodes.length * cardW + Math.max(0, rowNodes.length - 1) * colGap
    const startX = MARGIN_X + 0.3 + offsetX + Math.max(0, (boneAreaW - offsetX - rowSpan) / 2)
    const baseCy = isTop ? CONTENT_TOP + 0.04 : spineY + 0.34

    rowNodes.forEach((node, idx) => {
      const emp = getEmphasisAccent(node, theme)
      const baseCx = startX + idx * (cardW + colGap)
      const pos = clampBoxOffset(baseCx, baseCy, cardW, cardH, node)
      const cx = pos.x
      const cy = pos.y

      const cardMidY = cy + cardH / 2
      const aboveSpine = cardMidY <= spineY
      const cardAttachX = clamp(cx + cardW * 0.62, cx + 0.2, cx + cardW - 0.2)
      const cardAttachY = aboveSpine ? cy + cardH : cy
      const baseSpineX = clamp(cardAttachX + 0.34, tailX + 0.2, headX - 0.2)
      const spineAttachX = clamp(baseSpineX + (node.anchorOffsetX ?? 0), tailX + 0.18, headX - 0.18)

      // 经典斜向鱼骨支线（动态连接拖动后的归因卡与可拖动主脊柱交点）
      addSafeLine(primitives, {
        prefix: 'fb_rib',
        x1: cardAttachX,
        y1: cardAttachY,
        x2: spineAttachX,
        y2: spineY,
        stroke: emp.bar,
        strokeWidth: 1.75,
      })
      primitives.push({
        kind: 'circle',
        id: nextId('fb_joint'),
        cx: spineAttachX,
        cy: spineY,
        r: 0.072,
        fill: emp.bar,
      })

      handles.push({
        id: `hdl_${node.id}`,
        nodeId: node.id,
        axis: 'x',
        x: spineAttachX,
        y: spineY,
        color: emp.bar,
        label: '沿脊柱左右拖动鱼骨交点触点（双击复位）',
        alwaysVisible: true,
      })

      placedFishNodes.push({ node, cx, cy })
    })
  }

  placeRow(topNodes, true)
  placeRow(botNodes, false)

  // 所有鱼骨斜刺与交点先于卡片绘制，确保拖动交错时连线始终垫在卡片之下
  for (const item of placedFishNodes) {
    renderAcademicCard(
      primitives,
      hitboxes,
      item.node,
      { x: item.cx, y: item.cy, w: cardW, h: cardH },
      theme,
      opts,
      scale,
      { stripePosition: 'top' },
    )
  }

  return scale
}

const LAYOUT_NAMES = {
  reasoning_tree: 'XMind 归谬逻辑',
  xmind_right: 'XMind 向右逻辑图',
  xmind_org: '组织架构树',
  fishbone: '因果鱼骨图',
  hierarchy_tree: '知识层级树',
  logic_flow: '因果推导链',
  compare_matrix: '概念辨析矩阵',
  timeline_evo: '演进时间轴',
  board_layout: '课堂主板书',
} as const

/** 主入口：将教学图谱 IR 编译为 16:9 绝对坐标矢量场景（SVG 与 PPTX 唯一真相源） */
export function buildVectorScene(
  diagram: LessonDiagram,
  meta: LessonMeta,
  opts: LayoutOptions,
): VectorScene {
  primSeq = 0
  const theme = ACADEMIC_THEMES[opts.themeId]
  const primitives: VectorPrimitive[] = []
  const hitboxes: InteractiveHitbox[] = []
  const handles: DragHandle[] = []
  const baseScale = opts.fontScale ?? 1.0

  renderHeaderAndFooter(primitives, diagram, meta, theme, LAYOUT_NAMES[opts.layout])

  let finalScale = baseScale
  switch (opts.layout) {
    case 'hierarchy_tree':
      finalScale = layoutHierarchyTree(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'reasoning_tree':
      finalScale = layoutReasoningTree(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'xmind_right':
      finalScale = layoutXmindRight(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'xmind_org':
      finalScale = layoutXmindOrg(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'fishbone':
      finalScale = layoutFishbone(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'logic_flow':
      finalScale = layoutLogicFlow(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'compare_matrix':
      finalScale = layoutCompareMatrix(primitives, hitboxes, diagram, theme, opts, baseScale)
      break
    case 'timeline_evo':
      finalScale = layoutTimelineEvo(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
    case 'board_layout':
      finalScale = layoutBoardStructure(primitives, hitboxes, handles, diagram, theme, opts, baseScale)
      break
  }

  // 统一把所有挖空遮罩提升至顶层，并按揭示模式（按分支逐一 / 按层级推进）分配连续 1..N 序号
  const nonMaskPrimitives: VectorPrimitive[] = []
  const maskPrimitives: Array<Extract<VectorPrimitive, { kind: 'mask' }>> = []
  for (const p of primitives) {
    if (p.kind === 'mask') maskPrimitives.push(p)
    else nonMaskPrimitives.push(p)
  }
  if (maskPrimitives.length > 0) {
    if (opts.maskRevealOrder === 'layer_first') {
      const indexed = maskPrimitives.map((m, idx) => ({ m, idx }))
      indexed.sort((a, b) => {
        const la = a.m.layer ?? 0
        const lb = b.m.layer ?? 0
        if (la !== lb) return la - lb
        const ya = Math.round(a.m.y * 2)
        const yb = Math.round(b.m.y * 2)
        if (ya !== yb) return ya - yb
        if (Math.abs(a.m.x - b.m.x) > 0.05) return a.m.x - b.m.x
        return a.idx - b.idx
      })
      maskPrimitives.length = 0
      for (const item of indexed) maskPrimitives.push(item.m)
    }
    maskPrimitives.forEach((m, idx) => {
      m.order = idx + 1
    })
    primitives.length = 0
    primitives.push(...nonMaskPrimitives, ...maskPrimitives)
  }

  // 边界自检（涵盖矩形、文本、遮罩、连线与圆点，确保 0 越界）
  let outOfBoundsCount = 0
  for (const p of primitives) {
    if (p.kind === 'rect' || p.kind === 'text' || p.kind === 'mask') {
      if (p.x < -0.02 || p.y < -0.02 || p.x + p.w > SLIDE_W + 0.05 || p.y + p.h > SLIDE_H + 0.05) {
        outOfBoundsCount += 1
      }
    } else if (p.kind === 'line') {
      if (
        p.x1 < -0.02 ||
        p.x2 < -0.02 ||
        p.y1 < -0.02 ||
        p.y2 < -0.02 ||
        p.x1 > SLIDE_W + 0.05 ||
        p.x2 > SLIDE_W + 0.05 ||
        p.y1 > SLIDE_H + 0.05 ||
        p.y2 > SLIDE_H + 0.05
      ) {
        outOfBoundsCount += 1
      }
    } else if (p.kind === 'circle') {
      if (
        p.cx - p.r < -0.02 ||
        p.cy - p.r < -0.02 ||
        p.cx + p.r > SLIDE_W + 0.05 ||
        p.cy + p.r > SLIDE_H + 0.05
      ) {
        outOfBoundsCount += 1
      }
    }
  }

  return {
    width: SLIDE_W,
    height: SLIDE_H,
    background: theme.bg,
    layout: opts.layout,
    themeId: opts.themeId,
    primitives,
    hitboxes,
    handles,
    metrics: {
      scaleFactor: Number(finalScale.toFixed(2)),
      nodeCount: diagram.nodes.length,
      primitiveCount: primitives.length,
      outOfBoundsCount,
    },
  }
}
