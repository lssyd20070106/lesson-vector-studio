import { ACADEMIC_THEMES } from '../engine/themes'
import type { VectorPrimitive, VectorScene } from '../types/lesson'

const PX = 100
const FONT_SANS = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
const FONT_MONO = "'JetBrains Mono', 'Cascadia Code', Consolas, 'Microsoft YaHei', monospace"

interface VectorCanvasProps {
  scene: VectorScene
  selectedNodeId?: string | null
  interactive?: boolean
  onSelectNode?: (nodeId: string) => void
  onToggleRevealMask?: (nodeId: string) => void
  className?: string
}

function renderSvgPrimitive(
  prim: VectorPrimitive,
  themeId: VectorScene['themeId'],
  onToggleRevealMask?: (nodeId: string) => void,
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
    let arrowPoints: string | null = null
    if (prim.arrowEnd) {
      const dx = x2 - x1
      const dy = y2 - y1
      const len = Math.hypot(dx, dy) || 1
      const ux = dx / len
      const uy = dy / len
      const headLen = Math.max(7.5, sw * 4.2)
      const halfW = headLen * 0.45
      const bx = x2 - ux * headLen
      const by = y2 - uy * headLen
      const p1x = bx - uy * halfW
      const p1y = by + ux * halfW
      const p2x = bx + uy * halfW
      const p2y = by - ux * halfW
      arrowPoints = `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`
    }
    return (
      <g key={prim.id}>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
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
    const fs = (10 * PX) / 72
    return (
      <g
        key={prim.id}
        className="cursor-pointer transition-opacity hover:opacity-85"
        onClick={(e) => {
          e.stopPropagation()
          onToggleRevealMask?.(prim.nodeId)
        }}
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={rx}
          ry={rx}
          fill={theme.maskBg}
          stroke={theme.maskBorder}
          strokeWidth={1.6}
          strokeDasharray="6 4"
        />
        <text
          x={x + w / 2}
          y={y + h / 2}
          fontFamily={FONT_SANS}
          fontSize={fs}
          fontWeight={600}
          fill={theme.maskText}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {prim.label}
        </text>
      </g>
    )
  }

  // Text primitive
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

export function VectorCanvas({
  scene,
  selectedNodeId,
  interactive = true,
  onSelectNode,
  onToggleRevealMask,
  className = '',
}: VectorCanvasProps) {
  const vw = scene.width * PX
  const vh = scene.height * PX
  const theme = ACADEMIC_THEMES[scene.themeId]

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className={`block w-full h-auto select-none ${className}`}
      role="img"
      aria-label="16:9 教学矢量图实时画布"
    >
      <rect x={0} y={0} width={vw} height={vh} fill={scene.background} />

      {/* 底层矢量图形与文字 */}
      {scene.primitives
        .filter((p) => p.kind !== 'mask')
        .map((p) => renderSvgPrimitive(p, scene.themeId, onToggleRevealMask))}

      {/* 交互点击热区与选中态高亮框 */}
      {interactive &&
        scene.hitboxes.map((hb) => {
          const isSelected = selectedNodeId === hb.nodeId
          return (
            <rect
              key={`hb-${hb.nodeId}`}
              x={hb.x * PX - 2}
              y={hb.y * PX - 2}
              width={hb.w * PX + 4}
              height={hb.h * PX + 4}
              rx={10}
              ry={10}
              fill="transparent"
              stroke={isSelected ? theme.accent : 'transparent'}
              strokeWidth={isSelected ? 2.6 : 0}
              strokeDasharray={isSelected ? undefined : '4 4'}
              className="cursor-pointer transition-colors hover:stroke-[#C44D34]/50"
              onClick={() => onSelectNode?.(hb.nodeId)}
            />
          )
        })}

      {/* 顶层独立课堂挖空遮罩（点击即可翻开） */}
      {scene.primitives
        .filter((p) => p.kind === 'mask')
        .map((p) => renderSvgPrimitive(p, scene.themeId, onToggleRevealMask))}
    </svg>
  )
}
