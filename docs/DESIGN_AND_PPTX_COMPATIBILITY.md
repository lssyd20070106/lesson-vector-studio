# 高中/大学教师备课与真矢量板书工作台（Lesson Vector Studio）
# 产品设想方案暨 PPTX 双向导入/导出跨平台兼容性调研总报告

> **版本日期**：2026-12-21  
> **覆盖范围**：R1 产品设想与交互规范 × R2 PowerPoint (Win/Mac) 与 WPS 双向 OOXML 兼容性实证研究

---

## 一、核心架构决策汇总

1. **零后端纯浏览器离线架构**：面向个人及身边高中/大学教师日常使用，依赖 `pptxgenjs`（带 OOXML 修复层）+ `jszip` + 浏览器原生 `DOMParser` + `pdfjs-dist`，无需 Python / LibreOffice 后端。
2. **课堂挖空（`maskMode`）采用“静态双页 / 渐进多页导出”作为默认方案**：因 `pptxgenjs` 不支持 `<p:timing>` 触发器，且 PowerPoint Mac 与 WPS 对同页嵌套触发器动画支持存在断层，默认输出「挖空提问页 + 完整揭晓页」可保证三端放映与黑白打印 100% 一致。
3. **排版内核与 `pptxgenjs@4.0.1` 源码缺陷修复（实证结论）**：
   - 25 组预设场景实测发现，PowerPoint 默认文本框边距（水平 `0.2"`、垂直 `0.1"`）会击穿 `0.93` 安全系数（水平击穿 `38.1%~90.0%`，垂直偏紧 `40.0%~68.2%`）。
   - `pptxgenjs@4.0.1` 源码核查证实 4 项陷阱：`rectRadius` 实际按英寸计算、`addText` `margin` 数组按 LRBT 顺序解析、`innerShdw` 闭合标签写死 `</a:outerShdw>` 会导致文件损坏、`theme1.xml` 硬编码“等线”且默认文本 `lang="en-US"`。
   - **落地规范**：导出层强制 `margin: 0`、`lineSpacingMultiple` 显式传递、细强调条改用直角 `rect`、全局禁阴影、`layoutEngine.ts` 安全系数收紧至 `0.90`（大写/数字 `0.68`，垂直余量 `+0.06"`），并通过 `jszip` 后处理修复 `theme1.xml` 东亚字体、全量注入 `lang="zh-CN"` + `<a:ea typeface="Microsoft YaHei"/>` 及箭头 `w="med" len="med"`。
4. **已有 `.pptx` 模板合并规范（P1）**：采用「单母版空白版式克隆 + `<p:cSld showMasterSp="0">` + 全量绝对 `<a:srgbClr>`」，规避双母版在 WPS 引发的预览/保存异常，同时防止原模板校徽遮挡与配色串色。
5. **数学公式双轨策略**：简单线性式直接采用 Unicode 上下标纯文本（100% 原生可编辑）；复杂分式/积分走独立块级 `OMML (Cambria Math) + 300 DPI PNG Fallback`（P1）。

---

## 二、R1 产品设想与交互规范

### 2.1 目标人群与排除边界
- **高中教师**：40~45 分钟模型课，重考纲规律、挖空提问、易错敲打与黑白学案打印。
- **大学教师**：90 分钟高密度理论课，重概念谱系、公式/中英术语混排与母版融入。
- **明确排除**：校园智慧黑板硬件/SDK 绑定、多租户学校后台、教研协同审批流、学生刷题后台。

### 2.2 五类教学图型与自动匹配逻辑
| 图型 | 适用场景与命中特征 | 核心版式约束 |
|---|---|---|
| `board_layout` 课堂主板书 | 存在 `boardSideNotes`（≥2 条）或完整新授课 | 左 66% 实线主板书 + 右 34% 虚线副板书（公式/警示/典例） |
| `compare_matrix` 概念辨析矩阵 | 2~5 个并列对象且要点呈 `维度：内容` | 左侧维度列 `1.68"` + 至多 5 列斑马网格 |
| `timeline_evo` 演进时间轴 | 含年代/阶段标签与时序因果 | 中央箭头主轴 + 上下交替里程碑（≤6 节点，左右硬夹紧） |
| `logic_flow` 因果/机制推导链 | 含先后步骤与 `nextLabel` 连接词 | `01..06` 编号徽章，≤4 节点单行、5~6 节点双行正交折行 |
| `hierarchy_tree` 知识层级树 | 单一母概念静态拆解（默认兜底） | 支持 `top_down` 与 `left_right` 无损切换 |

