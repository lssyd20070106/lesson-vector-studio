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

export interface ProviderPreset {
  id: string
  name: string
  endpoint: string
  defaultModel: string
  note: string
}

export const AI_PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'deepseek',
    name: 'DeepSeek',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    defaultModel: 'deepseek-chat',
    note: '性价比极高，理科逻辑与 JSON 稳定',
  },
  {
    id: 'kimi',
    name: 'Kimi (Moonshot)',
    endpoint: 'https://api.moonshot.cn/v1/chat/completions',
    defaultModel: 'moonshot-v1-32k',
    note: '长教材 PDF 拆解稳定',
  },
  {
    id: 'qwen',
    name: '通义千问 (DashScope)',
    endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    defaultModel: 'qwen-plus',
    note: '国内直连速度快',
  },
  {
    id: 'siliconflow',
    name: '硅基流动 (SiliconFlow)',
    endpoint: 'https://api.siliconflow.cn/v1/chat/completions',
    defaultModel: 'Qwen/Qwen2.5-72B-Instruct',
    note: '聚合开源大模型',
  },
  {
    id: 'openai',
    name: 'OpenAI / 兼容中转',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    note: '支持自定义中转站地址',
  },
  {
    id: 'ollama',
    name: '本地 Ollama',
    endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
    defaultModel: 'qwen2.5:14b',
    note: '完全离线零费用（API Key 留空）',
  },
]

const STORAGE_KEY = 'chalkgrid_ai_config_v1'

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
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
}

/** 生成用于直连 API 或零 Key 外部 AI 网页粘贴的严格反废话备课拆解 Prompt */
export function buildLessonPrepPrompt(input: PrepRequestInput): { system: string; user: string } {
  const stageDesc =
    input.stage === 'high_school'
      ? '高中课堂：紧扣考纲模型、高频易错陷阱、清晰解题步骤与可直接背诵的纠偏口诀'
      : '大学课程：注重核心理论边界、前置假设与数学/逻辑推导、学科案例对比与学术思辨'

  const levelDesc =
    input.classLevel === 'foundation'
      ? '基础夯实班（主节点控制在 3 个以内，要点最精炼，保底题为主，绝不超纲炫技）'
      : input.classLevel === 'honors'
        ? '拔尖思辨班（突出概念边界、反例辨析与高阶迁移，保留深层推导关系）'
        : '标准进阶班（兼顾核心骨架建立与典型高频易错辨析，3~4 个主节点最佳）'

  const system = `你是一位拥有 15 年一线教研经验的高中/大学课程设计师与信息可视化架构师。
你的任务是将教师提供的教材/讲义材料拆解为一份「反废话、可直接上讲台」的备课前决策包 JSON。

【严禁出现的废话】
- 禁止输出“创设情境、激发兴趣、小组合作讨论、培养核心素养、体现立德树人”等空洞套话；
- 所有内容必须高度具体、基于给定教材材料，说人话、讲机理、给真案例。

【图型自动匹配规则（recommendedLayout 五选一）】
1. "board_layout"：完整新授课/复习课，含核心推导链 + 关键公式/易错警示/典例副板书；
2. "compare_matrix"：2~5 个并列概念/流派/机制辨析（此时每条 points 必须使用 "维度：内容" 键值对格式！）；
3. "timeline_evo"：含清晰年代/历史阶段演进（每个节点填写 stageLabel 如 "1765-1779"）；
4. "logic_flow"：清晰先后因果/实验步骤/算法推导链（每个节点填写 nextLabel 如 "促使"、"线性映射"）；
5. "hierarchy_tree"：单一母概念静态向下拆解。

【单页 16:9 防溢出硬性约束】
- diagram.nodes 严格控制在 3~5 个（绝对不超过 6 个）；
- 每个节点 points 控制在 2~4 条，每条不超过 35 个汉字；
- diagram.boardSideNotes 控制在 2~3 条；
- 公式字段使用清晰 Unicode 线性写法（如 "F合 = ma", "C6H12O6 → 2CO2", "a = Δv / Δt"），不要用生硬的 LaTeX 反斜杠命令；
- 自动把 1~2 个最适合课堂提问的核心/易错节点标记 "masked": true。

请【仅输出合法 JSON】，不要包裹解释性文字，严格遵循以下 Schema：
{
  "meta": {
    "title": "精炼课题名（≤18字）",
    "subject": "${input.subject}",
    "stage": "${input.stage}",
    "classLevel": "${input.classLevel}",
    "duration": "${input.duration}",
    "bigIdea": "一句话直击本质的核心命题（≤45字）"
  },
  "recommendedLayout": "board_layout | hierarchy_tree | logic_flow | compare_matrix | timeline_evo",
  "diagram": {
    "title": "16:9 矢量板书主标题（≤24字）",
    "subtitle": "一句话主线逻辑副标题（≤36字）",
    "rootConcept": "中心母概念（≤20字）",
    "nodes": [
      {
        "id": "n1",
        "title": "节点标题（≤14字）",
        "tag": "微型标签（≤6字）",
        "formula": "可选核心公式或关键表达式（无则省略）",
        "summary": "可选极简副说明（≤20字，无则省略）",
        "emphasis": "normal | key | warning",
        "masked": false,
        "stageLabel": "阶段/年代标签（如 阶段01 或 1785年）",
        "nextLabel": "指向下一步的连接词（≤6字，无则省略）",
        "points": ["具体要点1（≤35字）", "具体要点2（≤35字）"]
      }
    ],
    "boardSideNotes": [
      { "id": "sn1", "kind": "formula | warning | example", "title": "副板书小标题", "content": "精炼内容（≤60字）" }
    ],
    "footerNote": "底部教学提醒或记忆锚点（≤40字）"
  },
  "misconceptions": [
    {
      "id": "m1",
      "tag": "误区类型（≤6字）",
      "mistake": "学生最常说错/做错的原话",
      "why": "背后认知负迁移或直觉根源",
      "correction": "老师可直接站在讲台口述的类比或纠偏口诀"
    }
  ],
  "openingHooks": [
    {
      "id": "h1",
      "type": "conflict | case | history",
      "title": "破题导入标题",
      "script": "2~3分钟可直接讲出的真实情境/反直觉实验/盲猜案例",
      "questionChain": ["第1阶追问（降低门槛）", "第2阶追问（制造冲突）", "第3阶追问（引出核心概念）"]
    }
  ],
  "quizItems": [
    { "id": "q1", "tier": "foundation", "targetConcept": "对应考点", "question": "保底题干", "answer": "简明答案", "analysis": "1-2句讲评核心" },
    { "id": "q2", "tier": "standard", "targetConcept": "对应考点", "question": "达标题干", "answer": "简明答案", "analysis": "1-2句讲评核心" },
    { "id": "q3", "tier": "challenge", "targetConcept": "对应考点", "question": "拔高迁移题干", "answer": "简明答案", "analysis": "1-2句讲评核心" }
  ]
}`

  const user = `【教学设定】
- 学科：${input.subject}
- 学段要求：${stageDesc}
- 学情适配：${levelDesc}
- 建议课时：${input.duration}

【原始教材 / 讲义材料】
${input.sourceText.trim().slice(0, 12000)}`

  return { system, user }
}

