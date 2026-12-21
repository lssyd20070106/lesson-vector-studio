import { useState } from 'react'
import { Check, KeyRound, ShieldCheck, X } from 'lucide-react'
import { AI_PROVIDER_PRESETS } from '../services/aiService'
import type { AIConfig } from '../types/lesson'

interface AISettingsModalProps {
  open: boolean
  config: AIConfig
  onClose: () => void
  onSave: (next: AIConfig) => void
}

export function AISettingsModal({ open, config, onClose, onSave }: AISettingsModalProps) {
  const [draft, setDraft] = useState<AIConfig>(config)

  if (!open) return null

  const selectPreset = (presetId: string) => {
    const found = AI_PROVIDER_PRESETS.find((p) => p.id === presetId)
    if (!found) return
    setDraft((prev) => ({
      ...prev,
      providerId: found.id,
      endpoint: found.endpoint,
      model: found.defaultModel,
    }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-xl border border-[#DFD9CE] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#EFEAE0] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#C44D34]" />
            <h2 className="text-sm font-bold text-[#1C1917]">AI 备课拆解模型配置（BYOK 本地直连）</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div>
            <span className="mb-2 block text-xs font-semibold text-[#57534E]">快速选择供应商</span>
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

          <div className="space-y-3">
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
                <span className="mb-1 block text-xs font-medium text-[#57534E]">模型名称（Model）</span>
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
              配置仅保存在本机浏览器 <code className="font-mono">localStorage</code>，通过本地 Vite
              代理转发以绕过浏览器跨域限制（不经过第三方服务器）。如果不想填 API Key，也可以在工作台左侧使用
              <strong>「零 Key 提示词复制 / JSON 粘贴直转」</strong>免费配合网页版 DeepSeek / Kimi 使用。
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
