import { useEffect, useRef } from 'react'
import { Check, Eye, EyeOff, Plus, Trash2, X } from 'lucide-react'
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

/** 通用工具：精准切换节点内某一槽位的挖空状态 */
export function toggleNodeMaskSlot(node: DiagramNode, slot: string): Partial<DiagramNode> {
  if (slot === 'all') {
    const isAll = Boolean(
      (node.maskedFields && node.maskedFields.includes('all')) ||
        (!node.maskedFields?.length && node.masked),
    )
    if (isAll) {
      return { masked: false, maskedFields: [] }
    }
    return { masked: true, maskedFields: ['all'] }
  }

  // 如果之前是整卡挖空但没有明细列表，展开现有精细列表再切换目标项
  let current: string[] = []
  if (node.maskedFields && node.maskedFields.length > 0) {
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
  if (slot === 'all') return Boolean(node.masked)
  return false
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
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)
  const field = resolveField(anchor.fieldKey, diagram, onUpdateDiagram)

  useEffect(() => {
    const el = inputRef.current
    if (el) {
      el.focus()
      el.select()
    }
  }, [anchor.fieldKey])

  if (!field) return null

  const placeAbove = anchor.yPct + anchor.hPct > 60
  const centerX = Math.max(19, Math.min(81, anchor.xPct + anchor.wPct / 2))
  const topPct = placeAbove
    ? Math.max(2, anchor.yPct - 2)
    : Math.min(96, anchor.yPct + anchor.hPct + 2)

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
    patchNode({
      points: field.node.points.filter((_, i) => i !== field.pointIndex),
    })
    onClose()
  }

  const activeColor: NodeColorId = field.node?.color ?? 'auto'
  const slotMasked =
    field.node && field.maskSlot ? isNodeSlotSelectedForMask(field.node, field.maskSlot) : false

  return (
    <div
      style={{
        left: `${centerX}%`,
        top: `${topPct}%`,
        transform: placeAbove ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
      }}
      onClick={(e) => e.stopPropagation()}
      className="absolute z-40 w-[356px] max-w-[94%] rounded-xl border-2 border-[#D97706] bg-white p-3 shadow-2xl"
    >
      {/* 标题条 */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
          <span className="h-2 w-2 rounded-full bg-[#D97706]" />
          直接编辑 · {field.label}
        </span>
        <button
          type="button"
          title="关闭 (Esc)"
          onClick={onClose}
          className="rounded p-0.5 text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 自动聚焦直打输入框 */}
      {field.multiline ? (
        <textarea
          ref={inputRef as React.RefObject<HTMLTextAreaElement>}
          rows={3}
          value={field.value}
          placeholder={field.placeholder}
          onChange={(e) => field.onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onClose()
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
            if (e.key === 'Escape' || e.key === 'Enter') onClose()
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
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="跟随整体主题"
                onClick={() => patchNode({ color: 'auto' })}
                className={`rounded px-1.5 py-0.5 text-[10px] transition ${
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
                    onClick={() => patchNode({ color: c.id })}
                    className={`h-4 w-4 rounded-full border border-black/15 transition ${
                      selected ? 'scale-115 ring-2 ring-[#1C1917] ring-offset-1' : 'hover:scale-110'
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
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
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

            <div className="flex items-center gap-1">
              <button
                type="button"
                title="给当前卡片增加一条要点/推理步骤"
                onClick={handleAddStep}
                className="inline-flex items-center gap-0.5 rounded-md border border-[#E3DDD3] bg-[#FAF8F4] px-2 py-1 text-[11px] font-medium text-[#44403C] hover:border-[#C44D34] hover:text-[#C44D34]"
              >
                <Plus className="h-3 w-3" /> 加一步
              </button>
              {field.pointIndex !== undefined && field.node.points.length > 1 && (
                <button
                  type="button"
                  title="删除当前这条要点"
                  onClick={handleDeleteCurrentPoint}
                  className="rounded-md border border-[#E3DDD3] p-1 text-[#A8A29E] hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 底部确认栏 */}
      <div className="mt-2.5 flex items-center justify-between text-[10px] text-[#78716C]">
        <span>{field.multiline ? 'Ctrl+Enter 完成 · Esc 关闭' : 'Enter 完成 · 支持 $公式$'}</span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-md bg-[#1C1917] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#332E2A]"
        >
          <Check className="h-3 w-3" /> 完成
        </button>
      </div>
    </div>
  )
}
