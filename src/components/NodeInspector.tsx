import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  EyeOff,
  FileText,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react'
import type {
  BoardSideNote,
  DiagramLayoutType,
  DiagramNode,
  LessonDiagram,
  NodeEmphasis,
} from '../types/lesson'

interface NodeInspectorProps {
  diagram: LessonDiagram
  layout: DiagramLayoutType
  selectedNodeId: string | null
  onSelectNode: (id: string) => void
  onFocusField?: (fieldKey: string | null) => void
  onUpdateDiagram: (next: LessonDiagram) => void
}

export function NodeInspector({
  diagram,
  layout,
  selectedNodeId,
  onSelectNode,
  onFocusField,
  onUpdateDiagram,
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

  const addNode = () => {
    if (diagram.nodes.length >= 6) return
    const idx = diagram.nodes.length + 1
    const newNode: DiagramNode = {
      id: `n_${Date.now()}`,
      title: layout === 'reasoning_tree' ? `新分支假设 ${idx}` : `新卡片 0${idx}`,
      tag: '核心',
      emphasis: 'normal',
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

  const colorButtons: Array<{ id: NodeEmphasis; label: string; activeCls: string }> = isReasoning
    ? [
        { id: 'normal', label: '蓝灰 · 讨论', activeCls: 'border-blue-600 bg-blue-50 text-blue-700 font-bold' },
        { id: 'key', label: '翠绿 · 成立', activeCls: 'border-emerald-600 bg-emerald-50 text-emerald-700 font-bold' },
        { id: 'warning', label: '朱红 · 排除', activeCls: 'border-red-600 bg-red-50 text-red-700 font-bold' },
      ]
    : [
        { id: 'normal', label: '标准卡片', activeCls: 'border-[#1C1917] bg-[#F5F3EE] text-[#1C1917] font-bold' },
        { id: 'key', label: '重点高亮', activeCls: 'border-[#C44D34] bg-[#FBECE8] text-[#A63A24] font-bold' },
        { id: 'warning', label: '易错警示', activeCls: 'border-amber-600 bg-amber-50 text-amber-800 font-bold' },
      ]

  return (
    <aside className="flex h-full flex-col border-l border-[#E3DDD3] bg-white">
      {/* 极简双 Tab */}
      <div className="flex border-b border-[#E3DDD3] bg-[#FAF8F4] px-2 pt-2">
        <button
          type="button"
          onClick={() => setTab('nodes')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-t-md px-3 py-2 text-xs font-semibold transition-colors ${
            tab === 'nodes'
              ? 'border border-b-0 border-[#E3DDD3] bg-white text-[#1C1917]'
              : 'text-[#78716C] hover:text-[#1C1917]'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          {isReasoning ? `分支内容 (${diagram.nodes.length})` : `卡片内容 (${diagram.nodes.length})`}
        </button>
        <button
          type="button"
          onClick={() => setTab('board')}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-t-md px-3 py-2 text-xs font-semibold transition-colors ${
            tab === 'board'
              ? 'border border-b-0 border-[#E3DDD3] bg-white text-[#1C1917]'
              : 'text-[#78716C] hover:text-[#1C1917]'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          {isBoard ? '标题与右侧副板书' : '标题与中心主题'}
        </button>
      </div>

      {tab === 'nodes' ? (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {/* 快速点选卡片栏 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] text-[#78716C]">点选卡片，或直接点左侧画布修改</span>
              <button
                type="button"
                onClick={addNode}
                disabled={diagram.nodes.length >= 6}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#1C1917] transition hover:border-[#C44D34] hover:text-[#C44D34] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> 加一张
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {diagram.nodes.map((node, i) => {
                const isSel = activeNode?.id === node.id
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => onSelectNode(node.id)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs transition ${
                      isSel
                        ? 'border-[#C44D34] bg-[#FBECE8] font-semibold text-[#A63A24]'
                        : 'border-[#E3DDD3] bg-[#FAF8F4] text-[#44403C] hover:border-[#B9B0A2]'
                    }`}
                  >
                    <span className="font-mono text-[10px] opacity-65">0{i + 1}</span>
                    <span className="max-w-[96px] truncate">{node.title}</span>
                    {node.masked && <EyeOff className="h-3 w-3 text-[#C44D34]" />}
                  </button>
                )
              })}
            </div>
          </div>

          {activeNode && (
            <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
              {/* 卡片顺序与删除 */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1C1917]">
                  第 {activeIdx + 1} {isReasoning ? '条推理分支' : '张卡片'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="左移 / 上移"
                    disabled={activeIdx <= 0}
                    onClick={() => moveNode(activeIdx, -1)}
                    className="rounded border border-[#E3DDD3] p-1 text-[#57534E] hover:bg-[#FAF8F4] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="右移 / 下移"
                    disabled={activeIdx >= diagram.nodes.length - 1}
                    onClick={() => moveNode(activeIdx, 1)}
                    className="rounded border border-[#E3DDD3] p-1 text-[#57534E] hover:bg-[#FAF8F4] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="删除此卡片"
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

              {/* 2. 颜色/语义三色直点按钮（比下拉框直觉 10 倍） */}
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-[#78716C]">
                  {isReasoning ? '分支配色与结论语义' : '卡片强调样式'}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {colorButtons.map((btn) => {
                    const active = (activeNode.emphasis ?? 'normal') === btn.id
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => updateNode(activeNode.id, { emphasis: btn.id })}
                        className={`rounded-md border px-2 py-1.5 text-[11px] transition ${
                          active
                            ? btn.activeCls
                            : 'border-[#E3DDD3] bg-[#FAF8F4] text-[#57534E] hover:border-[#B9B0A2]'
                        }`}
                      >
                        {btn.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* 按当前图型只展示最直接相关的专属输入框 */}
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

              {/* 3. 分点要点 / 推理步骤 */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#78716C]">
                    {isReasoning ? '推理过程（一行一个步骤胶囊）' : '内容要点（支持 $公式$ 和 ->）'}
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
                  {activeNode.points.map((pt, pIdx) => (
                    <div key={pIdx} className="flex items-start gap-1.5">
                      <textarea
                        rows={2}
                        value={pt}
                        onChange={(e) => {
                          const nextPts = [...activeNode.points]
                          nextPts[pIdx] = e.target.value
                          updateNode(activeNode.id, { points: nextPts })
                        }}
                        {...bindFocus(`node.${activeNode.id}.point.${pIdx}`)}
                        className="flex-1 resize-none rounded-md border border-[#DFD9CE] bg-white px-2 py-1 text-xs leading-relaxed focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={activeNode.points.length <= 1}
                        onClick={() =>
                          updateNode(activeNode.id, {
                            points: activeNode.points.filter((_, idx) => idx !== pIdx),
                          })
                        }
                        className="mt-1 rounded p-1 text-[#A8A29E] hover:bg-red-50 hover:text-[#B91C1C] disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. XMind 专属底部实心结论框 */}
              {isReasoning && (
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    底部结论（高亮实心色块）
                  </span>
                  <input
                    type="text"
                    placeholder="例：产生矛盾，排除 / 小赵排名下降"
                    value={activeNode.conclusion ?? ''}
                    onChange={(e) =>
                      updateNode(activeNode.id, { conclusion: e.target.value || undefined })
                    }
                    {...bindFocus(`node.${activeNode.id}.conclusion`)}
                    className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                </label>
              )}

              {/* 5. 课堂挖空开关 */}
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] px-2.5 py-2">
                <div>
                  <div className="text-xs font-semibold text-[#1C1917]">上课时挖空提问</div>
                  <div className="text-[11px] text-[#78716C]">
                    开启挖空预览或导出双页 PPT 时自动遮住答案
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(activeNode.masked)}
                  onChange={(e) => updateNode(activeNode.id, { masked: e.target.checked })}
                  className="h-4 w-4 accent-[#C44D34]"
                />
              </label>

              {/* 折叠“更多可选设置”：避免给小白堆一堆用不到的输入框 */}
              <div className="border-t border-[#EFEAE0] pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full items-center justify-between py-1 text-[11px] font-medium text-[#78716C] hover:text-[#1C1917]"
                >
                  <span>更多选项（公式栏 / 小标签 / 跨图型字段）</span>
                  {showAdvanced ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showAdvanced && (
                  <div className="mt-2 space-y-2.5">
                    <label className="block">
                      <span className="mb-1 block text-[11px] text-[#78716C]">
                        独立公式框（支持 $LaTeX$）
                      </span>
                      <input
                        type="text"
                        placeholder="例：a = F合 / m"
                        value={activeNode.formula ?? ''}
                        onChange={(e) =>
                          updateNode(activeNode.id, { formula: e.target.value || undefined })
                        }
                        {...bindFocus(`node.${activeNode.id}.formula`)}
                        className="w-full rounded-md border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 font-mono text-xs focus:border-[#D97706] focus:bg-white focus:outline-none"
                      />
                    </label>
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
                中心主题（树图 / 逻辑图最顶部方框）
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
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#78716C]">
                右侧副板书（仅「课堂主板书」显示）
              </span>
              <button
                type="button"
                disabled={diagram.boardSideNotes.length >= 4}
                onClick={addSideNote}
                className="inline-flex items-center gap-1 rounded border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium hover:border-[#C44D34] hover:text-[#C44D34] disabled:opacity-40"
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
                    className="rounded border border-[#DFD9CE] bg-white px-1.5 py-1 text-[11px]"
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
                    className="flex-1 rounded border border-[#DFD9CE] bg-white px-2 py-1 text-xs font-medium focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeSideNote(sn.id)}
                    className="rounded p-1 text-[#A8A29E] hover:text-[#B91C1C]"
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
}
