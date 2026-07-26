import type { ContestSnapshot, TopicDraft } from '../types.js'
import { categoryGuideForPrompt } from '../categories.js'
import type { BuiltInJudge } from '../judges.js'
import { snapshotForPrompt } from '../stats.js'

export const REPORT_FILE_NAME = process.env.REPORT_FILE_NAME || 'arena-lens-report.md'

export function buildClassifyPrompt(snapshot: ContestSnapshot): string {
  return `你是赛事作品品类标注员。只能使用下列基础品类之一（禁止自创品类）：

${categoryGuideForPrompt()}

请为每件作品标注 category，写入 ${REPORT_FILE_NAME}。
文件内容优先为纯 JSON（不要前后解释文字）；也可以包在 json 代码块中。结构必须是：

{"items":[{"id":"作品id","category":"个人生活决策","reason":"一句话"}]}

注意：category 必须与上列基础品类**完全一致**（不要加「1.」编号，不要改写别名）。

作品列表：
${snapshot.works
    .map((w, i) => `${i + 1}. id=${w.id} 《${w.title}》 ${(w.tags ?? []).join(',')} | ${w.summary.slice(0, 120)}`)
    .join('\n')}
`
}

export function buildOverviewPrompt(snapshot: ContestSnapshot): string {
  return `你是「赛场扫描仪 Arena Scan」的赛事分析师。基于下列作品集结构化数据，撰写中文 Markdown 赛场分析报告，并保存为工作区根目录文件：${REPORT_FILE_NAME}

要求：
1. 赛道/品类拥挤程度（点名扎堆方向）
2. 现有作品概况与代表性打法
3. 相对空白机会 / 机会指数解读（强调：不是获奖概率预测）
4. 创意亮点模式与差异化建议
5. 结尾给 3 条可执行选题动作

数据：
${snapshotForPrompt(snapshot)}
`
}

export function buildJuryPrompt(
  snapshot: ContestSnapshot,
  topic: TopicDraft,
  judges: BuiltInJudge[],
): string {
  const n = judges.length
  const roster = judges
    .map((j, i) => `${i + 1}. ${j.persona} —— 看${j.focus}`)
    .join('\n')
  const personaList = judges.map((j) => j.persona).join('、')
  const examplePersona = judges[0]?.persona || '数据可信官'

  return `你是赛事评审主持人。请模拟 ${n} 位评委对「用户选题草稿」打分（0-10），并写入 ${REPORT_FILE_NAME}。

评委人设（必须全部出现，persona 名称须一致；不要增加未列出的评委）：
${roster}

【重要 · 给人读的正文】
${REPORT_FILE_NAME} 的主体必须是中文 Markdown，**禁止**在正文里放 JSON / json 代码块（读者看不懂且会撑破页面）。

建议结构：
# 模拟评委报告
简短摘要（选题标题、综合分）

## 评委评分
用 Markdown 表格（三列）：| 评委 | 分数 | 理由 |
- 每位评委一行；理由控制在 40 字以内，不要写超长单行
- 分数为 0–10 数字

## 综合与分歧
说明 overall 与最大分歧（dissent）

## 修改建议
给 3 条可执行修改

【重要 · 给机器解析 · 不进读者视野】
在全文**最末尾**单独追加一行 HTML 注释（不要放进代码块、不要解释），格式严格如下：
<!--ARENA_JURY:{"scores":[{"persona":"${examplePersona}","score":7,"reason":"短理由"}],"overall":7.2,"dissent":"一句话分歧"}-->
其中 scores 必须含上述全部评委（${personaList}）；reason 同样短句。

现有赛场数据：
${snapshotForPrompt(snapshot, 35)}

用户选题：
标题：${topic.title}
简介：${topic.pitch}
数据方案：${topic.dataPlan}
是否计划接入 InfiniSynapse：${topic.usesInfini ? '是' : '否'}
`
}

export function buildChatPrompt(snapshot: ContestSnapshot, topic: TopicDraft | null, question: string): string {
  return `你是「赛场扫描仪」选题顾问。结合作品集与用户草稿，用简洁中文回答。将完整答复写入 ${REPORT_FILE_NAME}。

赛场摘要：
${snapshotForPrompt(snapshot, 25)}

当前草稿：
${topic ? `标题：${topic.title}\n简介：${topic.pitch}\n数据方案：${topic.dataPlan}\nInfini：${topic.usesInfini}` : '（尚未填写）'}

用户问题：
${question}

回答需覆盖：重合度判断、差异化突破建议、下一步最小验证。
`
}
