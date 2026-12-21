# 析课图谱 · ChalkGrid (`lesson-vector-studio`)

面向**高中与大学教师**的本地离线备课拆解与**真·原生可编辑 PPTX 矢量板书工坊**。

直击一线备课两大核心痛点：
1. **解决矢量图进 PPTX 难编辑、丑陋的问题**：摒弃“导出 PNG 糊成马赛克”或“SVG 拖进 PPT 转换炸裂”，通过确定性 16:9 几何排版内核直接输出 **100% 原生 DrawingML 形状、原生线条箭头与零边距文本框**，并经 OOXML 后处理修复 PowerPoint (Win/Mac) 与 WPS 的中文字体回退、换行溢框及箭头尺寸问题。
2. **解决备课前 10 分钟拆教材耗脑力、AI 教案假大空的问题**：输入教材原文或本地 PDF，结合学段与班级学情，直接产出「核心命题 + 矢量知识骨架 + 学生高频认知误区及讲台纠偏话术 + 课堂破题导入与阶梯提问链 + 分层随堂检测」，并支持一键将误区/案例推入副板书。

---

## 核心特性（阶段 1 / P0）

- **6 类教学专用图型一键无损切换**：**XMind 逻辑推理图（红排除/绿成立多分支归谬与分类推导树）**、课堂主板书（左主+右副）、知识层级树（自上而下 / 从左到右）、因果/机制推导链、概念辨析矩阵、演进时间轴。
- **Markdown 符号与 LaTeX 公式全链路兼容**：自动将 `$...$`、`$$...$$`、`\frac`、`\sqrt`、`\neg \land \lor \Leftrightarrow`、`H_2O`、`Fe^{3+}`、`->`、`=>` 转为全平台 100% 原生可编辑的学术 Unicode 符号，并提供**「Markdown 大纲 0 秒本地直转矢量图」**。
- **截图上传 / `Ctrl+V` 直接粘贴拆公式**：拖入或粘贴教材/公式/逻辑题截图，一键调用多模态视觉模型拆解**主公式 + 变量符号含义 + 推导步骤 + 易错点**，并一键转为矢量推导板书。
- **5 套克制高级的学术极简主题**：新瑞士编排（默认）、牛津学术蓝、暗夜黑板大屏（关灯投影护眼）、松石理科研学、极简黑白讲义（激光打印零失真）。
- **课堂挖空与逐级揭示**：应用内支持全屏演示与 `Space` / `→` 逐空揭示；导出 PPTX 默认提供**「挖空提问页 + 完整揭晓页」双页原生静态版**，100% 兼容 PowerPoint / WPS 翻页笔放映。
- **4 种全原生 PPTX 导出模式 + 纯净矢量输出**：
  - 双页互动板书 `.pptx`（推荐）
  - 单页矢量板书 `.pptx`（直接复制进现有课件）
  - 完整备课决策包 `.pptx`（5 页，随堂题答案自动写入演讲者备注）
  - 极简黑白导学案 `.pptx`
  - 零 `<foreignObject>` 纯净分组 `.svg`、2x 高清 `.png` 与本地 `.json` 工程存取
- **双模式 AI 接入（内置 2026 主流最新模型 + 实时探测）**：
  - **BYOK 直连模式**：内置 Vite 本地 `/api/llm-proxy` 绕过浏览器 CORS，预置 9 大厂商 2026 最新模型（DeepSeek V4.1 Flash / V4 Pro、Kimi K3.1 Pro、Qwen3.8 Max、Doubao-Seed-1.6、GLM-4.6、Gemini 4 Neon/Carbon、GPT-6.3 Astra、OpenRouter 聚合、本地 Ollama），并支持一键探测当前接口实时可用模型列表。
  - **零 API Key 免费模式**：一键复制专用反废话拆解提示词至网页版 AI，将返回 JSON 粘贴回工具 1 秒成图。
  - **浏览器本地 PDF 提取**：基于 `pdfjs-dist` 在浏览器本地按页码提取文本，无需上传文件。

---

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务（默认端口 5178，支持局域网同事直接访问）
npm run dev

# 3. 生产构建检查
npm run build

# 4. 运行 25 组场景边界校验 + 5 份全模式 PPTX 解包 OOXML 自动化验收
npx tsx scripts/verify_pptx.ts
```

验收脚本会在本地 `qa-exports/` 目录输出 5 份可直接在 PowerPoint / WPS 中双击检验的 `.pptx` 样本，并自动断言：0 位图 (`<p:pic>`)、0 非零内边距、0 `lang="en-US"` 残留、0 `theme1.xml` 等线硬编码与 0 畸形阴影标签。

---

## 架构与后续路线图（阶段 2 / P1）

详细的产品设计规范、三端（PowerPoint Win / Mac / WPS）OOXML 实证调研与降级矩阵见 [docs/DESIGN_AND_PPTX_COMPATIBILITY.md](docs/DESIGN_AND_PPTX_COMPATIBILITY.md)。

计划迭代方向（P1）：
- 已有 `.pptx` 课件母版注入合并（单母版空白版式克隆 + `showMasterSp="0"` + 绝对 `srgbClr`）
- 旧 `.pptx` 分级解析导入重排（L1 原生重构 / L2 半可逆 / L3 SmartArt·图表原 XML 透传）
- 单层 1:1 恒等坐标系 `<p:grpSp>` 卡片成组与确定性 `custGeom` 折线注入
- 复杂数学公式 `temml` → `mathml2omml` + 300 DPI PNG Fallback 双轨渲染
