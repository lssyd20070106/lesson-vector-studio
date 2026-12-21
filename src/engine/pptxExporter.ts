import JSZip from 'jszip'
import PptxGenJS from 'pptxgenjs'
import { buildVectorScene } from './layoutEngine'
import { ACADEMIC_THEMES, type AcademicTheme } from './themes'
import {
  SLIDE_H,
  SLIDE_W,
  type DiagramLayoutType,
  type LessonPrepPackage,
  type MaskRevealOrder,
  type ThemeId,
  type VectorScene,
} from '../types/lesson'

const CN_FONT = 'Microsoft YaHei'
const MONO_FONT = 'Consolas'

export type PptxExportMode =
  | 'animated_board'
  | 'dual_board'
  | 'single_board'
  | 'full_pack'
  | 'mono_worksheet'

export interface PptxExportOptions {
  mode: PptxExportMode
  layout: DiagramLayoutType
  themeId: ThemeId
  fontScale?: number
  treeDirection?: 'top_down' | 'left_right'
  /** 单页模式是否包含当前挖空遮罩（并自动绑定单击逐层消失动画） */
  includeMasksInSingle?: boolean
  /** 全图逐层遮挡模式：把所有要点/公式/结论逐条编号遮挡，点一下消失一个 */
  maskAllLayers?: boolean
  /** 逐层消失顺序：按分支逐个 vs 按层级推进 */
  maskRevealOrder?: MaskRevealOrder
}

