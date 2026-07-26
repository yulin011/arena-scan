# 赛场扫描仪 · Arena Scan

像素手册风赛事作品集分析工具：拥挤度监测、机会提示、InfiniSynapse 深度报告、多评委模拟、选题对话。

**Slogan：** 分析赛场数据，看清拥挤态势，辅助参赛选题。

## 目录

```text
├── design/visual/          # 视觉硬约束与锁定参考图
├── data/demo/              # InfiniSynapse 演示包与 CSV 样例
├── server/                 # Express BFF + InfiniSynapse 客户端
├── src/                    # React 前端
├── docs/superpowers/       # 设计规格
└── .cursor/skills/         # InfiniSynapse 开发 skill
```

## 本地运行

```bash
cp .env.example .env
npm install
npm run dev
```

- 前端：http://127.0.0.1:5173  
- API：http://127.0.0.1:8787  

默认 `MOCK_AGENT=true`。接入真机见 **[docs/SETUP-INFINI.md](docs/SETUP-INFINI.md)**（自行创建 API Key 写入 `.env`，**不要把 Key 发给任何人/聊天**）。

## 品类

看板拥挤度按 8 大基础品类聚合；启发式 / Infini 自动归类。扩展字段（extras）供评委与深度分析使用，赛场页不对用户展示原始键名。

## 演示数据

- 官方：`data/demo/infinisynapse-gallery.json`
- 另赛：`data/demo/opencity-data-cup/`（contest.json + works.csv）
