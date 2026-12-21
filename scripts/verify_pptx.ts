import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import { PRESET_LESSONS } from '../src/data/presets'
import { buildVectorScene } from '../src/engine/layoutEngine'
import { normalizeAcademicText, parseMarkdownOutlineToLesson } from '../src/engine/markdownFormula'
import { generatePatchedPptxBytes, type PptxExportMode } from '../src/engine/pptxExporter'
import { buildCleanSvg } from '../src/engine/svgExporter'
import type { DiagramLayoutType } from '../src/types/lesson'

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
  assert(mdPkg.recommendedLayout === 'reasoning_tree', `Markdown 逻辑图自动匹配应为 reasoning_tree，实际: ${mdPkg.recommendedLayout}`)
  assert(mdPkg.diagram.nodes.length === 2, `Markdown 应解析出 2 条分支`)
  console.log(`✅ Markdown 公式美化（${f1} | ${f2} | ${f3}）与 0 秒逻辑图直转全部通过`)

  // 1. 校验 6 套示范课 × 9 种图型 = 54 组场景的 16:9 边界与纯净 SVG
  console.log('\n--- [1/3] 校验 54 组教学场景（6 示范课 × 9 图型）几何边界与纯净 SVG ---')
  for (const preset of PRESET_LESSONS) {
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
      assert(svg.includes('<svg ') && svg.includes('</svg>'), `${preset.id} × ${layout} SVG 结构完整`)
    }
  }
  console.log(`✅ 54 组场景（6 示范课 × 9 图型含 XMind 向右/组织树/因果鱼骨图）校验完成`)

  // 2. 生成真实 PPTX 样本并逐一解包验证 OOXML 兼容性规范
  const outDir = path.resolve(process.cwd(), 'qa-exports')
  fs.mkdirSync(outDir, { recursive: true })

  console.log('\n--- [2/3] 生成真实 PPTX（含全部新增图型）并解包核查 OOXML ---')
  const jobs: Array<{
    presetIdx: number
    mode: PptxExportMode
    layout: DiagramLayoutType
    themeId: 'swiss_editorial' | 'oxford_academic' | 'obsidian_board' | 'mono_print'
  }> = [
    { presetIdx: 0, mode: 'dual_board', layout: 'reasoning_tree', themeId: 'swiss_editorial' },
    { presetIdx: 1, mode: 'dual_board', layout: 'xmind_right', themeId: 'swiss_editorial' },
    { presetIdx: 2, mode: 'full_pack', layout: 'xmind_org', themeId: 'oxford_academic' },
    { presetIdx: 3, mode: 'single_board', layout: 'compare_matrix', themeId: 'obsidian_board' },
    { presetIdx: 4, mode: 'dual_board', layout: 'fishbone', themeId: 'swiss_editorial' },
    { presetIdx: 5, mode: 'mono_worksheet', layout: 'logic_flow', themeId: 'mono_print' },
  ]

  for (const job of jobs) {
    const preset = PRESET_LESSONS[job.presetIdx]
    const { bytes, filename, slideCount } = await generatePatchedPptxBytes(preset, {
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
    assert(slidePaths.length === slideCount, `${filename}: 幻灯片数不符 (${slidePaths.length} vs ${slideCount})`)

    let totalShapes = 0
    for (const sp of slidePaths) {
      const xml = await zip.file(sp)!.async('string')
      assert(!xml.includes('<p:pic'), `${filename} ${sp}: 检测到非原生位图 <p:pic>`)
      assert(!xml.includes('lang="en-US"'), `${filename} ${sp}: 仍残留 lang="en-US"`)
      assert(!xml.includes('innerShdw'), `${filename} ${sp}: 存在高危 innerShdw 标签`)
      assert(xml.includes('typeface="Microsoft YaHei"'), `${filename} ${sp}: 缺少 Microsoft YaHei 字体声明`)
      assert(
        !/<a:tailEnd type="triangle"\s*\/>/.test(xml),
        `${filename} ${sp}: 存在缺少 w/len 属性的箭头标签`,
      )

      const bodyPrMatches = xml.match(/<a:bodyPr[^>]*>/g) ?? []
      for (const bpr of bodyPrMatches) {
        if (bpr.includes('lIns=')) {
          assert(
            bpr.includes('lIns="0"') &&
              bpr.includes('tIns="0"') &&
              bpr.includes('rIns="0"') &&
              bpr.includes('bIns="0"'),
            `${filename} ${sp}: 检测到非零文本框内边距 ${bpr}`,
          )
        }
      }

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
  console.log('🎉 全部 Markdown/公式校验 + 36 组场景 + 6 份真实 PPTX 解包 OOXML 验收 100% PASS！')
}

void main()
