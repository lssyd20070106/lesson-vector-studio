import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'
import { DEFAULT_STARTER_LESSON, type ExternalTemplateEntry } from '../src/data/presets'
import { buildVectorScene } from '../src/engine/layoutEngine'
import { normalizeAcademicText, parseMarkdownOutlineToLesson } from '../src/engine/markdownFormula'
import { generatePatchedPptxBytes, type PptxExportMode } from '../src/engine/pptxExporter'
import { buildCleanSvg } from '../src/engine/svgExporter'
import {
  SLIDE_H,
  SLIDE_W,
  type DiagramLayoutType,
  type LessonPrepPackage,
  type LinePrimitive,
  type ThemeId,
  type VectorScene,
} from '../src/types/lesson'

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

function getLineSignature(scene: VectorScene): string {
  return scene.primitives
    .filter((p): p is LinePrimitive => p.kind === 'line')
    .map((l) => `${l.x1.toFixed(3)},${l.y1.toFixed(3)}->${l.x2.toFixed(3)},${l.y2.toFixed(3)}`)
    .join('|')
}

function withNodeOffsets(
  pkg: LessonPrepPackage,
  nodeIndex: number,
  patch: { offsetX?: number; offsetY?: number; anchorOffsetX?: number; anchorOffsetY?: number },
): LessonPrepPackage {
  return {
    ...pkg,
    diagram: {
      ...pkg.diagram,
      nodes: pkg.diagram.nodes.map((n, idx) => (idx === nodeIndex ? { ...n, ...patch } : n)),
    },
  }
}

