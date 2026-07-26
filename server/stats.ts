import type { ContestSnapshot, ExtraValue, WorkItem } from './types.js'

/** 机会指数公式说明（多因子加权 · 本地确定性 · 非获奖预测） */
export const OPPORTUNITY_FORMULA = {
  title: '机会指数',
  meta: '多因子加权 · 本地确定性 · 非获奖预测',
  meaning:
    '表示该作品所在赛道的「可切入空白」：综合赛道拥挤、相对热度、能否公网体验、近期是否仍在更新。分数越高，越可能还有选题空间；不是获奖概率，也不是质量评分。',
  steps: [
    '稀疏度 42%：1 − √(本品类作品占比)，品类越挤该项越低',
    '冷热度 28%：1 / (1 + 票数÷全场 P90)，相对越「红」该项越低',
    '可体验 15%：有公网演示=1.00，未知=0.60，明确无演示=0.35',
    '活跃度 15%：近 7 日更新=0.90，8–14 日=0.80，更早=0.65，无时间=0.70',
    '合成：指数 = round(100 × 加权和)，结果钳制在 8–92',
  ],
  note: '四项权重合计 100%。品类重算或作品集变更后指数会刷新。票数取公开票数；时间取 updatedAt（最近更新，非严格首发日）。',
}

function popularity(work: WorkItem): number {
  return work.metrics?.popularity ?? work.votes ?? 0
}

/** 机会指数：可解释的多因子加权（0–100 展示） */
export function computeOpportunityIndex(input: {
  categoryCount: number
  workCount: number
  votes: number
  p90: number
  hasPublicDemo: boolean | undefined
  daysAgo: number | null
}): number {
  const n = Math.max(input.workCount, 1)
  const share = Math.min(1, input.categoryCount / n)
  /** 稀疏度：开方放大头部拥挤的惩罚曲率 */
  const sparsity = Math.max(0, 1 - Math.sqrt(share))
  const heatRatio = input.votes / Math.max(input.p90, 1)
  /** 冷热度：相对 P90 的软衰减，避免极端票数线性爆炸 */
  const coolness = 1 / (1 + heatRatio)
  const demo =
    input.hasPublicDemo === true ? 1 : input.hasPublicDemo === false ? 0.35 : 0.6
  let freshness = 0.7
  if (input.daysAgo != null) {
    if (input.daysAgo <= 7) freshness = 0.9
    else if (input.daysAgo <= 14) freshness = 0.8
    else freshness = 0.65
  }
  const raw = 0.42 * sparsity + 0.28 * coolness + 0.15 * demo + 0.15 * freshness
  return Math.max(8, Math.min(92, Math.round(100 * raw)))
}

/** 墨点停用词：功能虚词 / 叙述套话，不反映题材 */
const KEYWORD_STOP = new Set([
  '一个',
  '一款',
  '一种',
  '以及',
  '或者',
  '并且',
  '可以',
  '可能',
  '进行',
  '通过',
  '基于',
  '支持',
  '提供',
  '帮助',
  '自动',
  '完成',
  '包括',
  '用于',
  '相关',
  '我们',
  '他们',
  '用户',
  '给出',
  '生成',
  '构建',
  '实现',
  '使用',
  '利用',
  '针对',
  '面向',
  '结合',
  '汇总',
  '对接',
  '对比',
  '提示',
  '标出',
  '推荐',
  '输出',
  '导出',
  '一键',
  '今日',
  '当日',
  '近7',
  '公开',
  '开放',
  '数据',
  '分析',
  '应用',
  '系统',
  '平台',
  '功能',
  '报告',
  '简报',
  '清单',
  '建议',
  '助手',
  '工具',
  '演示',
  '样本',
  '信息',
  '内容',
  '问题',
  '方式',
  '能力',
  '核心',
  '价值',
  '主要',
  '其他',
  '等',
  '的',
  '了',
  '和',
  '与',
  '及',
  '对',
  '在',
  '为',
  '从',
  '将',
  '把',
  '被',
  '让',
  '使',
  '并',
  '也',
  '都',
  '就',
  '还',
  '很',
  '更',
  '最',
  '已',
  '未',
  '无',
  '有',
  '不',
  '可',
  '会',
  '能',
  '需',
  '要',
  '该',
  '其',
  '各',
  '每',
  '多',
  '少',
  '上',
  '下',
  '中',
  '内',
  '外',
  '后',
  '前',
  '时',
  '后',
  '等',
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'into',
  'your',
  'our',
  'app',
  'web',
  'ai',
])

const MAX_KEYWORD_LEN = 6
const MIN_KEYWORD_COUNT = 2
const TOP_KEYWORD_LIMIT = 12

function isMostlyCjk(s: string): boolean {
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length
  return cjk >= Math.ceil(s.length * 0.5)
}

