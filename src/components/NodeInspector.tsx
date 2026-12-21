import { memo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileText,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import {
  hasDiagramNodeOffset,
  isNodeSlotSelectedForMask,
  removePointAndReindexMasks,
  toggleNodeMaskSlot,
} from './InlineFieldPopover'
import { NODE_COLOR_LIST } from '../engine/themes'
import type {
  BoardSideNote,
  DiagramLayoutType,
  DiagramNode,
  LessonDiagram,
  NodeColorId,
} from '../types/lesson'

interface NodeInspectorProps {
  diagram: LessonDiagram
  layout: DiagramLayoutType
  selectedNodeId: string | null
  onSelectNode: (id: string) => void
  onFocusField?: (fieldKey: string | null) => void
  onUpdateDiagram: (next: LessonDiagram) => void
  onMaskToggled?: (maskedNow: boolean, label: string) => void
}

export const NodeInspector = memo(function NodeInspector({
  diagram,
  layout,
  selectedNodeId,
  onSelectNode,
  onFocusField,
  onUpdateDiagram,
  onMaskToggled,
}: NodeInspectorProps) {
  const [tab, setTab] = useState<'nodes' | 'board'>('nodes')
  const [showAdvanced, setShowAdvanced] = useState(false)

  const bindFocus = (fieldKey: string) => ({
    onFocus: () => onFocusField?.(fieldKey),
    onBlur: () => onFocusField?.(null),
  })

  const activeNode =
    diagram.nodes.find((n) => n.id === selectedNodeId) ?? diagram.nodes[0] ?? null
  const activeIdx = activeNode ? diagram.nodes.findIndex((n) => n.id === activeNode.id) : -1

  const updateNode = (id: string, patch: Partial<DiagramNode>) => {
    onUpdateDiagram({
      ...diagram,
      nodes: diagram.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    })
  }

  const handleToggleMask = (node: DiagramNode, slot: string, label: string) => {
    const wasMasked = isNodeSlotSelectedForMask(node, slot)
    const patch = toggleNodeMaskSlot(node, slot)
    updateNode(node.id, patch)
    onMaskToggled?.(!wasMasked, label)
  }

  const addNode = () => {
    if (diagram.nodes.length >= 6) return
    const idx = diagram.nodes.length + 1
    const newNode: DiagramNode = {
      id: `n_${Date.now()}`,
      title: layout === 'reasoning_tree' ? `新分支假设 ${idx}` : `新卡片 0${idx}`,
      tag: '核心',
      emphasis: 'normal',
      color: 'auto',
      masked: false,
      stageLabel: `阶段 0${idx}`,
      points:
        layout === 'reasoning_tree'
          ? ['前提条件', '中间推导']
          : ['输入核心要点（建议 ≤35 字）'],
      conclusion: layout === 'reasoning_tree' ? '得出结论' : undefined,
    }
    onUpdateDiagram({ ...diagram, nodes: [...diagram.nodes, newNode] })
    onSelectNode(newNode.id)
  }

  const removeNode = (id: string) => {
    if (diagram.nodes.length <= 1) return
    const nextNodes = diagram.nodes.filter((n) => n.id !== id)
    onUpdateDiagram({ ...diagram, nodes: nextNodes })
    if (nextNodes[0]) onSelectNode(nextNodes[0].id)
  }

  const moveNode = (idx: number, delta: -1 | 1) => {
    const target = idx + delta
    if (target < 0 || target >= diagram.nodes.length) return
    const copy = [...diagram.nodes]
    const [item] = copy.splice(idx, 1)
    copy.splice(target, 0, item)
    onUpdateDiagram({ ...diagram, nodes: copy })
  }

  const updateSideNote = (id: string, patch: Partial<BoardSideNote>) => {
    onUpdateDiagram({
      ...diagram,
      boardSideNotes: diagram.boardSideNotes.map((sn) =>
        sn.id === id ? { ...sn, ...patch } : sn,
      ),
    })
  }

  const addSideNote = () => {
    if (diagram.boardSideNotes.length >= 4) return
    const next: BoardSideNote = {
      id: `sn_${Date.now()}`,
      kind: 'warning',
      title: '新增易错/公式卡片',
      content: '在此输入公式、易错提醒或课堂思考例题。',
    }
    onUpdateDiagram({ ...diagram, boardSideNotes: [...diagram.boardSideNotes, next] })
  }

  const removeSideNote = (id: string) => {
    onUpdateDiagram({
      ...diagram,
      boardSideNotes: diagram.boardSideNotes.filter((sn) => sn.id !== id),
    })
  }

  const isReasoning = layout === 'reasoning_tree'
  const isTimeline = layout === 'timeline_evo'
  const isFlow = layout === 'logic_flow'
  const isBoard = layout === 'board_layout'
  const activeColor: NodeColorId = activeNode?.color ?? 'auto'
  const activeHasOffset = hasDiagramNodeOffset(activeNode)
  const activeIsAllMasked = activeNode ? isNodeSlotSelectedForMask(activeNode, 'all') : false

  return (
    <aside className="flex h-full flex-col border-l border-[#E3DDD3] bg-white">
      {/* 极简双 Tab */}
      <div className="flex border-b border-[#E3DDD3] bg-[#FAF8F4] px-2 pt-2">
        <button
          type="button"
          onClick={() => setTab('nodes')}
          className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-t-md px-2.5 py-2 text-xs font-semibold transition-colors ${
            tab === 'nodes'
              ? 'border border-b-0 border-[#E3DDD3] bg-white text-[#1C1917]'
              : 'text-[#78716C] hover:text-[#1C1917]'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" />
          {isReasoning ? `分支内容 (${diagram.nodes.length})` : `卡片内容 (${diagram.nodes.length})`}
        </button>
        <button
          type="button"
          onClick={() => setTab('board')}
          className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-t-md px-2.5 py-2 text-xs font-semibold transition-colors ${
            tab === 'board'
              ? 'border border-b-0 border-[#E3DDD3] bg-white text-[#1C1917]'
              : 'text-[#78716C] hover:text-[#1C1917]'
          }`}
        >
          <FileText className="h-3.5 w-3.5 shrink-0" />
          {isBoard ? '标题与右侧副板书' : '标题与中心主题'}
        </button>
      </div>

      {tab === 'nodes' ? (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {/* 快速点选卡片栏 */}
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#78716C]">点选卡片，或直接点左侧画布修改</span>
              <button
                type="button"
                onClick={addNode}
                disabled={diagram.nodes.length >= 6}
                title={diagram.nodes.length >= 6 ? '单页最多支持 6 张卡片以保证排版清晰' : '新增一张卡片'}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#1C1917] transition hover:border-[#C44D34] hover:text-[#C44D34] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> 加一张
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {diagram.nodes.map((node, i) => {
                const isSel = activeNode?.id === node.id
                const hasMask = Boolean(node.masked || (node.maskedFields && node.maskedFields.length > 0))
                const hasOffset = hasDiagramNodeOffset(node)
                return (
                  <button
                    key={node.id}
                    type="button"
                    title={hasOffset ? `${node.title}（已微调位置）` : node.title}
                    onClick={() => onSelectNode(node.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
                      isSel
                        ? 'border-[#C44D34] bg-[#FBECE8] font-semibold text-[#A63A24]'
                        : 'border-[#E3DDD3] bg-[#FAF8F4] text-[#44403C] hover:border-[#B9B0A2]'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-65">0{i + 1}</span>
                    <span className="max-w-[92px] truncate">{node.title}</span>
                    {hasMask && <EyeOff className="h-3 w-3 shrink-0 text-[#C44D34]" />}
                  </button>
                )
              })}
            </div>
          </div>

          {activeNode && (
            <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
              {/* 卡片顺序、位置复位与删除 */}
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-xs font-bold text-[#1C1917]">
                  第 {activeIdx + 1} {isReasoning ? '条推理分支' : '张卡片'}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  {activeHasOffset && (
                    <button
                      type="button"
                      title="恢复当前卡片与连接触点到默认网格位置"
                      onClick={() =>
                        updateNode(activeNode.id, {
                          offsetX: undefined,
                          offsetY: undefined,
                          anchorOffsetX: undefined,
                          anchorOffsetY: undefined,
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#E7C6BD] bg-[#FBECE8] px-1.5 py-0.5 text-[10px] font-semibold text-[#A63A24] transition hover:border-[#C44D34] hover:bg-[#f5d5cd]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      复位位置
                    </button>
                  )}
                  <button
                    type="button"
                    title="前移"
                    disabled={activeIdx <= 0}
                    onClick={() => moveNode(activeIdx, -1)}
                    className="rounded border border-[#E3DDD3] p-1 text-[#57534E] hover:bg-[#FAF8F4] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="后移"
                    disabled={activeIdx >= diagram.nodes.length - 1}
                    onClick={() => moveNode(activeIdx, 1)}
                    className="rounded border border-[#E3DDD3] p-1 text-[#57534E] hover:bg-[#FAF8F4] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={diagram.nodes.length <= 1 ? '至少保留 1 张卡片' : '删除此卡片'}
                    disabled={diagram.nodes.length <= 1}
                    onClick={() => removeNode(activeNode.id)}
                    className="rounded border border-[#E3DDD3] p-1 text-[#B91C1C] hover:bg-red-50 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 1. 标题 */}
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                  {isReasoning ? '分支假设标题' : '卡片标题'}
                </span>
                <input
                  type="text"
                  value={activeNode.title}
                  onChange={(e) => updateNode(activeNode.id, { title: e.target.value })}
                  {...bindFocus(`node.${activeNode.id}.title`)}
                  className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                />
              </label>

              {/* 2. 单张卡片专属颜色自由选择（跟随主题 + 8 套克制学术色） */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#78716C]">单张卡片专属颜色</span>
                  <span className="text-[10px] text-[#A8A29E]">
                    {activeColor === 'auto'
                      ? '跟随整体预设'
                      : NODE_COLOR_LIST.find((c) => c.id === activeColor)?.label}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] px-2.5 py-2">
                  <button
                    type="button"
                    aria-pressed={activeColor === 'auto'}
                    onClick={() => updateNode(activeNode.id, { color: 'auto' })}
                    className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] transition ${
                      activeColor === 'auto'
                        ? 'bg-[#1C1917] font-semibold text-white'
                        : 'border border-[#DFD9CE] bg-white text-[#57534E] hover:border-[#1C1917]'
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
                        onClick={() => updateNode(activeNode.id, { color: c.id })}
                        className={`h-5 w-5 shrink-0 rounded-full border border-black/15 transition ${
                          selected
                            ? 'scale-110 ring-2 ring-[#1C1917] ring-offset-1'
                            : 'hover:scale-110'
                        }`}
                        style={{ backgroundColor: c.swatch }}
                      />
                    )
                  })}
                </div>
              </div>

              {/* 专属图型字段 */}
              {isTimeline && (
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    时间轴年代 / 阶段名
                  </span>
                  <input
                    type="text"
                    placeholder="如：1785 年"
                    value={activeNode.stageLabel ?? ''}
                    onChange={(e) =>
                      updateNode(activeNode.id, { stageLabel: e.target.value || undefined })
                    }
                    {...bindFocus(`node.${activeNode.id}.stageLabel`)}
                    className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                </label>
              )}

              {isFlow && (
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    指向下一步的箭头文字
                  </span>
                  <input
                    type="text"
                    placeholder="如：促使 / 线性映射"
                    value={activeNode.nextLabel ?? ''}
                    onChange={(e) =>
                      updateNode(activeNode.id, { nextLabel: e.target.value || undefined })
                    }
                    {...bindFocus(`node.${activeNode.id}.nextLabel`)}
                    className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                </label>
              )}

              {/* 3. 分点要点（每条右侧自带独立小眼睛“精确挖空此条”按钮！） */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#78716C]">
                    {isReasoning ? '推理步骤（点右侧眼睛可单独挖空某步）' : '内容要点（点右侧眼睛可单独挖空）'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateNode(activeNode.id, {
                        points: [...activeNode.points, isReasoning ? '新推导步骤' : '补充新要点'],
                      })
                    }
                    className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-[#C44D34] hover:underline"
                  >
                    + 加一条
                  </button>
                </div>
                <div className="space-y-1.5">
                  {activeNode.points.map((pt, pIdx) => {
                    const slot = `point.${pIdx}`
                    const isMaskedItem = isNodeSlotSelectedForMask(activeNode, slot)
                    return (
                      <div key={pIdx} className="flex items-start gap-1">
                        <textarea
                          rows={2}
                          value={pt}
                          onChange={(e) => {
                            const nextPts = [...activeNode.points]
                            nextPts[pIdx] = e.target.value
                            updateNode(activeNode.id, { points: nextPts })
                          }}
                          {...bindFocus(`node.${activeNode.id}.point.${pIdx}`)}
                          className={`flex-1 resize-none rounded-md border px-2 py-1 text-xs leading-relaxed focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none ${
                            isMaskedItem
                              ? 'border-[#C44D34]/60 bg-[#FBECE8]/35'
                              : 'border-[#DFD9CE] bg-white'
                          }`}
                        />
                        <div className="flex flex-col gap-0.5 pt-0.5">
                          <button
                            type="button"
                            title={isMaskedItem ? '取消挖空这一条' : '单独挖空这一条'}
                            onClick={() => handleToggleMask(activeNode, slot, `要点 ${pIdx + 1}`)}
                            className={`rounded p-1 transition ${
                              isMaskedItem
                                ? 'bg-[#FBECE8] text-[#C44D34]'
                                : 'text-[#A8A29E] hover:bg-[#FAF8F4] hover:text-[#1C1917]'
                            }`}
                          >
                            {isMaskedItem ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            title={activeNode.points.length <= 1 ? '至少保留 1 条要点' : '删除此条'}
                            disabled={activeNode.points.length <= 1}
                            onClick={() =>
                              updateNode(activeNode.id, removePointAndReindexMasks(activeNode, pIdx))
                            }
                            className="rounded p-1 text-[#A8A29E] hover:bg-red-50 hover:text-[#B91C1C] disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* 4. 底部实心结论框（自带独立挖空眼睛按钮） */}
              {(isReasoning || layout === 'xmind_right' || layout === 'xmind_org') && (
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#78716C]">
                      底部终局结论框（实心高亮色块）
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleMask(activeNode, 'conclusion', '底部结论框')}
                      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                        isNodeSlotSelectedForMask(activeNode, 'conclusion')
                          ? 'bg-[#FBECE8] text-[#C44D34]'
                          : 'text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]'
                      }`}
                    >
                      {isNodeSlotSelectedForMask(activeNode, 'conclusion') ? (
                        <>
                          <EyeOff className="h-3 w-3" /> 已挖空
                        </>
                      ) : (
                        <>
                          <Eye className="h-3 w-3" /> 挖空结论
                        </>
                      )}
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="例：产生矛盾，排除 / 小赵排名下降"
                    value={activeNode.conclusion ?? ''}
                    onChange={(e) =>
                      updateNode(activeNode.id, { conclusion: e.target.value || undefined })
                    }
                    {...bindFocus(`node.${activeNode.id}.conclusion`)}
                    className={`w-full rounded-md border px-2.5 py-1.5 text-xs font-semibold focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none ${
                      isNodeSlotSelectedForMask(activeNode, 'conclusion')
                        ? 'border-[#C44D34]/60 bg-[#FBECE8]/35'
                        : 'border-[#DFD9CE] bg-white'
                    }`}
                  />
                </div>
              )}

              {/* 5. 整卡挖空总开关 + 清除局部挖空 */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] px-2.5 py-2">
                <label className="min-w-0 flex-1 cursor-pointer">
                  <div className="text-xs font-semibold text-[#1C1917]">整张卡片全部挖空</div>
                  <div className="text-[10px] text-[#78716C]">
                    {activeIsAllMasked
                      ? '当前整卡已挖空（可点上方 👁 单独取消某条）'
                      : activeNode.maskedFields && activeNode.maskedFields.length > 0
                        ? `当前已精挑 ${activeNode.maskedFields.length} 处局部挖空`
                        : '也可点上面各条右侧 👁 单独挑位置挖空'}
                  </div>
                </label>
                <div className="flex shrink-0 items-center gap-1.5">
                  {(activeNode.masked || (activeNode.maskedFields && activeNode.maskedFields.length > 0)) && (
                    <button
                      type="button"
                      onClick={() => updateNode(activeNode.id, { masked: false, maskedFields: [] })}
                      className="shrink-0 whitespace-nowrap rounded border border-[#DFD9CE] bg-white px-1.5 py-0.5 text-[10px] text-[#57534E] hover:border-[#C44D34] hover:text-[#C44D34]"
                    >
                      清空
                    </button>
                  )}
                  <input
                    type="checkbox"
                    aria-label="整张卡片全部挖空"
                    checked={activeIsAllMasked}
                    onChange={() => handleToggleMask(activeNode, 'all', '整张卡片')}
                    className="h-4 w-4 cursor-pointer accent-[#C44D34]"
                  />
                </div>
              </div>

              {/* 折叠“更多可选设置” */}
              <div className="border-t border-[#EFEAE0] pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full items-center justify-between py-1 text-[11px] font-medium text-[#78716C] hover:text-[#1C1917]"
                >
                  <span>更多选项（公式栏挖空 / 右上角标签）</span>
                  {showAdvanced ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showAdvanced && (
                  <div className="mt-2 space-y-2.5">
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#78716C]">独立公式框（支持 $LaTeX$）</span>
                        {activeNode.formula && (
                          <button
                            type="button"
                            onClick={() => handleToggleMask(activeNode, 'formula', '公式栏')}
                            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                              isNodeSlotSelectedForMask(activeNode, 'formula')
                                ? 'bg-[#FBECE8] text-[#C44D34]'
                                : 'text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]'
                            }`}
                          >
                            {isNodeSlotSelectedForMask(activeNode, 'formula') ? (
                              <>
                                <EyeOff className="h-3 w-3" /> 已挖空公式
                              </>
                            ) : (
                              <>
                                <Eye className="h-3 w-3" /> 挖空公式
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        placeholder="例：a = F合 / m"
                        value={activeNode.formula ?? ''}
                        onChange={(e) =>
                          updateNode(activeNode.id, { formula: e.target.value || undefined })
                        }
                        {...bindFocus(`node.${activeNode.id}.formula`)}
                        className={`w-full rounded-md border px-2.5 py-1.5 font-mono text-xs focus:border-[#D97706] focus:bg-white focus:outline-none ${
                          activeNode.formula && isNodeSlotSelectedForMask(activeNode, 'formula')
                            ? 'border-[#C44D34]/60 bg-[#FBECE8]/35'
                            : 'border-[#DFD9CE] bg-[#FAF8F4]'
                        }`}
                      />
                    </div>
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-[#78716C]">右上角小标签</span>
                      <input
                        type="text"
                        placeholder="如：高考高频"
                        value={activeNode.tag ?? ''}
                        onChange={(e) =>
                          updateNode(activeNode.id, { tag: e.target.value || undefined })
                        }
                        {...bindFocus(`node.${activeNode.id}.tag`)}
                        className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:outline-none"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div className="space-y-2.5">
            <span className="text-[11px] font-semibold text-[#78716C]">页面顶部与底部文字</span>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">
                中心主题（树图 / 逻辑图根节点 / 鱼头）
              </span>
              <input
                type="text"
                value={diagram.rootConcept}
                onChange={(e) => onUpdateDiagram({ ...diagram, rootConcept: e.target.value })}
                {...bindFocus('diagram.rootConcept')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs font-medium focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">页面大标题</span>
              <input
                type="text"
                value={diagram.title}
                onChange={(e) => onUpdateDiagram({ ...diagram, title: e.target.value })}
                {...bindFocus('diagram.title')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">副标题说明</span>
              <input
                type="text"
                value={diagram.subtitle}
                onChange={(e) => onUpdateDiagram({ ...diagram, subtitle: e.target.value })}
                {...bindFocus('diagram.subtitle')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">底部一行总结</span>
              <input
                type="text"
                value={diagram.footerNote ?? ''}
                onChange={(e) => onUpdateDiagram({ ...diagram, footerNote: e.target.value })}
                {...bindFocus('diagram.footerNote')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
          </div>

          <div className="border-t border-[#EFEAE0] pt-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#78716C]">
                右侧副板书（仅「课堂主板书」显示）
              </span>
              <button
                type="button"
                disabled={diagram.boardSideNotes.length >= 4}
                title={diagram.boardSideNotes.length >= 4 ? '副板书最多支持 4 张以保证阅读清晰' : '新增一张副板书'}
                onClick={addSideNote}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium hover:border-[#C44D34] hover:text-[#C44D34] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> 添加
              </button>
            </div>

            {diagram.boardSideNotes.map((sn) => (
              <div
                key={sn.id}
                className="space-y-1.5 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-2.5"
              >
                <div className="flex items-center gap-1.5">
                  <select
                    value={sn.kind}
                    onChange={(e) =>
                      updateSideNote(sn.id, { kind: e.target.value as BoardSideNote['kind'] })
                    }
                    className="shrink-0 rounded border border-[#DFD9CE] bg-white px-1.5 py-1 text-[11px]"
                  >
                    <option value="formula">核心公式</option>
                    <option value="warning">易错警示</option>
                    <option value="example">思考例题</option>
                  </select>
                  <input
                    type="text"
                    value={sn.title}
                    onChange={(e) => updateSideNote(sn.id, { title: e.target.value })}
                    {...bindFocus(`sideNote.${sn.id}.title`)}
                    className="min-w-0 flex-1 rounded border border-[#DFD9CE] bg-white px-2 py-1 text-xs font-medium focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                  <button
                    type="button"
                    title="删除此副板书"
                    onClick={() => removeSideNote(sn.id)}
                    className="shrink-0 rounded p-1 text-[#A8A29E] hover:bg-red-50 hover:text-[#B91C1C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={sn.content}
                  onChange={(e) => updateSideNote(sn.id, { content: e.target.value })}
                  {...bindFocus(`sideNote.${sn.id}.content`)}
                  className="w-full resize-none rounded border border-[#DFD9CE] bg-white px-2 py-1.5 text-xs leading-relaxed focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  )
})
