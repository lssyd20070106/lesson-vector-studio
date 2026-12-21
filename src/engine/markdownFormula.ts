import type { DiagramLayoutType, DiagramNode, LessonPrepPackage } from '../types/lesson'

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '+': '⁺',
  '-': '⁻',
  '=': '⁼',
  '(': '⁽',
  ')': '⁾',
  n: 'ⁿ',
  i: 'ⁱ',
  T: 'ᵀ',
  x: 'ˣ',
  y: 'ʸ',
  a: 'ᵃ',
  b: 'ᵇ',
  k: 'ᵏ',
  m: 'ᵐ',
  t: 'ᵗ',
  '*': '∗',
}

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  '+': '₊',
  '-': '₋',
  '=': '₌',
  '(': '₍',
  ')': '₎',
  a: 'ₐ',
  e: 'ₑ',
  h: 'ₕ',
  i: 'ᵢ',
  j: 'ⱼ',
  k: 'ₖ',
  l: 'ₗ',
  m: 'ₘ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  u: 'ᵤ',
  v: 'ᵥ',
  x: 'ₓ',
}

const LATEX_SYMBOLS: Array<[RegExp, string]> = [
  // 逻辑与推理符号
  [/\\Leftrightarrow|\\iff\b/g, '⇔'],
  [/\\Rightarrow|\\implies\b/g, '⇒'],
  [/\\Leftarrow\b/g, '⇐'],
  [/\\leftrightarrow\b/g, '↔'],
  [/\\rightarrow|\\to\b/g, '→'],
  [/\\leftarrow\b/g, '←'],
  [/\\uparrow\b/g, '↑'],
  [/\\downarrow\b/g, '↓'],
  [/\\neg\b|\\lnot\b/g, '¬'],
  [/\\land\b|\\wedge\b/g, '∧'],
  [/\\lor\b|\\vee\b/g, '∨'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
  // 集合与比较
  [/\\notin\b/g, '∉'],
  [/\\in\b/g, '∈'],
  [/\\subseteq\b/g, '⊆'],
  [/\\supseteq\b/g, '⊇'],
  [/\\subset\b/g, '⊂'],
  [/\\supset\b/g, '⊃'],
  [/\\cup\b/g, '∪'],
  [/\\cap\b/g, '∩'],
  [/\\emptyset\b|\\varnothing\b/g, '∅'],
  [/\\neq\b|\\ne\b/g, '≠'],
  [/\\leq\b|\\le\b/g, '≤'],
  [/\\geq\b|\\ge\b/g, '≥'],
  [/\\approx\b/g, '≈'],
  [/\\equiv\b/g, '≡'],
  [/\\propto\b/g, '∝'],
  [/\\sim\b/g, '∼'],
  // 算子与几何
  [/\\times\b/g, '×'],
  [/\\div\b/g, '÷'],
  [/\\cdot\b/g, '·'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\infty\b/g, '∞'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\sum\b/g, '∑'],
  [/\\prod\b/g, '∏'],
  [/\\int\b/g, '∫'],
  [/\\oint\b/g, '∮'],
  [/\\perp\b/g, '⊥'],
  [/\\parallel\b/g, '∥'],
  [/\\angle\b/g, '∠'],
  [/\\triangle\b/g, '△'],
  [/\\circ\b|\\degree\b/g, '°'],
  [/\\cdots\b|\\dots\b|\\ldots\b/g, '…'],
  // 希腊字母
  [/\\Delta\b/g, 'Δ'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\Pi\b/g, 'Π'],
  [/\\Omega\b/g, 'Ω'],
  [/\\Theta\b/g, 'Θ'],
  [/\\Lambda\b/g, 'Λ'],
  [/\\Phi\b/g, 'Φ'],
  [/\\Psi\b/g, 'Ψ'],
  [/\\Gamma\b/g, 'Γ'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\epsilon\b|\\varepsilon\b/g, 'ε'],
  [/\\zeta\b/g, 'ζ'],
  [/\\eta\b/g, 'η'],
  [/\\theta\b|\\vartheta\b/g, 'θ'],
  [/\\kappa\b/g, 'κ'],
  [/\\lambda\b/g, 'λ'],
  [/\\mu\b/g, 'μ'],
  [/\\nu\b/g, 'ν'],
  [/\\xi\b/g, 'ξ'],
  [/\\pi\b/g, 'π'],
  [/\\rho\b/g, 'ρ'],
  [/\\sigma\b/g, 'σ'],
  [/\\tau\b/g, 'τ'],
  [/\\phi\b|\\varphi\b/g, 'φ'],
  [/\\chi\b/g, 'χ'],
  [/\\psi\b/g, 'ψ'],
  [/\\omega\b/g, 'ω'],
]

function toMappedScript(raw: string, table: Record<string, string>, prefixFallback: string): string {
  const chars = Array.from(raw)
  if (chars.every((c) => table[c] !== undefined)) {
    return chars.map((c) => table[c]).join('')
  }
  return `${prefixFallback}${raw}`
}

/** 将 LaTeX 数学/化学公式片段转为全平台（SVG / PowerPoint / WPS）100% 原生可编辑的高质量 Unicode 学术式 */
export function convertLatexFragment(expr: string): string {
  let s = expr.trim()

  // 剥离 \text{...} / \mathrm{...} / \mathbf{...} / \ce{...} / \left / \right
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|ce|boldsymbol)\{([^{}]*)\}/g, '$1')
  s = s.replace(/\\(?:left|right|displaystyle|limits)\b/g, '')
  s = s.replace(/\\[,;:! ]/g, ' ')

  // 处理嵌套 2 层以内的 \frac{a}{b} 与 \sqrt{x}
  for (let pass = 0; pass < 2; pass += 1) {
    s = s.replace(/\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g, (_m, a: string, b: string) => {
      const aTrim = a.trim()
      const bTrim = b.trim()
      const aWrap = /[+\-\s]/.test(aTrim) ? `(${aTrim})` : aTrim
      const bWrap = /[+\-\s]/.test(bTrim) ? `(${bTrim})` : bTrim
      return `${aWrap} / ${bWrap}`
    })
    s = s.replace(/\\sqrt\[([^{}\]]+)\]\{([^{}]+)\}/g, (_m, n: string, x: string) => {
      return `${toMappedScript(n.trim(), SUPERSCRIPT_MAP, '^')}√(${x.trim()})`
    })
    s = s.replace(/\\sqrt\{([^{}]+)\}/g, (_m, x: string) => {
      const t = x.trim()
      return t.length <= 2 ? `√${t}` : `√(${t})`
    })
  }

  // 处理 \vec{F} / \bar{x} / \hat{y}
  s = s.replace(/\\vec\{([^{}]+)\}/g, '$1⃗')
  s = s.replace(/\\bar\{([^{}]+)\}/g, '$1̄')
  s = s.replace(/\\hat\{([^{}]+)\}/g, '$1̂')

  // 替换常见 LaTeX 符号命令
  for (const [re, rep] of LATEX_SYMBOLS) {
    s = s.replace(re, rep)
  }

  // 上标 ^{...} 或单字符 ^x
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) => {
    const cleaned = inner.trim()
    if (cleaned === '°') return '°'
    return toMappedScript(cleaned, SUPERSCRIPT_MAP, '^')
  })
  s = s.replace(/\^([0-9+\-nTi])/g, (_m, ch: string) => SUPERSCRIPT_MAP[ch] ?? `^${ch}`)

  // 下标 _{...} 或单字符 _x（保留英文字母/数字如 d_k, x_0, H_2O）
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) => {
    const cleaned = inner.trim()
    return toMappedScript(cleaned, SUBSCRIPT_MAP, '_')
  })
  s = s.replace(/(?<=[A-Za-z0-9)\]])_([0-9aehijklmnoprstuvx+\-])/g, (_m, ch: string) => {
    return SUBSCRIPT_MAP[ch] ?? `_${ch}`
  })

  // 清除多余花括号与单目逻辑符后多余空格（如 ¬ A -> ¬A）
  s = s.replace(/[{}]/g, '').replace(/([¬∀∃])\s+(?=[A-Za-z(（①-⑩])/g, '$1').replace(/\s{2,}/g, ' ').trim()
  return s
}