function hex(color: string): string {
  return color.replace(/^#/, '').toUpperCase()
}

function formatStepCircle(n: number): string {
  const circles = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'
  return n >= 1 && n <= circles.length ? circles[n - 1] : `(${n})`
}

/** 将一个确定性 VectorScene 渲染到指定幻灯片（100% 原生 DrawingML，0 位图） */
function renderSceneToSlide(
  pptx: PptxGenJS,
  slide: PptxGenJS.Slide,
  scene: VectorScene,
  animateMasks = false,
): void {
  const theme = ACADEMIC_THEMES[scene.themeId]
  slide.background = { color: hex(scene.background) }

  for (const prim of scene.primitives) {
    if (prim.kind === 'rect') {
      const hasRadius = Boolean(prim.radius && prim.radius > 0.005)
      const maxR = Math.min(prim.w, prim.h) / 2
      const safeRadius = hasRadius ? Math.min(prim.radius!, maxR) : undefined
      const shapeType = hasRadius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect
      const lineOpts =
        prim.stroke && prim.strokeWidth && prim.strokeWidth > 0
          ? {
              color: hex(prim.stroke),
              pt: prim.strokeWidth,
              dashType: prim.dash === 'dash' ? ('dash' as const) : ('solid' as const),
            }
          : { type: 'none' as const }

      slide.addShape(shapeType, {
        x: prim.x,
        y: prim.y,
        w: prim.w,
        h: prim.h,
        rectRadius: safeRadius,
        fill: {
          color: hex(prim.fill),
          transparency: prim.opacity !== undefined ? Math.round((1 - prim.opacity) * 100) : 0,
        },
        line: lineOpts,
      })
      continue
    }

    if (prim.kind === 'circle') {
      const lineOpts =
        prim.stroke && prim.strokeWidth && prim.strokeWidth > 0
          ? { color: hex(prim.stroke), pt: prim.strokeWidth }
          : { type: 'none' as const }

      slide.addShape(pptx.ShapeType.ellipse, {
        x: prim.cx - prim.r,
        y: prim.cy - prim.r,
        w: prim.r * 2,
        h: prim.r * 2,
        fill: { color: hex(prim.fill) },
        line: lineOpts,
      })
      continue
    }

    if (prim.kind === 'line') {
      const dx = prim.x2 - prim.x1
      const dy = prim.y2 - prim.y1
      const w = Math.abs(dx) < 0.002 ? 0 : Math.abs(dx)
      const h = Math.abs(dy) < 0.002 ? 0 : Math.abs(dy)
      // 防御极短/零长度线段，避免 PowerPoint/WPS 渲染畸形大箭头
      if (Math.hypot(w, h) < 0.01) continue
      const x = w === 0 ? prim.x1 : Math.min(prim.x1, prim.x2)
      const y = h === 0 ? prim.y1 : Math.min(prim.y1, prim.y2)
      const flipH = w > 0 && dx < -1e-4
      const flipV = h > 0 && dy < -1e-4

      slide.addShape(pptx.ShapeType.line, {
        x,
        y,
        w,
        h,
        flipH,
        flipV,
        line: {
          color: hex(prim.stroke),
          pt: prim.strokeWidth,
          dashType: prim.dash === 'dash' ? ('dash' as const) : ('solid' as const),
          endArrowType: prim.arrowEnd ? 'triangle' : 'none',
        },
      })
      continue
    }

    if (prim.kind === 'mask') {
      // 单一原生 <p:sp> 圆角矩形+居中文字：编辑态一次选中移动/删除，放映态一次点击整块平滑淡出消失
      const stepNo = prim.order ?? 1
      const stepTag = prim.order !== undefined ? `${formatStepCircle(stepNo)} ` : ''
      const maskText = prim.w < 1.35 ? `${stepTag}点击消失` : `${stepTag}${prim.label}`
      const objectName = `${animateMasks ? 'ChalkGrid_AnimMask_' : 'ChalkGrid_StaticMask_'}${String(stepNo).padStart(2, '0')}`
      slide.addText(maskText, {
        shape: pptx.ShapeType.roundRect,
        x: prim.x,
        y: prim.y,
        w: prim.w,
        h: prim.h,
        rectRadius: Math.min(prim.radius ?? 0.06, Math.min(prim.w, prim.h) / 2),
        fill: { color: hex(theme.maskBg) },
        line: { color: hex(theme.maskBorder), width: 1.25, dashType: 'dash' },
        fontFace: CN_FONT,
        fontSize: prim.h < 0.34 ? 8.5 : 9.5,
        bold: true,
        color: hex(theme.maskText),
        align: 'center',
        valign: 'middle',
        margin: 0,
        wrap: true,
        objectName,
      })
      continue
    }

    // 原生可编辑文本框：按 R2 实证强制 margin: 0 + lineSpacingMultiple + 禁 autoFit
    slide.addText(prim.text, {
      x: prim.x,
      y: prim.y,
      w: prim.w,
      h: prim.h,
      fontFace: prim.mono ? MONO_FONT : CN_FONT,
      fontSize: Number(prim.fontSize.toFixed(1)),
      bold: Boolean(prim.bold),
      italic: Boolean(prim.italic),
      color: hex(prim.color),
      align: prim.align ?? 'left',
      valign: prim.valign ?? 'top',
      margin: 0,
      wrap: true,
      lineSpacingMultiple: prim.lineSpacing ?? 1.35,
    })
  }
}

/** 辅助：添加决策包封面页（全原生矢量） */
function addCoverSlide(pptx: PptxGenJS, pkg: LessonPrepPackage, theme: AcademicTheme): void {
  const slide = pptx.addSlide()
  slide.background = { color: hex(theme.bg) }

  // 左侧瑞士竖向装饰柱
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.72,
    y: 1.55,
    w: 0.1,
    h: 4.15,
    fill: { color: hex(theme.accent) },
    line: { type: 'none' },
  })

  const stageLabel = pkg.meta.stage === 'high_school' ? '高中教学' : '大学课程'
  const levelMap = { foundation: '基础夯实', standard: '标准进阶', honors: '拔尖思辨' } as const

  // 学段/学科/课时标签
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 1.05,
    y: 1.62,
    w: 3.9,
    h: 0.36,
    rectRadius: 0.18,
    fill: { color: hex(theme.primarySoft) },
    line: { color: hex(theme.border), pt: 0.75 },
  })
  slide.addText(`${stageLabel} · ${pkg.meta.subject} · ${levelMap[pkg.meta.classLevel]} · ${pkg.meta.duration}`, {
    x: 1.15,
    y: 1.62,
    w: 3.7,
    h: 0.36,
    fontFace: CN_FONT,
    fontSize: 10,
    bold: true,
    color: hex(theme.primary),
    align: 'center',
    valign: 'middle',
    margin: 0,
  })

  // 课题主标题
  slide.addText(pkg.meta.title, {
    x: 1.05,
    y: 2.25,
    w: 11.2,
    h: 1.15,
    fontFace: CN_FONT,
    fontSize: 32,
    bold: true,
    color: hex(theme.text),
    valign: 'top',
    margin: 0,
    wrap: true,
    lineSpacingMultiple: 1.25,
  })

  // 核心命题卡片
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 1.05,
    y: 3.75,
    w: 11.1,
    h: 1.35,
    rectRadius: 0.08,
    fill: { color: hex(theme.surface) },
    line: { color: hex(theme.border), pt: 1 },
  })
  slide.addShape(pptx.ShapeType.rect, {
    x: 1.05,
    y: 3.85,
    w: 0.07,
    h: 1.15,
    fill: { color: hex(theme.primary) },
    line: { type: 'none' },
  })
  slide.addText('核心命题 · BIG IDEA', {
    x: 1.32,
    y: 3.92,
    w: 3.5,
    h: 0.28,
    fontFace: MONO_FONT,
    fontSize: 9.5,
    bold: true,
    color: hex(theme.accent),
    margin: 0,
  })
  slide.addText(pkg.meta.bigIdea, {
    x: 1.32,
    y: 4.24,
    w: 10.6,
    h: 0.72,
    fontFace: CN_FONT,
    fontSize: 14,
    color: hex(theme.textSecondary),
    margin: 0,
    wrap: true,
    lineSpacingMultiple: 1.4,
  })

  // 底部极简说明
  slide.addShape(pptx.ShapeType.line, {
    x: 0.72,
    y: 6.72,
    w: SLIDE_W - 1.44,
    h: 0,
    line: { color: hex(theme.border), pt: 0.75 },
  })
  slide.addText('析课图谱 · ChalkGrid  |  全原生矢量形状与文本框，支持 PowerPoint / WPS 直接双击修改', {
    x: 0.72,
    y: 6.84,
    w: 11.8,
    h: 0.3,
    fontFace: CN_FONT,
    fontSize: 9,
    color: hex(theme.textMuted),
    margin: 0,
  })
}

