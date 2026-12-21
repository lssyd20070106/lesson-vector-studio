import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  EyeOff,
  FileText,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react'
import type {
  BoardSideNote,
  DiagramNode,
  LessonDiagram,
  NodeEmphasis,
} from '../types/lesson'

interface NodeInspectorProps {
  diagram: LessonDiagram
  selectedNodeId: string | null
  onSelectNode: (id: string) => void
  onFocusField?: (fieldKey: string | null) => void
  onUpdateDiagram: (next: LessonDiagram) => void
}

export function NodeInspector({
  diagram,
  selectedNodeId,
  onSelectNode,
  onFocusField,
  onUpdateDiagram,
}: NodeInspectorProps) {
  const [tab, setTab] = useState<'nodes' | 'board'>('nodes')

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
      title: `新知识节点 0${idx}`,
      tag: '核心模块',
      emphasis: 'normal',
      masked: false,
      stageLabel: `阶段 0${idx}`,
      points: ['输入本节点核心要点（建议 ≤35 字）', '可按“维度：内容”书写以适配辨析矩阵'],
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
      title: '新增副板书卡片',
      content: '在此补充核心公式、高频易错提醒或课堂思考例题。',
    }
    onUpdateDiagram({ ...diagram, boardSideNotes: [...diagram.boardSideNotes, next] })
  }

  const removeSideNote = (id: string) => {
    onUpdateDiagram({
      ...diagram,
      boardSideNotes: diagram.boardSideNotes.filter((sn) => sn.id !== id),
    })
  }

  return (
    <aside className="flex h-full flex-col border-l border-[#E3DDD3] bg-white">
      {/* 顶部双 Tab */}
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
          知识节点 ({diagram.nodes.length}/6)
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
          标题与副板书
        </button>
      </div>

      {tab === 'nodes' ? (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* 节点选择胶囊栏 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wide text-[#78716C] uppercase">
                点选卡片精修
              </span>
              <button
                type="button"
                onClick={addNode}
                disabled={diagram.nodes.length >= 6}
                className="inline-flex items-center gap-1 rounded border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-0.5 text-[11px] font-medium text-[#1C1917] transition hover:border-[#C44D34] hover:text-[#C44D34] disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> 新增节点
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
                    <span className="max-w-[100px] truncate">{node.title}</span>
                    {node.masked && <EyeOff className="h-3 w-3 text-[#C44D34]" />}
                  </button>
                )
              })}
            </div>
          </div>

          {activeNode && (
            <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
              {/* 节点排序与删除 */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1C1917]">
                  正在编辑 · 节点 0{activeIdx + 1}
                </span>
                <div className="flex items-center gap-1">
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
                    title="删除节点"
                    disabled={diagram.nodes.length <= 1}
                    onClick={() => removeNode(activeNode.id)}
                    className="rounded border border-[#E3DDD3] p-1 text-[#B91C1C] hover:bg-red-50 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 标题与标签 */}
              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">节点标题</span>
                  <input
                    type="text"
                    value={activeNode.title}
                    onChange={(e) => updateNode(activeNode.id, { title: e.target.value })}
                    {...bindFocus(`node.${activeNode.id}.title`)}
                    className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs text-[#1C1917] focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#78716C]">角标胶囊</span>
                    <input
                      type="text"
                      placeholder="如 高考高频"
                      value={activeNode.tag ?? ''}
                      onChange={(e) => updateNode(activeNode.id, { tag: e.target.value || undefined })}
                      {...bindFocus(`node.${activeNode.id}.tag`)}
                      className="w-full rounded-md border border-[#DFD9CE] bg-white px-2 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#78716C]">阶段/年代标</span>
                    <input
                      type="text"
                      placeholder="时间轴显示"
                      value={activeNode.stageLabel ?? ''}
                      onChange={(e) =>
                        updateNode(activeNode.id, { stageLabel: e.target.value || undefined })
                      }
                      {...bindFocus(`node.${activeNode.id}.stageLabel`)}
                      className="w-full rounded-md border border-[#DFD9CE] bg-white px-2 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                      视觉层级 / 推理语义
                    </span>
                    <select
                      value={activeNode.emphasis ?? 'normal'}
                      onChange={(e) =>
                        updateNode(activeNode.id, { emphasis: e.target.value as NodeEmphasis })
                      }
                      className="w-full rounded-md border border-[#DFD9CE] bg-white px-2 py-1.5 text-xs focus:border-[#D97706] focus:outline-none"
                    >
                      <option value="normal">标准主体 / 蓝灰讨论</option>
                      <option value="key">重点强调 / 翠绿成立</option>
                      <option value="warning">易错警示 / 朱红排除</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-medium text-[#78716C]">推导连接词</span>
                    <input
                      type="text"
                      placeholder="推导链箭头字"
                      value={activeNode.nextLabel ?? ''}
                      onChange={(e) =>
                        updateNode(activeNode.id, { nextLabel: e.target.value || undefined })
                      }
                      {...bindFocus(`node.${activeNode.id}.nextLabel`)}
                      className="w-full rounded-md border border-[#DFD9CE] bg-white px-2 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    核心公式（支持直接写 LaTeX <code className="font-mono">$...$</code> 或 Unicode）
                  </span>
                  <input
                    type="text"
                    placeholder="例：$\frac{QK^T}{\sqrt{d_k}}$ 或 $\neg(A \land B) \Leftrightarrow \neg A \lor \neg B$"
                    value={activeNode.formula ?? ''}
                    onChange={(e) =>
                      updateNode(activeNode.id, { formula: e.target.value || undefined })
                    }
                    {...bindFocus(`node.${activeNode.id}.formula`)}
                    className="w-full rounded-md border border-[#DFD9CE] bg-[#FAF8F4] px-2.5 py-1.5 font-mono text-xs focus:border-[#D97706] focus:bg-white focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#78716C]">
                    终局结论框（XMind 逻辑推理底部实心色块）
                  </span>
                  <input
                    type="text"
                    placeholder="例：产生矛盾，排除 / 小赵排名下降（留空则自动取最后一条要点）"
                    value={activeNode.conclusion ?? ''}
                    onChange={(e) =>
                      updateNode(activeNode.id, { conclusion: e.target.value || undefined })
                    }
                    {...bindFocus(`node.${activeNode.id}.conclusion`)}
                    className="w-full rounded-md border border-[#DFD9CE] bg-white px-2.5 py-1.5 text-xs font-semibold focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
                  />
                </label>

                {/* 课堂挖空开关 */}
                <label className="flex cursor-pointer items-center justify-between rounded-md border border-[#E3DDD3] bg-[#FAF8F4] px-2.5 py-2">
                  <div>
                    <div className="text-xs font-semibold text-[#1C1917]">设为课堂挖空节点</div>
                    <div className="text-[11px] text-[#78716C]">
                      挖空演练与双页 PPT 第 1 页将自动遮罩要点
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(activeNode.masked)}
                    onChange={(e) => updateNode(activeNode.id, { masked: e.target.checked })}
                    className="h-4 w-4 accent-[#C44D34]"
                  />
                </label>

                {/* 分点要点编辑 */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#78716C]">
                      分点要点（每条建议 ≤35 字；辨析矩阵支持「维度：内容」）
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateNode(activeNode.id, {
                          points: [...activeNode.points, '补充新要点'],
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
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div className="space-y-2.5">
            <span className="text-[11px] font-semibold tracking-wide text-[#78716C] uppercase">
              版面全局文本
            </span>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">图谱主标题</span>
              <input
                type="text"
                value={diagram.title}
                onChange={(e) => onUpdateDiagram({ ...diagram, title: e.target.value })}
                {...bindFocus('diagram.title')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">副标题 / 主线逻辑</span>
              <input
                type="text"
                value={diagram.subtitle}
                onChange={(e) => onUpdateDiagram({ ...diagram, subtitle: e.target.value })}
                {...bindFocus('diagram.subtitle')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">核心母概念（树图根节点/主板书标）</span>
              <input
                type="text"
                value={diagram.rootConcept}
                onChange={(e) => onUpdateDiagram({ ...diagram, rootConcept: e.target.value })}
                {...bindFocus('diagram.rootConcept')}
                className="w-full rounded-md border border-[#DFD9CE] px-2.5 py-1.5 text-xs focus:border-[#D97706] focus:ring-2 focus:ring-amber-200/70 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-[#78716C]">底部教学注脚</span>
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
              <span className="text-[11px] font-semibold tracking-wide text-[#78716C] uppercase">
                副板书卡片（课堂主板书右侧栏）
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