const CJK_STOPS = [...KEYWORD_STOP]
  .filter((w) => /[\u4e00-\u9fff]/.test(w) && w.length >= 2)
  .sort((a, b) => b.length - a.length)

/** 用停用词切开连续中文，只在剩余片段上抽 2/3 字，避免「开放数据→放数」 */
function cjkFragments(run: string): string[] {
  let s = run
  for (const stop of CJK_STOPS) {
    if (!s.includes(stop)) continue
    s = s.split(stop).join('\0')
  }
  return s.split('\0').filter((p) => p.length >= 2)
}

function gramsFromCjk(run: string, into: string[]) {
  for (const frag of cjkFragments(run)) {
    for (const n of [2, 3] as const) {
      if (frag.length < n) continue
      // 片段本身刚好是 2/3 字时整段收录；更长则滑窗
      if (frag.length === n) {
        if (!KEYWORD_STOP.has(frag)) into.push(frag)
        continue
      }
      for (let i = 0; i <= frag.length - n; i++) {
        const gram = frag.slice(i, i + n)
        if (KEYWORD_STOP.has(gram)) continue
        if (/^[与及和的了在为把被]$/.test(gram[0]!) || /[与及和的了在为把被]$/.test(gram)) continue
        into.push(gram)
      }
    }
  }
}

function tokenizeTitleHeavy(title: string, summary: string): string[] {
  const out: string[] = []
  const blob = `${title} ${summary}`.toLowerCase()

  for (const m of blob.matchAll(/[a-z][a-z0-9_-]{1,15}/g)) {
    const w = m[0]
    if (!KEYWORD_STOP.has(w) && w.length >= 2 && w.length <= 16) out.push(w)
  }

  // 中文：标题全抽；摘要只抽，且后续靠频次过滤
  for (const run of title.toLowerCase().match(/[\u4e00-\u9fff]+/g) || []) {
    gramsFromCjk(run, out)
  }
  for (const run of summary.toLowerCase().match(/[\u4e00-\u9fff]+/g) || []) {
    gramsFromCjk(run, out)
  }
  return out
}

/** 若短词只是更长短语的碎片且频次不高，则丢掉 */
function suppressSubstrings(entries: [string, number][]): [string, number][] {
  return entries.filter(([word, count]) => {
    if (!isMostlyCjk(word) || word.length >= 4) return true
    for (const [other, oc] of entries) {
      if (other === word || other.length <= word.length) continue
      if (other.includes(word) && oc >= count * 0.5) return false
    }
    return true
  })
}

function collectKeywords(works: WorkItem[]): { word: string; count: number }[] {
  const keywordCount = new Map<string, number>()

  for (const w of works) {
    // 只从原始标题/简介统计；标签是同步时后打的启发式，不进墨点
    const seen = new Set<string>()
    for (const tok of tokenizeTitleHeavy(w.title, w.summary || '')) {
      if (tok.length > MAX_KEYWORD_LEN) continue
      if (isMostlyCjk(tok) && tok.length > 4) continue
      seen.add(tok)
    }
    for (const word of seen) {
      keywordCount.set(word, (keywordCount.get(word) ?? 0) + 1)
    }
  }

  const filtered = suppressSubstrings(
    [...keywordCount.entries()].filter(([, count]) => count >= MIN_KEYWORD_COUNT),
  )

  return filtered
    .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0], 'zh'))
    .slice(0, TOP_KEYWORD_LIMIT)
    .map(([word, count]) => ({ word, count }))
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function parseUpdated(iso?: string): Date | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  return new Date(t)
}

function daysBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((a.getTime() - b.getTime()) / 86_400_000))
}

