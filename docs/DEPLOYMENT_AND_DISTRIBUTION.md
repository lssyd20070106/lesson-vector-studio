# 析课图谱 · ChalkGrid 传播形态、GitHub Pages / Releases 自动发布与云端部署指南

本指南针对**“老师拿到就能直接打开用 + 在线/离线双通道兜底 + 便于微信群/教研组裂变传播”**的核心诉求，给出可兼顾多种场景的完整分发与发布方案。

---

## 一、三种传播形态全面对比（推荐「在线 Web 为主 + 离线 HTML/ZIP 包兜底 + 轻量 `.exe` 扩展」）

| 传播形态 | 体积 | 老师上手门槛 | 联网要求 | 推荐场景与传播效率 |
| :--- | :--- | :--- | :--- | :--- |
| **1. 云端静态网站（主推）** | 浏览器打开（首屏 ~300KB） | **零安装**：发一个链接点开就能用，手机/iPad/教室大屏通用 | 首次打开需联网（导出 PPTX 全在本地算） | **传播力最强**，小红书/知乎/教研微信群发网址瞬间试用，发版更新全员自动同步 |
| **2. 单文件离线便携 HTML / 完整 ZIP 模板包（已内置一键构建）** | 单文件 ~2.9 MB（内含全套 6 模板）/ ZIP 压缩包 ~1.0 MB | **极低**：解压或下载后双击 `.html`，用 Chrome/Edge 直接打开 | **完全可断网**制图、切模板与导出 `.pptx` | 极适合**学校内网电脑、无外网教室大屏、U 盘随身携带**，零杀毒软件误报！ |
| **3. Windows 桌面绿色 `.exe`（Tauri v2 方案）** | **~5~8 MB**（比 Electron 120MB 小 20 倍） | 双击独立窗口像传统软件一样运行（不依赖浏览器标签） | **完全离线可用**，且自带系统级 HTTP 转发免 CORS | 适合习惯“桌面有个图标”的老教师、深度个人主力使用或打包为独立软件分发 |

> **最佳实践结论：同时提供「GitHub Pages 在线版」+「GitHub Releases 离线单文件与完整模板 ZIP 包」+「大陆境内加速站点」！**  
> 三者共享 **100% 同一套前端源码**，没有任何重复维护成本。

---

## 二、GitHub Pages 与 Releases 自动化分发（已开箱配置）

### 1. GitHub Actions 自动构建与部署（`.github/workflows/deploy-pages.yml`）
每次推送至 `main` 分支（或手动触发 `workflow_dispatch`），GitHub Actions 会自动执行：
1. 安装依赖（`npm ci`，Node 22）并构建在线 Web 产物（`npm run build`）；
2. 构建离线单文件与完整模板包（`npm run build:html`）；
3. 将英文安全命名的离线资产复制到 `dist/download/`，并添加 `.nojekyll` 避免 Jekyll 干预；
4. 通过官方 `actions/configure-pages@v5`、`actions/upload-pages-artifact@v3`、`actions/deploy-pages@v4` 自动部署到 GitHub Pages。

部署完成后，用户可直接访问：
- **在线免安装 Web 版**：`https://lssyd20070106.github.io/lesson-vector-studio/`
- **Pages 离线单文件直链**：`https://lssyd20070106.github.io/lesson-vector-studio/download/ChalkGrid-Portable-Offline.html`
- **Pages 离线模板包直链**：`https://lssyd20070106.github.io/lesson-vector-studio/download/ChalkGrid-Offline-Pack.zip`

### 2. GitHub Releases 英文安全文件名规范与发布命令
> **为什么要使用英文安全文件名？**  
> GitHub Releases 会自动清洗资产文件名中的中文字符（如将中文替换为点号 `.`），导致直接分享的下载链接丑陋或失效。因此 `npm run build:html` 会同时产出中文友好名与英文安全名，**上传 GitHub Releases 统一使用英文安全文件名**，而 ZIP 压缩包内部保留中文文件名与中文说明文档，兼顾直链稳定与老师本地双击可读性。

发布命令示例（使用 GitHub CLI `gh`）：
```bash
npm run build:html
gh release create v1.0.0 \
  dist-portable/ChalkGrid-Portable-Offline.html \
  dist-portable/ChalkGrid-Offline-Pack.zip \
  --title "v1.0.0 — 析课图谱 · ChalkGrid 正式版" \
  --notes-file RELEASE_NOTES.md
```

发布后，固定最新版直链永久生效（自动指向最新 Release）：
- 离线单文件：`https://github.com/lssyd20070106/lesson-vector-studio/releases/latest/download/ChalkGrid-Portable-Offline.html`
- 离线完整模板包：`https://github.com/lssyd20070106/lesson-vector-studio/releases/latest/download/ChalkGrid-Offline-Pack.zip`

---

## 三、中国大陆境内免梯高速云端部署方案（零服务器运维）

