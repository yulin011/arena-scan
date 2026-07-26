import type { ContestSnapshot, WorkItem } from './types.js'

/** 跨赛事通用的基础品类（看板拥挤度只按这些聚合） */
export const BASE_CATEGORIES = [
  '个人生活决策',
  '职场与生涯',
  '经营与增长运营',
  '专业数据与可信核验',
  '垂直行业分析',
  '科研与知识工具',
  '轻测评与内容娱乐',
  '其他',
] as const

export type BaseCategory = (typeof BASE_CATEGORIES)[number]

const RULES: { category: BaseCategory; keywords: string[] }[] = [
  {
    category: '专业数据与可信核验',
    keywords: ['验数', '核查', '审计', '口径', '可信', '数鉴', '不出域', '联邦', '勾稽', '证据链', 'taskid'],
  },
  {
    category: '职场与生涯',
    keywords: ['求职', '简历', 'offer', '尽调', '入职', '仲裁', '赔偿', '就业', '跳槽', '职牌', '薪资行情'],
  },
  {
    category: '经营与增长运营',
    keywords: ['运营', 'seo', '补货', '售卖', '增长', '投放', '私域', '开源', 'github', '周报', '复盘', 'pm', '产品经理'],
  },
  {
    category: '垂直行业分析',
    keywords: ['医疗', '健康', '金融', '股票', '财报', '工业', '制造', '3d打印', '政策', '一人公司', 'opc', '装修合同'],
  },
  {
    category: '科研与知识工具',
    keywords: ['期刊', '投稿', '科研', '论文', 'openreview', '专家', '错题', '辅学', '知识库'],
  },
  {
    category: '个人生活决策',
    keywords: ['账单', '消费', '理财性格', '租房', '通勤', '旅游', '本地生活', '排队', '餐厅', '退休', 'fire', '比价'],
  },
  {
    category: '轻测评与内容娱乐',
    keywords: ['性格', '测评', '明朝', '历史', '百科', '屏时', '球星卡', '表情包', '占卜'],
  },
]

export function heuristicClassify(work: WorkItem): BaseCategory {
  const text = `${work.title} ${work.summary} ${(work.tags ?? []).join(' ')} ${JSON.stringify(work.extras ?? {})}`.toLowerCase()
  let best: BaseCategory = '其他'
  let bestScore = 0
  for (const rule of RULES) {
    let score = 0
    for (const kw of rule.keywords) {
      if (text.includes(kw.toLowerCase())) score += 1
    }
    if (score > bestScore) {
      bestScore = score
      best = rule.category
    }
  }
  return best
}

/** 写入基础品类；保留旧 category_guess 到 extras.legacy_category 便于对照 */
export function applyHeuristicCategories(snapshot: ContestSnapshot): ContestSnapshot {
  const works = snapshot.works.map((w) => {
    const legacy = w.extras?.category_guess
    const category = heuristicClassify(w)
    return {
      ...w,
      category,
      extras: {
        ...w.extras,
        ...(legacy !== undefined && legacy !== category ? { legacy_category: legacy } : {}),
        category_guess: category,
        category_source: 'heuristic',
      },
    }
  })
  return { ...snapshot, works, workCount: works.length }
}

export function categoryGuideForPrompt(): string {
  return BASE_CATEGORIES.map((c, i) => `${i + 1}. ${c}`).join('\n')
}