export function computeStats(snapshot: ContestSnapshot) {
  const works = snapshot.works
  const n = works.length
  const now = new Date()
  const votes = works.map(popularity).sort((a, b) => a - b)
  const sumVotes = votes.reduce((a, b) => a + b, 0)
  const avgVotes = n ? sumVotes / n : 0
  const p50 = n ? votes[Math.floor((n - 1) * 0.5)] : 0
  const p90 = n ? votes[Math.floor((n - 1) * 0.9)] : 0
  const maxVotes = n ? Math.max(...works.map(popularity), 1) : 1

  const categoryCount = new Map<string, number>()
  const tagCount = new Map<string, number>()
  const sourceCount = new Map<string, number>()
  let withDemo = 0
  let mentionsInfini = 0
  let richViz = 0
  let exposesTaskId = 0
  let officialCount = 0
  let withUpdatedAt = 0

  const freshness = { d3: 0, d7: 0, d14: 0, older: 0, unknown: 0 }
  const dayMap = new Map<string, { count: number; votes: number }>()

  type Timed = {
    id: string
    title: string
    votes: number
    category: string
    updatedAt: string
    daysAgo: number
    relativeOpportunity: number
  }
  const timed: Timed[] = []

  for (const w of works) {
    const cat = String(w.category || w.extras?.category_guess || '其他')
    categoryCount.set(cat, (categoryCount.get(cat) ?? 0) + 1)
    for (const t of w.tags ?? []) tagCount.set(t, (tagCount.get(t) ?? 0) + 1)

    const src = String(w.extras?.data_source_type || 'unknown')
    sourceCount.set(src, (sourceCount.get(src) ?? 0) + 1)
    if (w.extras?.has_public_demo === true) withDemo += 1
    if (w.extras?.mentions_infinisynapse === true) mentionsInfini += 1
    if (w.extras?.has_3d_or_rich_viz === true) richViz += 1
    if (w.extras?.exposes_task_id === true) exposesTaskId += 1
    if (w.extras?.is_official === true) officialCount += 1

    const updated = parseUpdated(w.updatedAt)
    if (!updated) {
      freshness.unknown += 1
    } else {
      withUpdatedAt += 1
      const ago = daysBetween(now, updated)
      if (ago <= 3) freshness.d3 += 1
      else if (ago <= 7) freshness.d7 += 1
      else if (ago <= 14) freshness.d14 += 1
      else freshness.older += 1

      const key = dayKey(updated)
      const bucket = dayMap.get(key) || { count: 0, votes: 0 }
      bucket.count += 1
      bucket.votes += popularity(w)
      dayMap.set(key, bucket)
    }
  }

  const crowdedCategories = [...categoryCount.entries()]
    .map(([name, count]) => ({
      name,
      count,
      share: n ? count / n : 0,
      crowdScore: Math.min(100, Math.round((count / Math.max(n, 1)) * 100 + (count >= 3 ? 15 : 0))),
    }))
    .sort((a, b) => b.count - a.count)

  const topKeywords = collectKeywords(works)

  const topTags = [...tagCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([tag, count]) => ({ tag, count }))

  const sparseCategories = crowdedCategories.filter((c) => c.count === 1).map((c) => c.name)

  const opportunityHints = [
    ...sparseCategories.slice(0, 5).map((c) => `「${c}」目前仅 1 件，相对拥挤度低`),
    ...crowdedCategories
      .filter((c) => c.count >= 3)
      .slice(0, 3)
      .map((c) => `「${c.name}」已有 ${c.count} 件（占 ${Math.round(c.share * 100)}%），硬撞需强差异化`),
  ]

  if (freshness.d7 + freshness.d3 >= Math.ceil(n * 0.35) && n >= 5) {
    opportunityHints.unshift(`近 7 日有 ${freshness.d3 + freshness.d7} 件作品有更新，赛场仍在活跃冲刺`)
  } else if (freshness.older >= Math.ceil(n * 0.5) && withUpdatedAt >= 5) {
    opportunityHints.unshift(`过半数作品超过 14 日未更新，可关注「存量高票」与「新空档」两端`)
  }

  const workRows = works
    .map((w) => {
      const pop = popularity(w)
      const cat = String(w.category || w.extras?.category_guess || '其他')
      const catCount = categoryCount.get(cat) ?? 1
      const updated = parseUpdated(w.updatedAt)
      const daysAgo = updated ? daysBetween(now, updated) : null
      const demoRaw = w.extras?.has_public_demo
      const hasPublicDemo =
        demoRaw === true ? true : demoRaw === false ? false : undefined
      const opp = computeOpportunityIndex({
        categoryCount: catCount,
        workCount: n,
        votes: pop,
        p90,
        hasPublicDemo,
        daysAgo,
      })
      if (updated && w.updatedAt && daysAgo != null) {
        timed.push({
          id: w.id,
          title: w.title,
          votes: pop,
          category: cat,
          updatedAt: w.updatedAt,
          daysAgo,
          relativeOpportunity: opp,
        })
      }
      return {
        id: w.id,
        title: w.title,
        votes: pop,
        category: cat,
        relativeOpportunity: opp,
        url: w.url,
        extras: w.extras ?? {},
        updatedAt: w.updatedAt,
        daysAgo,
      }
    })
    .sort((a, b) => b.votes - a.votes)

  const sortedDays = [...dayMap.keys()].sort()
  const calendarDays: { date: string; count: number; votes: number }[] = []
  if (sortedDays.length) {
    const end = new Date(sortedDays[sortedDays.length - 1] + 'T12:00:00Z')
    const startCandidate = new Date(sortedDays[0] + 'T12:00:00Z')
    const span = daysBetween(end, startCandidate)
    const windowStart = new Date(end)
    windowStart.setUTCDate(windowStart.getUTCDate() - Math.min(20, Math.max(span, 6)))
    for (let d = new Date(windowStart); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const key = dayKey(d)
      const b = dayMap.get(key) || { count: 0, votes: 0 }
      calendarDays.push({ date: key, count: b.count, votes: b.votes })
    }
  }

  const maxDayCount = Math.max(...calendarDays.map((d) => d.count), 1)

  const freshnessBars = [
    { key: 'd3', label: '≤3 日', count: freshness.d3 },
    { key: 'd7', label: '4–7 日', count: freshness.d7 },
    { key: 'd14', label: '8–14 日', count: freshness.d14 },
    { key: 'older', label: '>14 日', count: freshness.older },
    { key: 'unknown', label: '无时间', count: freshness.unknown },
  ]

  const scatter = timed.map((t) => ({
    id: t.id,
    title: t.title,
    votes: t.votes,
    daysAgo: t.daysAgo,
    x: Math.min(100, (t.daysAgo / 21) * 100),
    y: Math.min(100, (t.votes / maxVotes) * 100),
    category: t.category,
  }))

  const freshHot = [...timed]
    .filter((t) => t.daysAgo <= 7)
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 4)
    .map((t) => ({ id: t.id, title: t.title, votes: t.votes, daysAgo: t.daysAgo, tag: '新且热' as const }))

  const stalePopular = [...timed]
    .filter((t) => t.daysAgo > 14)
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 4)
    .map((t) => ({ id: t.id, title: t.title, votes: t.votes, daysAgo: t.daysAgo, tag: '旧而红' as const }))

  const sourceMix = [...sourceCount.entries()]
    .map(([name, count]) => ({ name, count, share: n ? count / n : 0 }))
    .sort((a, b) => b.count - a.count)

  const structure = {
    withDemo,
    demoRate: n ? withDemo / n : 0,
    mentionsInfini,
    richViz,
    exposesTaskId,
    officialCount,
    playerCount: Math.max(0, n - officialCount),
    withUpdatedAt,
    updatedCoverage: n ? withUpdatedAt / n : 0,
  }

  const voteOppScatter = workRows.map((w) => ({
    id: w.id,
    title: w.title,
    votes: w.votes,
    opportunity: w.relativeOpportunity,
    x: Math.min(100, (w.votes / maxVotes) * 100),
    y: w.relativeOpportunity,
    category: w.category,
  }))

  return {
    workCount: n,
    sumVotes,
    avgVotes: Math.round(avgVotes * 10) / 10,
    p50,
    p90,
    crowdedCategories,
    topKeywords,
    topTags,
    opportunityHints,
    workRows,
    disclaimer: '机会指数反映赛道拥挤、相对热度与可体验性，不是获奖概率预测。时间取自 updatedAt（最近更新）。',
    opportunityFormula: OPPORTUNITY_FORMULA,
    time: {
      note: '横轴/分层均基于作品 updatedAt（最近更新），非严格首次提交日。',
      calendar: calendarDays,
      maxDayCount,
      freshnessBars,
      freshness,
      recent7: freshness.d3 + freshness.d7,
      scatter,
      maxVotes,
      freshHot,
      stalePopular,
    },
    structure,
    sourceMix,
    voteOppScatter,
  }
}

