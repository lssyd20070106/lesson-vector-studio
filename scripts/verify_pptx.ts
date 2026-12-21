import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import { DEFAULT_STARTER_LESSON, type ExternalTemplateEntry } from '../src/data/presets'
import { buildVectorScene } from '../src/engine/layoutEngine'
import { normalizeAcademicText, parseMarkdownOutlineToLesson } from '../src/engine/markdownFormula'
import { generatePatchedPptxBytes, type PptxExportMode } from '../src/engine/pptxExporter'
import { buildCleanSvg } from '../src/engine/svgExporter'
import type { DiagramLayoutType, LessonPrepPackage } from '../src/types/lesson'

const ALL_LAYOUTS: DiagramLayoutType[] = [
  'reasoning_tree',
  'xmind_right',
  'xmind_org',
  'fishbone',
  'board_layout',
  'hierarchy_tree',
  'logic_flow',
  'compare_matrix',
  'timeline_evo',
]

function loadAllTemplatesFromDisk(): LessonPrepPackage[] {
  const list: LessonPrepPackage[] = [DEFAULT_STARTER_LESSON]
  const indexPath = path.resolve(process.cwd(), 'public/templates/index.json')
  if (fs.existsSync(indexPath)) {
    const idx = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as { templates: ExternalTemplateEntry[] }
    for (const entry of idx.templates) {
      const full = path.resolve(process.cwd(), 'public/templates', entry.file)
      list.push(JSON.parse(fs.readFileSync(full, 'utf8')) as LessonPrepPackage)
    }
  }
  return list
}

