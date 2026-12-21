import { convertLatexFragment, normalizeAcademicText } from '../engine/markdownFormula'
import type {
  AIConfig,
  BoardSideNote,
  ClassLevel,
  DiagramLayoutType,
  DiagramNode,
  EducationStage,
  LessonPrepPackage,
  MisconceptionItem,
  OpeningHook,
  QuizItem,
} from '../types/lesson'

export interface ModelOption {
  id: string
  label: string
  vision?: boolean
}

export interface ProviderPreset {
  id: string
  name: string
  endpoint: string
  defaultModel: string
  models: ModelOption[]
  note: string
}

/** 2026 年主流大模型厂商最新可用 OpenAI 兼容预设列表（支持随时手输或拉取接口实时模型） */
export const AI_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    defaultModel: 'deepseek-flash',
    models: [
      { id: 'deepseek-flash', label: 'V4.1 Flash（推荐·多模态）', vision: true },
      { id: 'deepseek-v4-pro', label: 'V4 Pro（强推理·1M）', vision: true },
      { id: 'deepseek-chat', label: 'deepseek-chat（兼容）' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner（推理）' },
    ],
    note: 'V4.1 Flash 极速高性价比，V4 Pro 逻辑推理强',
  },
  {
    id: 'kimi',
    name: 'Kimi (Moonshot)',
    endpoint: 'https://api.moonshot.cn/v1/chat/completions',
    defaultModel: 'kimi-k3.1-pro',
    models: [
      { id: 'kimi-k3.1-pro', label: 'K3.1 Pro（旗舰·视觉）', vision: true },
      { id: 'kimi-k3.1-pro-highspeed', label: 'K3.1 Pro 高速版', vision: true },
      { id: 'kimi-k3', label: 'K3（长文档稳定）', vision: true },
    ],
    note: '原生视觉 + 1M 超长教材 PDF 解析极稳',
  },
  {
    id: 'qwen',
    name: '通义千问 (DashScope)',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    defaultModel: 'qwen3.8-max',
    models: [
      { id: 'qwen3.8-max', label: 'Qwen3.8 Max（最新视觉旗舰）', vision: true },
      { id: 'qwen3.7-max', label: 'Qwen3.7 Max' },
      { id: 'qwen3-max', label: 'Qwen3 Max' },
      { id: 'qwen-plus', label: 'Qwen Plus（轻量）' },
    ],
    note: '国内直连极快，中文教材与公式识别准确',
  },
  {
    id: 'doubao',
    name: '豆包 (火山方舟)',
    endpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
    defaultModel: 'doubao-seed-1.6',
    models: [
      { id: 'doubao-seed-1.6', label: 'Seed 1.6（自适应思考·视觉）', vision: true },
      { id: 'doubao-seed-1.6-thinking', label: 'Seed 1.6 Thinking（深度推理）', vision: true },
      { id: 'doubao-seed-1.6-flash', label: 'Seed 1.6 Flash（极速视觉）', vision: true },
    ],
    note: '截图识题与深度推理极快（也支持填方舟 ep- 接入点 ID）',
  },
  {
    id: 'zhipu',
    name: '智谱 GLM',
    endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    defaultModel: 'glm-4.6',
    models: [
      { id: 'glm-4.6', label: 'GLM-4.6（200K 旗舰）' },
      { id: 'glm-4.5', label: 'GLM-4.5（MoE 均衡）' },
      { id: 'glm-4-flash', label: 'GLM-4 Flash（低成本）' },
    ],
    note: '中文语境与结构化输出稳定',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-4-neon',
    models: [
      { id: 'gemini-4-neon', label: 'Gemini 4 Neon（主力·视觉）', vision: true },
      { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon（最强推理）', vision: true },
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen（高效）', vision: true },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash（极速）', vision: true },
    ],
    note: '多模态截图拆公式与长文本顶级表现',
  },
  {
    id: 'openai',
    name: 'OpenAI / 中转',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-6.2-sol',
    models: [
      { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra（旗舰·视觉）', vision: true },
      { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol（主力均衡）', vision: true },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna（高速）', vision: true },
    ],
    note: '官方或任意 OpenAI 兼容中转站地址',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter（聚合）',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'deepseek/deepseek-v4.1-flash',
    models: [
      { id: 'deepseek/deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vision: true },
      { id: 'anthropic/claude-sonnet-5.5', label: 'Claude Sonnet 5.5', vision: true },
      { id: 'anthropic/claude-opus-5.5', label: 'Claude Opus 5.5', vision: true },
      { id: 'google/gemini-4-argon', label: 'Gemini 4 Argon', vision: true },
      { id: 'openai/gpt-6.3-astra', label: 'GPT-6.3 Astra', vision: true },
      { id: 'moonshotai/kimi-k3', label: 'Kimi K3', vision: true },
    ],
    note: '一个 Key 随时切换 Claude / Gemini / GPT / DeepSeek',
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
    defaultModel: 'qwen3:14b',
    models: [
      { id: 'qwen3:14b', label: 'Qwen3 14B（本地）' },
      { id: 'deepseek-r1:14b', label: 'DeepSeek-R1 14B' },
      { id: 'qwen2.5:14b', label: 'Qwen2.5 14B' },
    ],
    note: '完全离线零费用（API Key 留空）',
  },
]

const STORAGE_KEY = 'chalkgrid_ai_config_v2'

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('chalkgrid_ai_config_v1')
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AIConfig>
      return {
        providerId: parsed.providerId || 'deepseek',
        endpoint: parsed.endpoint || AI_PROVIDER_PRESETS[0].endpoint,
        apiKey: parsed.apiKey || '',
        model: parsed.model || AI_PROVIDER_PRESETS[0].defaultModel,
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    providerId: 'deepseek',
    endpoint: AI_PROVIDER_PRESETS[0].endpoint,
    apiKey: '',
    model: AI_PROVIDER_PRESETS[0].defaultModel,
  }
}

