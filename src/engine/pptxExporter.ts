import JSZip from 'jszip'
import PptxGenJS from 'pptxgenjs'
import { buildVectorScene } from './layoutEngine'
import { ACADEMIC_THEMES, type AcademicTheme } from './themes'
import {
  SLIDE_H,
  SLIDE_W,
  type DiagramLayoutType,
  type LessonPrepPackage,
  type ThemeId,
  type VectorScene,
} from '../types/lesson'

const CN_FONT = 'Microsoft YaHei'
const MONO_FONT = 'Consolas'

export type PptxExportMode = 'dual_board' | 'single_board' | 'full_pack' | 'mono_worksheet'

export interface PptxExportOptions {
  mode: PptxExportMode
  layout: DiagramLayoutType
  themeId: ThemeId
  fontScale?: number
  treeDirection?: 'top_down' | 'left_right'
  /** 单页模式是否包含当前挖空遮罩 */
  includeMasksInSingle?: boolean
}

function hex(color: string): string {
  return color.replace(/^#/, '').toUpperCase()
}

/** 将一个确定性 VectorScene 渲染到指定幻灯片（100% 原生 DrawingML，0 位图） */
function renderSceneToSlide(pptx: PptxGenJS, slide: PptxGenJS.Slide, scene: VectorScene): void {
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
      // 独立顶层挖空遮罩：可直接在 PPT 中选中拖动或删除，绝不与卡片锁死
      slide.addShape(pptx.ShapeType.roundRect, {
        x: prim.x,
        y: prim.y,
        w: prim.w,
        h: prim.h,
        rectRadius: Math.min(prim.radius ?? 0.06, Math.min(prim.w, prim.h) / 2),
        fill: { color: hex(theme.maskBg) },
        line: { color: hex(theme.maskBorder), pt: 1.25, dashType: 'dash' },
      })
      slide.addText(prim.label, {
        x: prim.x + 0.04,
        y: prim.y + 0.04,
        w: Math.max(0.2, prim.w - 0.08),
        h: Math.max(0.2, prim.h - 0.08),
        fontFace: CN_FONT,
        fontSize: 9.5,
        bold: true,
        color: hex(theme.maskText),
        align: 'center',
        valign: 'middle',
        margin: 0,
        wrap: true,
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
 * R2 实证驱动的 OOXML 后处理修复层：
 * 1. 修复 theme1.xml 的东亚字体（<a:ea typeface=""/> 与 Hans "等线" 硬编码）-> Microsoft YaHei
 * 2. 修复所有 slide*.xml 中的 lang="en-US" -> lang="zh-CN" 并补充 <a:ea typeface="Microsoft YaHei"/>
 * 3. 为 <a:tailEnd type="triangle"/> 显式补全 w="med" len="med" 保证 WPS / Mac / Win 箭头尺寸一致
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

  // 2. 修复每一张 slide*.xml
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

  // 若用户未手动标记任何整卡或精确局部挖空，双页/学案模式下智能自动遮罩关键/警示或后半节点
  const hasExplicitMask = pkg.diagram.nodes.some(
    (n) => n.masked || (n.maskedFields && n.maskedFields.length > 0),
  )
  const diagramForMask = hasExplicitMask
    ? pkg.diagram
    : {
        ...pkg.diagram,
        nodes: pkg.diagram.nodes.map((n, i) => ({
          ...n,
          masked: n.emphasis === 'warning' || n.emphasis === 'key' || i >= Math.ceil(pkg.diagram.nodes.length / 2),
        })),
      }

  const buildBoardScene = (maskMode: boolean) => {
    const sc = buildVectorScene(maskMode ? diagramForMask : pkg.diagram, pkg.meta, {
      layout: opts.layout,
      themeId: effectiveThemeId,
      maskMode,
      fontScale: opts.fontScale ?? 1.0,
      treeDirection: opts.treeDirection ?? 'top_down',
    })
    scenes.push(sc)
    return sc
  }

  let slideCount = 0
  let suffix = '双页互动板书'

  if (opts.mode === 'single_board') {
    suffix = '单页矢量板书'
    const slide = pptx.addSlide()
    renderSceneToSlide(pptx, slide, buildBoardScene(Boolean(opts.includeMasksInSingle)))
    slideCount = 1
  } else if (opts.mode === 'dual_board') {
    suffix = '双页互动板书'
    const s1 = pptx.addSlide()
    renderSceneToSlide(pptx, s1, buildBoardScene(true))
    s1.addNotes('【第 1 页 · 课堂挖空提问版】虚线挖空框为独立顶层原生形状，也可直接删除或翻至下一页揭晓完整板书。')

    const s2 = pptx.addSlide()
    renderSceneToSlide(pptx, s2, buildBoardScene(false))
    s2.addNotes('【第 2 页 · 完整揭晓版】所有卡片、连接线、公式与文字均为原生可编辑矢量对象。')
    slideCount = 2
  } else if (opts.mode === 'mono_worksheet') {
    suffix = '黑白导学案'
    const s1 = pptx.addSlide()
    renderSceneToSlide(pptx, s1, buildBoardScene(true))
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
    renderSceneToSlide(pptx, sMask, buildBoardScene(true))
    slideCount += 1

    const sFull = pptx.addSlide()
    renderSceneToSlide(pptx, sFull, buildBoardScene(false))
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
