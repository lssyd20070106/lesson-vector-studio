# 析课图谱 · ChalkGrid (`lesson-vector-studio`)

> 面向 **高中与大学教师** 的本地优先备课拆解 & **真·原生可编辑 PPTX 矢量思维导图/板书工坊**  
> **点图即改 · 拖卡/拖触点连线跟随 · 逐层遮挡点击消失（含原生 PPTX 退出动画）· 9 大逻辑/树形/鱼骨样式 · 12 套学术预设 · 0 位图导出原生 PPTX**

---

## 🚀 免安装直接使用（在线版 + 本地双击离线版）

无需安装 Node.js、无需配置环境，打开浏览器即可制图并本地导出 0 位图原生可编辑 `.pptx`：

| 使用方式 | 适用场景 | 直达链接 |
| :--- | :--- | :--- |
| **🌐 GitHub Pages 在线版（推荐首选）** | 打开网址即用，自动内置全部高中/大学学科模板库，始终保持最新版本 | **[👉 点击立即在线使用](https://lssyd20070106.github.io/lesson-vector-studio/)** |
| **📦 本地离线完整模板包 (`.zip`，推荐发同事/教室 U 盘)** | 内含 `ChalkGrid-便携离线版.html` + `学科模板库/`（全套 `.json` 模板）+ `双击打开使用说明.txt`，**完全断网可用** | **[⬇️ GitHub Releases 下载](https://github.com/lssyd20070106/lesson-vector-studio/releases/latest/download/ChalkGrid-Offline-Pack.zip)** · [Pages 镜像下载](https://lssyd20070106.github.io/lesson-vector-studio/download/ChalkGrid-Offline-Pack.zip) |
| **📄 本地单文件离线版 (`.html`，极简双击)** | 单个 `.html` 文件，发微信群下载后直接双击浏览器秒开，**断网导出原生 `.pptx`** | **[⬇️ GitHub Releases 下载](https://github.com/lssyd20070106/lesson-vector-studio/releases/latest/download/ChalkGrid-Portable-Offline.html)** · [Pages 镜像下载](https://lssyd20070106.github.io/lesson-vector-studio/download/ChalkGrid-Portable-Offline.html) |

> 💡 历史版本与完整更新日志请访问：[GitHub Releases](https://github.com/lssyd20070106/lesson-vector-studio/releases)。便携离线版 HTML 已自动内嵌全部 6 套高中/大学示范模板，断网双击即可直接切换；也可随时通过右上角 **「导出 PPTX ▾ → 打开模板 (.json)」** 导入压缩包 `学科模板库/` 或自定义模板。

---

## 一眼看懂界面效果

### 1. XMind 风格归谬逻辑推理图（红排除 / 绿成立，导出 PPTX 全原生形状）
![XMind 归谬逻辑推理树](docs/images/xmind-reasoning-tree.png)

### 2. 点哪改哪：点击卡片原地弹窗改字 + 换单卡颜色 + 精确挖空 + 滚轮缩放
![XMind 向右逻辑图与点图原地编辑](docs/images/click-to-edit-xmind-right.png)

### 3. 编辑文字时图表对应区域自动高亮定位 + 新瑞士学术主板书
<table>
  <tr>
    <td width="50%">
      <img src="docs/images/live-edit-highlight.png" alt="编辑聚焦实时高亮定位" />
      <p align="center"><sub>编辑任意字符时，画布对应位置亮起琥珀框与「✎ 正在编辑」标</sub></p>
    </td>
    <td width="50%">
      <img src="docs/images/board-layout-dupont.png" alt="大学课程新瑞士主板书结构" />
      <p align="center"><sub>左主板书 + 右副板书（公式 / 易错警示 / 思考例题）</sub></p>
    </td>
  </tr>
</table>

---

## 核心解决什么痛点？

1. **终结「矢量图进 PPT 糊成马赛克 / 取消组合就炸裂」**：不贴图片、不靠脆弱 SVG 转形状，直接用确定性 16:9 几何引擎输出 **PowerPoint & WPS 原生 DrawingML 形状与零边距文本框**，并内置 OOXML 修复层（补全东亚字体 `Microsoft YaHei`、`lang="zh-CN"` 与箭头尺寸）。
2. **小白 10 秒上手，卡片与连接触点双自由微调**：单击画布上任何文字原地改字；按住卡片拖动微调位置，或直接拖动连线上的**连接触点小圆点**调整折线拐点/鱼骨主脊交点/时间轴里程碑（全 8 种含连线图型 60fps 实时跟随、**双击触点单独复位**、侧栏与编辑气泡一键复位单卡位置）；鼠标滚轮缩放画布、`Ctrl+Z` 30 步撤销。
3. **备课前 10 分钟反废话拆解**：粘贴教材 / 本地 PDF / **`Ctrl+V` 粘贴截图拆公式**（内置**「体验公式拆解示例」**，手边没截图也能一键预览符号拆解、推导步骤与一键转板书），自动生成核心命题、高频认知误区与纠偏话术、破题导入链及分层随堂检测（答案自动写入 PPT 演讲者备注）。

---

## 核心功能速览

- **9 种常用思维导图与教学样式（一键无损互切，8 种含连线图型全支持卡片 + 触点双拖动）**：
  - 思维导图与逻辑型：`XMind 归谬逻辑树`、`XMind 向右逻辑图`、`经典组织架构树`
  - 因果与演进型：`因果鱼骨图`（卡片与脊柱交点独立可拖，斜骨动态跟随）、`步骤推导链`、`演进时间轴`（里程碑圆点沿轴可拖）
  - 课堂与对比型：`课堂主板书`、`知识层级卡片树`（上下 / 左右双方向）、`概念辨析矩阵`
- **连接触点拖动与快捷复位（1:1 写入原生 PPTX / SVG）**：
  - 8 种含连线图型均提供可交互连接触点（悬停/选中清晰显现，按轴显示 `ew-resize` / `ns-resize` / `move` 光标），拖动触点与卡片均以 `0.05"` 微网格对齐且 0 越界；
  - 支持**双击触点单独复位该连接点**、在卡片右侧检查器或原地编辑气泡中**单卡复位位置**，或顶部工具栏一键全部归位；连接触点仅作为画布 UI 交互层，绝不泄漏进导出的 `.pptx` / `.svg`。
- **自由配色、精确挖空与「逐层点击消失」课堂演练（网页 + PPTX 原生同步）**：
  - **12 套整体风格预设**（学术浅色 5 套 / 护眼纸面 3 套 / 教室绿黑板与暗夜大屏 3 套 / 黑白打印 1 套）+ **8 套单卡专属颜色**；
  - **遮挡挖空逐层消失（点一下消失一个）**：支持**「全图逐层遮挡」**与**「仅已选位置」**切换，支持**「按分支依次 / 按层级推进」**两种消失顺序；画布和全屏模式下单击任意处、点编号遮挡块或按 `Space` / `→` 即可平滑淡出消失一层（`←` / `Backspace` 撤回一层，`R` 全部重遮）；
  - **原生 PPTX 单击淡出动画**：导出 **「逐层点击消失板书 .pptx」** 或 **「双页互动板书 .pptx」** 时，自动在 OOXML 中写入标准 PowerPoint / WPS `<p:timing>` 退出淡出动画——上课时每按一下翻页笔或点一下鼠标，编号遮挡块 `① → ② → ③` 依次淡出消失，直接露出下方原生可编辑答案！
- **Markdown 与 LaTeX 公式全兼容 + 截图拆公式体验示例**：
  - 自动美化 `$...$`、`$$...$$`、`\frac`、`\sqrt`、`\neg \land \lor \Leftrightarrow`、`H_2O`、`Fe^{3+}`、`->`、`=>`，支持 **Markdown 大纲 0 秒本地直转逻辑图**；
  - 支持 `Ctrl+V` 粘贴公式/题目截图一键拆解符号含义与推导步骤，并提供 **「体验公式拆解示例」**（内置 Transformer 缩放点积注意力 / 杜邦分析 ROE 拆解），零配置即可直接体验「一键转为矢量推导板书」。
- **内置 2026 主流大模型预设 + 实时接口探测**：
  - 支持 DeepSeek (`deepseek-flash` / `deepseek-v4-pro`)、Kimi (`kimi-k3.1-pro`)、通义千问 (`qwen3.8-max`)、豆包 (`doubao-seed-1.6`)、智谱 (`glm-4.6`)、Gemini (`gemini-4-neon`)、OpenAI (`gpt-6.3-astra`)、OpenRouter 与本地 Ollama，并支持**零 Key 提示词复制 / JSON 直转**。

---

## 本地开发与自行打包教程（3 分钟跑起来）

### 方式一：本地开发运行（推荐用于日常自用与二次修改）

**环境准备**：安装 [Node.js 20.19+ / 22+](https://nodejs.org/)（Windows / macOS 均适用）。

```bash
# 1. 克隆仓库
git clone https://github.com/lssyd20070106/lesson-vector-studio.git
cd lesson-vector-studio

# 2. 安装依赖
npm install

# 3. 启动本地服务（默认端口 5178，自动支持局域网内同事手机/电脑直接访问）
npm run dev
```

启动后浏览器打开 `http://localhost:5178/` 即可直接使用。

---

### 方式二：一键打包「单文件离线便携 HTML + 学科模板 ZIP 包」

适合直接发给身边不装 Node.js、不懂代码的老师：**双击浏览器秒开，断网也能画图并导出原生 `.pptx`！**

```bash
npm run build:html
```

自动在 `dist-portable/` 下产出三份文件：
- `dist-portable/ChalkGrid-便携离线版.html` — 中文友好名离线单文件（适合微信群/U 盘直发）
- `dist-portable/ChalkGrid-Portable-Offline.html` — 英文安全名副本（用于 GitHub Releases / 静态直链，避免中文文件名 URL 清洗）
- `dist-portable/ChalkGrid-Offline-Pack.zip` — 完整离线包（内含 `ChalkGrid-便携离线版.html` + `学科模板库/` 全部 `.json` 模板与 `index.json` + `双击打开使用说明.txt`）

---

### 方式三：自动化部署到 GitHub Pages 与中国大陆境内云端

- **GitHub Pages（已内置自动工作流）**：仓库已配置 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)，每次推送 `main` 分支自动构建 Web 应用与离线便携包，并将离线文件同步挂载到 `/download/` 目录发布。
- **中国大陆境内免梯极速访问**：本项目为 **100% 纯前端静态应用**（主包已拆出 PDF 与 PPTX 导出引擎按需懒加载，首屏极快；AI 请求在静态云端自动直连支持 CORS 的上游厂商 API）。推荐使用 **腾讯云 EdgeOne Pages** 或 **阿里云 ESA Pages** 绑定本仓库自动部署：
  - **构建命令**：`npm run build`
  - **输出目录**：`dist`

> 详细的「在线 Web vs 离线便携包 vs Tauri 轻量 `.exe` 传播策略对比」、GitHub Pages / Releases 自动化发布与大陆免梯云端部署实操，请查阅：[docs/DEPLOYMENT_AND_DISTRIBUTION.md](docs/DEPLOYMENT_AND_DISTRIBUTION.md)。

---

## 自定义与扩充学科模板库（`public/templates/`）

为控制打包体积，主程序默认仅内置 **1 套核心逻辑推理模板**，其余高中/大学示范模板均放在 `public/templates/` 文件夹中按需懒加载（执行 `npm run build:html` 时会自动同步打进 `ChalkGrid-Offline-Pack.zip` 的 `学科模板库/`）：

```text
public/templates/
├── index.json                       # 模板清单索引
├── high-school/                     # 高中各学科模板
│   ├── physics-newton2.json         # 高中物理 · 牛顿第二定律
│   ├── biology-respiration.json     # 高中生物 · 细胞呼吸辨析
│   └── history-industrial-rev.json  # 高中历史 · 第一次工业革命（鱼骨图）
└── university/                      # 大学各学科模板
    ├── finance-dupont.json          # 大学经管 · 杜邦分析体系
    └── cs-transformer.json          # 大学理工 · Transformer 注意力机制
```

**新增自己的模板**：点击右上角 `导出 PPTX ▾ → 保存模板 (.json)`，将文件放入 `public/templates/` 对应子目录并在 `index.json` 登记即可。

---

## 常用开发与回归验收命令

```bash
# 代码静态检查
npm run lint

# TypeScript 严格检查 + 生产分包构建
npm run build

# 自动化回归验收：校验 Markdown 公式美化 + 54 组场景 0 越界 + 全部 8 种含连线图型卡片/触点双联动 + 9 份拖动后原生 PPTX 解包 OOXML 规范
npm run verify

# 构建离线便携单文件 HTML 与完整学科模板 ZIP 离线包
npm run build:html
```

---

## 技术文档与路线图

- [docs/DEPLOYMENT_AND_DISTRIBUTION.md](docs/DEPLOYMENT_AND_DISTRIBUTION.md) — 软件传播策略（GitHub Pages / 离线包 / 大陆免梯云端 / 轻量 `.exe`）与自动发布实操教程
- [docs/DESIGN_AND_PPTX_COMPATIBILITY.md](docs/DESIGN_AND_PPTX_COMPATIBILITY.md) — 产品设计规范与 PowerPoint (Win/Mac) / WPS 双向 OOXML 兼容性实证矩阵
