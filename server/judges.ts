/** 内置评委名册：人设与关注点固定，用户只选是否上场 */

export type BuiltInJudge = {
  id: string
  persona: string
  focus: string
  tag: string
}

export const BUILTIN_JUDGES: BuiltInJudge[] = [
  {
    id: 'data',
    persona: '数据可信官',
    focus: '数据闭环、可核验性、是否空心套壳',
    tag: '数据',
  },
  {
    id: 'product',
    persona: '产品完成度官',
    focus: '演示路径、公网可体验、交付物完整度',
    tag: '产品',
  },
  {
    id: 'creative',
    persona: '创意差异官',
    focus: '与现有作品撞车程度、记忆点',
    tag: '创意',
  },
  {
    id: 'platform',
    persona: '平台贴合官',
    focus: '是否真正发挥 InfiniSynapse / 数据分析底座',
    tag: '平台',
  },
  {
    id: 'business',
    persona: '商业落地官',
    focus: '真实场景、用户获取、是否可扩展复用',
    tag: '落地',
  },
  {
    id: 'narrative',
    persona: '叙事表达官',
    focus: '标题与故事线、评委可读性、一句话价值主张',
    tag: '叙事',
  },
]

export const DEFAULT_JUDGE_IDS = ['data', 'product', 'creative', 'platform'] as const
export const MIN_JUDGES = 2
export const MAX_JUDGES = 6

const byId = new Map(BUILTIN_JUDGES.map((j) => [j.id, j]))

/** 解析请求中的评委 id；非法或过少时回退默认四人组 */
export function resolveJudges(rawIds: unknown): BuiltInJudge[] {
  const ids = Array.isArray(rawIds)
    ? rawIds.map((x) => String(x)).filter((id) => byId.has(id))
    : []
  const unique: string[] = []
  for (const id of ids) {
    if (!unique.includes(id)) unique.push(id)
  }
  const picked = unique
    .slice(0, MAX_JUDGES)
    .map((id) => byId.get(id)!)
    .filter(Boolean)
  if (picked.length < MIN_JUDGES) {
    return DEFAULT_JUDGE_IDS.map((id) => byId.get(id)!)
  }
  return picked
}
