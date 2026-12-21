import type { DiagramLayoutType, EducationStage, LessonPrepPackage } from '../types/lesson'

export interface ExternalTemplateEntry {
  id: string
  title: string
  subject: string
  stage: EducationStage
  category: string
  layout: DiagramLayoutType
  file: string
}

/**
 * 主包仅内置 1 套精悍默认示例，保持打包体积极致轻量；
 * 其余高中/大学各学科模板均外置存放于 public/templates/ 目录按需懒加载。
 */
export const DEFAULT_STARTER_LESSON: LessonPrepPackage = {
  id: 'logic-contradiction-ranking',
  meta: {
    title: '归谬排除法：真假话排名逻辑推理',
    subject: '逻辑推理 / 数学思辨',
    stage: 'university',
    classLevel: 'standard',
    duration: '45 分钟',
    bigIdea: '面对条件真假不确定的分叉命题，先锁定核心支点作二元假设，沿必然推出链验证是否自相矛盾，排除伪枝即得唯一正解。',
  },
  recommendedLayout: 'reasoning_tree',
  diagram: {
    title: '完整推理过程：二元假设与归谬排除路径',
    subtitle: '以“小李的排名变化”为分叉原点，红枝推出自相矛盾直接排除，绿枝锁定唯一结论',
    rootConcept: '小李的排名变化',
    nodes: [
      {
        id: 'r1',
        title: '假设上升',
        tag: '归谬分支',
        emphasis: 'warning',
        masked: false,
        stageLabel: '分支 A',
        points: ['①②全部为真', '①真，推出自己下降'],
        conclusion: '产生矛盾，排除',
      },
      {
        id: 'r2',
        title: '确定下降',
        tag: '有效分支',
        emphasis: 'key',
        masked: true,
        stageLabel: '分支 B',
        points: ['①②至少一假', '①真，所以②假'],
        conclusion: '小赵排名下降',
      },
    ],
    boardSideNotes: [
      {
        id: 'rsn1',
        kind: 'formula',
        title: '归谬排除核心式',
        content: '假设 P 成立 ⇒ 推出 ¬P\n则必有 ¬P 为真（排中律 + 矛盾律）',
      },
      {
        id: 'rsn2',
        kind: 'warning',
        title: '高频逻辑陷阱',
        content: '“并非全部为真”等价于“至少有一假”，切忌误推成“①②全部为假”！',
      },
    ],
    footerNote: '解题心法：优先选择牵涉条件最多、且只有二元可能的对象作为树状推理的根节点。',
  },
  misconceptions: [
    {
      id: 'lm1',
      tag: '否定词误用',
      mistake: '把“并非①②全部为真”直接理解成“①②全为假”',
      why: '忽略了德·摩根定律：¬(A ∧ B) = ¬A ∨ ¬B（至少一假），而非 ¬A ∧ ¬B。',
      correction: '板书一句口诀：“全真的反面是至少一假，全假的反面才是至少一真。”',
    },
    {
      id: 'lm2',
      tag: '盲目穷举',
      mistake: '从无关次要人物开始假设，画出一大堆无法收敛的分支',
      why: '没有识别出题目中出现频次最高、能直接触发真假开关的“枢纽对象”。',
      correction: '先圈出同时出现在题干条件和前提开关里的核心主语（如本题的小李），一刀两断只分两枝。',
    },
  ],
  openingHooks: [
    {
      id: 'lh1',
      type: 'conflict',
      title: '“假设自己赢了，结果推导出自己输了”',
      script: '让学生不列公式先凭直觉盲猜：为什么在逻辑推理里，最快的破题办法往往不是正面求证谁对，而是故意假设一个看起来顺眼的条件，看它能不能把自己逼进死胡同？',
      questionChain: [
        '如果假设“小李排名上升”，题干给的条件①②会出现什么真假组合？',
        '顺着①为真往下推，为什么直接推翻了我们刚刚的假设？',
        '排除了上升之后，“下降”分支里为什么能从“至少一假”进一步锁死②必假？',
      ],
    },
  ],
  quizItems: [
    {
      id: 'lq1',
      tier: 'foundation',
      targetConcept: '德·摩根定律否定',
      question: '“甲乙两人均及格”为假，能必然推出什么结论？',
      answer: '甲不及格，或者乙不及格（至少有一人不及格）。',
      analysis: '¬(甲 ∧ 乙) ⇔ ¬甲 ∨ ¬乙，不可推出两人都没及格。',
    },
    {
      id: 'lq2',
      tier: 'standard',
      targetConcept: '归谬假设验证',
      question: '若“如果 A 成立，则 A 不成立”恒为真，请判断 A 的真假。',
      answer: 'A 必然为假。',
      analysis: '由 (A → ¬A) ⇔ (¬A ∨ ¬A) ⇔ ¬A，假设 A 真必导出矛盾，故 A 必假。',
    },
    {
      id: 'lq3',
      tier: 'challenge',
      targetConcept: '多条件分叉树构建',
      question: '三人中仅一人说真话，甲说“乙说假话”，乙说“丙说假话”，丙说“甲乙都说假话”。用二元推理树锁定唯一真话者。',
      answer: '乙说真话，甲、丙说假话。',
      analysis: '以丙为根分叉：若丙真→甲乙全假，但甲假又推不出协调真值产生矛盾排除；故丙假，乙说“丙假”为真，唯一成立。',
    },
  ],
}

