import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import { PRESET_LESSONS } from '../src/data/presets'
import { buildVectorScene } from '../src/engine/layoutEngine'
import { generatePatchedPptxBytes, type PptxExportMode } from '../src/engine/pptxExporter'
import { buildCleanSvg } from '../src/engine/svgExporter'
import type { DiagramLayoutType } from '../src/types/lesson'

const ALL_LAYOUTS: DiagramLayoutType[] = [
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

  // 1. 校验 5 套示范课 × 5 种图型 = 25 组场景的 16:9 边界与纯净 SVG
  console.log('--- [1/3] 校验 25 组教学场景 16:9 几何边界与纯净 SVG ---')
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
  console.log(`✅ 25 组场景（5 示范课 × 5 图型）几何边界与纯净 SVG 校验完成`)

  // 2. 生成真实 PPTX 样本并逐一解包验证 OOXML 兼容性规范
  const outDir = path.resolve(process.cwd(), 'qa-exports')
  fs.mkdirSync(outDir, { recursive: true })

  console.log('\n--- [2/3] 生成真实 PPTX 并解包核查 OOXML 跨平台兼容性 ---')
  const jobs: Array<{
    presetIdx: number
    mode: PptxExportMode
    layout: DiagramLayoutType
    themeId: 'swiss_editorial' | 'oxford_academic' | 'obsidian_board' | 'mono_print'
  }> = [
    { presetIdx: 0, mode: 'dual_board', layout: 'board_layout', themeId: 'swiss_editorial' },
    { presetIdx: 1, mode: 'full_pack', layout: 'hierarchy_tree', themeId: 'oxford_academic' },
    { presetIdx: 2, mode: 'single_board', layout: 'compare_matrix', themeId: 'obsidian_board' },
    { presetIdx: 3, mode: 'dual_board', layout: 'timeline_evo', themeId: 'swiss_editorial' },
    { presetIdx: 4, mode: 'mono_worksheet', layout: 'logic_flow', themeId: 'mono_print' },
  ]

  for (const job of jobs) {
    const preset = PRESET_LESSONS[job.presetIdx]
    const { bytes, filename, slideCount } = await generatePatchedPptxBytes(preset, {
      mode: job.mode,
      layout: job.layout,
      themeId: job.themeId,
    })

    const outPath = path.join(outDir, filename)
    fs.writeFileSync(outPath, bytes)

    const zip = await JSZip.loadAsync(bytes)
    const themeXml = await zip.file('ppt/theme/theme1.xml')?.async('string')
    assert(Boolean(themeXml), `${filename}: 缺少 theme1.xml`)
    assert(!themeXml!.includes('typeface="等线"'), `${filename}: theme1.xml 仍残留等线硬编码`)
    assert(!themeXml!.includes('<a:ea typeface=""'), `${filename}: theme1.xml 仍残留空东亚字体`)

    const slidePaths = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    assert(slidePaths.length === slideCount, `${filename}: 幻灯片数不符 (${slidePaths.length} vs ${slideCount})`)

    let totalShapes = 0
    let totalLinesWithArrow = 0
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
      totalLinesWithArrow += (xml.match(/<a:tailEnd type="triangle" w="med" len="med"\/>/g) ?? []).length
    }

    console.log(
      `✅ ${filename} (${slideCount} 页, ${(bytes.length / 1024).toFixed(1)} KB, ${totalShapes} 原生形状, ${totalLinesWithArrow} 标准箭头) — OOXML 全项通过`,
    )
  }

  console.log('\n--- [3/3] 验收汇总 ---')
  if (failures > 0) {
    console.error(`共发现 ${failures} 项失败`)
    process.exit(1)
  }
  console.log('🎉 全部 25 组排版校验 + 5 份全模式真实 PPTX 解包 OOXML 验收 100% PASS！')
}

void main()