export function saveAIConfig(cfg: AIConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg))
  } catch {
    // ignore storage errors
  }
}

export interface PrepRequestInput {
  sourceText: string
  subject: string
  stage: EducationStage
  classLevel: ClassLevel
  duration: string
  imageDataUrl?: string
}

export interface SplitFormulaPart {
  symbol: string
  meaning: string
  unitOrCondition?: string
}

export interface SplitFormulaItem {
  id: string
  name: string
  latex: string
  unicodeDisplay: string
  role: string
  parts: SplitFormulaPart[]
  derivationSteps: string[]
  pitfall: string
}

export interface FormulaSplitResult {
  topic: string
  summary: string
  formulas: SplitFormulaItem[]
}

function deriveModelsEndpoint(chatEndpoint: string): string {
  const cleaned = chatEndpoint.trim().replace(/\/+$/, '')
  if (cleaned.endsWith('/chat/completions')) {
    return cleaned.slice(0, -'/chat/completions'.length) + '/models'
  }
  return cleaned.replace(/\/completions$/, '/models')
}

function shouldUseLocalProxy(): boolean {
  if (typeof window === 'undefined') return false
  const proto = window.location.protocol
  const host = window.location.hostname
  return (
    (proto === 'http:' || proto === 'https:') &&
    (host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.') || host.startsWith('10.'))
  )
}

/** 探测当前接口实时可用的模型列表（本地走代理，云端纯静态/单文件 HTML 自动直连上游接口） */
export async function fetchProviderModels(config: AIConfig): Promise<string[]> {
  if (!config.endpoint.trim()) {
    throw new Error('请先填写接口地址（Endpoint）')
  }
  let res: Response | null = null
  if (shouldUseLocalProxy()) {
    try {
      const proxyRes = await fetch('/api/llm-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'list_models',
          endpoint: config.endpoint.trim(),
          apiKey: config.apiKey.trim(),
        }),
      })
      if (proxyRes.status !== 404) res = proxyRes
    } catch {
      // 回落直连
    }
  }
  if (!res) {
    const headers: Record<string, string> = {}
    if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`
    res = await fetch(deriveModelsEndpoint(config.endpoint), { method: 'GET', headers })
  }
  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`拉取模型列表失败 (HTTP ${res.status})：${txt.slice(0, 160)}`)
  }
  const data = (await res.json()) as { data?: Array<{ id?: string }>; models?: Array<{ name?: string; id?: string }> }
  const rawList: Array<{ id?: string; name?: string }> = data.data ?? data.models ?? []
  const ids: string[] = rawList
    .map((m) => m.id || m.name || '')
    .filter((id): id is string => id.length > 0)
    .sort()
  if (ids.length === 0) {
    throw new Error('接口返回了空的模型列表，你可以直接在下方手动输入模型名称。')
  }
  return ids
}

/** 构造备课拆解与逻辑推理图生成 Prompt（已覆盖全部 9 类教学图型） */
export function buildLessonPrepPrompt(input: PrepRequestInput): { system: string; user: string } {
  const stageDesc =
    input.stage === 'high_school'
      ? '高中课堂：紧扣考纲模型、高频易错陷阱、清晰解题步骤与可直接背诵的纠偏口诀'
      : '大学课程：注重核心理论边界、前置假设与数学/逻辑推导、学科案例对比与学术思辨'

  const levelDesc =
    input.classLevel === 'foundation'
      ? '基础夯实班（主节点控制在 3 个以内，要点最精炼，保底题为主）'
      : input.classLevel === 'honors'
        ? '拔尖思辨班（突出概念边界、反例辨析与高阶迁移）'
        : '标准进阶班（兼顾核心骨架建立与典型高频易错辨析）'

  const system = `你是一位拥有 15 年一线教研经验的高中/大学课程设计师与信息可视化架构师。
你的任务是将教师提供的教材/讲义/截图拆解为一份「反废话、可直接上讲台」的备课前决策包 JSON。

【严禁出现的废话】
- 禁止输出“创设情境、激发兴趣、小组合作讨论、培养核心素养”等空洞套话；
- 所有内容必须高度具体、基于给定材料，说人话、讲机理、给真案例。

【9 类教学图型自动匹配规则（recommendedLayout 九选一）】
1. "reasoning_tree"（XMind 归谬逻辑树）：遇到归谬法、反证法、真假话推理、数学/物理分类讨论（如 a>0/a=0/a<0）或决策分叉树时【优先选用】！
   - 规则：rootConcept 为分叉原点；nodes 为 2~4 条推理分支；每条分支的 emphasis 用 "warning" 表示红色矛盾排除枝、"key" 表示绿色确定成立枝、"normal" 表示蓝灰中性讨论枝；points 为简短的一步一句中间推导（每条 ≤16 字），conclusion 为醒目的终局结论（≤12 字，如"产生矛盾，排除"或"小赵排名下降"）。
2. "xmind_right"（XMind 向右逻辑图）：左根向右展开主干枝条，适合章节知识体系总览、财务/指标因子拆解（如杜邦分析）与系统架构梳理；
3. "xmind_org"（经典组织架构树）：自上而下分支 + 左侧竖枝缩进列出要点，适合概念层级分类、制度体系或模块架构拆解；
4. "fishbone"（因果鱼骨图）：多维度原因斜骨汇聚指向右侧鱼头结果，适合历史事件多因归因、实验误差/系统故障根因分析；
5. "board_layout"（课堂主板书）：完整新授课/复习课，含核心推导链 + 关键公式/易错警示/典例副板书；
6. "compare_matrix"（概念辨析矩阵）：2~5 个并列概念/流派辨析（每条 points 必须使用 "维度：内容" 键值对格式）；
7. "timeline_evo"（演进时间轴）：含清晰年代/历史阶段演进（每个节点填写 stageLabel 如 "1765-1779"）；
8. "logic_flow"（步骤推导链）：清晰先后因果/实验步骤/算法推导链（每个节点填写 nextLabel）；
9. "hierarchy_tree"（知识层级卡片树）：单一母概念静态向下/向右展开为并列卡片。

【单页 16:9 防溢出硬性约束】
- diagram.nodes 严格控制在 2~5 个（绝对不超过 6 个）；
- 公式支持清晰 Unicode 写法（如 "F合 = ma", "¬(A ∧ B) ⇔ ¬A ∨ ¬B"）或简明 LaTeX（系统会自动渲染转换）；
- 自动把 1~2 个最适合课堂提问的核心/易错节点标记 "masked": true。

请【仅输出合法 JSON】，不要包裹多余解释，严格遵循 Schema：
{
  "meta": {
    "title": "精炼课题名（≤18字）",
    "subject": "${input.subject}",
    "stage": "${input.stage}",
    "classLevel": "${input.classLevel}",
    "duration": "${input.duration}",
    "bigIdea": "一句话直击本质的核心命题（≤45字）"
  },
  "recommendedLayout": "reasoning_tree | xmind_right | xmind_org | fishbone | board_layout | hierarchy_tree | logic_flow | compare_matrix | timeline_evo",
  "diagram": {
    "title": "16:9 矢量板书主标题（≤24字）",
    "subtitle": "一句话主线逻辑副标题（≤36字）",
    "rootConcept": "中心母概念或分叉起点（≤20字）",
    "nodes": [
      {
        "id": "n1",
        "title": "分支假设或节点标题（≤14字）",
        "tag": "微型标签（≤6字）",
        "formula": "可选核心公式（无则省略）",
        "emphasis": "normal | key | warning",
        "masked": false,
        "stageLabel": "阶段/年代/分支标",
        "nextLabel": "推导链连接词（可选）",
        "points": ["一步推导或具体要点1", "一步推导或具体要点2"],
        "conclusion": "reasoning_tree / xmind_right / xmind_org 可选终局结论（无则省略）"
      }
    ],
    "boardSideNotes": [
      { "id": "sn1", "kind": "formula | warning | example", "title": "副板书小标题", "content": "精炼内容（≤60字）" }
    ],
    "footerNote": "底部教学提醒或记忆锚点（≤40字）"
  },
  "misconceptions": [
    { "id": "m1", "tag": "误区类型", "mistake": "学生错法原话", "why": "认知根源", "correction": "讲台纠偏口诀/类比" }
  ],
  "openingHooks": [
    { "id": "h1", "type": "conflict | case | history", "title": "导入标题", "script": "2~3分钟口述脚本", "questionChain": ["Q1", "Q2", "Q3"] }
  ],
  "quizItems": [
    { "id": "q1", "tier": "foundation", "targetConcept": "考点", "question": "保底题", "answer": "答案", "analysis": "讲评" },
    { "id": "q2", "tier": "standard", "targetConcept": "考点", "question": "达标题", "answer": "答案", "analysis": "讲评" },
    { "id": "q3", "tier": "challenge", "targetConcept": "考点", "question": "拔高题", "answer": "答案", "analysis": "讲评" }
  ]
}`

  const user = `【教学设定】
- 学科：${input.subject}
- 学段要求：${stageDesc}
- 学情适配：${levelDesc}
- 建议课时：${input.duration}

【原始材料】
${input.sourceText.trim().slice(0, 12000) || '请直接读取附带截图中的题目、教材页或公式推导，并按要求生成结构化教学备课决策包与逻辑推理图。'}`

  return { system, user }
}

export function buildCopyableExternalPrompt(input: PrepRequestInput): string {
  const { system, user } = buildLessonPrepPrompt(input)
  return `${system}\n\n---\n\n${user}`
}

export function buildCopyableFormulaSplitPrompt(): string {
  return `请识别我上传的截图中的所有数学/物理/化学/经管公式或逻辑表达式，并将每个公式拆解为极易讲解的结构化 JSON（仅输出合法 JSON）：
{
  "topic": "截图所属主题（≤18字）",
  "summary": "一句话说明这些公式之间的核心推导关系（≤45字）",
  "formulas": [
    {
      "id": "f1",
      "name": "公式名称（如 缩放点积注意力 / 牛顿第二定律）",
      "latex": "标准 LaTeX 源码（不带 $）",
      "unicodeDisplay": "易读的 Unicode 学术公式（如 a = F合 / m）",
      "role": "公式在整节课中的作用（≤20字）",
      "parts": [
        { "symbol": "符号如 √dk", "meaning": "物理/数学含义", "unitOrCondition": "单位或适用条件" }
      ],
      "derivationSteps": ["推导步骤1（简明扼要）", "推导步骤2"],
      "pitfall": "学生套用该公式最常犯的一个错误（≤35字）"
    }
  ]
}`
}

const VALID_LAYOUTS = new Set<DiagramLayoutType>([
  'reasoning_tree',
  'xmind_right',
  'xmind_org',
  'fishbone',
  'hierarchy_tree',
  'logic_flow',
  'compare_matrix',
  'timeline_evo',
  'board_layout',
])

function stripThinkAndExtractJson(rawText: string): string {
  // 自动剥离推理模型（DeepSeek-R1 / V4 Pro / Seed Thinking / Qwen3）输出的 <think>...</think> 块
  let cleaned = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) {
    cleaned = fenced[1].trim()
  }
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('未检测到合法 JSON 对象，请确认已完整复制 AI 返回内容。')
  }
  return cleaned.slice(firstBrace, lastBrace + 1)
}

export function parseLessonJsonResponse(
  rawText: string,
  fallbackInput?: Partial<PrepRequestInput>,
): LessonPrepPackage {
  const jsonStr = stripThinkAndExtractJson(rawText)
  const raw = JSON.parse(jsonStr) as Record<string, unknown>

  const rawMeta = (raw.meta as Record<string, unknown>) || {}
  const rawDiag = (raw.diagram as Record<string, unknown>) || {}
  const rawNodes = Array.isArray(rawDiag.nodes) ? (rawDiag.nodes as Record<string, unknown>[]) : []

  if (rawNodes.length === 0) {
    throw new Error('JSON 中缺少 diagram.nodes 知识节点数组。')
  }

  const nodes: DiagramNode[] = rawNodes.slice(0, 6).map((n, idx) => {
    const emp = n.emphasis
    const emphasis = emp === 'key' || emp === 'warning' ? emp : 'normal'
    const points = Array.isArray(n.points)
      ? n.points.map((p) => normalizeAcademicText(String(p).trim())).filter(Boolean).slice(0, 5)
      : []
    return {
      id: typeof n.id === 'string' && n.id ? n.id : `n${idx + 1}`,
      title: normalizeAcademicText(String(n.title || `核心节点 ${idx + 1}`).trim()),
      tag: n.tag ? normalizeAcademicText(String(n.tag).trim()) : undefined,
      formula: n.formula ? normalizeAcademicText(String(n.formula).trim()) : undefined,
      summary: n.summary ? normalizeAcademicText(String(n.summary).trim()) : undefined,
      emphasis,
      masked: Boolean(n.masked),
      stageLabel: n.stageLabel ? String(n.stageLabel).trim() : `阶段 0${idx + 1}`,
      nextLabel: n.nextLabel ? String(n.nextLabel).trim() : undefined,
      conclusion: n.conclusion ? normalizeAcademicText(String(n.conclusion).trim()) : undefined,
      points: points.length > 0 ? points : ['双击右侧编辑栏补充具体教学要点'],
    }
  })

  const rawSide = Array.isArray(rawDiag.boardSideNotes)
    ? (rawDiag.boardSideNotes as Record<string, unknown>[])
    : []
  const boardSideNotes: BoardSideNote[] = rawSide.slice(0, 4).map((sn, idx) => ({
    id: typeof sn.id === 'string' && sn.id ? sn.id : `sn${idx + 1}`,
    kind: sn.kind === 'formula' || sn.kind === 'warning' || sn.kind === 'example' ? sn.kind : 'example',
    title: normalizeAcademicText(String(sn.title || '副板书备注').trim()),
    content: normalizeAcademicText(String(sn.content || '').trim()),
  }))

  const rawMisc = Array.isArray(raw.misconceptions)
    ? (raw.misconceptions as Record<string, unknown>[])
    : []
  const misconceptions: MisconceptionItem[] = rawMisc.slice(0, 4).map((m, idx) => ({
    id: typeof m.id === 'string' && m.id ? m.id : `m${idx + 1}`,
    tag: String(m.tag || '易错辨析').trim(),
    mistake: normalizeAcademicText(String(m.mistake || '').trim()),
    why: normalizeAcademicText(String(m.why || '').trim()),
    correction: normalizeAcademicText(String(m.correction || '').trim()),
  }))

  const rawHooks = Array.isArray(raw.openingHooks)
    ? (raw.openingHooks as Record<string, unknown>[])
    : []
  const openingHooks: OpeningHook[] = rawHooks.slice(0, 3).map((h, idx) => ({
    id: typeof h.id === 'string' && h.id ? h.id : `h${idx + 1}`,
    type: h.type === 'conflict' || h.type === 'history' || h.type === 'case' ? h.type : 'case',
    title: normalizeAcademicText(String(h.title || '课堂破题导入').trim()),
    script: normalizeAcademicText(String(h.script || '').trim()),
    questionChain: Array.isArray(h.questionChain)
      ? h.questionChain.map((q) => normalizeAcademicText(String(q).trim())).filter(Boolean)
      : [],
  }))

  const rawQuiz = Array.isArray(raw.quizItems) ? (raw.quizItems as Record<string, unknown>[]) : []
  const quizItems: QuizItem[] = rawQuiz.slice(0, 4).map((q, idx) => ({
    id: typeof q.id === 'string' && q.id ? q.id : `q${idx + 1}`,
    tier:
      q.tier === 'foundation' || q.tier === 'standard' || q.tier === 'challenge'
        ? q.tier
        : idx === 0
          ? 'foundation'
          : idx === 1
            ? 'standard'
            : 'challenge',
    targetConcept: String(q.targetConcept || '核心考点').trim(),
    question: normalizeAcademicText(String(q.question || '').trim()),
    answer: normalizeAcademicText(String(q.answer || '').trim()),
    analysis: normalizeAcademicText(String(q.analysis || '').trim()),
  }))

  const recLayoutRaw = String(raw.recommendedLayout || '') as DiagramLayoutType
  const recommendedLayout: DiagramLayoutType = VALID_LAYOUTS.has(recLayoutRaw)
    ? recLayoutRaw
    : boardSideNotes.length >= 2
      ? 'board_layout'
      : 'hierarchy_tree'

  return {
    id: `custom-${Date.now()}`,
    meta: {
      title: normalizeAcademicText(String(rawMeta.title || rawDiag.title || '自定义备课方案').trim()),
      subject: String(rawMeta.subject || fallbackInput?.subject || '综合').trim(),
      stage: rawMeta.stage === 'university' ? 'university' : fallbackInput?.stage || 'high_school',
      classLevel:
        rawMeta.classLevel === 'foundation' || rawMeta.classLevel === 'honors'
          ? rawMeta.classLevel
          : fallbackInput?.classLevel || 'standard',
      duration: String(rawMeta.duration || fallbackInput?.duration || '45 分钟').trim(),
      bigIdea: normalizeAcademicText(String(rawMeta.bigIdea || rawDiag.subtitle || '').trim()),
    },
    recommendedLayout,
    diagram: {
      title: normalizeAcademicText(String(rawDiag.title || rawMeta.title || '教学核心知识图谱').trim()),
      subtitle: normalizeAcademicText(String(rawDiag.subtitle || rawMeta.bigIdea || '').trim()),
      rootConcept: normalizeAcademicText(String(rawDiag.rootConcept || rawMeta.title || '核心概念').trim()),
      nodes,
      boardSideNotes,
      footerNote: rawDiag.footerNote ? normalizeAcademicText(String(rawDiag.footerNote).trim()) : undefined,
    },
    misconceptions,
    openingHooks,
    quizItems,
  }
}

async function callOpenAICompatChat(
  config: AIConfig,
  messages: Array<{ role: 'system' | 'user'; content: unknown }>,
): Promise<string> {
  if (!config.endpoint.trim()) {
    throw new Error('请先在右上角「AI 模型配置」中填写接口地址。')
  }
  if (
    !config.apiKey.trim() &&
    !config.endpoint.includes('127.0.0.1') &&
    !config.endpoint.includes('localhost')
  ) {
    throw new Error(
      '未填写 API Key。你可以在右上角配好 Key，或使用「零 Key 直转」/「Markdown 大纲直转」零费用体验。',
    )
  }

  const model = config.model.trim() || 'deepseek-flash'
  const isReasoningModel = /reasoner|thinking|r1|o3|carbon/i.test(model)
  const payload: Record<string, unknown> = {
    model,
    messages,
  }
  if (!isReasoningModel) {
    payload.temperature = 0.3
  }

  let res: Response | null = null
  if (shouldUseLocalProxy()) {
    try {
      const proxyRes = await fetch('/api/llm-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          endpoint: config.endpoint.trim(),
          apiKey: config.apiKey.trim(),
          payload,
        }),
      })
      if (proxyRes.status !== 404) res = proxyRes
    } catch {
      // 纯静态站点/离线单文件 HTML 自动回落直连上游 API
    }
  }

  if (!res) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`
    res = await fetch(config.endpoint.trim(), {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })
  }

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`模型请求失败（HTTP ${res.status}）：${errText.slice(0, 240)}`)
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
    error?: { message?: string } | string
  }

  if (data.error) {
    const msg = typeof data.error === 'string' ? data.error : data.error.message || '未知模型错误'
    throw new Error(`上游模型返回错误：${msg}`)
  }

  const content = data.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('模型返回为空，请检查模型名称与接口地址是否正确。')
  }
  return content
}