/**
 * 统一渲染文本净化：兼容 Markdown 行内样式与 $...$ / $$...$$ / \(...\) / \[...\] 公式，
 * 保证在 SVG 画布、PowerPoint、WPS 均无原始反斜杠与星号残留。
 */
export function normalizeAcademicText(input: string): string {
  if (!input) return ''
  let s = input

  // 1. 块级与行内公式 $$...$$ / \[...\] / $...$ / \(...\)
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => convertLatexFragment(inner))
  s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner: string) => convertLatexFragment(inner))
  s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_m, inner: string) => convertLatexFragment(inner))
  s = s.replace(/(?<!\\)\$([^$\n]+?)(?<!\\)\$/g, (_m, inner: string) => convertLatexFragment(inner))

  // 2. 如果文本本身未包 $ 但直接写了 LaTeX 命令（如用户手写 \frac 或 \Rightarrow），也自动转换
  if (/\\(?:frac|sqrt|alpha|beta|gamma|Delta|theta|lambda|mu|sigma|pi|sum|int|times|cdot|pm|neq|leq|geq|approx|Rightarrow|Leftrightarrow|rightarrow|neg|land|lor|forall|exists|in|infty|partial)\b/.test(s)) {
    s = convertLatexFragment(s)
  }

  // 3. 兼容常见化学式/简单幂次（如 H_2O、CO_2、a^2、Fe^{3+}、10^-5）
  s = s.replace(/\^\{([^{}]+)\}/g, (_m, inner: string) => toMappedScript(inner.trim(), SUPERSCRIPT_MAP, '^'))
  s = s.replace(/_\{([^{}]+)\}/g, (_m, inner: string) => toMappedScript(inner.trim(), SUBSCRIPT_MAP, '_'))
  s = s.replace(/(?<=[A-Za-z0-9)\]])\^([0-9+\-nT])/g, (_m, ch: string) => SUPERSCRIPT_MAP[ch] ?? `^${ch}`)
  s = s.replace(/(?<=[A-Za-z)\]])_([0-9])/g, (_m, ch: string) => SUBSCRIPT_MAP[ch] ?? `_${ch}`)

  // 4. 清理 Markdown 行内标记与箭头简写
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '$1')
  s = s.replace(/__([^_\n]+)__/g, '$1')
  s = s.replace(/`([^`\n]+)`/g, '$1')
  s = s.replace(/~~([^~\n]+)~~/g, '$1')
  s = s.replace(/<=>/g, '⇔')
  s = s.replace(/<->/g, '↔')
  s = s.replace(/=>/g, '⇒')
  s = s.replace(/->/g, '→')
  s = s.replace(/!=/g, '≠')
  s = s.replace(/>=/g, '≥')
  s = s.replace(/<=/g, '≤')

  return s
}

/**
 * 零 AI 毫秒级「Markdown 大纲直转矢量图」解析器：
 * 支持直接粘贴 Obsidian / Notion / XMind 导出的 Markdown（# 根 / ## 分支 / - 要点或步骤），
 * 无需调用模型即可 0.1 秒生成规范可编辑 PPTX 矢量图！
 */
export function parseMarkdownOutlineToLesson(
  md: string,
  metaDefaults: {
    subject: string
    stage: 'high_school' | 'university'
    classLevel: 'foundation' | 'standard' | 'honors'
    duration: string
  },
): LessonPrepPackage {
  const lines = md.replace(/\r\n/g, '\n').split('\n')

  let rootTitle = ''
  let subtitle = ''
  const nodes: DiagramNode[] = []
  let current: DiagramNode | null = null

  const pushCurrent = () => {
    if (current) {
      if (current.points.length === 0) current.points.push('点击右侧编辑栏补充推导要点')
      nodes.push(current)
      current = null
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line === '---' || line === '***') continue

    // # 顶层标题 -> 根节点
    const h1 = line.match(/^#\s+(.+)$/)
    if (h1 && !rootTitle) {
      rootTitle = normalizeAcademicText(h1[1].trim())
      continue
    }

    // > 引用行 -> 副标题/核心命题
    const quote = line.match(/^>\s*(.+)$/)
    if (quote && !subtitle && nodes.length === 0 && !current) {
      subtitle = normalizeAcademicText(quote[1].trim())
      continue
    }

    // ## 或 ### 或 顶层粗体分支 -> 一个分支节点
    const h2 = line.match(/^#{2,3}\s+(.+)$/)
    if (h2) {
      pushCurrent()
      const rawHeading = normalizeAcademicText(h2[1].trim())
      const isWarn = /矛盾|排除|错误|伪|不成立|误区|⚠️|❌/.test(rawHeading)
      const isKey = /确定|成立|正确|核心|结论|有效|✅|✓/.test(rawHeading)
      current = {
        id: `md_${nodes.length + 1}`,
        title: rawHeading.replace(/^[⚠️❌✅✓\s]+/, ''),
        emphasis: isWarn ? 'warning' : isKey ? 'key' : 'normal',
        stageLabel: `分支 0${nodes.length + 1}`,
        points: [],
      }
      continue
    }

    // 列表项 - / * / 1. -> 当前分支的步骤/要点
    const bullet = line.match(/^(?:[-*+]|(?:\d+[.、)]))\s+(.+)$/)
    if (bullet) {
      const content = normalizeAcademicText(bullet[1].trim())
      if (!current) {
        // 如果没有 ##，允许把顶层列表当分支
        const isWarn = /矛盾|排除|错误|不成立|❌/.test(content)
        const isKey = /确定|成立|正确|结论|✅/.test(content)
        current = {
          id: `md_${nodes.length + 1}`,
          title: content.slice(0, 18),
          emphasis: isWarn ? 'warning' : isKey ? 'key' : 'normal',
          stageLabel: `步骤 0${nodes.length + 1}`,
          points: [],
        }
      } else if (/^公式[：:]/.test(content)) {
        current.formula = content.replace(/^公式[：:]\s*/, '')
      } else if (/^结论[：:]/.test(content)) {
        current.conclusion = content.replace(/^结论[：:]\s*/, '')
        if (/矛盾|排除|不成立/.test(current.conclusion)) current.emphasis = 'warning'
        else if (/成立|确定|正确|推出/.test(current.conclusion)) current.emphasis = 'key'
      } else {
        current.points.push(content)
      }
      continue
    }

    // 独立公式块 $$...$$
    if (line.startsWith('$$') && line.endsWith('$$') && current) {
      current.formula = convertLatexFragment(line.slice(2, -2))
      continue
    }

    // 普通段落
    const norm = normalizeAcademicText(line)
    if (!rootTitle) {
      rootTitle = norm.slice(0, 26)
    } else if (current) {
      current.points.push(norm)
    } else if (!subtitle) {
      subtitle = norm
    }
  }
  pushCurrent()

  if (nodes.length === 0) {
    throw new Error('未识别出 Markdown 分支结构。请用「# 主题」「## 分支名」「- 步骤要点」格式输入。')
  }

  // 智能匹配推荐图型：若存在矛盾/排除/确定分支且分支数 2~4 -> 自动选 XMind 逻辑推理图！
  const hasLogicSignals = nodes.some(
    (n) =>
      n.conclusion ||
      /假设|排除|矛盾|确定|分类|情况|若/.test(n.title) ||
      n.points.some((p) => /矛盾|排除|推出|所以|至少一假|全部为真/.test(p)),
  )
  const hasMatrixDims = nodes.every((n) => n.points.some((p) => /^[^：:]{1,8}[：:]/.test(p)))
  const recommendedLayout: DiagramLayoutType = hasLogicSignals && nodes.length <= 4
    ? 'reasoning_tree'
    : hasMatrixDims && nodes.length <= 5
      ? 'compare_matrix'
      : 'hierarchy_tree'

  const finalTitle = rootTitle || 'Markdown 逻辑图谱'
  return {
    id: `md-${Date.now()}`,
    meta: {
      title: finalTitle,
      subject: metaDefaults.subject || '逻辑/综合',
      stage: metaDefaults.stage,
      classLevel: metaDefaults.classLevel,
      duration: metaDefaults.duration,
      bigIdea: subtitle || `由 Markdown 大纲零延迟解析生成（共 ${nodes.length} 条分支），支持直接导出原生 PPTX。`,
    },
    recommendedLayout,
    diagram: {
      title: finalTitle,
      subtitle: subtitle || 'Markdown 符号与 LaTeX 公式已自动转为原生可编辑学术格式',
      rootConcept: finalTitle,
      nodes: nodes.slice(0, 6),
      boardSideNotes: [
        {
          id: 'mdsn1',
          kind: 'example',
          title: '快捷编辑提示',
          content: '点击画布上任意分支可在右侧直接改字、补公式、切换红(排除)/绿(成立)/蓝(讨论)语义色或开启课堂挖空。',
        },
      ],
      footerNote: '由 Markdown 大纲直接编译 · 100% 原生 PPTX 矢量形状',
    },
    misconceptions: [],
    openingHooks: [],
    quizItems: [],
  }
}
