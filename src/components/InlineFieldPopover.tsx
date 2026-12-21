import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Eye, EyeOff, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { NODE_COLOR_LIST } from '../engine/themes'
import type { DiagramNode, LessonDiagram, NodeColorId } from '../types/lesson'

export interface InlineEditAnchor {
  fieldKey: string
  /** 相对于 16:9 画布容器的百分比坐标 (0 ~ 100) */
  xPct: number
  yPct: number
  wPct: number
  hPct: number
}

interface InlineFieldPopoverProps {
  anchor: InlineEditAnchor
  diagram: LessonDiagram
  onUpdateDiagram: (next: LessonDiagram) => void
  onClose: () => void
  onSwitchToField?: (fieldKey: string) => void
  onMaskToggled?: (maskedNow: boolean, label: string) => void
}

interface ResolvedField {
  label: string
  multiline: boolean
  value: string
  placeholder: string
  node?: DiagramNode
  pointIndex?: number
  /** 当前点中的精确挖空槽位（'formula' | 'conclusion' | 'point.0'.. | 'all'） */
  maskSlot?: string
  onChange: (val: string) => void
}

/** 判断节点是否存在手动拖拽的卡片位置或连接触点偏移 */
export function hasDiagramNodeOffset(node?: DiagramNode | null): boolean {
  if (!node) return false
  return (
    (node.offsetX !== undefined && Math.abs(node.offsetX) > 0.01) ||
    (node.offsetY !== undefined && Math.abs(node.offsetY) > 0.01) ||
    (node.anchorOffsetX !== undefined && Math.abs(node.anchorOffsetX) > 0.01) ||
    (node.anchorOffsetY !== undefined && Math.abs(node.anchorOffsetY) > 0.01)
  )
}

/** 收集节点当前存在的所有精细挖空槽位（用于从“整卡挖空”平滑拆为局部挖空） */
function getExpandableMaskSlots(node: DiagramNode, ensureSlot?: string): string[] {
  const slots: string[] = node.points.map((_, idx) => `point.${idx}`)
  if (node.formula) slots.push('formula')
  if (node.conclusion) slots.push('conclusion')
  if (ensureSlot && ensureSlot !== 'all' && !slots.includes(ensureSlot)) {
    slots.push(ensureSlot)
  }
  return slots
}

/** 删除指定索引的要点，并同步清理/重排 maskedFields 中的 point.N 索引 */
export function removePointAndReindexMasks(node: DiagramNode, removeIdx: number): Partial<DiagramNode> {
  const nextPoints = node.points.filter((_, idx) => idx !== removeIdx)
  if (!node.maskedFields || node.maskedFields.length === 0) {
    return { points: nextPoints }
  }
  const nextFields: string[] = []
  for (const slot of node.maskedFields) {
    if (!slot.startsWith('point.')) {
      nextFields.push(slot)
      continue
    }
    const n = Number(slot.slice('point.'.length))
    if (Number.isNaN(n)) continue
    if (n === removeIdx) continue
    nextFields.push(n > removeIdx ? `point.${n - 1}` : slot)
  }
  return {
    points: nextPoints,
    maskedFields: nextFields,
    masked: nextFields.length > 0,
  }
}

/** 通用工具：精准切换节点内某一槽位的挖空状态 */
export function toggleNodeMaskSlot(node: DiagramNode, slot: string): Partial<DiagramNode> {
  const isWholeCard = Boolean(
    (node.maskedFields && node.maskedFields.includes('all')) ||
      (!node.maskedFields?.length && node.masked),
  )

  if (slot === 'all') {
    if (isWholeCard) {
      return { masked: false, maskedFields: [] }
    }
    return { masked: true, maskedFields: ['all'] }
  }

  // 如果之前是整卡挖空，展开现有精细槽位列表后再取消目标项，避免“取消挖空”反而只挖空目标项
  let current: string[] = []
  if (isWholeCard) {
    current = getExpandableMaskSlots(node, slot)
  } else if (node.maskedFields && node.maskedFields.length > 0) {
    current = node.maskedFields.filter((s) => s !== 'all')
  }

  const exists = current.includes(slot)
  const nextFields = exists ? current.filter((s) => s !== slot) : [...current, slot]
  return {
    maskedFields: nextFields,
    masked: nextFields.length > 0,
  }
}