export const PRESET_LESSONS: LessonPrepPackage[] = [DEFAULT_STARTER_LESSON]

export interface OfflineTemplatesBundle {
  index?: ExternalTemplateEntry[]
  templates?: Record<string, LessonPrepPackage>
}

declare global {
  interface Window {
    __CHALKGRID_OFFLINE_TEMPLATES__?: OfflineTemplatesBundle
  }
}

const templateCache = new Map<string, LessonPrepPackage>()

function getOfflineTemplatesBundle(): OfflineTemplatesBundle | undefined {
  if (typeof window === 'undefined') return undefined
  return window.__CHALKGRID_OFFLINE_TEMPLATES__
}

function sanitizeTemplateEntries(list: unknown): ExternalTemplateEntry[] {
  if (!Array.isArray(list)) return []
  return list.filter(
    (item): item is ExternalTemplateEntry =>
      Boolean(
        item &&
          typeof item === 'object' &&
          typeof (item as ExternalTemplateEntry).id === 'string' &&
          typeof (item as ExternalTemplateEntry).title === 'string' &&
          typeof (item as ExternalTemplateEntry).file === 'string',
      ),
  )
}

/** 读取 public/templates/index.json 外置模板目录（便携单文件 file:// 模式优先读内嵌模板包，防 SPA 回落页误解析） */
export async function fetchExternalTemplateIndex(): Promise<ExternalTemplateEntry[]> {
  const offlineBundle = getOfflineTemplatesBundle()
  const offlineEntries = sanitizeTemplateEntries(offlineBundle?.index)
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return offlineEntries
  }
  try {
    const res = await fetch('./templates/index.json', { cache: 'no-cache' })
    if (!res.ok) return offlineEntries
    const contentType = res.headers.get('content-type') || ''
    if (contentType && !contentType.includes('json') && !contentType.includes('text/plain')) {
      return offlineEntries
    }
    const data = (await res.json()) as { templates?: ExternalTemplateEntry[] }
    const entries = sanitizeTemplateEntries(data.templates)
    return entries.length > 0 ? entries : offlineEntries
  } catch {
    return offlineEntries
  }
}

/** 按需懒加载单个学科模板 JSON，便携单文件模式优先读内嵌模板，离线/跨域/损坏时给出明确中文提示 */
export async function loadExternalTemplate(entry: ExternalTemplateEntry): Promise<LessonPrepPackage> {
  const cached = templateCache.get(entry.id)
  if (cached) return cached

  const embedded = getOfflineTemplatesBundle()?.templates?.[entry.id]
  if (embedded?.diagram?.nodes?.length) {
    templateCache.set(entry.id, embedded)
    return embedded
  }

  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    throw new Error(
      `本地离线单文件（file://）模式未内嵌模板《${entry.title}》，请点击顶栏「导入 .json」载入「学科模板库」中的对应文件。`,
    )
  }
  let res: Response
  try {
    res = await fetch(`./templates/${entry.file}`)
  } catch {
    throw new Error(`加载模板《${entry.title}》失败，请检查网络连接后重试。`)
  }
  if (!res.ok) {
    throw new Error(`加载模板《${entry.title}》失败（HTTP ${res.status}）`)
  }
  let pkg: LessonPrepPackage
  try {
    pkg = (await res.json()) as LessonPrepPackage
  } catch {
    throw new Error(`模板《${entry.title}》格式异常，请确认模板 JSON 文件完整。`)
  }
  if (!pkg?.diagram?.nodes?.length) {
    throw new Error(`模板《${entry.title}》缺少有效节点数据，无法载入。`)
  }
  templateCache.set(entry.id, pkg)
  return pkg
}