/** 辅助：添加高频认知误区辨析页 */
function addMisconceptionsSlide(pptx: PptxGenJS, pkg: LessonPrepPackage, theme: AcademicTheme): void {
  if (pkg.misconceptions.length === 0) return
  const slide = pptx.addSlide()
  slide.background = { color: hex(theme.bg) }

  // 顶部标题栏
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.46,
    y: 0.34,
    w: 0.065,
    h: 0.62,
    fill: { color: hex(theme.warning) },
    line: { type: 'none' },
  })
  slide.addText(`${pkg.meta.title} · 高频认知误区与纠偏`, {
    x: 0.63,
    y: 0.3,
    w: 9.8,
    h: 0.4,
    fontFace: CN_FONT,
    fontSize: 20,
    bold: true,
    color: hex(theme.text),
    margin: 0,
  })
  slide.addText('备课前预警：锁定学生最容易发生负迁移的思维盲区，提前布置讲台纠偏话术', {
    x: 0.63,
    y: 0.72,
    w: 11.2,
    h: 0.28,
    fontFace: CN_FONT,
    fontSize: 10.5,
    color: hex(theme.textMuted),
    margin: 0,
  })
  slide.addShape(pptx.ShapeType.line, {
    x: 0.46,
    y: 1.12,
    w: SLIDE_W - 0.92,
    h: 0,
    line: { color: hex(theme.border), pt: 0.8 },
  })

  const items = pkg.misconceptions.slice(0, 3)
  const topY = 1.32
  const gapY = 0.2
  const rowH = (5.6 - gapY * (items.length - 1)) / items.length
  const leftW = 5.65
  const rightX = 0.46 + leftW + 0.56
  const rightW = SLIDE_W - 0.46 - rightX

  items.forEach((item, idx) => {
    const ry = topY + idx * (rowH + gapY)

    // 左卡：典型误区与根源
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.46,
      y: ry,
      w: leftW,
      h: rowH,
      rectRadius: 0.08,
      fill: { color: hex(theme.surface) },
      line: { color: hex(theme.warning), pt: 1.1 },
    })
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.46,
      y: ry + 0.08,
      w: 0.06,
      h: rowH - 0.16,
      fill: { color: hex(theme.warning) },
      line: { type: 'none' },
    })
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.66,
      y: ry + 0.12,
      w: 1.35,
      h: 0.26,
      rectRadius: 0.13,
      fill: { color: hex(theme.warningSoft) },
      line: { type: 'none' },
    })
    slide.addText(`误区 · ${item.tag}`, {
      x: 0.68,
      y: ry + 0.12,
      w: 1.31,
      h: 0.26,
      fontFace: CN_FONT,
      fontSize: 8.5,
      bold: true,
      color: hex(theme.warningText),
      align: 'center',
      valign: 'middle',
      margin: 0,
    })
    slide.addText(item.mistake, {
      x: 0.66,
      y: ry + 0.46,
      w: leftW - 0.34,
      h: Math.max(0.42, (rowH - 0.56) * 0.48),
      fontFace: CN_FONT,
      fontSize: 12,
      bold: true,
      color: hex(theme.text),
      margin: 0,
      wrap: true,
      lineSpacingMultiple: 1.3,
    })
    slide.addText(`认知根源：${item.why}`, {
      x: 0.66,
      y: ry + 0.46 + (rowH - 0.56) * 0.48,
      w: leftW - 0.34,
      h: Math.max(0.4, (rowH - 0.56) * 0.5),
      fontFace: CN_FONT,
      fontSize: 10,
      color: hex(theme.textMuted),
      margin: 0,
      wrap: true,
      lineSpacingMultiple: 1.3,
    })

    // 中间转化箭头
    slide.addShape(pptx.ShapeType.line, {
      x: 0.46 + leftW + 0.08,
      y: ry + rowH / 2,
      w: 0.4,
      h: 0,
      line: { color: hex(theme.accent), pt: 1.8, endArrowType: 'triangle' },
    })

    // 右卡：精准纠偏话术
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rightX,
      y: ry,
      w: rightW,
      h: rowH,
      rectRadius: 0.08,
      fill: { color: hex(theme.surface) },
      line: { color: hex(theme.primary), pt: 1.1 },
    })
    slide.addShape(pptx.ShapeType.rect, {
      x: rightX,
      y: ry + 0.08,
      w: 0.06,
      h: rowH - 0.16,
      fill: { color: hex(theme.primary) },
      line: { type: 'none' },
    })
    slide.addShape(pptx.ShapeType.roundRect, {
      x: rightX + 0.18,
      y: ry + 0.12,
      w: 1.35,
      h: 0.26,
      rectRadius: 0.13,
      fill: { color: hex(theme.primarySoft) },
      line: { type: 'none' },
    })
    slide.addText('讲台纠偏话术', {
      x: rightX + 0.2,
      y: ry + 0.12,
      w: 1.31,
      h: 0.26,
      fontFace: CN_FONT,
      fontSize: 8.5,
      bold: true,
      color: hex(theme.primary),
      align: 'center',
      valign: 'middle',
      margin: 0,
    })
    slide.addText(item.correction, {
      x: rightX + 0.18,
      y: ry + 0.48,
      w: rightW - 0.34,
      h: rowH - 0.6,
      fontFace: CN_FONT,
      fontSize: 11.2,
      color: hex(theme.textSecondary),
      margin: 0,
      wrap: true,
      lineSpacingMultiple: 1.38,
    })
  })
}