export function isNodeSlotSelectedForMask(node: DiagramNode, slot: string): boolean {
  if (node.maskedFields && node.maskedFields.length > 0) {
    if (slot === 'all') return node.maskedFields.includes('all')
    return node.maskedFields.includes('all') || node.maskedFields.includes(slot)
  }
  return Boolean(node.masked)
}

function isImeComposing(e: React.KeyboardEvent): boolean {
  return e.nativeEvent.isComposing || e.keyCode === 229
}

function resolveField(
  fieldKey: string,
  diagram: LessonDiagram,
  onUpdateDiagram: (next: LessonDiagram) => void,
): ResolvedField | null {
  if (fieldKey === 'diagram.title') {
    return {
      label: '图谱主标题',
      multiline: false,
      value: diagram.title,
      placeholder: '输入板书主标题',
      onChange: (val) => onUpdateDiagram({ ...diagram, title: val }),
    }
  }
  if (fieldKey === 'diagram.subtitle') {
    return {
      label: '副标题 / 主线逻辑',
      multiline: false,
      value: diagram.subtitle,
      placeholder: '一句话说明整张图的核心脉络',
      onChange: (val) => onUpdateDiagram({ ...diagram, subtitle: val }),
    }
  }
  if (fieldKey === 'diagram.rootConcept') {
    return {
      label: '顶部中心主题 / 根节点',
      multiline: false,
      value: diagram.rootConcept,
      placeholder: '如：小李的排名变化 / F合 = ma',
      onChange: (val) => onUpdateDiagram({ ...diagram, rootConcept: val }),
    }
  }
  if (fieldKey === 'diagram.footerNote') {
    return {
      label: '底部教学提示',
      multiline: false,
      value: diagram.footerNote ?? '',
      placeholder: '输入底部总结或解题心法',
      onChange: (val) => onUpdateDiagram({ ...diagram, footerNote: val }),
    }
  }

  if (fieldKey.startsWith('sideNote.')) {
    const [, snId, prop] = fieldKey.split('.')
    const sn = diagram.boardSideNotes.find((s) => s.id === snId)
    if (!sn) return null
    if (prop === 'title') {
      return {
        label: '副板书标题',
        multiline: false,
        value: sn.title,
        placeholder: '输入副板书小标题',
        onChange: (val) =>
          onUpdateDiagram({
            ...diagram,
            boardSideNotes: diagram.boardSideNotes.map((item) =>
              item.id === snId ? { ...item, title: val } : item,
            ),
          }),
      }
    }
    return {
      label: '副板书正文（支持 $LaTeX$ 公式）',
      multiline: true,
      value: sn.content,
      placeholder: '输入公式、易错提醒或典例内容',
      onChange: (val) =>
        onUpdateDiagram({
          ...diagram,
          boardSideNotes: diagram.boardSideNotes.map((item) =>
            item.id === snId ? { ...item, content: val } : item,
          ),
        }),
    }
  }

  if (fieldKey.startsWith('node.')) {
    const parts = fieldKey.split('.')
    const nodeId = parts[1]
    const prop = parts[2]
    const node = diagram.nodes.find((n) => n.id === nodeId)
    if (!node) return null

    const patchNode = (patch: Partial<DiagramNode>) => {
      onUpdateDiagram({
        ...diagram,
        nodes: diagram.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
      })
    }

    if (prop === 'title') {
      return {
        label: '卡片 / 分支标题',
        multiline: false,
        value: node.title,
        placeholder: '输入简洁标题',
        node,
        maskSlot: 'all',
        onChange: (val) => patchNode({ title: val }),
      }
    }
    if (prop === 'tag') {
      return {
        label: '角标标签',
        multiline: false,
        value: node.tag ?? '',
        placeholder: '如：高考高频 / 归谬分支',
        node,
        maskSlot: 'all',
        onChange: (val) => patchNode({ tag: val || undefined }),
      }
    }
    if (prop === 'stageLabel') {
      return {
        label: '年代 / 阶段标签',
        multiline: false,
        value: node.stageLabel ?? '',
        placeholder: '如：1785 年 / 阶段 01',
        node,
        maskSlot: 'all',
        onChange: (val) => patchNode({ stageLabel: val || undefined }),
      }
    }
    if (prop === 'nextLabel') {
      return {
        label: '箭头连接词',
        multiline: false,
        value: node.nextLabel ?? '',
        placeholder: '如：导致 / 推导',
        node,
        onChange: (val) => patchNode({ nextLabel: val || undefined }),
      }
    }
    if (prop === 'formula') {
      return {
        label: '核心公式（支持直接写 $LaTeX$）',
        multiline: false,
        value: node.formula ?? '',
        placeholder: '如：a = F合 / m 或 $\\frac{QK^T}{\\sqrt{d_k}}$',
        node,
        maskSlot: 'formula',
        onChange: (val) => patchNode({ formula: val || undefined }),
      }
    }
    if (prop === 'summary') {
      return {
        label: '补充说明',
        multiline: false,
        value: node.summary ?? '',
        placeholder: '简短补充说明',
        node,
        maskSlot: 'all',
        onChange: (val) => patchNode({ summary: val || undefined }),
      }
    }
    if (prop === 'conclusion') {
      return {
        label: '底部终局结论框',
        multiline: false,
        value: node.conclusion ?? '',
        placeholder: '如：产生矛盾，排除 / 小赵排名下降',
        node,
        maskSlot: 'conclusion',
        onChange: (val) => patchNode({ conclusion: val || undefined }),
      }
    }
    if (prop === 'point') {
      const idx = Number(parts[3] ?? 0)
      return {
        label: `要点 / 推理步骤 ${idx + 1}`,
        multiline: true,
        value: node.points[idx] ?? '',
        placeholder: '输入要点内容，支持 $公式$ 和 -> 箭头',
        node,
        pointIndex: idx,
        maskSlot: `point.${idx}`,
        onChange: (val) => {
          const nextPts = [...node.points]
          nextPts[idx] = val
          patchNode({ points: nextPts })
        },
      }
    }
  }

  return null
}