由于本项目是 **100% 纯前端 SPA（已启用按需代码分包 + `base: './'` + 纯静态 AI 直连回退）**，只需找一个**大陆境内直连速度快**的静态托管平台连接本 GitHub 仓库即可。

### 方案 A（首推）：腾讯云 EdgeOne Pages / 阿里云 ESA Pages
- **为什么首选**：国内大厂边缘节点，直接绑定 GitHub 仓库自动构建部署，支持个人免费套餐，**大陆三网直连毫秒级打开**，无需自己买服务器配 Nginx。
- **配置参数（两平台完全一致）**：
  - Framework Preset：`Vite`
  - Build Command：`npm run build`
  - Output Directory：`dist`
  - Node Version：`22`（或 `20.19+`）
- **国内访问域名提示**：
  - 使用平台测试域名或绑定自有已备案域名即可在大陆境内长期稳定直连；
  - 若使用微信内直接打开链接，建议绑定个人已备案域名并开启免费 HTTPS 证书。

### 方案 B（国内对象存储静态托管）：阿里云 OSS / 腾讯云 COS + CDN
1. 本地执行 `npm run build`，得到 `dist/` 目录；
2. 将 `dist/` 上传至 OSS/COS Bucket，开启「静态网站托管」（默认首页填 `index.html`）；
3. 绑定国内 CDN 加速域名，成本几乎为零（个人备课流量每月通常不足 1 元）。

### 方案 C（备选国际平台）：Cloudflare Pages / Vercel
- 直接连接 GitHub 仓库 `npm run build` → `dist`，零配置 1 分钟上线；
- 注意 `*.pages.dev` / `*.vercel.app` 默认域名在大陆部分运营商可能受限，**绑定自有自定义域名**后可显著改善国内连通性。

### 云端纯静态与离线模式下的 AI 接口说明
- 本项目在 `src/services/aiService.ts` 已自动实现**「本地代理 → 浏览器直连自动回退」**；
- 在纯静态网站与本地离线 `file://` 打开时，**DeepSeek、Kimi、通义千问（DashScope）、智谱 GLM、OpenRouter、OpenAI、Gemini、本地 Ollama** 均可直接从浏览器携带用户自己的 Key 调用（Key 仅留在老师自己浏览器 `localStorage`，平台方永不接触）；
- 即使完全不填 Key，老师依然可以免费使用 **「MD 0 秒直转图」**、**「体验公式拆解示例」**、**「零 Key 提示词复制 / JSON 粘贴直转」** 以及全部 9 大图型、12 套主题与原生 PPTX 导出！

---

## 四、本地一键构建单文件离线便携 HTML 与完整模板 ZIP 包

在项目根目录执行：

```bash
npm run build:html
```

构建完成后将在 `dist-portable/` 下生成三份成品：
1. `dist-portable/ChalkGrid-便携离线版.html`：所有 JS / CSS 与 5 套外置学科模板（`window.__CHALKGRID_OFFLINE_TEMPLATES__`）内联为一体的中文命名单文件（约 2.9 MB，Web 主包 `dist/` 0 增量），适合直接发微信群或拷贝进教室 U 盘；
2. `dist-portable/ChalkGrid-Portable-Offline.html`：同内容英文安全名副本，供 GitHub Releases 与 GitHub Pages `/download/` 静态直链使用；
3. `dist-portable/ChalkGrid-Offline-Pack.zip`：完整离线分发包（DEFLATE 最高压缩），内含：
   - `ChalkGrid-便携离线版.html`
   - `学科模板库/`（自动同步拷贝 `public/templates/` 下全部高中/大学 `.json` 模板与 `index.json`，便于二次修改或单独分享）
   - `双击打开使用说明.txt`（中文简明指南：双击即用、切换与导入模板、断网导出原生 PPTX 及快捷操作说明）

> **离线 `file://` 协议使用提示**：独立单文件双击打开时已自动内置全部 6 套示范课模板，直接在顶部模板菜单即可秒切；如需加载自己的或同事分享的本地 `.json` 模板，点击右上角 **「导出 PPTX ▾ → 打开模板 (.json)」** 即可，所有画图与原生 `.pptx` 导出完全断网可用。

---

## 五、未来一键打包轻量 `.exe`（Tauri v2 路线，仅 ~6 MB）

如果后续希望面向教师群体发布**桌面绿色单文件 `.exe`**（无浏览器地址栏、自带 Rust 级原生免 CORS 代理、直接读写本机模板文件夹）：

```bash
# 1. 安装 Rust 工具链（https://rustup.rs）与 Tauri CLI
npm install -D @tauri-apps/cli

# 2. 在当前仓库初始化 Tauri 壳（frontendDist 指向 ../dist，devUrl 指向 http://localhost:5178）
npx tauri init

# 3. 一键产出 Windows NSIS 安装包与便携 .exe
npx tauri build
```

相比 Electron（动辄 120~180 MB），Tauri 直接复用 Windows 10/11 系统自带的 WebView2，**成品仅约 6 MB、冷启动 < 0.5 秒、内存占用极低**，非常适合在教室老旧一体机上流畅运行。