/** 辅助：添加课堂破题导入与分层随堂检测页（答案写入演讲者备注，学生大屏只见题目！） */
function addHookAndQuizSlide(
  pptx: PptxGenJS,
  pkg: LessonPrepPackage,
  theme: AcademicTheme,
  quizOnly = false,
): void {
  const slide = pptx.addSlide()
  slide.background = { color: hex(theme.bg) }

  slide.addShape(pptx.ShapeType.rect, {
    x: 0.46,
    y: 0.34,
    w: 0.065,
    h: 0.62,
    fill: { color: hex(theme.accent) },
    line: { type: 'none' },
  })
  slide.addText(quizOnly ? `${pkg.meta.title} · 分层随堂检测学案` : `${pkg.meta.title} · 破题导入与分层检测`, {
    x: 0.63,
    y: 0.3,
    w: 10.2,
    h: 0.4,
    fontFace: CN_FONT,
    fontSize: 20,
    bold: true,
    color: hex(theme.text),
    margin: 0,
  })
  slide.addText(
    quizOnly
      ? '学生打印版：覆盖保底 / 达标 / 拔高三档梯度（参考答案与解析详见 PPT 演讲者备注）'
      : '大屏仅显示情境与题目，参考答案与讲评要点已自动写入本页“演讲者备注”',
    {
      x: 0.63,
      y: 0.72,
      w: 11.5,
      h: 0.28,
      fontFace: CN_FONT,
      fontSize: 10,
      color: hex(theme.textMuted),
      margin: 0,
    },
  )
  slide.addShape(pptx.ShapeType.line, {
    x: 0.46,
    y: 1.12,
    w: SLIDE_W - 0.92,
    h: 0,
    line: { color: hex(theme.border), pt: 0.8 },
  })

  const hook = !quizOnly ? pkg.openingHooks[0] : undefined
  let quizTop = 1.32

  if (hook) {
    const hookH = 2.15
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.46,
      y: quizTop,
      w: SLIDE_W - 0.92,
      h: hookH,
      rectRadius: 0.08,
      fill: { color: hex(theme.surfaceAlt) },
      line: { color: hex(theme.border), pt: 0.9 },
    })
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.46,
      y: quizTop + 0.08,
      w: 0.06,
      h: hookH - 0.16,
      fill: { color: hex(theme.accent) },
      line: { type: 'none' },
    })
    const typeLabel =
      hook.type === 'conflict' ? '认知冲突导入' : hook.type === 'history' ? '学科史悬念' : '现实案例导入'
    slide.addText(`${typeLabel} · ${hook.title}`, {
      x: 0.68,
      y: quizTop + 0.12,
      w: 6.2,
      h: 0.3,
      fontFace: CN_FONT,
      fontSize: 12,
      bold: true,
      color: hex(theme.text),
      margin: 0,
    })
    slide.addText(hook.script, {
      x: 0.68,
      y: quizTop + 0.46,
      w: 6.25,
      h: hookH - 0.58,
      fontFace: CN_FONT,
      fontSize: 9.8,
      color: hex(theme.textSecondary),
      margin: 0,
      wrap: true,
      lineSpacingMultiple: 1.32,
    })

    // 右半区：阶梯追问链
    const qx = 7.15
    const qw = SLIDE_W - 0.46 - qx - 0.18
    slide.addText('阶梯追问链（逐层推进）', {
      x: qx,
      y: quizTop + 0.12,
      w: qw,
      h: 0.28,
      fontFace: CN_FONT,
      fontSize: 10.5,
      bold: true,
      color: hex(theme.primary),
      margin: 0,
    })
    const chainText = hook.questionChain.map((q, i) => `Q${i + 1}. ${q}`).join('\n')
    slide.addText(chainText, {
      x: qx,
      y: quizTop + 0.44,
      w: qw,
      h: hookH - 0.54,
      fontFace: CN_FONT,
      fontSize: 9.6,
      color: hex(theme.textSecondary),
      margin: 0,
      wrap: true,
      lineSpacingMultiple: 1.35,
    })

    quizTop += hookH + 0.24
  }

  // 分层随堂题卡（1~3 列并排）
  const quizzes = pkg.quizItems.slice(0, 3)
  if (quizzes.length > 0) {
    const gapX = 0.22
    const cardW = (SLIDE_W - 0.92 - gapX * (quizzes.length - 1)) / quizzes.length
    const cardH = SLIDE_H - 0.48 - quizTop
    const tierMeta = {
      foundation: { label: '保底巩固', color: theme.primary, soft: theme.primarySoft },
      standard: { label: '标准达标', color: theme.accent, soft: theme.accentSoft },
      challenge: { label: '拔高思辨', color: theme.warning, soft: theme.warningSoft },
    } as const

    const notesLines: string[] = ['【随堂检测参考答案与讲评要点】']

    quizzes.forEach((q, idx) => {
      const tm = tierMeta[q.tier]
      const cx = 0.46 + idx * (cardW + gapX)

      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx,
        y: quizTop,
        w: cardW,
        h: cardH,
        rectRadius: 0.08,
        fill: { color: hex(theme.surface) },
        line: { color: hex(theme.border), pt: 0.95 },
      })
      slide.addShape(pptx.ShapeType.rect, {
        x: cx + 0.08,
        y: quizTop,
        w: cardW - 0.16,
        h: 0.055,
        fill: { color: hex(tm.color) },
        line: { type: 'none' },
      })
      slide.addShape(pptx.ShapeType.roundRect, {
        x: cx + 0.16,
        y: quizTop + 0.16,
        w: 1.05,
        h: 0.26,
        rectRadius: 0.13,
        fill: { color: hex(tm.soft) },
        line: { type: 'none' },
      })
      slide.addText(tm.label, {
        x: cx + 0.18,
        y: quizTop + 0.16,
        w: 1.01,
        h: 0.26,
        fontFace: CN_FONT,
        fontSize: 8.5,
        bold: true,
        color: hex(tm.color),
        align: 'center',
        valign: 'middle',
        margin: 0,
      })
      slide.addText(q.targetConcept, {
        x: cx + 1.28,
        y: quizTop + 0.16,
        w: cardW - 1.44,
        h: 0.26,
        fontFace: CN_FONT,
        fontSize: 9,
        bold: true,
        color: hex(theme.textMuted),
        align: 'right',
        valign: 'middle',
        margin: 0,
      })
      slide.addText(q.question, {
        x: cx + 0.16,
        y: quizTop + 0.52,
        w: cardW - 0.32,
        h: cardH - 0.66,
        fontFace: CN_FONT,
        fontSize: 10.5,
        color: hex(theme.text),
        margin: 0,
        wrap: true,
        lineSpacingMultiple: 1.38,
      })

      notesLines.push(
        `\n[题 ${idx + 1} · ${tm.label} · ${q.targetConcept}]\n答案：${q.answer}\n解析：${q.analysis}`,
      )
    })

    slide.addNotes(notesLines.join('\n'))
  }
}

