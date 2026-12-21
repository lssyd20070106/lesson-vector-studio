import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import JSZip from 'jszip'

const root = process.cwd()
const outDir = path.join(root, 'dist-portable')
const templatesDir = path.join(root, 'public', 'templates')

const CN_HTML_NAME = 'ChalkGrid-便携离线版.html'
const EN_HTML_NAME = 'ChalkGrid-Portable-Offline.html'
const ZIP_PACK_NAME = 'ChalkGrid-Offline-Pack.zip'

const USAGE_GUIDE_TXT = [
  '================================================================',
  '      析课图谱 · ChalkGrid 便携离线版 — 双击打开使用说明',
  '================================================================',
  '',
  '【一、双击即用，无需安装任何软件】',
  '1. 请先将本压缩包完整解压到任意文件夹（如桌面或 U 盘）。',
  `2. 直接双击打开「${CN_HTML_NAME}」，推荐使用 Edge / Chrome / 360 极速浏览器。`,
  '3. 全程无需安装 Node.js、无需联网，教室一体机与校园内网均可直接使用。',
  '',
  '【二、内置学科模板库 + 导入自定义模板】',
  '1. 便携离线版 HTML 已自动内嵌全部 5 套高中/大学示范学科模板（连同内置逻辑推理模板共 6 套），',
  '   双击打开后即可在顶部模板下拉菜单中直接一键切换使用！',
  '2. 本压缩包同时附带「学科模板库/」文件夹中的独立 .json 源文件，方便备份与二次修改：',
  '   - 学科模板库/high-school/physics-newton2.json        （高中物理 · 牛顿第二定律）',
  '   - 学科模板库/high-school/biology-respiration.json    （高中生物 · 细胞呼吸辨析）',
  '   - 学科模板库/high-school/history-industrial-rev.json （高中历史 · 第一次工业革命鱼骨图）',
  '   - 学科模板库/university/finance-dupont.json          （大学经管 · 杜邦分析体系）',
  '   - 学科模板库/university/cs-transformer.json          （大学理工 · Transformer 注意力机制）',
  '3. 如需导入自定义或同事分享的 .json 模板，点击右上角「导出 PPTX ▾」→「打开模板 (.json)」即可。',
  '',
  '【三、断网导出 0 位图原生可编辑 .pptx】',
  '1. 所有排版计算与 PPTX 打包均在本地浏览器内完成，完全不需要联网。',
  '2. 点击右上角「导出 PPTX」，即可生成 100% 原生 DrawingML 矢量形状的 .pptx 文件，',
  '   在 PowerPoint (Windows / macOS) 与 WPS 演示中文字、连线、配色均可自由二次编辑，',
  '   且默认输出「第 1 页挖空提问 + 第 2 页完整揭晓」双页教学板书。',
  '',
  '【四、高频快捷操作速查】',
  '- 点图原地改字：单击画布中任意文字直接弹窗编辑，同时可改单卡 8 色与局部精确挖空。',
  '- 拖动卡片微调：按住任意卡片拖动调整位置，8 种含连线图型的连线实时跟随。',
  '- 拖动连接触点：拖动连线上的小圆点可自由调整折线/鱼骨交点/时间轴里程碑位置，',
  '                双击触点可单独复位该触点，或在右侧/气泡中一键复位单卡位置。',
  '- 缩放与撤销：鼠标滚轮缩放画布，Ctrl+Z 支持 30 步撤销，全屏演示按 Space 逐空揭晓。',
  '- 零 Key 备课：不配置 AI Key 也可使用「Markdown 0 秒直转图」「公式拆解示例」',
  '               与「零 Key 提示词复制 / JSON 粘贴直转」。',
  '',
  '【五、在线版与最新版本获取】',
  '- GitHub Pages 在线免安装版：https://lssyd20070106.github.io/lesson-vector-studio/',
  '- GitHub Releases 最新离线包：https://github.com/lssyd20070106/lesson-vector-studio/releases',
  '',
].join('\r\n')

function collectTemplateJsonFiles(baseDir, currentDir = baseDir) {
  if (!fs.existsSync(currentDir)) return []
  const results = []
  const entries = fs.readdirSync(currentDir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectTemplateJsonFiles(baseDir, fullPath))
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.json')) {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join('/')
      results.push({ fullPath, relPosix })
    }
  }
  return results.sort((a, b) => a.relPosix.localeCompare(b.relPosix))
}