async function verifyPptxBytes(
  bytes: Uint8Array,
  filename: string,
  expectedSlideCount: number,
  assert: (cond: boolean, msg: string) => void,
): Promise<number> {
  const zip = await JSZip.loadAsync(bytes)
  const themeXml = await zip.file('ppt/theme/theme1.xml')?.async('string')
  assert(Boolean(themeXml), `${filename}: 缺少 theme1.xml`)
  assert(!themeXml!.includes('typeface="等线"'), `${filename}: theme1.xml 仍残留等线硬编码`)
  assert(!themeXml!.includes('<a:ea typeface=""'), `${filename}: theme1.xml 仍残留空东亚字体`)

  const slidePaths = Object.keys(zip.files).filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
  assert(slidePaths.length === expectedSlideCount, `${filename}: 幻灯片数不符 (${slidePaths.length} !== ${expectedSlideCount})`)

  let totalShapes = 0
  for (const sp of slidePaths) {
    const xml = await zip.file(sp)!.async('string')
    assert(!xml.includes('<p:pic'), `${filename} ${sp}: 检测到非原生位图 <p:pic>`)
    assert(!xml.includes('lang="en-US"'), `${filename} ${sp}: 仍残留 lang="en-US"`)
    assert(!xml.includes('innerShdw'), `${filename} ${sp}: 存在高危 innerShdw 标签`)
    assert(xml.includes('typeface="Microsoft YaHei"'), `${filename} ${sp}: 缺少 Microsoft YaHei 字体声明`)
    assert(!/<a:tailEnd type="triangle"\s*\/>/.test(xml), `${filename} ${sp}: 缺少箭头尺寸属性`)
    assert(!xml.includes('NaN'), `${filename} ${sp}: 检测到异常 NaN 坐标`)
    assert(!xml.includes('hdl_'), `${filename} ${sp}: 连接触点 UI 泄漏到 PPTX`)
    // 检验：若存在 <p:timing>，确保 cTn id 全部唯一且目标 spid 与 ChalkGrid_AnimMask_* 一一对应
    if (xml.includes('<p:timing>')) {
      const timingMatch = xml.match(/<p:timing>[\s\S]*<\/p:timing>/)
      assert(Boolean(timingMatch), `${filename} ${sp}: <p:timing> 闭合结构异常`)
      const timingXml = timingMatch![0]
      assert(xml.includes('</p:timing></p:sld>'), `${filename} ${sp}: <p:timing> 未位于 </p:sld> 之前`)
      const ctnIds = Array.from(timingXml.matchAll(/<p:cTn\b[^>]*\bid="(\d+)"/g)).map((m) => m[1])
      assert(
        new Set(ctnIds).size === ctnIds.length && ctnIds.length > 0,
        `${filename} ${sp}: <p:timing> 中存在重复的 cTn id`,
      )
      const maskSpids: Array<{ order: number; spid: string }> = []
      for (const m of xml.matchAll(/<p:cNvPr\b[^>]*>/g)) {
        const nm = m[0].match(/\bname="ChalkGrid_AnimMask_(\d+)"/)
        const idm = m[0].match(/\bid="(\d+)"/)
        if (nm && idm) maskSpids.push({ order: Number(nm[1]), spid: idm[1] })
      }
      maskSpids.sort((a, b) => a.order - b.order)
      const clickTargets = Array.from(timingXml.matchAll(/<p:animEffect[^>]*>[\s\S]*?<p:spTgt spid="(\d+)"\/>/g)).map(
        (m) => m[1],
      )
      assert(
        clickTargets.length === maskSpids.length &&
          clickTargets.every((spid, idx) => spid === maskSpids[idx].spid),
        `${filename} ${sp}: 单击消失动画目标 spid 顺序与遮挡编号不匹配`,
      )
      assert(
        timingXml.includes('presetClass="exit"') &&
          timingXml.includes('nodeType="clickEffect"') &&
          timingXml.includes('style.visibility') &&
          timingXml.includes('val="hidden"'),
        `${filename} ${sp}: 缺少标准 OOXML 单击退出淡出隐藏指令`,
      )
    }
    totalShapes += (xml.match(/<p:sp>/g) ?? []).length + (xml.match(/<p:cxnSp>/g) ?? []).length
  }
  assert(totalShapes > 0, `${filename}: 未检测到任何原生形状`)
  return totalShapes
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
  console.log('--- [0/4] 校验 Markdown / LaTeX 公式美化与 0 秒直转 ---')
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
  console.log('✅ Markdown 公式美化与 0 秒逻辑图直转全部通过')

  // 1. 校验 内置 1 套 + 外置文件夹 5 套 = 6 套模板 × 9 种图型 = 54 组场景 + 局部精确挖空
  const allLessons = loadAllTemplatesFromDisk()
  console.log(
    `\n--- [1/4] 校验 ${allLessons.length * ALL_LAYOUTS.length} 组教学场景（${allLessons.length} 模板 × 9 图型）+ 局部精确挖空 ---`,
  )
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
      assert(!svg.includes('hdl_'), `${preset.id} × ${layout} SVG 泄漏了拖拽触点`)
    }
  }

  // 验证：局部只挖空 point.0 + 单卡紫色 + 教室绿黑板 + 鱼骨图卡片与触点自由拖拽偏移
  const draggedFishbone = {
    ...allLessons[3].diagram,
    nodes: allLessons[3].diagram.nodes.map((n, i) =>
      i === 0
        ? { ...n, offsetX: 0.45, offsetY: -0.18, anchorOffsetX: -0.35, color: 'violet' as const, maskedFields: ['point.0'] }
        : n,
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
    '鱼骨图局部精确挖空 point.0 未生效',
  )
  console.log(`✅ ${allLessons.length * ALL_LAYOUTS.length} 组场景 + 外置模板目录 + 局部精确挖空全部通过`)

  // 2. 校验所有 8 种含连线图型的 handles 输出 + 同时拖动卡片(offsetX/Y)与触点(anchorOffsetX/Y)连线真实联动与 0 越界
  console.log('\n--- [2/4] 校验全部 8 种含连线图型的 handles、卡片+触点联动拖动与 0 越界 ---')

  interface DragVerificationCase {
    label: string
    layout: DiagramLayoutType
    treeDirection?: 'top_down' | 'left_right'
    pkg: LessonPrepPackage
    themeId: ThemeId
    targetNodeIndex: number
    cardDrag: { offsetX: number; offsetY: number }
    anchorDrag: { anchorOffsetX: number; anchorOffsetY?: number }
  }

  const connectorCases: DragVerificationCase[] = [
    {
      label: 'fishbone (因果鱼骨图)',
      layout: 'fishbone',
      pkg: allLessons[3],
      themeId: 'chalk_green',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.36, offsetY: -0.16 },
      anchorDrag: { anchorOffsetX: -0.32 },
    },
    {
      label: 'reasoning_tree (归谬逻辑树)',
      layout: 'reasoning_tree',
      pkg: allLessons[0],
      themeId: 'swiss_editorial',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.32, offsetY: 0.18 },
      anchorDrag: { anchorOffsetX: 0.24, anchorOffsetY: 0.06 },
    },
    {
      label: 'xmind_right (XMind 向右逻辑图)',
      layout: 'xmind_right',
      pkg: allLessons[4],
      themeId: 'swiss_editorial',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.34, offsetY: 0.16 },
      anchorDrag: { anchorOffsetX: 0.14, anchorOffsetY: 0.18 },
    },
    {
      label: 'xmind_org (组织架构树)',
      layout: 'xmind_org',
      pkg: allLessons[4],
      themeId: 'oxford_academic',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.32, offsetY: 0.18 },
      anchorDrag: { anchorOffsetX: 0.22, anchorOffsetY: 0.06 },
    },
    {
      label: 'hierarchy_tree [top_down] (知识层级树·上下)',
      layout: 'hierarchy_tree',
      treeDirection: 'top_down',
      pkg: allLessons[1],
      themeId: 'oxford_academic',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.28, offsetY: 0.18 },
      anchorDrag: { anchorOffsetX: 0.22, anchorOffsetY: 0.06 },
    },
    {
      label: 'hierarchy_tree [left_right] (知识层级树·左右)',
      layout: 'hierarchy_tree',
      treeDirection: 'left_right',
      pkg: allLessons[1],
      themeId: 'oxford_academic',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.32, offsetY: 0.16 },
      anchorDrag: { anchorOffsetX: 0.12, anchorOffsetY: 0.18 },
    },
    {
      label: 'logic_flow (步骤推导链)',
      layout: 'logic_flow',
      pkg: allLessons[5],
      themeId: 'mono_print',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.22, offsetY: -0.16 },
      anchorDrag: { anchorOffsetX: 0.12, anchorOffsetY: 0.18 },
    },
    {
      label: 'timeline_evo (演进时间轴)',
      layout: 'timeline_evo',
      pkg: allLessons[3],
      themeId: 'warm_parchment',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.3, offsetY: 0.16 },
      anchorDrag: { anchorOffsetX: 0.26 },
    },
    {
      label: 'board_layout (课堂主板书·单列递进)',
      layout: 'board_layout',
      pkg: allLessons[0], // 2 节点走单列递进箭头，产出有效连接触点
      themeId: 'swiss_editorial',
      targetNodeIndex: 0,
      cardDrag: { offsetX: 0.06, offsetY: -0.03 },
      anchorDrag: { anchorOffsetX: 0.35, anchorOffsetY: 0.05 },
    },
  ]

  const draggedPptxPackages = new Map<string, { pkg: LessonPrepPackage; item: DragVerificationCase }>()

  for (const item of connectorCases) {
    const targetNodeId = item.pkg.diagram.nodes[item.targetNodeIndex].id
    const baseOpts = {
      layout: item.layout,
      themeId: item.themeId,
      maskMode: false,
      treeDirection: item.treeDirection,
    }

    const baseScene = buildVectorScene(item.pkg.diagram, item.pkg.meta, baseOpts)
    assert(baseScene.metrics.outOfBoundsCount === 0, `${item.label}: 基准场景出现越界`)
    assert(baseScene.handles.length > 0, `${item.label}: 未输出任何 handles`)

    for (const h of baseScene.handles) {
      assert(
        Boolean(h.id && h.nodeId) &&
          (h.axis === 'x' || h.axis === 'y' || h.axis === 'xy') &&
          Number.isFinite(h.x) &&
          Number.isFinite(h.y) &&
          h.x >= 0 &&
          h.x <= SLIDE_W &&
          h.y >= 0 &&
          h.y <= SLIDE_H,
        `${item.label}: handle ${h.id} 坐标或属性非法 (${h.x}, ${h.y}, axis=${h.axis})`,
      )
    }

    const baseTargetHandle = baseScene.handles.find((h) => h.nodeId === targetNodeId)
    assert(Boolean(baseTargetHandle), `${item.label}: 目标节点 ${targetNodeId} 缺少对应 handle`)

    // (A) 仅拖动卡片 offsetX/Y，验证卡片与连线坐标真实联动
    const cardDraggedPkg = withNodeOffsets(item.pkg, item.targetNodeIndex, item.cardDrag)
    const cardDraggedScene = buildVectorScene(cardDraggedPkg.diagram, cardDraggedPkg.meta, baseOpts)
    assert(cardDraggedScene.metrics.outOfBoundsCount === 0, `${item.label}: 拖动卡片后出现越界`)

    const baseBox = baseScene.hitboxes.find((b) => b.nodeId === targetNodeId)
    const movedBox = cardDraggedScene.hitboxes.find((b) => b.nodeId === targetNodeId)
    assert(
      Boolean(baseBox && movedBox) && Math.hypot(movedBox!.x - baseBox!.x, movedBox!.y - baseBox!.y) > 0.01,
      `${item.label}: 拖动卡片 offsetX/Y 后节点 hitbox 未移动`,
    )
    const baseLineSig = getLineSignature(baseScene)
    const cardLineSig = getLineSignature(cardDraggedScene)
    assert(cardLineSig !== baseLineSig, `${item.label}: 拖动卡片后连线坐标未联动变化`)

    // (B) 同时拖动卡片(offsetX/Y) + 连接触点(anchorOffsetX/Y)，验证触点移动、连线再次真实联动、0 零长度线段、0 越界
    const bothDraggedPkg = withNodeOffsets(item.pkg, item.targetNodeIndex, {
      ...item.cardDrag,
      ...item.anchorDrag,
    })
    const bothDraggedScene = buildVectorScene(bothDraggedPkg.diagram, bothDraggedPkg.meta, baseOpts)
    assert(bothDraggedScene.metrics.outOfBoundsCount === 0, `${item.label}: 同时拖动卡片与触点后出现越界`)

    const cardTargetHandle = cardDraggedScene.handles.find((h) => h.nodeId === targetNodeId)
    const bothTargetHandle = bothDraggedScene.handles.find((h) => h.nodeId === targetNodeId)
    assert(
      Boolean(cardTargetHandle && bothTargetHandle) &&
        Math.hypot(bothTargetHandle!.x - cardTargetHandle!.x, bothTargetHandle!.y - cardTargetHandle!.y) > 0.01,
      `${item.label}: 拖动 anchorOffset 后 handle 坐标未变化`,
    )

    const bothLineSig = getLineSignature(bothDraggedScene)
    assert(bothLineSig !== cardLineSig, `${item.label}: 拖动连接触点 anchorOffset 后连线坐标未联动变化`)

    // 校验所有线段均无零长度畸形线段
    const lines = bothDraggedScene.primitives.filter((p): p is LinePrimitive => p.kind === 'line')
    assert(lines.length > 0, `${item.label}: 拖动后连线原语为空`)
    for (const l of lines) {
      const len = Math.hypot(l.x2 - l.x1, l.y2 - l.y1)
      assert(Number.isFinite(len) && len >= 0.009, `${item.label}: 存在零长度或非法线段 ${l.id} (len=${len})`)
    }

    // 校验拖动后的干净 SVG 不泄漏触点且不含 foreignObject
    const draggedSvg = buildCleanSvg(bothDraggedScene)
    assert(!draggedSvg.includes('foreignObject'), `${item.label}: 拖动后 SVG 包含 foreignObject`)
    assert(!draggedSvg.includes('hdl_'), `${item.label}: 拖动后 SVG 泄漏了触点 ID`)

    draggedPptxPackages.set(item.label, { pkg: bothDraggedPkg, item })
    console.log(
      `✅ ${item.label}: handles=${bothDraggedScene.handles.length}, lines=${lines.length}, 卡片+触点联动 & 0 越界 PASS`,
    )
  }

  // 3. 生成真实 PPTX 样本（含全部 8 种已拖动卡片+触点的图型）并逐一解包验证 OOXML 兼容性规范
  const outDir = path.resolve(process.cwd(), 'qa-exports')
  fs.mkdirSync(outDir, { recursive: true })

  console.log('\n--- [3/4] 生成真实 PPTX（含全部 8 种拖动卡片+触点图型）并解包核查 OOXML ---')
  const diskJobs: Array<{
    pkg: LessonPrepPackage
    mode: PptxExportMode
    layout: DiagramLayoutType
    themeId: ThemeId
    treeDirection?: 'top_down' | 'left_right'
  }> = [
    {
      pkg: draggedPptxPackages.get('reasoning_tree (归谬逻辑树)')!.pkg,
      mode: 'dual_board',
      layout: 'reasoning_tree',
      themeId: 'swiss_editorial',
    },
    {
      pkg: draggedPptxPackages.get('xmind_right (XMind 向右逻辑图)')!.pkg,
      mode: 'dual_board',
      layout: 'xmind_right',
      themeId: 'swiss_editorial',
    },
    {
      pkg: draggedPptxPackages.get('fishbone (因果鱼骨图)')!.pkg,
      mode: 'dual_board',
      layout: 'fishbone',
      themeId: 'chalk_green',
    },
    {
      pkg: draggedPptxPackages.get('xmind_org (组织架构树)')!.pkg,
      mode: 'full_pack',
      layout: 'xmind_org',
      themeId: 'oxford_academic',
    },
    {
      pkg: draggedPptxPackages.get('logic_flow (步骤推导链)')!.pkg,
      mode: 'mono_worksheet',
      layout: 'logic_flow',
      themeId: 'mono_print',
    },
  ]

  for (const job of diskJobs) {
    const { bytes, filename, slideCount } = await generatePatchedPptxBytes(job.pkg, {
      mode: job.mode,
      layout: job.layout,
      themeId: job.themeId,
      treeDirection: job.treeDirection,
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

    const totalShapes = await verifyPptxBytes(bytes, filename, slideCount, assert)
    console.log(
      `✅ ${filename} (${slideCount} 页, ${(bytes.length / 1024).toFixed(1)} KB, ${totalShapes} 原生形状) — OOXML 全项通过`,
    )
  }

  // 对其余 4 组已拖动卡片+触点的图型在内存中导出并逐项校验 OOXML（确保全 8 种含连线图型 100% 覆盖）
  const extraMemoryLabels = [
    'hierarchy_tree [top_down] (知识层级树·上下)',
    'hierarchy_tree [left_right] (知识层级树·左右)',
    'timeline_evo (演进时间轴)',
    'board_layout (课堂主板书·单列递进)',
  ]
  for (const label of extraMemoryLabels) {
    const entry = draggedPptxPackages.get(label)!
    const { bytes, filename, slideCount } = await generatePatchedPptxBytes(entry.pkg, {
      mode: 'dual_board',
      layout: entry.item.layout,
      themeId: entry.item.themeId,
      treeDirection: entry.item.treeDirection,
    })
    const totalShapes = await verifyPptxBytes(bytes, `${label}::${filename}`, slideCount, assert)
    console.log(
      `✅ [内存校验] ${label} (${slideCount} 页, ${(bytes.length / 1024).toFixed(1)} KB, ${totalShapes} 原生形状) — 0 位图 & OOXML 全项通过`,
    )
  }

  // 3.5 校验「逐层遮挡消失」引擎（全部 9 图型 keepContentUnderMasks + maskAllLayers + 分支/层级两种顺序）及原生 PPTX 单击退出动画
  console.log('\n--- [3.5/4] 校验逐层遮挡挖空顺序与原生 PPTX 单击退出动画 (<p:timing>) ---')
  for (const layout of ALL_LAYOUTS) {
    const branchScene = buildVectorScene(allLessons[0].diagram, allLessons[0].meta, {
      layout,
      themeId: 'swiss_editorial',
      maskMode: true,
      keepContentUnderMasks: true,
      maskAllLayers: true,
      maskRevealOrder: 'branch_first',
    })
    const layerScene = buildVectorScene(allLessons[0].diagram, allLessons[0].meta, {
      layout,
      themeId: 'swiss_editorial',
      maskMode: true,
      keepContentUnderMasks: true,
      maskAllLayers: true,
      maskRevealOrder: 'layer_first',
    })
    assert(branchScene.metrics.outOfBoundsCount === 0, `逐层遮挡 ${layout} (branch_first) 越界`)
    assert(layerScene.metrics.outOfBoundsCount === 0, `逐层遮挡 ${layout} (layer_first) 越界`)
    const bMasks = branchScene.primitives.filter((p) => p.kind === 'mask')
    const lMasks = layerScene.primitives.filter((p) => p.kind === 'mask')
    assert(bMasks.length >= 2, `逐层遮挡 ${layout} 遮罩数量过少 (${bMasks.length})`)
    assert(
      bMasks.every((m, idx) => m.order === idx + 1) && lMasks.every((m, idx) => m.order === idx + 1),
      `逐层遮挡 ${layout} 序号未连续编排为 1..N`,
    )
    // 确认遮罩严格位于所有非遮罩图元之上（Z 轴顶层），且底层答案文字完整保留
    const firstMaskIdx = branchScene.primitives.findIndex((p) => p.kind === 'mask')
    assert(
      branchScene.primitives.slice(firstMaskIdx).every((p) => p.kind === 'mask'),
      `逐层遮挡 ${layout} 存在非遮罩图元盖在遮罩上方`,
    )
    const underlyingTexts = branchScene.primitives.filter((p) => p.kind === 'text').map((p) => p.text).join(' ')
    assert(
      underlyingTexts.includes('①②全部为真') || underlyingTexts.includes('小赵排名下降'),
      `逐层遮挡 ${layout} 未在遮罩下方保留真实答案内容`,
    )
  }

  // 生成并深度校验「逐层点击消失板书 .pptx」(animated_board)
  const animRes = await generatePatchedPptxBytes(allLessons[0], {
    mode: 'animated_board',
    layout: 'reasoning_tree',
    themeId: 'swiss_editorial',
    maskAllLayers: true,
    maskRevealOrder: 'layer_first',
  })
  const animTotalShapes = await verifyPptxBytes(animRes.bytes, animRes.filename, 1, assert)
  const animZip = await JSZip.loadAsync(animRes.bytes)
  const animSlideXml = await animZip.file('ppt/slides/slide1.xml')!.async('string')
  assert(animSlideXml.includes('<p:timing>'), 'animated_board 缺少原生 <p:timing> 单击消失动画')
  assert(
    animSlideXml.includes('①②全部为真') && animSlideXml.includes('小赵排名下降'),
    'animated_board 遮挡下方未保留原生可编辑答案文字',
  )
  const animMaskCount = (animSlideXml.match(/name="ChalkGrid_AnimMask_\d+"/g) ?? []).length
  assert(animMaskCount === 6, `reasoning_tree 全图逐层应生成 6 个单击动画遮挡层，实得 ${animMaskCount}`)
  try {
    fs.writeFileSync(path.join(outDir, animRes.filename), animRes.bytes)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EBUSY') throw err
  }

  // 确认黑白打印导学案（mono_worksheet）不注入动画
  const wsRes = await generatePatchedPptxBytes(allLessons[0], {
    mode: 'mono_worksheet',
    layout: 'reasoning_tree',
    themeId: 'mono_print',
    maskAllLayers: true,
  })
  const wsZip = await JSZip.loadAsync(wsRes.bytes)
  const wsSlideXml = await wsZip.file('ppt/slides/slide1.xml')!.async('string')
  assert(!wsSlideXml.includes('<p:timing>'), 'mono_worksheet 打印导学案不应包含放映动画')

  console.log(
    `✅ 9 图型逐层遮挡 + ${animRes.filename} (${animMaskCount} 层原生单击淡出消失动画, ${animTotalShapes} 原生形状) + 打印导学案隔离 全部 PASS`,
  )

  console.log('\n--- [4/4] 验收汇总 ---')
  if (failures > 0) {
    console.error(`共发现 ${failures} 项失败`)
    process.exit(1)
  }
  console.log(
    `🎉 全部 ${allLessons.length * ALL_LAYOUTS.length} 组场景 + 8 种含连线图型(卡片+触点双联动) + 9 份拖动后原生 PPTX OOXML 验收 100% PASS！`,
  )
}

void main()
