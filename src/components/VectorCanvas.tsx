import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ACADEMIC_THEMES } from '../engine/themes'
import type { DragHandle, VectorPrimitive, VectorScene } from '../types/lesson'
import type { InlineEditAnchor } from './InlineFieldPopover'

const PX = 100
const FONT_SANS = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
const FONT_MONO = "'JetBrains Mono', 'Cascadia Code', Consolas, 'Microsoft YaHei', monospace"

export interface LiveDragDelta {
  kind: 'node' | 'handle'
  nodeId: string
  dxIn: number
  dyIn: number
}

interface VectorCanvasProps {
  scene: VectorScene
  selectedNodeId?: string | null
  activeFieldKey?: string | null
  interactive?: boolean
  /** 开启课堂逐层挖空演示态：暂停编辑热区，点击任意处或遮罩即可点一下消失一个 */
  maskInteractive?: boolean
  revealedMaskKeys?: ReadonlySet<string>
  nextMaskKey?: string | null
  panMode?: boolean
  onSelectNode?: (nodeId: string) => void
  onEditField?: (anchor: InlineEditAnchor, nodeId?: string) => void
  onMoveNode?: (nodeId: string, dxIn: number, dyIn: number) => void
  onMoveHandle?: (nodeId: string, dxIn: number, dyIn: number) => void
  onResetHandle?: (nodeId: string) => void
  onLiveDragChange?: (delta: LiveDragDelta | null) => void
  onBackgroundClick?: () => void
  onToggleRevealMask?: (maskKey: string) => void
  onRevealNextMask?: () => void
  className?: string
}

interface FieldRegion {
  fieldKey: string
  nodeId?: string
  x: number
  y: number
  w: number
  h: number
}

interface ActiveDrag {
  kind: 'node' | 'handle'
  nodeId: string
  handleId?: string
  axis?: DragHandle['axis']
  startClientX: number
  startClientY: number
  dxIn: number
  dyIn: number
  moved: boolean
  shiftLocked: boolean
  clickedFieldAnchor?: InlineEditAnchor
}

