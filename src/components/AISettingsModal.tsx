import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { AI_PROVIDER_PRESETS, fetchProviderModels } from '../services/aiService'
import type { AIConfig } from '../types/lesson'

interface AISettingsModalProps {
  open: boolean
  config: AIConfig
  onClose: () => void
  onSave: (next: AIConfig) => void
}

type RuntimeNetworkMode = 'file' | 'local_proxy' | 'static_web'

function detectRuntimeNetworkMode(): RuntimeNetworkMode {
  if (typeof window === 'undefined') return 'static_web'
  const proto = window.location.protocol
  if (proto === 'file:') return 'file'
  const host = window.location.hostname
  if (
    (proto === 'http:' || proto === 'https:') &&
    (host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.'))
  ) {
    return 'local_proxy'
  }
  return 'static_web'
}

function formatProbeError(err: unknown, mode: RuntimeNetworkMode, endpoint: string): string {
  const raw = err instanceof Error ? err.message : String(err || '')
  const isOllama = /127\.0\.0\.1:11434|localhost:11434/i.test(endpoint)
  if (/Failed to fetch|NetworkError|Load failed|CORS/i.test(raw)) {
    if (isOllama) {
      return '无法连接本地 Ollama（11434 端口）。请确认 Ollama 已启动；若从网页或 file:// 直连，请设置环境变量 OLLAMA_ORIGINS=* 后重启 Ollama。也可直接在下方手动输入模型名保存。'
    }
    if (mode === 'file') {
      return '当前为本地 file:// 离线单文件模式，浏览器直连该接口被跨域（CORS）或网络策略拦截。可改用支持跨域的中转/厂商，或直接在下方点选预设模型 / 切回工作台「零 Key 直转」。'
    }
    return '浏览器直连探测被跨域（CORS）或网络拦截（部分厂商仅开放对话接口或未开浏览器跨域）。你仍可直接点选上方推荐模型或在下方手动输入模型 ID 保存测试。'
  }
  return raw || '拉取模型列表失败，你可以直接在下方点选预设或手动输入模型 ID。'
}

export function AISettingsModal({ open, config, onClose, onSave }: AISettingsModalProps) {
  if (!open) return null
  return <AISettingsModalContent config={config} onClose={onClose} onSave={onSave} />
}

/** 独立内容组件：每次打开全新挂载，天然重置草稿与探测状态，避免取消后残留脏数据 */
function AISettingsModalContent({
  config,
  onClose,
  onSave,
}: Omit<AISettingsModalProps, 'open'>) {
  const [draft, setDraft] = useState<AIConfig>(config)
  const [probing, setProbing] = useState(false)
  const [probedModels, setProbedModels] = useState<string[]>([])
  const [probeMsg, setProbeMsg] = useState<string | null>(null)
  const [probeStatus, setProbeStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [showApiKey, setShowApiKey] = useState(false)

  // Esc 键快捷关闭弹窗
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const runtimeMode = detectRuntimeNetworkMode()
  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === draft.providerId) ?? AI_PROVIDER_PRESETS[0]

  const selectPreset = (presetId: string) => {
    const found = AI_PROVIDER_PRESETS.find((p) => p.id === presetId)
    if (!found) return
    setProbedModels([])
    setProbeMsg(null)
    setProbeStatus('idle')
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
    setProbeStatus('idle')
    try {
      const cleaned: AIConfig = {
        ...draft,
        endpoint: draft.endpoint.trim(),
        apiKey: draft.apiKey.trim(),
        model: draft.model.trim(),
      }
      const list = await fetchProviderModels(cleaned)
      setProbedModels(list)
      setProbeStatus('success')
      setProbeMsg(`探测成功：该接口当前可用 ${list.length} 个模型，点击下方标签即可选用`)
    } catch (err) {
      setProbedModels([])
      setProbeStatus('error')
      setProbeMsg(formatProbeError(err, runtimeMode, draft.endpoint))
    } finally {
      setProbing(false)
    }
  }

  const handleSave = () => {
    const cleanedEndpoint = draft.endpoint.trim() || activePreset.endpoint
    const cleanedModel = draft.model.trim() || activePreset.defaultModel
    onSave({
      ...draft,
      endpoint: cleanedEndpoint,
      model: cleanedModel,
      apiKey: draft.apiKey.trim(),
    })
    onClose()
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-[#DFD9CE] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#EFEAE0] px-5 py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <KeyRound className="h-4 w-4 shrink-0 text-[#C44D34]" />
            <h2 className="text-sm font-bold text-[#1C1917]">
              AI 模型配置（已内置主流模型 · 支持任意 OpenAI 兼容中转）
            </h2>
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                runtimeMode === 'file'
                  ? 'border border-amber-200 bg-amber-50 text-amber-800'
                  : runtimeMode === 'static_web'
                    ? 'border border-[#CFE0D8] bg-[#F4F7F5] text-[#1D5B4C]'
                    : 'border border-[#DFD9CE] bg-[#FAF8F4] text-[#57534E]'
              }`}
            >
              {runtimeMode === 'file' ? (
                <>
                  <HardDrive className="h-3 w-3" /> 本地离线单文件
                </>
              ) : runtimeMode === 'static_web' ? (
                <>
                  <Globe className="h-3 w-3" /> 云端静态直连
                </>
              ) : (
                <>
                  <ShieldCheck className="h-3 w-3" /> 本地代理可用
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            title="关闭 (Esc)"
            onClick={onClose}
            className="shrink-0 rounded-md p-1 text-[#78716C] hover:bg-[#FAF8F4] hover:text-[#1C1917]"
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
              <div
                className={`mt-2 rounded-md border px-2.5 py-1.5 text-[11px] leading-relaxed ${
                  probeStatus === 'error'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-[#CFE0D8] bg-[#F4F7F5] text-[#1D5B4C]'
                }`}
              >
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
                <div className="relative">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    placeholder="sk-...（Ollama 可留空）"
                    value={draft.apiKey}
                    onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                    className="w-full rounded-lg border border-[#DFD9CE] py-2 pr-8 pl-3 font-mono text-xs focus:border-[#C44D34] focus:outline-none"
                  />
                  <button
                    type="button"
                    title={showApiKey ? '隐藏 API Key' : '显示 API Key'}
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-[#78716C] hover:text-[#1C1917]"
                  >
                    {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </label>
            </div>
          </div>

          {runtimeMode === 'file' ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-[11px] leading-relaxed text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1">
                <div>
                  <strong>本地离线单文件（file://）说明：</strong>当前无本地代理转发，浏览器将直连上游模型接口。部分厂商会拒绝来自{' '}
                  <code className="font-mono">file://</code> 的浏览器跨域（CORS）请求；若连接本地 Ollama，请先配置{' '}
                  <code className="font-mono">OLLAMA_ORIGINS=*</code>。
                </div>
                <div>
                  无需配 Key 或完全断网时，仍可完整使用<strong>「Markdown 大纲 0 秒直转」</strong>、
                  <strong>「公式拆解示例」</strong>、<strong>「零 Key 提示词直转」</strong>以及 100% 本地导出原生 PPTX / SVG / PNG。
                </div>
              </div>
            </div>
          ) : runtimeMode === 'static_web' ? (
            <div className="flex items-start gap-2 rounded-lg border border-[#CFE0D8] bg-[#F4F7F5] p-3 text-[11px] leading-relaxed text-[#384D47]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5B4C]" />
              <div className="space-y-1">
                <div>
                  <strong>云端纯静态隐私与跨域（CORS）说明：</strong>API Key 仅保存在你的本机浏览器{' '}
                  <code className="font-mono">localStorage</code>，请求由浏览器直连你所填接口，绝不经过任何 ChalkGrid 服务端。
                </div>
                <div>
                  若遇跨域报错，说明该厂商接口未开放浏览器直连 CORS，建议切换支持浏览器跨域的厂商（如 DeepSeek / 通义千问 / OpenRouter / Gemini）或 CORS 兼容中转，也可使用免费<strong>「零 Key 直转」</strong>与<strong>「Markdown 秒转」</strong>。
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-lg border border-[#E3DDD3] bg-[#FAF8F4] p-3 text-[11px] leading-relaxed text-[#57534E]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1D5B4C]" />
              <div>
                配置仅存本机浏览器 <code className="font-mono">localStorage</code>。本地开发模式优先通过 Vite{' '}
                <code className="font-mono">/api/llm-proxy</code> 转发（免跨域报错）；若无本地代理则自动回落浏览器直连。不配 Key 也能使用<strong>「Markdown 大纲秒转」</strong>或<strong>「零 Key 提示词直转」</strong>。
              </div>
            </div>
          )}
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
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1917] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#332E2A]"
          >
            <Check className="h-3.5 w-3.5" /> 保存配置
          </button>
        </div>
      </div>
    </div>
  )
}
