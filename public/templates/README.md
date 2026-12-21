# 学科外置模板库（`public/templates/`）

为了保持主程序轻量极速，默认只内置 1 套核心示例（《归谬排除法：真假话排名逻辑推理》），其余不同学段、不同学科的示范模板均放在本文件夹内，网页仅在点击切换时按需加载。

## 目录结构
- `high-school/`：高中各学科模板（物理、生物、历史……）
- `university/`：大学各学科模板（财务管理、计算机/AI……）
- `index.json`：模板清单索引

## 如何添加你自己的课程模板？
1. 在网页右上角点 **「导出 PPTX ▾ → 保存工程 (.json)」** 得到一份 `.json` 文件；
2. 把该文件放进 `public/templates/high-school/` 或 `public/templates/university/`（也可以新建自己的学科子目录）；
3. 在 `public/templates/index.json` 的 `templates` 数组里照抄新增一条记录，刷新页面即可在左上角直接点选使用！