/**
 * 构造符合 ECMA-376 PresentationML 标准的 <p:timing> 动画树：
 * 每按一次翻页笔/鼠标左键（clickEffect），按 ①→②→③ 顺序令对应遮挡层播放原生「退出·淡出（250ms）」并隐藏，
 * 同时完整支持按 ← / Backspace 退回上一层遮挡（PowerPoint Win/Mac 与 WPS 均原生兼容）。
 */
function buildClickDisappearTimingXml(spids: string[]): string {
  let cTnId = 2
  const nextCTn = () => {
    cTnId += 1
    return cTnId
  }

  const clickPars = spids
    .map((spid) => {
      const idOuter = nextCTn()
      const idMid = nextCTn()
      const idClick = nextCTn()
      const idFade = nextCTn()
      const idSet = nextCTn()
      return [
        `<p:par><p:cTn id="${idOuter}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst>`,
        `<p:par><p:cTn id="${idMid}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`,
        `<p:par><p:cTn id="${idClick}" presetID="10" presetClass="exit" presetSubtype="0" fill="hold" grpId="0" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`,
        `<p:animEffect transition="out" filter="fade"><p:cBhvr><p:cTn id="${idFade}" dur="250"/><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl></p:cBhvr></p:animEffect>`,
        `<p:set><p:cBhvr><p:cTn id="${idSet}" dur="1" fill="hold"><p:stCondLst><p:cond delay="249"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="hidden"/></p:to></p:set>`,
        `</p:childTnLst></p:cTn></p:par>`,
        `</p:childTnLst></p:cTn></p:par>`,
        `</p:childTnLst></p:cTn></p:par>`,
      ].join('')
    })
    .join('')

  const bldItems = spids.map((spid) => `<p:bldP spid="${spid}" grpId="0"/>`).join('')

  return [
    `<p:timing>`,
    `<p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>`,
    `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${clickPars}</p:childTnLst></p:cTn>`,
    `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>`,
    `<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>`,
    `</p:seq>`,
    `</p:childTnLst></p:cTn></p:par></p:tnLst>`,
    `<p:bldLst>${bldItems}</p:bldLst>`,
    `</p:timing>`,
  ].join('')
}