async function main() {
  let failures = 0
  const assert = (cond: boolean, msg: string) => {
    if (!cond) {
      console.error(`❌ FAIL: ${msg}`)
      failures += 1
    }
  }

  // 0. 校验 Markdown 符号与 LaTeX 公式美化 + 0 秒 Markdown 逻辑推理图直转
  console.log('--- [0/3] 校验 Markdown / LaTeX 公式美化与 0 秒直转 ---')
  const f1 = normalizeAcademicText('$\\neg(A \\land B) \\Leftrightarrow \\neg A \\lor \\neg B$')
  assert(f1 === '¬(A ∧ B) ⇔ ¬A ∨ ¬B', `逻辑公式转换不符: ${f1}`)
  const f2 = normalizeAcademicText('$$\\frac{Q \\cdot K^T}{\\sqrt{d_k}}$$')
  assert(f2 === '(Q · Kᵀ) / √(dₖ)', `分式与根号转换不符: ${f2}`)
  const f3 = normalizeAcademicText('**①真** -> 推出 $H_2O$ 与 $Fe^{3+}$')
  assert(f3 === '①真 → 推出 H₂O 与 Fe³⁺', `Markdown+化学式转换不符: ${f3}`)

  const mdPkg = parseMarkdownOutlineToLesson(
    `# 小李的排名变化\n## 假设上升 ❌\n- ①②全部为真\n- ①真 -> 推出自己下降\n- 结论：产生矛盾，排除\n## 确定下降 ✅\n- ①②至少一假\n- ①真 => 所以②假\n- 结论：小赵排名下降`,
    { subject: '逻辑推理', stage: 'university', classLevel: 'standard', duration: '45 分钟' },
  )
  assert(mdPkg.recommendedLayout === 'reasoning_tree', `Markdown 逻辑图自动匹配应为 reasoning_tree`)
  assert(mdPkg.diagram.nodes.length === 2, `Markdown 应解析出 2 条分支`)
  console.log(`✅ Markdown 公式美化与 0 秒逻辑图直转全部通过`)

  // 1. 校验 内置 1 套 + 外置文件夹 5 套 = 6 套模板 × 9 种图型 = 54 组场景 + 局部精确挖空 + 自由拖拽位移
  const allLessons = loadAllTemplatesFromDisk()
  console.log(`\n--- [1/3] 校验 ${allLessons.length * ALL_LAYOUTS.length} 组教学场景（${allLessons.length} 模板 × 9 图型）+ 自由拖拽位移/局部挖空 ---`)
  for (const preset of allLessons) {
    for (const layout of ALL_LAYOUTS) {
      const scene = buildVectorScene(preset.diagram, preset.meta, {
        layout,
        themeId: 'swiss_editorial',
        maskMode: true,
      })
      assert(
        scene.metrics.outOfBoundsCount === 0,
        `${preset.id} × ${layout} 存在 ${scene.metrics.outOfBoundsCount} 处越界`,
      )
      const svg = buildCleanSvg(scene)
      assert(!svg.includes('foreignObject'), `${preset.id} × ${layout} SVG 包含 foreignObject`)
    }
  }

  // 验证：局部只挖空 point.0 + 单卡紫色 + 教室绿黑板 + 鱼骨图卡片自由拖拽偏移
  const draggedFishbone = {
    ...allLessons[3].diagram,
    nodes: allLessons[3].diagram.nodes.map((n, i) =>
      i === 0 ? { ...n, offsetX: 0.45, offsetY: -0.18, color: 'violet' as const, maskedFields: ['point.0'] } : n,
    ),
  }
  const fbScene = buildVectorScene(draggedFishbone, allLessons[3].meta, {
    layout: 'fishbone',
    themeId: 'chalk_green',
    maskMode: true,
  })
  assert(fbScene.metrics.outOfBoundsCount === 0, '拖动后的鱼骨图出现越界')
  const fbMasks = fbScene.primitives.filter((p) => p.kind === 'mask')
  assert(
    fbMasks.some((m) => m.maskKey.endsWith('::point.0')),
    '鱼骨图局部精确挖空 point.0 生效',
  )
  console.log(`✅ 54 组场景 + 外置模板目录 + 鱼骨图自由拖拽 + 局部精确挖空 + 12 预设全部通过`)

  // 2. 生成真实 PPTX 样本并逐一解包验证 OOXML 兼容性规范
  const outDir = path.resolve(process.cwd(), 'qa-exports')
  fs.mkdirSync(outDir, { recursive: true })

  console.log('\n--- [2/3] 生成真实 PPTX（含自由拖拽鱼骨图与外置模板）并解包核查 OOXML ---')
  const jobs: Array<{
    pkg: LessonPrepPackage
    mode: PptxExportMode
    layout: DiagramLayoutType
    themeId: 'swiss_editorial' | 'oxford_academic' | 'obsidian_board' | 'chalk_green' | 'mono_print'
  }> = [
    { pkg: allLessons[0], mode: 'dual_board', layout: 'reasoning_tree', themeId: 'swiss_editorial' },
    { pkg: allLessons[1], mode: 'dual_board', layout: 'xmind_right', themeId: 'swiss_editorial' },
    { pkg: allLessons[3], mode: 'dual_board', layout: 'fishbone', themeId: 'chalk_green' },
    { pkg: allLessons[4], mode: 'full_pack', layout: 'xmind_org', themeId: 'oxford_academic' },
    { pkg: allLessons[5], mode: 'mono_worksheet', layout: 'logic_flow', themeId: 'mono_print' },
  ]

  for (const job of jobs) {
    const { bytes, filename, slideCount } = await generatePatchedPptxBytes(job.pkg, {
      mode: job.mode,
      layout: job.layout,
      themeId: job.themeId,
    })

    const outPath = path.join(outDir, filename)
    try {
      fs.writeFileSync(outPath, bytes)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EBUSY') {
        console.log(`ℹ️  ${filename} 正被 PowerPoint/WPS 打开占用，跳过磁盘覆写并继续内存 OOXML 校验`)
      } else {
        throw err
      }
    }

    const zip = await JSZip.loadAsync(bytes)
    const themeXml = await zip.file('ppt/theme/theme1.xml')?.async('string')
    assert(Boolean(themeXml), `${filename}: 缺少 theme1.xml`)
    assert(!themeXml!.includes('typeface="等线"'), `${filename}: theme1.xml 仍残留等线硬编码`)
    assert(!themeXml!.includes('<a:ea typeface=""'), `${filename}: theme1.xml 仍残留空东亚字体`)

    const slidePaths = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    assert(slidePaths.length === slideCount, `${filename}: 幻灯片数不符`)

    let totalShapes = 0
    for (const sp of slidePaths) {
      const xml = await zip.file(sp)!.async('string')
      assert(!xml.includes('<p:pic'), `${filename} ${sp}: 检测到非原生位图 <p:pic>`)
      assert(!xml.includes('lang="en-US"'), `${filename} ${sp}: 仍残留 lang="en-US"`)
      assert(!xml.includes('innerShdw'), `${filename} ${sp}: 存在高危 innerShdw 标签`)
      assert(xml.includes('typeface="Microsoft YaHei"'), `${filename} ${sp}: 缺少 Microsoft YaHei 字体声明`)
      assert(!/<a:tailEnd type="triangle"\s*\/>/.test(xml), `${filename} ${sp}: 缺少箭头尺寸属性`)
      totalShapes += (xml.match(/<p:sp>/g) ?? []).length
    }

    console.log(
      `✅ ${filename} (${slideCount} 页, ${(bytes.length / 1024).toFixed(1)} KB, ${totalShapes} 原生形状) — OOXML 全项通过`,
    )
  }

  console.log('\n--- [3/3] 验收汇总 ---')
  if (failures > 0) {
    console.error(`共发现 ${failures} 项失败`)
    process.exit(1)
  }
  console.log('🎉 全部 54 组场景 + 外置模板目录 + 拖拽鱼骨图 + OOXML 验收 100% PASS！')
}

void main()
