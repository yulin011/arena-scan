# 赛场扫描仪（Arena Scan）设计规格

> 原名「赛场透镜 / Arena Lens」。现品牌：**赛场扫描仪** · Slogan：分析赛场数据，看清拥挤态势，辅助参赛选题。

日期：2026-07-26  
状态：已确认并进入实现

## 产品

像素手册风 Web 应用：导入/演示赛事作品集 → 确定性拥挤分析 → InfiniSynapse 深度报告 / 多评委 / 选题对话。  
视觉硬约束：`design/visual/VISUAL-CONSTRAINTS.md`。

## Schema

- 核心：`title`, `summary`, `url?`, `votes?`, `tags[]?`
- `metrics?` 归一指标
- `extras` 扩展袋 + 赛事级 `extraFieldDefs`（`forJudging` 控制是否注入评委）

## InfiniSynapse

- 文档：https://infinisynapse.cn/zh/docs （Server API / Vibe Coding）
- 示例：https://github.com/chaozwn/infini_app `web-demo`
- 调用链：BFF → `POST /api/ai/message` newTask → 轮询 workspace / previewFile
- 产物：`arena-lens-report.md`；Key 仅服务端；默认 Mock

## 页面

大厅 → 赛场看板 → 选题工坊 → 报告页
