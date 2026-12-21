import { useState } from 'react'
import { Check, Eye, KeyRound, Loader2, RefreshCw, ShieldCheck, X } from 'lucide-react'
import { AI_PROVIDER_PRESETS, fetchProviderModels } from '../services/aiService'
import type { AIConfig } from '../types/lesson'

interface AISettingsModalProps {
  open: boolean
  config: AIConfig
  onClose: () => void
  onSave: (next: AIConfig) => void
}

export function AISettingsModal({ open, config, onClose, onSave }: AISettingsModalProps) {
  const [draft, setDraft] = useState<AIConfig>(config)
  const [probing, setProbing] = useState(false)
  const [probedModels, setProbedModels] = useState<string[]>([])
  const [probeMsg, setProbeMsg] = useState<string | null>(null)

  if (!open) return null

  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === draft.providerId) ?? AI_PROVIDER_PRESETS[0]

  const selectPreset = (presetId: string) => {
    const found = AI_PROVIDER_PRESETS.find((p) => p.id === presetId)
    if (!found) return
    setProbedModels([])
    setProbeMsg(null)
    setDraft((prev) => ({
      ...prev,
      providerId: found.id,
      endpoint: found.endpoint,
      model: found.defaultModel,
    }))
  }

  const handleProbeModels = async () => {
    setProbing(true)
    setProbeMsg(null)
    try {
      const list = await fetchProviderModels(draft)
      setProbedModels(list)
      setProbeMsg(`探测成功：该接口当前可用 ${list.length} 个模型，点击下方标签即可选用`)
    } catch (err) {
      setProbedModels([])
      setProbeMsg(err instanceof Error ? err.message : '拉取失败')
    } finally {
      setProbing(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-[#DFD9CE] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#C44D34]" />
            <h2 className="text-sm font-bold text-[#1C1917]">
              AI 模型配置（已内置 2026 主流最新模型 · 支持任意兼容中转）
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* 9 大厂商卡片 */}
          <div>
            <span className="mb-2 block text-xs font-semibold text-[#57534E]">
              1. 选择模型厂商（或选 OpenRouter / OpenAI 中转一键切换全球模型）
            </span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {AI_PROVIDER_PRESETS.map((p) => {
                const active = draft.providerId === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPreset(p.id)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition ${
                      active
                        ? 'border-[#C44D34] bg-[#FBECE8]/70 text-[#A63A24]'
                        : 'border-[#E3DDD3] bg-[#FAF8F4] text-[#44403C] hover:border-[#B9B0A2]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{p.name}</div>
                    <div className="mt-0.5 truncate text-[10px] opacity-75">{p.note}</div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 当前厂商最新推荐模型一键芯片 */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#57534E]">
                2. 点选近期最新模型（带眼睛图标支持截图识题与拆公式）
              </span>
              <button
                type="button"
                disabled={probing}
                onClick={() => void handleProbeModels()}
                className="inline-flex items-center gap-1 rounded-md border border-[#DFD9CE] bg-[#FAF8F4] px-2 py-1 text-[11px] font-medium text-[#1C1917] transition hover:border-[#C44D34] hover:text-[#C44D34] disabled:opacity-50"
              >
                {probing ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                探测接口实时可用模型
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activePreset.models.map((m) => {
                const isSel = draft.model === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDraft({ ...draft, model: m.id })}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition ${
                      isSel
                        ? 'border-[#1C1917] bg-[#1C1917] font-semibold text-white'
                        : 'border-[#DFD9CE] bg-white text-[#44403C] hover:border-[#C44D34]'
                    }`}
                  >
                    {m.vision && (
                      <Eye className={`h-3 w-3 ${isSel ? 'text-[#FBBF24]' : 'text-[#1D5B4C]'}`} />
                    )}
                    <span>{m.label}</span>
                  </button>
                )
              })}
            </div>

            {probeMsg && (
              <div className="mt-2 rounded-md border border-[#E3DDD3] bg-[#FAF8F4] px-2.5 py-1.5 text-[11px] text-[#44403C]">
                {probeMsg}
              </div>
            )}

            {probedModels.length > 0 && (
              <div className="mt-2 max-h-28 overflow-y-auto rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-2">
                <div className="flex flex-wrap gap-1">
                  {probedModels.slice(0, 60).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDraft({ ...draft, model: id })}
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] transition ${
                        draft.model === id
                          ? 'border-[#C44D34] bg-[#FBECE8] font-bold text-[#A63A24]'
                          : 'border-[#DFD9CE] bg-white text-[#44403C] hover:border-[#1C1917]'
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 精确参数输入 */}
          <div className="space-y-3 border-t border-[#EFEAE0] pt-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[#57534E]">
                OpenAI 兼容接口地址（Endpoint）
              </span>
              <input
                type="text"
                value={draft.endpoint}
                onChange={(e) => setDraft({ ...draft, endpoint: e.target.value })}
                className="w-full rounded-lg border border-[#DFD9CE] px-3 py-2 font-mono text-xs focus:border-[#C44D34] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#57534E]">
                  当前模型 ID（支持任意手输）
                </span>
                <input
                  type="text"
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  className="w-full rounded-lg border border-[#DFD9CE] px-3 py-2 font-mono text-xs focus:border-[#C44D34] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-medium text-[#57534E]">API Key</span>
                <input
                  type="password"
                  placeholder="sk-...（Ollama 可留空）"
                  value={draft.apiKey}
                  onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                  className="w-full rounded-lg border border-[#DFD9CE] px-3 py-2 font-mono text-xs focus:border-[#C44D34] focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-3 text-[11px] leading-relaxed text-[#57534E]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5B4C]" />
            <div>
              配置仅存本机浏览器 <code className="font-mono">localStorage</code>，通过本地 Vite
              代理转发（无跨域报错）。不配 Key 时，也能使用工作台左侧的
              <strong>「Markdown 大纲秒转」</strong>或<strong>「零 Key 提示词直转」</strong>。
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#EFEAE0] bg-[#FAF8F4] px-5 py-3 rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#DFD9CE] bg-white px-3.5 py-1.5 text-xs font-medium text-[#44403C] hover:bg-[#F5F3EE]"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft)
              onClose()
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#332E2A]"
          >
            <Check className="h-3.5 w-3.5" /> 保存配置
          </button>
        </div>
      </div>
    </div>
  )
}
