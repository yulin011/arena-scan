# 接入 InfiniSynapse（你需要做的事）

依据官方 [Vibe Coding Guide](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Vibe%20Coding%20Guide) 与 [Server API](https://infinisynapse.cn/zh/docs/InfiniSynapse%20Server%20API%20Reference)。

## 不要把 API Key 发给聊天 / Cursor

Key 只写进本机 `.env`，不要贴到对话里。

## 步骤

1. 注册并登录 https://app.infinisynapse.cn/tasks  
2. 左下角齿轮 → **API Key Management** → **Create API Key**  
3. 复制 `sk-` 开头的 Key  
4. 编辑项目根目录 `.env`：

```env
MOCK_AGENT=false
INFINISYNAPSE_API_KEY=sk-你的密钥
INFINISYNAPSE_SERVER=https://app.infinisynapse.cn
```

5. 重启 `npm run dev`  
6. 打开应用：深度报告 / 模拟评委 / 对话 /（可选）重新归类 → 会走 InfiniSynapse Agent  
7. 在 https://app.infinisynapse.cn/tasks 左侧任务列表可核验真实 `taskId`

额度不够时在控制台右上角查看/充值；比赛注册通常送积分。

## Mock 为什么存在

| 模式 | 何时 | 作用 |
|------|------|------|
| `MOCK_AGENT=true`（默认） | 无 Key / 联调 UI | 同构假报告，保证演示闭环 |
| `MOCK_AGENT=false` + Key | 正式参赛调用 | 真实 `newTask`，可后台核验 |

**不是**另接 ChatGPT/通义等外部大模型。InfiniSynapse 本身就是赛事要求的 Agent 底座（与 BillLens、FORGE·X、infini_app 相同路径）。

## Agent 怎么实现（和其他选手一致）

```text
你的前端 → 本项目 BFF（保管 Key）→ InfiniSynapse Server API
  POST /api/ai/message  type=newTask
  轮询 getTaskWorkspace / previewFile
  展示 Markdown + taskId
```

参考：[chaozwn/infini_app](https://github.com/chaozwn/infini_app) 的 `web-demo`。