/** 从 slide*.xml 提取带动画标记的遮挡形状 spid（严格按 01, 02, 03... 顺序） */
function extractAnimatedMaskSpids(slideXml: string): string[] {
  const found: Array<{ order: number; spid: string }> = []
  const tagRe = /<p:cNvPr\b[^>]*>/g
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(slideXml)) !== null) {
    const tag = m[0]
    const nameMatch = tag.match(/\bname="ChalkGrid_AnimMask_(\d+)"/)
    if (!nameMatch) continue
    const idMatch = tag.match(/\bid="(\d+)"/)
    if (!idMatch) continue
    found.push({ order: Number(nameMatch[1]), spid: idMatch[1] })
  }
  found.sort((a, b) => a.order - b.order)
  return found.map((item) => item.spid)
}

/**
 * R2 实证驱动的 OOXML 后处理修复层：
 * 1. 修复 theme1.xml 的东亚字体（<a:ea typeface=""/> 与 Hans "等线" 硬编码）-> Microsoft YaHei
 * 2. 修复所有 slide*.xml 中的 lang="en-US" -> lang="zh-CN" 并补充 <a:ea typeface="Microsoft YaHei"/>
 * 3. 为 <a:tailEnd type="triangle"/> 显式补全 w="med" len="med" 保证 WPS / Mac / Win 箭头尺寸一致
 * 4. 为带 ChalkGrid_AnimMask_* 标记的遮挡层自动注入原生「单击逐层淡出消失」<p:timing> 动画树
 */