function renderSvgPrimitive(
  prim: VectorPrimitive,
  themeId: VectorScene['themeId'],
  onToggleRevealMask?: (maskKey: string) => void,
  maskOptions?: {
    revealedMaskKeys?: ReadonlySet<string>
    nextMaskKey?: string | null
  },
) {
  const theme = ACADEMIC_THEMES[themeId]

  if (prim.kind === 'rect') {
    const rx = prim.radius ? Math.min(prim.radius, Math.min(prim.w, prim.h) / 2) * PX : 0
    const sw = prim.stroke && prim.strokeWidth ? (prim.strokeWidth * PX) / 72 : 0
    return (
      <rect
        key={prim.id}
        x={prim.x * PX}
        y={prim.y * PX}
        width={prim.w * PX}
        height={prim.h * PX}
        rx={rx || undefined}
        ry={rx || undefined}
        fill={prim.fill}
        stroke={sw > 0 ? prim.stroke : 'none'}
        strokeWidth={sw || undefined}
        strokeDasharray={prim.dash === 'dash' ? '6 4' : undefined}
        opacity={prim.opacity}
      />
    )
  }

  if (prim.kind === 'circle') {
    const sw = prim.stroke && prim.strokeWidth ? (prim.strokeWidth * PX) / 72 : 0
    return (
      <circle
        key={prim.id}
        cx={prim.cx * PX}
        cy={prim.cy * PX}
        r={prim.r * PX}
        fill={prim.fill}
        stroke={sw > 0 ? prim.stroke : 'none'}
        strokeWidth={sw || undefined}
      />
    )
  }

  if (prim.kind === 'line') {
    const sw = (prim.strokeWidth * PX) / 72
    const x1 = prim.x1 * PX
    const y1 = prim.y1 * PX
    const x2 = prim.x2 * PX
    const y2 = prim.y2 * PX
    const dx = x2 - x1
    const dy = y2 - y1
    const len = Math.hypot(dx, dy)
    if (len < 0.5) return null
    let lineEndX = x2
    let lineEndY = y2
    let arrowPoints: string | null = null
    if (prim.arrowEnd && len >= 1) {
      const ux = dx / len
      const uy = dy / len
      const headLen = Math.min(len * 0.78, Math.max(7.5, sw * 4.2))
      const halfW = headLen * 0.45
      const bx = x2 - ux * headLen
      const by = y2 - uy * headLen
      const p1x = bx - uy * halfW
      const p1y = by + ux * halfW
      const p2x = bx + uy * halfW
      const p2y = by - ux * halfW
      arrowPoints = `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`
      if (len > headLen) {
        lineEndX = x2 - ux * (headLen * 0.55)
        lineEndY = y2 - uy * (headLen * 0.55)
      }
    }
    return (
      <g key={prim.id}>
        <line
          x1={x1}
          y1={y1}
          x2={lineEndX}
          y2={lineEndY}
          stroke={prim.stroke}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={prim.dash === 'dash' ? '6 4' : undefined}
        />
        {arrowPoints && <polygon points={arrowPoints} fill={prim.stroke} />}
      </g>
    )
  }

  if (prim.kind === 'mask') {
    const x = prim.x * PX
    const y = prim.y * PX
    const w = prim.w * PX
    const h = prim.h * PX
    const rx = (prim.radius ?? 0.06) * PX
    const fs = Math.min((10 * PX) / 72, Math.max(10.5, h * 0.42))
    const isRevealed = Boolean(maskOptions?.revealedMaskKeys?.has(prim.maskKey))
    const isNext = !isRevealed && maskOptions?.nextMaskKey === prim.maskKey
    const showBadge = prim.order !== undefined && w >= 66 && h >= 22
    const badgeR = Math.min(10.5, Math.max(7.5, h * 0.34))
    const badgeCx = x + badgeR + 8
    const badgeCy = y + h / 2
    const textCenterX = showBadge ? x + badgeR * 2 + 12 + (w - badgeR * 2 - 14) / 2 : x + w / 2
    const compactText = w < 140 ? (isNext ? '点此消失' : '点击消失') : prim.label
    const displayLabel = !showBadge && prim.order !== undefined ? `${prim.order}. ${compactText}` : compactText

    return (
      <g
        key={prim.id}
        className={`cg-mask-item ${isRevealed ? 'cg-mask-revealed' : ''} ${isNext ? 'cg-mask-next' : ''}`}
        aria-hidden={isRevealed || undefined}
        onClick={(e) => {
          e.stopPropagation()
          if (!isRevealed) {
            onToggleRevealMask?.(prim.maskKey)
          }
        }}
      >
        <title>
          {prim.order !== undefined
            ? `第 ${prim.order} 层遮挡 · 点击消失揭示答案`
            : '点击消失揭示答案'}
        </title>
        <rect
          className="cg-mask-rect"
          x={x}
          y={y}
          width={w}
          height={h}
          rx={rx}
          ry={rx}
          fill={theme.maskBg}
          stroke={isNext ? theme.accent : theme.maskBorder}
          strokeWidth={isNext ? 2.2 : 1.6}
          strokeDasharray={isNext ? '7 3' : '6 4'}
        />
        {showBadge && (
          <>
            <circle
              cx={badgeCx}
              cy={badgeCy}
              r={badgeR}
              fill={isNext ? theme.accent : theme.maskBorder}
            />
            <text
              x={badgeCx}
              y={badgeCy + 0.5}
              fontFamily={FONT_MONO}
              fontSize={Math.max(9.5, badgeR * 1.12)}
              fontWeight={700}
              fill="#FFFFFF"
              textAnchor="middle"
              dominantBaseline="central"
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              {prim.order}
            </text>
          </>
        )}
        <text
          x={textCenterX}
          y={y + h / 2}
          fontFamily={FONT_SANS}
          fontSize={fs}
          fontWeight={isNext ? 700 : 600}
          fill={isNext ? theme.accent : theme.maskText}
          textAnchor="middle"
          dominantBaseline="central"
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {displayLabel}
        </text>
      </g>
    )
  }

  const fsPx = (prim.fontSize * PX) / 72
  const ls = prim.lineSpacing ?? 1.35
  const lhPx = fsPx * ls
  const lines = prim.lines.length > 0 ? prim.lines : ['']
  const totalTextH = lines.length * lhPx
  const boxX = prim.x * PX
  const boxY = prim.y * PX
  const boxW = prim.w * PX
  const boxH = prim.h * PX

  let startY = boxY + fsPx * 0.92
  if (prim.valign === 'middle') {
    startY = boxY + Math.max(0, (boxH - totalTextH) / 2) + fsPx * 0.88
  } else if (prim.valign === 'bottom') {
    startY = boxY + Math.max(0, boxH - totalTextH) + fsPx * 0.88
  }

  const anchor = prim.align === 'center' ? 'middle' : prim.align === 'right' ? 'end' : 'start'
  const textX =
    prim.align === 'center' ? boxX + boxW / 2 : prim.align === 'right' ? boxX + boxW : boxX

  return (
    <text
      key={prim.id}
      fontFamily={prim.mono ? FONT_MONO : FONT_SANS}
      fontSize={fsPx}
      fontWeight={prim.bold ? 700 : 400}
      fontStyle={prim.italic ? 'italic' : 'normal'}
      fill={prim.color}
      textAnchor={anchor}
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      {lines.map((line, i) => (
        <tspan key={i} x={textX} y={startY + i * lhPx}>
          {line || ' '}
        </tspan>
      ))}
    </text>
  )
}