/** 支持纯文本 + 截图多模态识别的完整备课包生成 */
export async function generateLessonPrepViaAI(
  config: AIConfig,
  input: PrepRequestInput,
): Promise<LessonPrepPackage> {
  const { system, user } = buildLessonPrepPrompt(input)
  const userContent = input.imageDataUrl
    ? [
        { type: 'text', text: user },
        { type: 'image_url', image_url: { url: input.imageDataUrl } },
      ]
    : user

  const content = await callOpenAICompatChat(config, [
    { role: 'system', content: system },
    { role: 'user', content: userContent },
  ])
  return parseLessonJsonResponse(content, input)
}

/** 专精截图上传「公式识别与符号/推导拆分」 */
export async function extractAndSplitFormulasFromImage(
  config: AIConfig,
  imageDataUrl: string,
  extraHint = '',
): Promise<FormulaSplitResult> {
  const prompt = `${buildCopyableFormulaSplitPrompt()}${extraHint.trim() ? `\n补充说明：${extraHint.trim()}` : ''}`
  const content = await callOpenAICompatChat(config, [
    {
      role: 'user',
      content: [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ],
    },
  ])
  return parseFormulaSplitJson(content)
}

export function parseFormulaSplitJson(rawText: string): FormulaSplitResult {
  const jsonStr = stripThinkAndExtractJson(rawText)
  const raw = JSON.parse(jsonStr) as Record<string, unknown>
  const list = Array.isArray(raw.formulas) ? (raw.formulas as Record<string, unknown>[]) : []
  if (list.length === 0) {
    throw new Error('未在返回结果中检测到公式数组 formulas。')
  }
  const formulas: SplitFormulaItem[] = list.slice(0, 6).map((f, idx) => {
    const latex = String(f.latex || '').trim()
    const unicodeDisplay = f.unicodeDisplay
      ? normalizeAcademicText(String(f.unicodeDisplay))
      : convertLatexFragment(latex)
    const parts = Array.isArray(f.parts)
      ? (f.parts as Record<string, unknown>[]).map((p) => ({
          symbol: normalizeAcademicText(String(p.symbol || '').trim()),
          meaning: normalizeAcademicText(String(p.meaning || '').trim()),
          unitOrCondition: p.unitOrCondition ? normalizeAcademicText(String(p.unitOrCondition)) : undefined,
        }))
      : []
    const derivationSteps = Array.isArray(f.derivationSteps)
      ? f.derivationSteps.map((s) => normalizeAcademicText(String(s).trim())).filter(Boolean)
      : []
    return {
      id: typeof f.id === 'string' && f.id ? f.id : `f_${idx + 1}`,
      name: normalizeAcademicText(String(f.name || `核心公式 0${idx + 1}`).trim()),
      latex,
      unicodeDisplay: unicodeDisplay || latex,
      role: normalizeAcademicText(String(f.role || '核心表达式').trim()),
      parts,
      derivationSteps,
      pitfall: normalizeAcademicText(String(f.pitfall || '注意各物理量/变量口径与适用前提一致').trim()),
    }
  })

  return {
    topic: normalizeAcademicText(String(raw.topic || '截图公式拆解').trim()),
    summary: normalizeAcademicText(String(raw.summary || '已将截图中的公式按符号含义与推导步骤拆分').trim()),
    formulas,
  }
}

