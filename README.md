# 析课图谱 · ChalkGrid (`lesson-vector-studio`)

> 面向 **高中与大学教师** 的本地优先备课拆解 & **真·原生可编辑 PPTX 矢量思维导图/板书工坊**  
> **点图即改 · 拖卡微调 · 滚轮缩放 · 9 大逻辑/树形/鱼骨样式 · 12 套学术预设 · 0 位图导出原生 PPTX**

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
2. **小白 10 秒上手**：单击画布上任何文字原地改字、按住卡片直接拖动微调位置（鱼骨图连线自动跟随）、鼠标滚轮缩放画布、`Ctrl+Z` 30 步撤销。
3. **备课前 10 分钟反废话拆解**：粘贴教材 / 本地 PDF / **`Ctrl+V` 粘贴截图拆公式**，自动生成核心命题、高频认知误区与纠偏话术、破题导入链及分层随堂检测（答案自动写入 PPT 演讲者备注）。

---

## 核心功能速览

- **9 种常用思维导图与教学样式（一键无损互切）**：
  - 思维导图与逻辑型：`XMind 归谬逻辑树`、`XMind 向右逻辑图`、`经典组织架构树`
  - 因果与演进型：`因果鱼骨图`（支持拖动卡片，斜骨动态跟随）、`步骤推导链`、`演进时间轴`
  - 课堂与对比型：`课堂主板书`、`知识层级卡片树`、`概念辨析矩阵`
- **自由配色与精确挖空**：
  - **12 套整体风格预设**（学术浅色 5 套 / 护眼纸面 3 套 / 教室绿黑板与暗夜大屏 3 套 / 黑白打印 1 套）+ **8 套单卡专属颜色**；
  - **精确到单条要点 / 公式 / 结论框的挖空选择**，支持课堂全屏 `Space` 逐空揭晓，导出 PPTX 默认提供「第 1 页挖空提问 + 第 2 页完整揭晓」双页原生版。
- **Markdown 与 LaTeX 公式全兼容 + 截图拆公式**：
  - 自动美化 `$...$`、`$$...$$`、`\frac`、`\sqrt`、`\neg \land \lor \Leftrightarrow`、`H_2O`、`Fe^{3+}`、`->`、`=>`，支持 **Markdown 大纲 0 秒本地直转逻辑图**；
  - 支持 `Ctrl+V` 粘贴公式/题目截图一键拆解符号含义与推导步骤。
- **内置 2026 主流大模型预设 + 实时接口探测**：
  - 支持 DeepSeek (`deepseek-flash` / `deepseek-v4-pro`)、Kimi (`kimi-k3.1-pro`)、通义千问 (`qwen3.8-max`)、豆包 (`doubao-seed-1.6`)、智谱 (`glm-4.6`)、Gemini (`gemini-4-neon`)、OpenAI (`gpt-6.3-astra`)、OpenRouter 与本地 Ollama，并支持**零 Key 提示词复制 / JSON 直转**。

---

## 安装与使用教程（3 分钟跑起来）

### 方式一：本地开发运行（推荐用于日常自用与二次修改）

**环境准备**：安装 [Node.js 20+](https://nodejs.org/)（Windows / macOS 均适用）。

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

### 方式二：一键打包「单文件离线便携 HTML」（发微信群双击即用！）

适合直接发给身边不装 Node.js、不懂代码的老师：**一个 `.html` 文件，双击浏览器秒开，断网也能画图并导出原生 `.pptx`！**

```bash
npm run build:html
```

产物位于：`dist-portable/ChalkGrid-便携离线版.html`（复制发给同事即可双击使用）。

---

### 方式三：部署到云端（中国大陆境内免梯直接打开）

本项目为 **100% 纯前端静态应用**（主包已拆出 PDF 与 PPTX 导出引擎按需懒加载，首屏极快；AI 请求在静态云端自动直连支持 CORS 的上游厂商 API）。

推荐使用 **腾讯云 EdgeOne Pages** 或 **阿里云 ESA Pages**（直接绑定本 GitHub 仓库，自动构建部署，**中国大陆境内直连极速访问、个人免费额度充足**）：
- **构建命令**：`npm run build`
- **输出目录**：`dist`

> 详细的「网站 HTML vs 单文件便携版 vs Tauri 轻量 `.exe` 传播策略对比」与大陆免梯云端部署图文步骤，请查阅：[docs/DEPLOYMENT_AND_DISTRIBUTION.md](docs/DEPLOYMENT_AND_DISTRIBUTION.md)。

---

## 自定义与扩充学科模板库（`public/templates/`）

为控制打包体积，主程序默认仅内置 **1 套核心逻辑推理模板**，其余高中/大学示范模板均放在 `public/templates/` 文件夹中按需懒加载：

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
# TypeScript 严格检查 + 生产分包构建
npm run build

# 自动化回归验收：校验 Markdown 公式美化 + 54 组场景 0 越界 + 鱼骨图拖拽 + 5 份真实 PPTX 解包 OOXML 规范
npm run verify
```

---

## 技术文档与路线图

- [docs/DEPLOYMENT_AND_DISTRIBUTION.md](docs/DEPLOYMENT_AND_DISTRIBUTION.md) — 软件传播策略（云端网站 / 离线 HTML / 轻量 `.exe`）与中国大陆部署实操教程
- [docs/DESIGN_AND_PPTX_COMPATIBILITY.md](docs/DESIGN_AND_PPTX_COMPATIBILITY.md) — 产品设计规范与 PowerPoint (Win/Mac) / WPS 双向 OOXML 兼容性实证矩阵
