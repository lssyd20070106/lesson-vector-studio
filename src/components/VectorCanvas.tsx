import { useMemo, useState } from 'react'
import { ACADEMIC_THEMES } from '../engine/themes'
import type { VectorPrimitive, VectorScene } from '../types/lesson'
import type { InlineEditAnchor } from './InlineFieldPopover'

const PX = 100
const FONT_SANS = "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
const FONT_MONO = "'JetBrains Mono', 'Cascadia Code', Consolas, 'Microsoft YaHei', monospace"

interface VectorCanvasProps {
  scene: VectorScene
  selectedNodeId?: string | null
  activeFieldKey?: string | null
  interactive?: boolean
  onSelectNode?: (nodeId: string) => void
  onEditField?: (anchor: InlineEditAnchor, nodeId?: string) => void
  onBackgroundClick?: () => void
  onToggleRevealMask?: (nodeId: string) => void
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
  activeFieldKey,
  interactive = true,
  onSelectNode,
  onEditField,
  onBackgroundClick,
  onToggleRevealMask,
  className = '',
}: VectorCanvasProps) {
  const [hoveredFieldKey, setHoveredFieldKey] = useState<string | null>(null)
  const vw = scene.width * PX
  const vh = scene.height * PX
  const theme = ACADEMIC_THEMES[scene.themeId]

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

  return (
    <svg
      viewBox={`0 0 ${vw} ${vh}`}
      className={`block w-full h-auto select-none ${className}`}
      role="img"
      aria-label="16:9 教学矢量图实时画布"
      onClick={() => onBackgroundClick?.()}
    >
      <rect x={0} y={0} width={vw} height={vh} fill={scene.background} />

      {/* 底层矢量图形与文字 */}
      {scene.primitives
        .filter((p) => p.kind !== 'mask')
        .map((p) => renderSvgPrimitive(p, scene.themeId, onToggleRevealMask))}

      {/* 卡片整体选中外框（点击卡片空白区可选中并编辑标题） */}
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
              strokeWidth={isSelected ? 2 : 0}
              strokeOpacity={isSelected && highlightBox ? 0.35 : 0.85}
              className="cursor-pointer transition-colors hover:stroke-[#C44D34]/45"
              onClick={(e) => {
                e.stopPropagation()
                onSelectNode?.(hb.nodeId)
                const titleReg = fieldRegions.find((r) => r.fieldKey === `node.${hb.nodeId}.title`)
                if (titleReg && onEditField) {
                  onEditField(
                    {
                      fieldKey: titleReg.fieldKey,
                      xPct: (titleReg.x / vw) * 100,
                      yPct: (titleReg.y / vh) * 100,
                      wPct: (titleReg.w / vw) * 100,
                      hPct: (titleReg.h / vh) * 100,
                    },
                    hb.nodeId,
                  )
                }
              }}
            />
          )
        })}

      {/* 精确到每一行文字 / 公式 / 胶囊 / 副板书的“点哪改哪”可点击热区 */}
      {interactive &&
        fieldRegions.map((reg) => {
          const isHovered = hoveredFieldKey === reg.fieldKey && activeFieldKey !== reg.fieldKey
          return (
            <rect
              key={`freg-${reg.fieldKey}`}
              x={reg.x - 3}
              y={reg.y - 3}
              width={reg.w + 6}
              height={reg.h + 6}
              rx={7}
              ry={7}
              fill={isHovered ? (theme.isDark ? '#38BDF8' : '#D97706') : 'transparent'}
              fillOpacity={isHovered ? 0.1 : 0}
              stroke={isHovered ? (theme.isDark ? '#38BDF8' : '#D97706') : 'transparent'}
              strokeWidth={isHovered ? 1.5 : 0}
              strokeDasharray={isHovered ? '4 3' : undefined}
              className="cursor-text"
              onMouseEnter={() => setHoveredFieldKey(reg.fieldKey)}
              onMouseLeave={() => setHoveredFieldKey((cur) => (cur === reg.fieldKey ? null : cur))}
              onClick={(e) => {
                e.stopPropagation()
                if (reg.nodeId) onSelectNode?.(reg.nodeId)
                onEditField?.(
                  {
                    fieldKey: reg.fieldKey,
                    xPct: (reg.x / vw) * 100,
                    yPct: (reg.y / vh) * 100,
                    wPct: (reg.w / vw) * 100,
                    hPct: (reg.h / vh) * 100,
                  },
                  reg.nodeId,
                )
              }}
            >
              <title>点击直接修改文字</title>
            </rect>
          )
        })}

      {/* 顶层独立课堂挖空遮罩（点击即可翻开） */}
      {scene.primitives
        .filter((p) => p.kind === 'mask')
        .map((p) => renderSvgPrimitive(p, scene.themeId, onToggleRevealMask))}

      {/* 编辑聚焦实时定位高亮层（纯前端交互提示，绝不写入导出的 PPTX/SVG） */}
      {highlightBox && (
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
}
