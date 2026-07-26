# InfiniSynapse 文档与示例速查

官方文档索引：https://infinisynapse.cn/zh/docs  
官方示例仓库：https://github.com/chaozwn/infini_app

## 任务 → 优先阅读

| 你在做什么 | 先读 |
|------------|------|
| newTask / 工作区 / 预览文件 / 鉴权头 | [Server API Reference](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Server%20API%20Reference) + `infini_app/web-demo` |
| 参赛接入、产品集成步骤 | [Vibe Coding Guide](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Vibe%20Coding%20Guide) + [Existing Product Integration Playbook](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Existing%20Product%20Integration%20Playbook) |
| 数据源、知识库、Excel/DB | [Connect Data Sources and Knowledge Base](https://infinisynapse.cn/zh/docs/Connect%20Data%20Sources%20and%20Knowledge%20Base) |
| 用户级登录 / Partner Key | [Partner SSO Integration Guide](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Partner%20SSO%20Integration%20Guide) |
| 静默开通 | [Partner Silent Provisioning Guide](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Partner%20Silent%20Provisioning%20Guide) |
| CLI / agent_infini | [CLI API Reference](https://infinisynapse.cn/zh/docs/InfiniSynapse%20CLI%20API%20Reference) |
| 私有部署 | [Private Deployment Guide](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Private%20Deployment%20Guide) |

完整侧栏（文档站）：

- Chrome Plugin Install  
- Connect Data Sources and Knowledge Base  
- InfiniSynapse CLI API Reference  
- InfiniSynapse Existing Product Integration Playbook  
- InfiniSynapse Partner Silent Provisioning Guide  
- InfiniSynapse Partner SSO Integration Guide  
- InfiniSynapse Private Deployment Guide  
- InfiniSynapse Server API Reference  
- InfiniSynapse Vibe Coding Guide  
- WeChat Mini Program Phone Account Binding Guide  

## infini_app 目录要点

| 路径 | 用途 |
|------|------|
| `web-demo/` | Next.js 最小骨架：登录 → 提交任务 → 轮询 Markdown |
| `web-demo/lib/agent-client.ts` | Server API 客户端参考实现 |
| `exam-mini/` | 小程序业务 UI 参考（高考选校） |
| `shoping-mini/` | 小程序登录 + 引导参考（省钱比价） |

本地跑通示例：

```bash
cd web-demo
cp .env.example .env.local
npm install
npm run dev
# http://localhost:3010
```

真机环境变量（名称以示例仓库 `.env.example` 为准）：`MOCK_AGENT`、`INFINISYNAPSE_API_KEY`、`INFINISYNAPSE_SERVER` 等。

## 抓取文档时注意

子文档 URL 形如：

`https://infinisynapse.cn/zh/docs/InfiniSynapse%20Server%20API%20Reference`

标题含空格，请求时必须 URL 编码。若页面为 SPA，用浏览器工具或编码后的直链获取正文，再实现。
