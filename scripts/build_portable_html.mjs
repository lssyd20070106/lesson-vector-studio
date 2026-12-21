import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const outDir = path.join(root, 'dist-portable')

console.log('📦 正在构建单文件离线便携版 HTML（双击浏览器即用）...')
execSync('npx vite build', {
  stdio: 'inherit',
  env: { ...process.env, SINGLEFILE: '1' },
})

const indexHtml = path.join(outDir, 'index.html')
const portableHtml = path.join(outDir, 'ChalkGrid-便携离线版.html')
if (fs.existsSync(indexHtml)) {
  fs.copyFileSync(indexHtml, portableHtml)
  const sizeMB = (fs.statSync(portableHtml).size / (1024 * 1024)).toFixed(2)
  console.log(`\n✅ 便携单文件构建完成：dist-portable/ChalkGrid-便携离线版.html (${sizeMB} MB)`)
  console.log('   可直接发到微信群 / U盘，老师双击用任意浏览器打开即可制图并导出原生 .pptx！')
}