export function judgingExtras(
  work: WorkItem,
  defs: ContestSnapshot['extraFieldDefs'],
): Record<string, ExtraValue> {
  const out: Record<string, ExtraValue> = {}
  const judgingKeys = new Set((defs ?? []).filter((d) => d.forJudging).map((d) => d.key))
  for (const [k, v] of Object.entries(work.extras ?? {})) {
    if (judgingKeys.size === 0 || judgingKeys.has(k)) out[k] = v
  }
  return out
}

export function snapshotForPrompt(snapshot: ContestSnapshot, limit = 40): string {
  const stats = computeStats(snapshot)
  const lines = snapshot.works.slice(0, limit).map((w, i) => {
    const je = judgingExtras(w, snapshot.extraFieldDefs)
    return `${i + 1}. 《${w.title}》票=${popularity(w)} 标签=${(w.tags ?? []).join('/') || '-'} extras=${JSON.stringify(je)}\n   简介：${w.summary.slice(0, 160)}`
  })
  return [
    `赛事：${snapshot.title}`,
    `作品数：${stats.workCount}，票数均值 ${stats.avgVotes}，P90 ${stats.p90}`,
    `拥挤赛道：${stats.crowdedCategories
      .slice(0, 8)
      .map((c) => `${c.name}×${c.count}`)
      .join('；')}`,
    `时间：近7日更新 ${stats.time.recent7} 件；有 updatedAt ${stats.structure.withUpdatedAt}/${stats.workCount}`,
    `机会提示：${stats.opportunityHints.join('；')}`,
    '作品清单：',
    ...lines,
  ].join('\n')
}