export async function patchPptxOoxml(rawData: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(rawData)

  // 1. 修复 theme1.xml
  const themeFile = zip.file('ppt/theme/theme1.xml')
  if (themeFile) {
    let themeXml = await themeFile.async('string')
    themeXml = themeXml.replace(/<a:ea typeface=""\s*\/>/g, `<a:ea typeface="${CN_FONT}"/>`)
    themeXml = themeXml.replace(
      /<a:font script="Hans" typeface="[^"]*"\s*\/>/g,
      `<a:font script="Hans" typeface="${CN_FONT}"/>`,
    )
    zip.file('ppt/theme/theme1.xml', themeXml)
  }

  // 2. 修复每一张 slide*.xml 并注入逐层消失动画
  const slidePaths = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
  for (const path of slidePaths) {
    const file = zip.file(path)
    if (!file) continue
    let xml = await file.async('string')

    // 统一将语言标记修正为 zh-CN（避免中文字体回退与拼写红波浪线）
    xml = xml.replace(/lang="en-US"/g, 'lang="zh-CN"')

    // 为无 <a:ea> 的 <a:rPr> 注入东亚字体声明
    xml = xml.replace(/<a:rPr([^>]*)\/>/g, (_match, attrs: string) => {
      return `<a:rPr${attrs}><a:ea typeface="${CN_FONT}"/></a:rPr>`
    })
    xml = xml.replace(/<a:rPr([^>]*)>([\s\S]*?)<\/a:rPr>/g, (match, attrs: string, inner: string) => {
      if (inner.includes('<a:ea')) return match
      return `<a:rPr${attrs}>${inner}<a:ea typeface="${CN_FONT}"/></a:rPr>`
    })

    // 为箭头补全标准尺寸属性 w="med" len="med"
    xml = xml.replace(
      /<a:tailEnd type="triangle"\s*\/>/g,
      '<a:tailEnd type="triangle" w="med" len="med"/>',
    )

    // 兜底防御：清除任何可能残留的 pptxgenjs innerShdw 畸形闭合
    xml = xml.replace(/<a:innerShdw[\s\S]*?<\/a:outerShdw>/g, '')

    // 注入原生 PowerPoint / WPS 单击逐层消失动画（<p:timing> 严格位于 </p:sld> 之前）
    const animSpids = extractAnimatedMaskSpids(xml)
    if (animSpids.length > 0 && !xml.includes('<p:timing')) {
      const timingXml = buildClickDisappearTimingXml(animSpids)
      xml = xml.replace('</p:sld>', `${timingXml}</p:sld>`)
    }

    zip.file(path, xml)
  }

  return await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}