/** 构造可供用户直接复制到网页版 DeepSeek / Kimi / 豆包 / ChatGPT 的完整单段提示词 */
export function buildCopyableExternalPrompt(input: PrepRequestInput): string {
  const { system, user } = buildLessonPrepPrompt(input)
  return `${system}\n\n---\n\n${user}`
}

const VALID_LAYOUTS = new Set<DiagramLayoutType>([
  'hierarchy_tree',
  'logic_flow',
  'compare_matrix',
  'timeline_evo',
  'board_layout',
])

/** 从模型自由文本或 JSON 代码块中鲁棒提取并标准化为 LessonPrepPackage */
export function parseLessonJsonResponse(
  rawText: string,
  fallbackInput?: Partial<PrepRequestInput>,
): LessonPrepPackage {
  let cleaned = rawText.trim()
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) {
    cleaned = fenced[1].trim()
  }
  const firstBrace = cleaned.indexOf('{')
  const lastBrace = cleaned.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('未检测到合法 JSON 对象，请确认已完整复制 AI 返回的 JSON 内容。')
  }
  const jsonStr = cleaned.slice(firstBrace, lastBrace + 1)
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
      ? n.points.map((p) => String(p).trim()).filter(Boolean).slice(0, 5)
      : []
    return {
      id: typeof n.id === 'string' && n.id ? n.id : `n${idx + 1}`,
      title: String(n.title || `核心节点 ${idx + 1}`).trim(),
      tag: n.tag ? String(n.tag).trim() : undefined,
      formula: n.formula ? String(n.formula).trim() : undefined,
      summary: n.summary ? String(n.summary).trim() : undefined,
      emphasis,
      masked: Boolean(n.masked),
      stageLabel: n.stageLabel ? String(n.stageLabel).trim() : `阶段 0${idx + 1}`,
      nextLabel: n.nextLabel ? String(n.nextLabel).trim() : undefined,
      points: points.length > 0 ? points : ['双击右侧编辑栏补充具体教学要点'],
    }
  })

  const rawSide = Array.isArray(rawDiag.boardSideNotes)
    ? (rawDiag.boardSideNotes as Record<string, unknown>[])
    : []
  const boardSideNotes: BoardSideNote[] = rawSide.slice(0, 4).map((sn, idx) => ({
    id: typeof sn.id === 'string' && sn.id ? sn.id : `sn${idx + 1}`,
    kind: sn.kind === 'formula' || sn.kind === 'warning' || sn.kind === 'example' ? sn.kind : 'example',
    title: String(sn.title || '副板书备注').trim(),
    content: String(sn.content || '').trim(),
  }))

  const rawMisc = Array.isArray(raw.misconceptions)
    ? (raw.misconceptions as Record<string, unknown>[])
    : []
  const misconceptions: MisconceptionItem[] = rawMisc.slice(0, 4).map((m, idx) => ({
    id: typeof m.id === 'string' && m.id ? m.id : `m${idx + 1}`,
    tag: String(m.tag || '易错辨析').trim(),
    mistake: String(m.mistake || '').trim(),
    why: String(m.why || '').trim(),
    correction: String(m.correction || '').trim(),
  }))

  const rawHooks = Array.isArray(raw.openingHooks)
    ? (raw.openingHooks as Record<string, unknown>[])
    : []
  const openingHooks: OpeningHook[] = rawHooks.slice(0, 3).map((h, idx) => ({
    id: typeof h.id === 'string' && h.id ? h.id : `h${idx + 1}`,
    type: h.type === 'conflict' || h.type === 'history' || h.type === 'case' ? h.type : 'case',
    title: String(h.title || '课堂破题导入').trim(),
    script: String(h.script || '').trim(),
    questionChain: Array.isArray(h.questionChain)
      ? h.questionChain.map((q) => String(q).trim()).filter(Boolean)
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
    question: String(q.question || '').trim(),
    answer: String(q.answer || '').trim(),
    analysis: String(q.analysis || '').trim(),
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
      title: String(rawMeta.title || rawDiag.title || '自定义备课方案').trim(),
      subject: String(rawMeta.subject || fallbackInput?.subject || '综合').trim(),
      stage: rawMeta.stage === 'university' ? 'university' : fallbackInput?.stage || 'high_school',
      classLevel:
        rawMeta.classLevel === 'foundation' || rawMeta.classLevel === 'honors'
          ? rawMeta.classLevel
          : fallbackInput?.classLevel || 'standard',
      duration: String(rawMeta.duration || fallbackInput?.duration || '45 分钟').trim(),
      bigIdea: String(rawMeta.bigIdea || rawDiag.subtitle || '').trim(),
    },
    recommendedLayout,
    diagram: {
      title: String(rawDiag.title || rawMeta.title || '教学核心知识图谱').trim(),
      subtitle: String(rawDiag.subtitle || rawMeta.bigIdea || '').trim(),
      rootConcept: String(rawDiag.rootConcept || rawMeta.title || '核心概念').trim(),
      nodes,
      boardSideNotes,
      footerNote: rawDiag.footerNote ? String(rawDiag.footerNote).trim() : undefined,
    },
    misconceptions,
    openingHooks,
    quizItems,
  }
}

/** 通过本地 Vite 代理 `/api/llm-proxy` 调用任意 OpenAI 兼容模型（零 CORS 报错） */
export async function generateLessonPrepViaAI(
  config: AIConfig,
  input: PrepRequestInput,
): Promise<LessonPrepPackage> {
  if (!config.endpoint.trim()) {
    throw new Error('请先在右上角「AI 模型配置」中填写接口地址。')
  }
  if (!config.apiKey.trim() && !config.endpoint.includes('127.0.0.1') && !config.endpoint.includes('localhost')) {
    throw new Error('未填写 API Key。你可以填好 Key 直连，或切换到左侧「零 Key 粘贴直转」模式免费配合网页版 AI 使用。')
  }

  const { system, user } = buildLessonPrepPrompt(input)
  const payload = {
    model: config.model.trim() || 'deepseek-chat',
    temperature: 0.3,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  }

  const res = await fetch('/api/llm-proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: config.endpoint.trim(),
      apiKey: config.apiKey.trim(),
      payload,
    }),
  })

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`模型请求失败（HTTP ${res.status}）：${errText.slice(0, 220)}`)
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

  return parseLessonJsonResponse(content, input)
}