/** 一键将拆解出的公式列表转为可直接展示与导出的矢量板书 LessonPrepPackage */
export function formulaSplitToLessonPackage(
  split: FormulaSplitResult,
  metaDefaults: {
    subject: string
    stage: EducationStage
    classLevel: ClassLevel
    duration: string
  },
): LessonPrepPackage {
  const nodes: DiagramNode[] = split.formulas.slice(0, 5).map((f, idx) => ({
    id: `fn_${idx + 1}`,
    title: f.name,
    tag: f.role.slice(0, 8) || `公式 0${idx + 1}`,
    formula: f.unicodeDisplay,
    emphasis: idx === 0 ? 'key' : 'normal',
    masked: idx > 0,
    stageLabel: `公式 0${idx + 1}`,
    nextLabel: '推导演进',
    points: [
      ...f.parts.slice(0, 2).map((p) => `${p.symbol}：${p.meaning}${p.unitOrCondition ? `（${p.unitOrCondition}）` : ''}`),
      ...f.derivationSteps.slice(0, 2),
    ].slice(0, 4),
    conclusion: f.unicodeDisplay,
  }))

  const boardSideNotes: BoardSideNote[] = split.formulas.slice(0, 3).map((f, idx) => ({
    id: `fsn_${idx + 1}`,
    kind: idx === 0 ? 'formula' : 'warning',
    title: idx === 0 ? `${f.name} · 符号总览` : `易错 · ${f.name}`,
    content:
      idx === 0
        ? `${f.unicodeDisplay}\n${f.parts.map((p) => `${p.symbol}=${p.meaning}`).join('；')}`
        : f.pitfall,
  }))

  return {
    id: `formula-${Date.now()}`,
    meta: {
      title: `${split.topic} · 公式拆解`,
      subject: metaDefaults.subject || '数理化',
      stage: metaDefaults.stage,
      classLevel: metaDefaults.classLevel,
      duration: metaDefaults.duration,
      bigIdea: split.summary,
    },
    recommendedLayout: nodes.length >= 2 ? 'logic_flow' : 'board_layout',
    diagram: {
      title: `${split.topic}：公式符号拆解与推导链路`,
      subtitle: split.summary,
      rootConcept: split.formulas[0]?.unicodeDisplay || split.topic,
      nodes,
      boardSideNotes,
      footerNote: '由截图公式拆分直出 · 所有公式与符号均为原生可编辑文本',
    },
    misconceptions: split.formulas.slice(0, 3).map((f, i) => ({
      id: `fm_${i + 1}`,
      tag: f.name.slice(0, 6),
      mistake: f.pitfall,
      why: `套用 ${f.unicodeDisplay} 时忽略变量含义或边界前提`,
      correction: f.parts[0] ? `先核对 ${f.parts[0].symbol}（${f.parts[0].meaning}）再代入数值` : '先写原式并标清单位条件再代入计算',
    })),
    openingHooks: [],
    quizItems: [],
  }
}