/** 构造可供导出或自动化验收的修复后 PPTX 二进制字节 */
export async function generatePatchedPptxBytes(
  pkg: LessonPrepPackage,
  opts: PptxExportOptions,
): Promise<{ bytes: Uint8Array; filename: string; slideCount: number; scenes: VectorScene[] }> {
  const pptx = new PptxGenJS()
  pptx.defineLayout({ name: 'CHALKGRID_16_9', width: SLIDE_W, height: SLIDE_H })
  pptx.layout = 'CHALKGRID_16_9'
  pptx.author = 'ChalkGrid · 析课图谱'
  pptx.title = pkg.meta.title
  pptx.subject = `${pkg.meta.subject} · 教学矢量板书`

  const effectiveThemeId: ThemeId = opts.mode === 'mono_worksheet' ? 'mono_print' : opts.themeId
  const theme = ACADEMIC_THEMES[effectiveThemeId]
  const scenes: VectorScene[] = []

  // 若用户未手动标记任何整卡或精确局部挖空：
  // - 逐层动画单页模式默认自动开启「全图逐层遮挡」，确保每一条推理/要点都能点一下消失一个；
  // - 其余模式智能遮罩关键/警示或后半节点。
  const hasExplicitMask = pkg.diagram.nodes.some(
    (n) => n.masked || (n.maskedFields && n.maskedFields.length > 0),
  )
  const useAllLayers = Boolean(
    opts.maskAllLayers || (opts.mode === 'animated_board' && !hasExplicitMask),
  )
  const diagramForMask =
    useAllLayers || hasExplicitMask
      ? pkg.diagram
      : {
          ...pkg.diagram,
          nodes: pkg.diagram.nodes.map((n, i) => ({
            ...n,
            masked: n.emphasis === 'warning' || n.emphasis === 'key' || i >= Math.ceil(pkg.diagram.nodes.length / 2),
          })),
        }

  const buildBoardScene = (maskMode: boolean, keepContentUnderMasks = false) => {
    const sc = buildVectorScene(maskMode ? diagramForMask : pkg.diagram, pkg.meta, {
      layout: opts.layout,
      themeId: effectiveThemeId,
      maskMode,
      keepContentUnderMasks: maskMode && keepContentUnderMasks,
      maskAllLayers: maskMode && useAllLayers,
      maskRevealOrder: opts.maskRevealOrder ?? 'branch_first',
      fontScale: opts.fontScale ?? 1.0,
      treeDirection: opts.treeDirection ?? 'top_down',
    })
    scenes.push(sc)
    return sc
  }

  let slideCount = 0
  let suffix = '双页互动板书'

  if (opts.mode === 'animated_board') {
    suffix = '逐层动画揭晓板书'
    const slide = pptx.addSlide()
    const animScene = buildBoardScene(true, true)
    const maskCount = animScene.primitives.filter((p) => p.kind === 'mask').length
    renderSceneToSlide(pptx, slide, animScene, true)
    slide.addNotes(
      `【逐层动画揭晓板书 · 共 ${maskCount} 层】\n` +
        '放映时每点击一次鼠标左键或按一次翻页笔，编号遮挡层 ①→②→③… 会逐个淡出消失，直接露出下方原生可编辑答案；按 ← 键可退回上一层遮挡。\n' +
        '编辑状态下也可直接拖动/删除任意遮挡层或修改下方文字。',
    )
    slideCount = 1
  } else if (opts.mode === 'single_board') {
    suffix = '单页矢量板书'
    const slide = pptx.addSlide()
    const withMasks = Boolean(opts.includeMasksInSingle)
    renderSceneToSlide(pptx, slide, buildBoardScene(withMasks, withMasks), withMasks)
    slideCount = 1
  } else if (opts.mode === 'dual_board') {
    suffix = '双页互动板书'
    const s1 = pptx.addSlide()
    const sc1 = buildBoardScene(true, true)
    const maskCount = sc1.primitives.filter((p) => p.kind === 'mask').length
    renderSceneToSlide(pptx, s1, sc1, true)
    s1.addNotes(
      `【第 1 页 · 逐层点击消失板书（共 ${maskCount} 层）】放映时点击一下消失一个遮挡层露出答案；下方内容与遮挡层均为独立原生形状，可直接修改。`,
    )

    const s2 = pptx.addSlide()
    renderSceneToSlide(pptx, s2, buildBoardScene(false, false), false)
    s2.addNotes('【第 2 页 · 完整无遮挡备份版】所有卡片、连接线、公式与文字均为原生可编辑矢量对象。')
    slideCount = 2
  } else if (opts.mode === 'mono_worksheet') {
    suffix = '黑白导学案'
    const s1 = pptx.addSlide()
    // 导学案供打印：keepContentUnderMasks=false，不透出底层答案且无动画
    renderSceneToSlide(pptx, s1, buildBoardScene(true, false), false)
    slideCount = 1
    if (pkg.quizItems.length > 0) {
      addHookAndQuizSlide(pptx, pkg, theme, true)
      slideCount += 1
    }
  } else {
    suffix = '完整备课决策包'
    addCoverSlide(pptx, pkg, theme)
    slideCount += 1

    const sMask = pptx.addSlide()
    const scMask = buildBoardScene(true, true)
    renderSceneToSlide(pptx, sMask, scMask, true)
    sMask.addNotes('【逐层点击消失提问页】放映时每点一下按 ①→②→③ 顺序消失一层遮挡并揭示答案。')
    slideCount += 1

    const sFull = pptx.addSlide()
    renderSceneToSlide(pptx, sFull, buildBoardScene(false, false), false)
    slideCount += 1

    if (pkg.misconceptions.length > 0) {
      addMisconceptionsSlide(pptx, pkg, theme)
      slideCount += 1
    }
    if (pkg.openingHooks.length > 0 || pkg.quizItems.length > 0) {
      addHookAndQuizSlide(pptx, pkg, theme, false)
      slideCount += 1
    }
  }

  const rawBuffer = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
  const patchedBytes = await patchPptxOoxml(rawBuffer)
  const cleanTitle =
    (pkg.diagram.title?.trim() || pkg.meta.title?.trim() || '未命名教学板书')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/g, '')
      .slice(0, 36)
      .trim() || '未命名教学板书'
  return {
    bytes: patchedBytes,
    filename: `${cleanTitle}_${suffix}.pptx`,
    slideCount,
    scenes,
  }
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