export function InlineFieldPopover({
  anchor,
  diagram,
  onUpdateDiagram,
  onClose,
  onSwitchToField,
  onMaskToggled,
}: InlineFieldPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const [clampedPos, setClampedPos] = useState<{ left: number; top: number } | null>(null)
  const field = resolveField(anchor.fieldKey, diagram, onUpdateDiagram)
  const nodeHasOffset = hasDiagramNodeOffset(field?.node)

  useEffect(() => {
    const el = inputRef.current
    if (el) {
      el.focus()
      el.select()
    }
  }, [anchor.fieldKey])

  // 按实际渲染尺寸与容器边界精确防溢出夹紧（兼容小屏笔记本、边缘卡片与高卡片）
  useLayoutEffect(() => {
    const updatePosition = () => {
      const el = popoverRef.current
      const parent = el?.offsetParent as HTMLElement | null
      if (!el || !parent) return
      const parentW = parent.clientWidth
      const parentH = parent.clientHeight
      const popW = el.offsetWidth
      const popH = el.offsetHeight
      if (!parentW || !parentH || !popW || !popH) return

      const pad = 8
      const gap = 10
      const anchorCenterX = ((anchor.xPct + anchor.wPct / 2) / 100) * parentW
      const anchorTop = (anchor.yPct / 100) * parentH
      const anchorBottom = ((anchor.yPct + anchor.hPct) / 100) * parentH

      const maxLeft = Math.max(pad, parentW - popW - pad)
      const left = Math.max(pad, Math.min(maxLeft, anchorCenterX - popW / 2))

      const maxTop = Math.max(pad, parentH - popH - pad)
      const spaceBelow = parentH - anchorBottom - pad
      const spaceAbove = anchorTop - pad

      let top: number
      if (spaceBelow >= popH + gap) {
        top = anchorBottom + gap
      } else if (spaceAbove >= popH + gap) {
        top = anchorTop - popH - gap
      } else if (spaceAbove > spaceBelow) {
        top = Math.max(pad, Math.min(maxTop, anchorTop - popH - gap))
      } else {
        top = Math.max(pad, Math.min(maxTop, anchorBottom + gap))
      }

      setClampedPos((prev) =>
        prev && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.top - top) < 0.5
          ? prev
          : { left, top },
      )
    }

    updatePosition()
    window.addEventListener('resize', updatePosition)
    return () => window.removeEventListener('resize', updatePosition)
  }, [anchor.fieldKey, anchor.xPct, anchor.yPct, anchor.wPct, anchor.hPct, nodeHasOffset])

  if (!field) return null

  const placeAbove = anchor.yPct + anchor.hPct > 50
  const centerX = Math.max(22, Math.min(78, anchor.xPct + anchor.wPct / 2))
  const topPct = placeAbove
    ? Math.max(4, anchor.yPct - 2)
    : Math.min(92, anchor.yPct + anchor.hPct + 2)

  const patchNode = (patch: Partial<DiagramNode>) => {
    if (!field.node) return
    onUpdateDiagram({
      ...diagram,
      nodes: diagram.nodes.map((n) => (n.id === field.node!.id ? { ...n, ...patch } : n)),
    })
  }

  const handleAddStep = () => {
    if (!field.node) return
    const nextIdx = field.node.points.length
    patchNode({ points: [...field.node.points, '新推理步骤 / 要点'] })
    onSwitchToField?.(`node.${field.node.id}.point.${nextIdx}`)
  }

  const handleDeleteCurrentPoint = () => {
    if (!field.node || field.pointIndex === undefined || field.node.points.length <= 1) return
    patchNode(removePointAndReindexMasks(field.node, field.pointIndex))
    onClose()
  }

  const handleResetNodePosition = () => {
    if (!field.node) return
    patchNode({
      offsetX: undefined,
      offsetY: undefined,
      anchorOffsetX: undefined,
      anchorOffsetY: undefined,
    })
  }

  const activeColor: NodeColorId = field.node?.color ?? 'auto'
  const slotMasked =
    field.node && field.maskSlot ? isNodeSlotSelectedForMask(field.node, field.maskSlot) : false

  const positionStyle: React.CSSProperties = clampedPos
    ? {
        left: `${clampedPos.left}px`,
        top: `${clampedPos.top}px`,
      }
    : {
        left: `${centerX}%`,
        top: `${topPct}%`,
        transform: placeAbove ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }

  return (
    <div
      ref={popoverRef}
      style={positionStyle}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !isImeComposing(e)) {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
      className="absolute z-40 w-[356px] max-w-[94%] rounded-xl border-2 border-[#D97706] bg-white p-3 shadow-2xl"
    >
      {/* 标题条 */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-[#92400E]">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#D97706]" />
          <span className="truncate">直接编辑 · {field.label}</span>
        </span>
        <button
          type="button"
          title="关闭 (Esc)"
          onClick={onClose}
          className="shrink-0 rounded p-0.5 text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 自动聚焦直打输入框（兼容中文输入法组字，避免回车选词误关） */}
      {field.multiline ? (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          rows={3}
          value={field.value}
          placeholder={field.placeholder}
          onChange={(e) => field.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return
            if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }
          }}
          className="w-full resize-none rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-2 text-xs leading-relaxed text-[#1C1917] focus:border-[#D97706] focus:bg-white focus:outline-none"
        />
      ) : (
        <input
          ref={inputRef as React.RefObject<HTMLInputElement>}
          type="text"
          value={field.value}
          placeholder={field.placeholder}
          onChange={(e) => field.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return
            if (e.key === 'Escape' || e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              onClose()
            }
          }}
          className="w-full rounded-lg border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-2 text-xs font-medium text-[#1C1917] focus:border-[#D97706] focus:bg-white focus:outline-none"
        />
      )}

      {/* 单张卡片 8 色直选 + 精确挖空此项 */}
      {field.node && (
        <div className="mt-2.5 space-y-2 border-t border-[#EFEAE0] pt-2">
          {/* 单卡 8 色选色条 */}
          <div className="flex items-center justify-between gap-1.5">
            <span className="shrink-0 text-[10px] font-medium text-[#78716C]">单卡配色</span>
            <div className="flex flex-wrap items-center justify-end gap-1">
              <button
                type="button"
                title="跟随整体主题"
                aria-pressed={activeColor === 'auto'}
                onClick={() => patchNode({ color: 'auto' })}
                className={`shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] transition ${
                  activeColor === 'auto'
                    ? 'bg-[#1C1917] font-semibold text-white'
                    : 'border border-[#E3DDD3] bg-[#FAF8F4] text-[#57534E] hover:border-[#1C1917]'
                }`}
              >
                默认
              </button>
              {NODE_COLOR_LIST.map((c) => {
                const selected = activeColor === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    aria-label={`选择${c.label}`}
                    aria-pressed={selected}
                    onClick={() => patchNode({ color: c.id })}
                    className={`h-4 w-4 shrink-0 rounded-full border border-black/15 transition ${
                      selected ? 'scale-110 ring-2 ring-[#1C1917] ring-offset-1' : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: c.swatch }}
                  />
                )
              })}
            </div>
          </div>

          {/* 精确挖空开关 + 加一步 + 删此步 */}
          <div className="flex items-center justify-between gap-1.5">
            {field.maskSlot ? (
              <button
                type="button"
                onClick={() => {
                  const patch = toggleNodeMaskSlot(field.node!, field.maskSlot!)
                  patchNode(patch)
                  onMaskToggled?.(!slotMasked, field.label)
                }}
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                  slotMasked
                    ? 'border-[#C44D34] bg-[#FBECE8] text-[#A63A24]'
                    : 'border-[#E3DDD3] bg-[#FAF8F4] text-[#44403C] hover:border-[#C44D34] hover:text-[#C44D34]'
                }`}
              >
                {slotMasked ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {field.maskSlot === 'all'
                  ? slotMasked
                    ? '已设为整卡挖空'
                    : '设为整卡挖空'
                  : slotMasked
                    ? '已挖空此位置'
                    : '单独挖空此位置'}
              </button>
            ) : (
              <span />
            )}

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                title="给当前卡片增加一条要点/推理步骤"
                onClick={handleAddStep}
                className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[#E3DDD3] bg-[#FAF8F4] px-2 py-1 text-[11px] font-medium text-[#44403C] hover:border-[#C44D34] hover:text-[#C44D34]"
              >
                <Plus className="h-3 w-3" /> 加一步
              </button>
              {field.pointIndex !== undefined && field.node.points.length > 1 && (
                <button
                  type="button"
                  title="删除当前这条要点"
                  onClick={handleDeleteCurrentPoint}
                  className="shrink-0 rounded-md border border-[#E3DDD3] p-1 text-[#A8A29E] hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 底部确认栏 */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[10px] text-[#78716C]">
        <span className="truncate">
          {field.multiline ? 'Ctrl+Enter 完成 · Esc 关闭' : 'Enter 完成 · Esc 关闭'}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {nodeHasOffset && (
            <button
              type="button"
              title="复位此卡位置及连接触点到默认网格"
              aria-label="复位此卡位置"
              onClick={handleResetNodePosition}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#E7C6BD] bg-[#FBECE8] px-2 py-1 text-[11px] font-semibold text-[#A63A24] transition hover:border-[#C44D34] hover:bg-[#f5d5cd]"
            >
              <RotateCcw className="h-3 w-3" />
              复位位置
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-[#1C1917] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#332E2A]"
          >
            <Check className="h-3 w-3" /> 完成
          </button>
        </div>
      </div>
    </div>
  )
}