function buildOfflineTemplateBundle() {
  const indexPath = path.join(templatesDir, 'index.json')
  if (!fs.existsSync(indexPath)) {
    return { index: [], templates: {} }
  }
  const indexData = JSON.parse(fs.readFileSync(indexPath, 'utf8'))
  const entries = Array.isArray(indexData.templates) ? indexData.templates : []
  const templates = {}
  for (const entry of entries) {
    const filePath = path.join(templatesDir, entry.file)
    if (fs.existsSync(filePath)) {
      templates[entry.id] = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    }
  }
  return { index: entries, templates }
}

function escapeInlineScriptJson(value) {
  return JSON.stringify(value)
    .replace(/<\//g, '<\\/')
    .replace(/<!--/g, '<\\!--')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function injectOfflineTemplatesIntoHtml(html, bundle) {
  const scriptTag = `<script>window.__CHALKGRID_OFFLINE_TEMPLATES__=${escapeInlineScriptJson(bundle)};</script>`
  if (html.includes('</head>')) {
    return html.replace('</head>', () => `${scriptTag}\n</head>`)
  }
  return `${scriptTag}\n${html}`
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function main() {
  console.log('📦 正在构建单文件离线便携版 HTML（双击浏览器即用）...')
  execSync('npx vite build', {
    stdio: 'inherit',
    env: { ...process.env, SINGLEFILE: '1' },
  })

  const indexHtml = path.join(outDir, 'index.html')
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`单文件构建产物不存在：${indexHtml}`)
  }

  const offlineBundle = buildOfflineTemplateBundle()
  const rawHtml = fs.readFileSync(indexHtml, 'utf8')
  const enrichedHtml = injectOfflineTemplatesIntoHtml(rawHtml, offlineBundle)
  const htmlBuffer = Buffer.from(enrichedHtml, 'utf8')

  const cnHtmlPath = path.join(outDir, CN_HTML_NAME)
  const enHtmlPath = path.join(outDir, EN_HTML_NAME)
  const zipPackPath = path.join(outDir, ZIP_PACK_NAME)

  fs.writeFileSync(indexHtml, htmlBuffer)
  fs.writeFileSync(cnHtmlPath, htmlBuffer)
  fs.writeFileSync(enHtmlPath, htmlBuffer)

  // 使用 JSZip 打包完整离线包（单文件 HTML + 学科模板库 + 双击使用说明）
  const zip = new JSZip()
  zip.file(CN_HTML_NAME, htmlBuffer)
  zip.file('双击打开使用说明.txt', Buffer.from(`\uFEFF${USAGE_GUIDE_TXT}`, 'utf8'))

  const templateFiles = collectTemplateJsonFiles(templatesDir)
  for (const item of templateFiles) {
    zip.file(`学科模板库/${item.relPosix}`, fs.readFileSync(item.fullPath))
  }

  const zipBuffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  })
  fs.writeFileSync(zipPackPath, zipBuffer)

  const zipEntries = Object.keys(zip.files).filter((name) => !zip.files[name].dir)

  console.log('\n✅ 便携离线产物构建完成：')
  console.log(
    `   0) 已内嵌 ${offlineBundle.index.length} 套离线学科模板至 window.__CHALKGRID_OFFLINE_TEMPLATES__`,
  )
  console.log(`   1) dist-portable/${CN_HTML_NAME} (${formatMB(htmlBuffer.length)})`)
  console.log(`   2) dist-portable/${EN_HTML_NAME} (${formatMB(htmlBuffer.length)}) [GitHub Releases 安全名副本]`)
  console.log(`   3) dist-portable/${ZIP_PACK_NAME} (${formatMB(zipBuffer.length)}, 内含 ${zipEntries.length} 个文件)`)
  console.log('   ZIP 文件清单：')
  for (const entry of zipEntries) {
    console.log(`      - ${entry}`)
  }
  console.log('\n   可直接发到微信群 / U盘，老师双击用任意浏览器打开即可切换全套模板并导出原生 .pptx！')
}

main().catch((err) => {
  console.error('❌ 便携离线包构建失败：', err)
  process.exit(1)
})