### 2.3 方向 2 反废话备课决策包（4 大模块）
1. **核心命题与知识骨架**：≤45 字本质命题 `Big Idea` + 直接驱动 16:9 矢量预览。
2. **高频认知误区与讲台纠偏话术**：误区标签 + 错法原话 + 负迁移根源 + 可口述纠偏话术（支持一键推入副板书警示卡）。
3. **课堂破题导入与阶梯提问链**：`conflict` / `case` / `history` 三类真实切入 + 2~4 阶递进追问（支持一键推入副板书例题卡）。
4. **分层随堂检测**：固定 `foundation` / `standard` / `challenge` 三档，导出完整包/学案时参考答案写入 PPT 演讲者备注，学生大屏仅见题目。

---

## 三、R2 PPTX 双向方案与跨平台兼容性矩阵（PowerPoint Win/Mac & WPS）

### 3.1 双向技术路线选型
- **导出与合并进现有 `.pptx`**：主选纯前端 **OOXML 序列化 / `pptxgenjs` 修复层 + `jszip` 宿主注入**（100% 离线，优于 Node Sidecar 与 Python `python-pptx`）。
- **解析旧 `.pptx` 再编辑**：主选纯前端 **`jszip` + 浏览器原生 `DOMParser` 三级分级解析**：
  - **L1 完全可逆**：基础预设形状、文本框、`<p:cxnSp>`、单层 `<p:grpSp>`、≤5 列简单 `<a:tbl>`。
  - **L2 半可逆**：OMML 公式、图片/`custGeom`、≥2 层嵌套组（文本进重构，复杂块保留只读或另起新页）。
  - **L3 不可逆透传**：SmartArt、图表、OLE、音视频与复杂动画原 XML + `.rels` 完整保留。

### 3.2 六大兼容性维度与降级方案
| 维度 | 跨平台失效模式 | 规避与降级规范 |
|---|---|---|
| 原生形状 | 空 `avLst` 默认弧度使细色条变歪胶囊；`algn="in"` WPS 退化；`sysDash` 跨端不一致；`innerShdw` 闭标签损坏 | `roundRect` 显式英寸半径；细条用 `rect`；边框坚持 `ctr`；虚线仅用 `dash`/`lgDash`；禁用阴影 |
| 连接符与箭头 | `bentConnector3` 自动重路由穿卡且 WPS 跨组断连；未设 `flipH/V` 致箭头反向；缺 `w/len` 尺寸漂移 | 直线归一化 + `flipH/V` 仅连顶层卡；折线用确定性开放 `custGeom`；强制写 `w="med" len="med"` |
| 分组 (`p:grpSp`) | `chOff/chExt` 不匹配导致解组飞跃；WPS 对多层嵌套组不稳定 | 严格单层扁平组 + `off===chOff` / `ext===chExt` 1:1 恒等坐标；挖空遮罩独立置于顶层 |
| 数学公式 (OMML) | 缺 `Cambria Math` 致根号/分式断裂；行内混排基线跳动；缺 Fallback 旧 WPS 空白 | 简单式用 Unicode 文本；复杂式走独立块级 `OMML + 300 DPI PNG Fallback` |
| 中文字体与换行 | 默认 `0.2"`/`0.1"` 内边距击穿估算；误传 `lineSpacing` 变绝对 pt；`spAutoFit` 撑破网格 | 强制 `margin: 0` + `lineSpacingMultiple`；安全系数 `0.90` + 大写 `0.68` + 垂直 `+0.06"`；`lang="zh-CN"` + `<a:ea>` |
| 母版与主题合并 | `schemeClr` 串色；内容版式校徽遮挡；双母版致 WPS 异常；`presentation.xml` 顺序错致损坏 | 单母版空白版式克隆 + `showMasterSp="0"` + 显式 `<p:bg>` + 绝对 `srgbClr` + 严格递增 `sldId`/`rId` |
