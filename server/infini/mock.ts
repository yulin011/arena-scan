import { randomUUID } from 'crypto'
import type { BuiltInJudge } from '../judges.js'
import type { ContestSnapshot, JudgeRound, TopicDraft } from '../types.js'
import { computeStats } from '../stats.js'

export function mockOverview(snapshot: ContestSnapshot) {
  const stats = computeStats(snapshot)
  const top = stats.crowdedCategories.slice(0, 5)
  const markdown = `# 赛场扫描仪 · 赛场概况报告（Mock）

> 模式：MOCK_AGENT。配置 \`INFINISYNAPSE_API_KEY\` 并设 \`MOCK_AGENT=false\` 可走真机。

## 1. 拥挤程度

作品数 **${stats.workCount}**，票数均值 **${stats.avgVotes}**，P90 **${stats.p90}**。

${top.map((c) => `- **${c.name}**：${c.count} 件（${Math.round(c.share * 100)}%），拥挤分 ${c.crowdScore}`).join('\n')}

## 2. 作品概况

高票代表作：${stats.workRows
    .slice(0, 5)
    .map((w) => `《${w.title}》(${w.votes})`)
    .join('、')}。

常见打法：上传出报告、联网尽调、规则层+Agent、3D/可视化叙事。

## 3. 机会指数（非中奖概率）

${stats.opportunityHints.map((h) => `- ${h}`).join('\n')}

${stats.disclaimer}

## 4. 创意亮点模式

- 自产数据闭环（仿真/日志）降低「假数据」质疑
- 可核验 taskId / 证据链提升评委信任
- 窄场景高代价决策（合同/政策/验数）比泛求职聚合更出圈

## 5. 下一步动作

1. 避开已 ≥3 件的红海品类，或明确差异化壁垒  
2. 保证公网演示 + 示例数据一键可跑  
3. 用 extras 补齐「是否真接 Infini / 数据从哪来」再交给模拟评委压一遍  
`
  return { taskId: `mock-${randomUUID()}`, markdown, mode: 'mock' as const }
}

export function mockJury(
  snapshot: ContestSnapshot,
  topic: TopicDraft,
  judges: BuiltInJudge[],
): JudgeRound {
  const stats = computeStats(snapshot)
  const crowded = stats.crowdedCategories.filter((c) => c.count >= 3).map((c) => c.name)
  const overlap = crowded.some((c) => topic.pitch.includes(c) || topic.title.includes(c))
  const hasData = topic.dataPlan.trim().length > 20
  const hasPitch = topic.pitch.trim().length > 24

  const scoreFor = (j: BuiltInJudge): { persona: string; score: number; reason: string } => {
    switch (j.id) {
      case 'data':
        return {
          persona: j.persona,
          score: hasData ? 7.5 : 5.5,
          reason: hasData ? '有数据方案雏形，需明确来源与可演示样本。' : '数据方案偏空，易被判套壳。',
        }
      case 'product':
        return {
          persona: j.persona,
          score: 7,
          reason: '5 天窗口下，需死磕一键演示包与主路径三步出结果。',
        }
      case 'creative':
        return {
          persona: j.persona,
          score: overlap ? 5 : 8,
          reason: overlap
            ? `与拥挤方向（${crowded.slice(0, 2).join('、')}）语义接近，需 sharpen 差异。`
            : '与当前高密度赛道重叠较低，有记忆点空间。',
        }
      case 'platform':
        return {
          persona: j.persona,
          score: topic.usesInfini ? 8.5 : 4.5,
          reason: topic.usesInfini ? '计划接入 InfiniSynapse，叙事贴赛。' : '未计划接 Infini，比赛一硬约束风险高。',
        }
      case 'business':
        return {
          persona: j.persona,
          score: hasPitch ? 7 : 5.5,
          reason: hasPitch ? '场景叙述尚可，需补用户从哪来、复用边界。' : '落地场景偏虚，难判断是否可带走。',
        }
      case 'narrative':
        return {
          persona: j.persona,
          score: topic.title.trim().length >= 4 && hasPitch ? 7.5 : 5.5,
          reason:
            topic.title.trim().length >= 4 && hasPitch
              ? '标题与主张能读通，可再压成一句评委友好话术。'
              : '标题或价值主张偏弱，评委扫读成本高。',
        }
      default:
        return { persona: j.persona, score: 6.5, reason: `关注：${j.focus}` }
    }
  }

  const scores = judges.map(scoreFor)
  const overall = Math.round((scores.reduce((a, s) => a + s.score, 0) / scores.length) * 10) / 10
  const sorted = [...scores].sort((a, b) => a.score - b.score)
  const dissent =
    sorted.length >= 2
      ? `最大分歧在「${sorted[0].persona}」与「${sorted[sorted.length - 1].persona}」：${sorted[0].score} vs ${sorted[sorted.length - 1].score}。`
      : '评委人数较少，分歧不明显。'
  const markdown = `# 模拟评委报告（Mock）

选题：**${topic.title}** · 综合分 **${overall}** · 上场 ${scores.length} 位评委

## 评委评分

| 评委 | 分数 | 理由 |
| --- | --- | --- |
${scores.map((s) => `| ${s.persona} | ${s.score} | ${s.reason} |`).join('\n')}

## 综合与分歧

${dissent}

## 修改建议

1. 用一句话写清「数据从哪来、分析产出什么可带走物」
2. 对照拥挤榜，写明与 Top 作品的差异点
3. 保证演示包与 taskId 核验路径
`
  return {
    scores,
    overall,
    dissent,
    taskId: `mock-${randomUUID()}`,
    mode: 'mock',
    markdown,
  }
}

export function mockChat(question: string, topic: TopicDraft | null) {
  const markdown = `# 选题顾问答复（Mock）

**问题**：${question}

**草稿**：${topic?.title || '（空）'}

## 重合度
请对照看板「拥挤品类」：若落在求职/账单/旅游聊天，重合度偏高；赛事作品集元分析、可审计核数、垂直运营复盘相对更空。

## 差异化建议
1. 数据闭环自洽（演示包/用户上传/自产）  
2. 输出可执行清单 + 可核验调用  
3. 视觉与交互形成记忆点（本产品锁定手册像素风）

## 最小验证
先加载 InfiniSynapse 演示包 → 看拥挤榜 → 用模拟评委压你的一句话选题。
`
  return { taskId: `mock-${randomUUID()}`, markdown, mode: 'mock' as const }
}