export const VectorCanvas = memo(function VectorCanvas({
  scene,
  selectedNodeId,
  activeFieldKey,
  interactive = true,
  maskInteractive = false,
  revealedMaskKeys,
  nextMaskKey,
  panMode = false,
  onSelectNode,
  onEditField,
  onMoveNode,
  onMoveHandle,
  onResetHandle,
  onLiveDragChange,
  onBackgroundClick,
  onToggleRevealMask,
  onRevealNextMask,
  className = '',
}: VectorCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const dragRef = useRef<ActiveDrag | null>(null)
  const rafRef = useRef<number | null>(null)
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null)
  const vw = scene.width * PX
  const vh = scene.height * PX
  const theme = ACADEMIC_THEMES[scene.themeId]

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // 若拖拽中途切换为画布平移模式，立即安全取消当前拖拽，避免热区卸载导致状态卡死
  useEffect(() => {
    if (!panMode || !dragRef.current) return
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    dragRef.current = null
    setActiveDrag(null)
    onLiveDragChange?.(null)
  }, [panMode, onLiveDragChange])

  // 静态图元层 memo 化：缩放、选中高亮变化时 0 重复计算 SVG 文本与形状
  const basePrimitivesLayer = useMemo(
    () =>
      scene.primitives
        .filter((p) => p.kind !== 'mask')
        .map((p) => renderSvgPrimitive(p, scene.themeId, onToggleRevealMask)),
    [scene.primitives, scene.themeId, onToggleRevealMask],
  )

  const maskPrimitivesLayer = useMemo(
    () =>
      scene.primitives
        .filter((p) => p.kind === 'mask')
        .map((p) =>
          renderSvgPrimitive(p, scene.themeId, onToggleRevealMask, {
            revealedMaskKeys,
            nextMaskKey,
          }),
        ),
    [scene.primitives, scene.themeId, onToggleRevealMask, revealedMaskKeys, nextMaskKey],
  )

  // 按 fieldKey 聚合所有可点击原地编辑的文字/胶囊包围盒
  const fieldRegions = useMemo<FieldRegion[]>(() => {
    const map = new Map<
      string,
      { nodeId?: string; minX: number; minY: number; maxX: number; maxY: number }
    >()
    for (const p of scene.primitives) {
      if ((p.kind === 'rect' || p.kind === 'text' || p.kind === 'mask') && p.fieldKey) {
        const cur = map.get(p.fieldKey)
        if (!cur) {
          map.set(p.fieldKey, {
            nodeId: 'nodeId' in p ? p.nodeId : undefined,
            minX: p.x,
            minY: p.y,
            maxX: p.x + p.w,
            maxY: p.y + p.h,
          })
        } else {
          cur.minX = Math.min(cur.minX, p.x)
          cur.minY = Math.min(cur.minY, p.y)
          cur.maxX = Math.max(cur.maxX, p.x + p.w)
          cur.maxY = Math.max(cur.maxY, p.y + p.h)
        }
      }
    }
    return Array.from(map.entries()).map(([fieldKey, b]) => ({
      fieldKey,
      nodeId: b.nodeId,
      x: b.minX * PX,
      y: b.minY * PX,
      w: Math.max(24, (b.maxX - b.minX) * PX),
      h: Math.max(20, (b.maxY - b.minY) * PX),
    }))
  }, [scene.primitives])

  // 计算当前正在编辑字段的精确高亮框
  const highlightBox = useMemo(() => {
    if (!activeFieldKey) return null
    const reg = fieldRegions.find((r) => r.fieldKey === activeFieldKey)
    if (reg) {
      const pad = 5
      return {
        x: Math.max(2, reg.x - pad),
        y: Math.max(2, reg.y - pad),
        w: Math.min(vw - 4, reg.w + pad * 2),
        h: Math.min(vh - 4, reg.h + pad * 2),
        fallbackNode: false,
      }
    }
    if (activeFieldKey.startsWith('node.')) {
      const nid = activeFieldKey.split('.')[1]
      const hb = scene.hitboxes.find((h) => h.nodeId === nid)
      if (hb) {
        return { x: hb.x * PX, y: hb.y * PX, w: hb.w * PX, h: hb.h * PX, fallbackNode: true }
      }
    }
    return null
  }, [activeFieldKey, fieldRegions, scene.hitboxes, vw, vh])

  const beginNodePointer = (
    e: React.PointerEvent<SVGRectElement>,
    nodeId: string,
    clickedAnchor?: InlineEditAnchor,
  ) => {
    if (e.button !== 0 || !interactive || panMode) return
    const hb = scene.hitboxes.find((h) => h.nodeId === nodeId)
    if (!hb) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const next: ActiveDrag = {
      kind: 'node',
      nodeId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      dxIn: 0,
      dyIn: 0,
      moved: false,
      shiftLocked: false,
      clickedFieldAnchor: clickedAnchor,
    }
    dragRef.current = next
    setActiveDrag(next)
  }

  const beginHandlePointer = (e: React.PointerEvent<SVGGElement>, handle: DragHandle) => {
    if (e.button !== 0 || !interactive || panMode || !onMoveHandle) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    onSelectNode?.(handle.nodeId)
    const next: ActiveDrag = {
      kind: 'handle',
      nodeId: handle.nodeId,
      handleId: handle.id,
      axis: handle.axis,
      startClientX: e.clientX,
      startClientY: e.clientY,
      dxIn: 0,
      dyIn: 0,
      moved: false,
      shiftLocked: false,
    }
    dragRef.current = next
    setActiveDrag(next)
  }

  const handlePointerMove = (e: React.PointerEvent<SVGElement>) => {
    const cur = dragRef.current
    if (!cur || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return

    const rawDx = e.clientX - cur.startClientX
    const rawDy = e.clientY - cur.startClientY
    const threshold = cur.kind === 'handle' ? 3 : 5
    const moved = cur.moved || Math.hypot(rawDx, rawDy) > threshold
    if (!moved) return

    let dxIn = (rawDx / rect.width) * scene.width
    let dyIn = (rawDy / rect.height) * scene.height
    let shiftLocked = false

    if (cur.axis === 'x') {
      dyIn = 0
    } else if (cur.axis === 'y') {
      dxIn = 0
    } else if (e.shiftKey) {
      shiftLocked = true
      if (Math.abs(dxIn) >= Math.abs(dyIn)) dyIn = 0
      else dxIn = 0
    }

    dxIn = Math.round(dxIn * 1000) / 1000
    dyIn = Math.round(dyIn * 1000) / 1000

    const updated: ActiveDrag = { ...cur, moved: true, dxIn, dyIn, shiftLocked }
    dragRef.current = updated

    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null
        const latest = dragRef.current
        if (!latest || !latest.moved) return
        setActiveDrag(latest)
        onLiveDragChange?.({
          kind: latest.kind,
          nodeId: latest.nodeId,
          dxIn: latest.dxIn,
          dyIn: latest.dyIn,
        })
      })
    }
  }

  const cancelPointerDrag = (e: React.PointerEvent<SVGElement>) => {
    if (!dragRef.current) return
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    dragRef.current = null
    setActiveDrag(null)
    onLiveDragChange?.(null)
  }

  const handlePointerUp = (e: React.PointerEvent<SVGElement>) => {
    const finished = dragRef.current
    if (!finished) return
    e.stopPropagation()
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
    dragRef.current = null
    setActiveDrag(null)
    onLiveDragChange?.(null)

    if (finished.kind === 'handle') {
      if (finished.moved && onMoveHandle) {
        const dxIn = Number(finished.dxIn.toFixed(3))
        const dyIn = Number(finished.dyIn.toFixed(3))
        if (Math.abs(dxIn) >= 0.025 || Math.abs(dyIn) >= 0.025) {
          onMoveHandle(finished.nodeId, dxIn, dyIn)
        }
      }
      return
    }

    if (finished.moved && onMoveNode) {
      const dxIn = Number(finished.dxIn.toFixed(3))
      const dyIn = Number(finished.dyIn.toFixed(3))
      if (Math.abs(dxIn) >= 0.025 || Math.abs(dyIn) >= 0.025) {
        onSelectNode?.(finished.nodeId)
        onMoveNode(finished.nodeId, dxIn, dyIn)
        return
      }
    }

    // 未拖动 -> 视为精准单击：直接选中卡片并弹出原地编辑气泡！
    onSelectNode?.(finished.nodeId)
    if (finished.clickedFieldAnchor && onEditField) {
      onEditField(finished.clickedFieldAnchor, finished.nodeId)
    } else if (onEditField) {
      const titleReg = fieldRegions.find((r) => r.fieldKey === `node.${finished.nodeId}.title`)
      if (titleReg) {
        onEditField(
          {
            fieldKey: titleReg.fieldKey,
            xPct: (titleReg.x / vw) * 100,
            yPct: (titleReg.y / vh) * 100,
            wPct: (titleReg.w / vw) * 100,
            hPct: (titleReg.h / vh) * 100,
          },
          finished.nodeId,
        )
      }
    }
  }

  const fieldHitClass = theme.isDark ? 'cg-field-hit cg-field-hit-dark' : 'cg-field-hit'

  // 计算拖拽实时坐标徽章锚点
  const dragBadgePos = useMemo(() => {
    if (!activeDrag?.moved) return null
    if (activeDrag.kind === 'handle') {
      const h = scene.handles.find((item) => item.id === activeDrag.handleId || item.nodeId === activeDrag.nodeId)
      if (!h) return null
      const bx = Math.min(vw - 156, Math.max(8, h.x * PX - 74))
      const by = h.y * PX > 36 ? h.y * PX - 30 : h.y * PX + 16
      return {
        x: bx,
        y: by,
        w: 148,
        text: `触点 (${activeDrag.dxIn >= 0 ? '+' : ''}${activeDrag.dxIn.toFixed(2)}, ${activeDrag.dyIn >= 0 ? '+' : ''}${activeDrag.dyIn.toFixed(2)})`,
        color: h.color,
      }
    }
    const hb = scene.hitboxes.find((item) => item.nodeId === activeDrag.nodeId)
    if (!hb) return null
    const bx = Math.min(vw - 164, Math.max(8, hb.x * PX + 4))
    const by = hb.y * PX > 28 ? hb.y * PX - 24 : hb.y * PX + hb.h * PX + 6
    return {
      x: bx,
      y: by,
      w: 156,
      text: `${activeDrag.shiftLocked ? '正交 ' : ''}落位 (${activeDrag.dxIn >= 0 ? '+' : ''}${activeDrag.dxIn.toFixed(2)}, ${activeDrag.dyIn >= 0 ? '+' : ''}${activeDrag.dyIn.toFixed(2)})`,
      color: theme.isDark ? '#38BDF8' : '#C44D34',
    }
  }, [activeDrag, scene.handles, scene.hitboxes, theme.isDark, vw])

  const editInteractive = interactive && !maskInteractive

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${vw} ${vh}`}
      className={`block w-full h-auto select-none ${panMode ? 'cursor-grab' : maskInteractive && nextMaskKey ? 'cursor-pointer' : ''} ${className}`}
      role="img"
      aria-label="16:9 教学矢量图实时画布"
      onClick={() => {
        if (maskInteractive) {
          onRevealNextMask?.()
        } else {
          onBackgroundClick?.()
        }
      }}
    >
      <rect x={0} y={0} width={vw} height={vh} fill={scene.background} />

      {/* 底层矢量图形与文字（拖动时卡片与所有连接线实时 60fps 联动跟随） */}
      {basePrimitivesLayer}

      {/* 卡片整体选中外框（支持按住自由拖动卡片微调位置，单击弹出编辑） */}
      {editInteractive &&
        scene.hitboxes.map((hb) => {
          const isSelected = selectedNodeId === hb.nodeId
          const isDraggingNode = activeDrag?.moved && activeDrag.kind === 'node' && activeDrag.nodeId === hb.nodeId
          return (
            <rect
              key={`hb-${hb.nodeId}`}
              x={hb.x * PX - 2}
              y={hb.y * PX - 2}
              width={hb.w * PX + 4}
              height={hb.h * PX + 4}
              rx={10}
              ry={10}
              className={panMode ? '' : 'cg-card-hit'}
              fill="transparent"
              stroke={isDraggingNode || isSelected ? theme.accent : 'transparent'}
              strokeWidth={isDraggingNode ? 2.4 : isSelected ? 2 : 0}
              strokeDasharray={isDraggingNode ? '6 3' : undefined}
              strokeOpacity={isDraggingNode ? 0.95 : isSelected && highlightBox ? 0.35 : 0.85}
              style={panMode ? { pointerEvents: 'none' } : undefined}
              onPointerDown={(e) => beginNodePointer(e, hb.nodeId)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={cancelPointerDrag}
              onClick={(e) => e.stopPropagation()}
            >
              <title>单击编辑文字 · 按住自由拖动卡片（连线实时跟随，Shift 锁定正交）</title>
            </rect>
          )
        })}

      {/* 精确到每一行文字 / 公式 / 胶囊 / 副板书的“点哪改哪 & 拖卡片走”纯 CSS 热区 */}
      {editInteractive &&
        !panMode &&
        fieldRegions.map((reg) => {
          const anchor: InlineEditAnchor = {
            fieldKey: reg.fieldKey,
            xPct: (reg.x / vw) * 100,
            yPct: (reg.y / vh) * 100,
            wPct: (reg.w / vw) * 100,
            hPct: (reg.h / vh) * 100,
          }
          if (reg.nodeId && onMoveNode) {
            return (
              <rect
                key={`freg-${reg.fieldKey}`}
                x={reg.x - 3}
                y={reg.y - 3}
                width={reg.w + 6}
                height={reg.h + 6}
                rx={7}
                ry={7}
                className={fieldHitClass}
                onPointerDown={(e) => beginNodePointer(e, reg.nodeId!, anchor)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={cancelPointerDrag}
                onClick={(e) => e.stopPropagation()}
              >
                <title>单击直接改字 · 按住可拖动卡片位置（连线实时跟随）</title>
              </rect>
            )
          }
          return (
            <rect
              key={`freg-${reg.fieldKey}`}
              x={reg.x - 3}
              y={reg.y - 3}
              width={reg.w + 6}
              height={reg.h + 6}
              rx={7}
              ry={7}
              className={fieldHitClass}
              onClick={(e) => {
                e.stopPropagation()
                if (reg.nodeId) onSelectNode?.(reg.nodeId)
                onEditField?.(anchor, reg.nodeId)
              }}
            >
              <title>点击直接修改文字</title>
            </rect>
          )
        })}

      {/* 顶层独立课堂挖空遮罩（点击即可精确逐个翻开） */}
      {maskPrimitivesLayer}

      {/* 连接处可拖动触点层（拖动触点时，关联连接线 / 总线 / 里程碑胶囊实时联动跟随） */}
      {editInteractive &&
        !panMode &&
        onMoveHandle &&
        scene.handles.map((handle) => {
          const hx = handle.x * PX
          const hy = handle.y * PX
          const isSelectedNode = selectedNodeId === handle.nodeId
          const isDraggingThis =
            activeDrag?.moved && activeDrag.kind === 'handle' && activeDrag.handleId === handle.id
          const cursorCls =
            handle.axis === 'x'
              ? 'cursor-ew-resize'
              : handle.axis === 'y'
                ? 'cursor-ns-resize'
                : 'cursor-move'

          return (
            <g
              key={`handle-${handle.id}`}
              className={`cg-handle-hit ${cursorCls} ${isDraggingThis || isSelectedNode ? 'cg-handle-active' : ''}`}
              onPointerDown={(e) => beginHandlePointer(e, handle)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={cancelPointerDrag}
              onDoubleClick={(e) => {
                e.stopPropagation()
                onResetHandle?.(handle.nodeId)
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <title>{handle.label}</title>
              {/* 宽容点击热区，同时收敛非显式触点半径以防误抢相邻卡片顶边与胶囊点击 */}
              <circle cx={hx} cy={hy} r={handle.alwaysVisible ? 13 : 11} fill="transparent" />
              {/* 悬停/选中/拖动时的柔和外光环 */}
              <circle
                className="cg-handle-halo"
                cx={hx}
                cy={hy}
                r={isDraggingThis ? 12 : 9.5}
                fill={handle.color}
                fillOpacity={isDraggingThis ? 0.26 : isSelectedNode ? 0.14 : 0}
                stroke={handle.color}
                strokeWidth={isDraggingThis ? 1.8 : 1.2}
                strokeOpacity={isDraggingThis ? 0.9 : isSelectedNode ? 0.5 : 0}
              />
              {/* 触点核心圆点（仅在交互画布展示，导出 SVG/PPTX 自动保持纯净） */}
              {handle.alwaysVisible ? (
                <circle
                  className="cg-handle-core"
                  cx={hx}
                  cy={hy}
                  r={isDraggingThis ? 6.6 : 5.2}
                  fill="transparent"
                  stroke={isDraggingThis ? (theme.isDark ? '#FFFFFF' : '#1C1917') : handle.color}
                  strokeWidth={isDraggingThis ? 2.4 : 1.6}
                  strokeOpacity={isDraggingThis || isSelectedNode ? 0.95 : 0.72}
                />
              ) : (
                <circle
                  className="cg-handle-core"
                  cx={hx}
                  cy={hy}
                  r={isDraggingThis ? 5.8 : 4.5}
                  fill={theme.isDark ? '#0F172A' : '#FFFFFF'}
                  stroke={handle.color}
                  strokeWidth={isDraggingThis ? 2.6 : 2}
                />
              )}
            </g>
          )
        })}

      {/* 拖动卡片或连接触点时的轻量实时偏移坐标徽章 */}
      {dragBadgePos && (
        <g style={{ pointerEvents: 'none' }}>
          <rect
            x={dragBadgePos.x}
            y={dragBadgePos.y}
            width={dragBadgePos.w}
            height={21}
            rx={6}
            fill={dragBadgePos.color}
          />
          <text
            x={dragBadgePos.x + dragBadgePos.w / 2}
            y={dragBadgePos.y + 10.5}
            fontFamily={FONT_SANS}
            fontSize={10.5}
            fontWeight={700}
            fill="#FFFFFF"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {dragBadgePos.text}
          </text>
        </g>
      )}

      {/* 编辑聚焦实时定位高亮层 */}
      {highlightBox && !activeDrag?.moved && (
        <g style={{ pointerEvents: 'none' }}>
          <rect
            x={highlightBox.x - 3}
            y={highlightBox.y - 3}
            width={highlightBox.w + 6}
            height={highlightBox.h + 6}
            rx={11}
            ry={11}
            fill="none"
            stroke="#F59E0B"
            strokeWidth={6}
            strokeOpacity={0.28}
          />
          <rect
            x={highlightBox.x}
            y={highlightBox.y}
            width={highlightBox.w}
            height={highlightBox.h}
            rx={8}
            ry={8}
            fill={theme.isDark ? '#F59E0B' : '#FEF08A'}
            fillOpacity={theme.isDark ? 0.16 : 0.28}
            stroke={theme.isDark ? '#FBBF24' : '#D97706'}
            strokeWidth={2.5}
          />
          {(() => {
            const tagW = highlightBox.fallbackNode ? 124 : 84
            const tagH = 20
            const tagX = Math.min(vw - tagW - 6, Math.max(6, highlightBox.x + highlightBox.w - tagW))
            const tagY =
              highlightBox.y >= tagH + 6
                ? highlightBox.y - tagH - 4
                : highlightBox.y + highlightBox.h + 4
            return (
              <g>
                <rect
                  x={tagX}
                  y={tagY}
                  width={tagW}
                  height={tagH}
                  rx={5}
                  ry={5}
                  fill={theme.isDark ? '#F59E0B' : '#D97706'}
                />
                <text
                  x={tagX + tagW / 2}
                  y={tagY + tagH / 2 + 0.5}
                  fontFamily={FONT_SANS}
                  fontSize={10.5}
                  fontWeight={700}
                  fill={theme.isDark ? '#111820' : '#FFFFFF'}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {highlightBox.fallbackNode ? '✎ 节点内编辑中' : '✎ 正在编辑'}
                </text>
              </g>
            )
          })()}
        </g>
      )}
    </svg>
  )
})
