---
name: infinisynapse-dev
description: >-
  Develops and integrates InfiniSynapse Server API / Agent tasks for this contest
  project (Arena Scan / 赛场扫描仪). Use when writing or changing InfiniSynapse
  calls, BFF routes, prompts, task polling/SSE, mock agent, API keys, data
  sources, RAG, Partner SSO, or any vibe-coding integration. Also use when
  designing or implementing frontend visual style for this project — must
  generate multiple image mockups for user approval before coding UI chrome.
---

# InfiniSynapse 开发与本项目 UI 视觉门禁

本仓库参赛应用基于 InfiniSynapse。**凡涉及 InfiniSynapse 的开发任务，必须先查官方文档与官方示例，禁止凭记忆硬写接口。** 凡涉及前端页面样式与风格，必须先出图多方案确认，再写样式代码。

## 硬性门禁（必须遵守）

### A. InfiniSynapse 相关

开始写/改任何 InfiniSynapse 相关代码前，按顺序执行：

1. **查阅官方文档索引**  
   https://infinisynapse.cn/zh/docs  
   按任务打开对应子文档（URL 含空格，需编码），至少覆盖与任务相关的条目：
   - [InfiniSynapse Server API Reference](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Server%20API%20Reference)
   - [InfiniSynapse Vibe Coding Guide](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Vibe%20Coding%20Guide)
   - [InfiniSynapse Existing Product Integration Playbook](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Existing%20Product%20Integration%20Playbook)
   - 按需：[Connect Data Sources and Knowledge Base](https://infinisynapse.cn/zh/docs/Connect%20Data%20Sources%20and%20Knowledge%20Base)、[Partner SSO](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Partner%20SSO%20Integration%20Guide)、[CLI API](https://infinisynapse.cn/zh/docs/InfiniSynapse%20CLI%20API%20Reference)

2. **对照官方开发示例仓库**  
   https://github.com/chaozwn/infini_app  
   - Web 骨架优先看 `web-demo/`（鉴权 → 提交 Agent → 轮询结果）  
   - 参考实现：`web-demo/lib/agent-client.ts`  
   - 需要小程序形态时再看 `exam-mini/`、`shoping-mini/`

3. **在回复或提交说明中简要写明**：本次依据了哪几篇文档 / 示例文件的哪条调用链（便于核对，勿大段粘贴文档）。

文档与示例冲突时：**以官网当前文档为准**，示例仅作工程骨架参考。

### B. 前端页面样式与风格

只要任务涉及**页面视觉风格、布局气质、配色、像素风主题、关键屏 UI**（不仅改文案/逻辑）：

1. **先用图像生成给出 ≥3 个视觉方案**（大厅 / 赛场看板 / 选题工坊至少覆盖将要改的那一屏），附简短推荐与理由。  
2. **等用户明确选定或给出修改意见后**，再写 CSS/组件样式或大改布局。  
3. 禁止在未确认风格前直接「定死」全局主题并大面积落地。

本产品约定方向：**像素风 Web**；具体调性（色板、密度、HUD vs 卡牌）仍须出图确认。

## 架构原则（来自官方示例，开发时保持）

应用 = 入口 / 交互层；InfiniSynapse = 智能执行层。

```text
前端 → 本项目 BFF（鉴权、拼 Prompt、保管 Key）
     → InfiniSynapse Server API（newTask / 工作区 / 预览文件）
     → 前端渲染 Markdown 报告 + 展示可核验 taskId
```

**安全**

- `INFINISYNAPSE_API_KEY` **只放服务端**环境变量，永不下发浏览器。  
- 前端只持有本应用会话 Token。  
- 默认支持 `MOCK_AGENT=true` 零密钥跑通；真机再关 Mock。  
- 日志不得打印完整 Key。

## 推荐调用链（与 infini_app web-demo 同构）

```text
1. 会话登录（本应用） → 拿到会话 token
2. BFF 组装 Prompt → POST {SERVER}/api/ai/message  type=newTask
3. 轮询 getTaskWorkspace / previewFile（或文档要求的 SSE 事件流）
4. 前端渲染约定结果文件（如 arena-lens-report.md）+ 展示 taskId
```

请求头惯例（以实现前查阅的 Server API 文档为准）：

```http
Authorization: Bearer <INFINISYNAPSE_API_KEY>
Content-Type: application/json
x-lang: zh_CN
```

能力开关在 `autoApprovalSettings` 中按文档启用（数据库 / RAG / 联网等）；本项目以**作品集结构化分析 + 报告**为主，按需开启。

## 本项目业务触点（赛场扫描仪 / Arena Scan）

| 能力 | InfiniSynapse 用法倾向 |
|------|------------------------|
| 赛道拥挤 / 作品概况 / 机会指数 | 作品表进 Prompt 或数据源 → 长任务报告 |
| 模拟评委多 Agent | 可用一次 Prompt 内多角色，或多次任务；结果结构化后由前端展示 |
| 对话选题建议 | 绑定当前作品集 + 选题草稿上下文；走 BFF，不把 Key 暴露前端 |
| 演示包 | 内置 InfiniSynapse gallery 快照；无 Key 时用 Mock 同构产物 |

本地确定性统计（票数分位、标签频次）可在应用内算；**深度叙事与评委长文**交给 InfiniSynapse。

## 开发检查清单

- [ ] 已打开并阅读本次相关的官网文档页  
- [ ] 已对照 `chaozwn/infini_app` 的 `web-demo` 调用方式  
- [ ] Key 仅服务端；有 Mock 降级  
- [ ] 页面展示可核验 `taskId`（真机模式）  
- [ ] 约定结果文件名，轮询/预览逻辑与之一致  
- [ ] 若改 UI 风格：已出 ≥3 图且用户已确认  

## 更多

- 文档链接速查与任务→文档映射：[reference.md](reference.md)
