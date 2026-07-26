import { DEMO_ARENA_ID } from './gallerySync.js'
import type { ContestInfo, ContestSnapshot, WorkItem } from './types.js'

export const CONTEST_REQUIRED = ['name', 'theme', 'description', 'officialUrl', 'startAt', 'endAt'] as const

export const OFFICIAL_CONTEST_INFO: ContestInfo = {
  name: 'InfiniSynapse Vibe Coding',
  shortName: 'Vibe Coding',
  theme: '泛数据分析应用开发',
  description:
    '用 InfiniSynapse 构建可演示的数据分析应用：监测赛场、挖掘空白机会、辅助差异化选题。',
  officialUrl: 'https://infinisynapse.cn/contest/vibe-coding',
  organizer: 'InfiniSynapse',
  startAt: '2026-07-01',
  endAt: '2026-07-31',
  rulesSummary: '截止前可迭代更新作品；需体现数据分析与 InfiniSynapse 能力。',
  judgeCriteria: ['数据可信', '产品完成度', '创意差异', '平台贴合'],
  notes: '默认官方赛场，由长廊同步维护，不可用户导入覆盖。',
}

export function emptyContestInfo(): ContestInfo {
  return {
    name: '',
    shortName: '',
    theme: '',
    description: '',
    officialUrl: '',
    organizer: '',
    startAt: '',
    endAt: '',
    rulesSummary: '',
    judgeCriteria: [],
    notes: '',
  }
}

export function isContestReady(info?: ContestInfo | null): boolean {
  if (!info) return false
  return CONTEST_REQUIRED.every((k) => String(info[k] || '').trim().length > 0)
}

export function isWorksReady(works?: WorkItem[]): boolean {
  return Array.isArray(works) && works.length >= 1
}

export function canEnterArena(arena: ContestSnapshot): boolean {
  if (arena.type === 'official') return isWorksReady(arena.works) && isContestReady(arena.contestInfo)
  return isContestReady(arena.contestInfo) && isWorksReady(arena.works)
}

export function normalizeArena(raw: ContestSnapshot): ContestSnapshot {
  const isOfficial =
    raw.type === 'official' || raw.id === DEMO_ARENA_ID || raw.source === 'demo_infinisynapse'
  const type = isOfficial ? ('official' as const) : ('user' as const)
  let contestInfo = raw.contestInfo ?? null
  if (isOfficial) {
    contestInfo = { ...OFFICIAL_CONTEST_INFO, ...(contestInfo || {}) }
  }
  const name = (raw.name || raw.title || contestInfo?.name || '未命名赛场').trim()
  const title = (contestInfo?.name || raw.title || name).trim()
  const works = Array.isArray(raw.works) ? raw.works : []
  return {
    ...raw,
    type,
    name,
    title,
    contestInfo,
    source: isOfficial ? 'demo_infinisynapse' : raw.source === 'demo_infinisynapse' ? 'user' : raw.source || 'user',
    works,
    workCount: works.length,
  }
}

export function contestTemplateJson(): string {
  const tpl = {
    _readme: '必填: name, theme, description, officialUrl, startAt, endAt。其余可选。保存前请删除 _readme。',
    name: '示例杯数据分析大赛',
    shortName: '示例杯',
    theme: '泛数据分析应用',
    description: '一句话说明比赛在比什么、产出物是什么。',
    officialUrl: 'https://example.com/contest',
    organizer: '示例主办方',
    startAt: '2026-07-01',
    endAt: '2026-07-31',
    rulesSummary: '规则摘要（可选）',
    judgeCriteria: ['数据可信', '产品完成度', '创意差异'],
    notes: '备注（可选）',
  }
  return `${JSON.stringify(tpl, null, 2)}\n`
}

export function worksTemplateCsv(): string {
  return [
    'id,title,summary,url,votes,tags,updatedAt,notes',
    'example,示例作品,一句话简介,https://example.com/demo,0,AI|教育,2026-07-01,备注可选（id=example 的示例行上传时会跳过）',
    '',
  ].join('\n')
}

export function parseContestJson(raw: unknown): { info: ContestInfo; ready: boolean } {
  let body = raw
  if (typeof raw === 'string') {
    try {
      body = JSON.parse(raw)
    } catch {
      throw new Error('contest.json 不是合法 JSON')
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('contest.json 需为对象')
  }
  const row = body as Record<string, unknown>
  const judgeCriteria = Array.isArray(row.judgeCriteria)
    ? row.judgeCriteria.map(String)
    : typeof row.judgeCriteria === 'string' && row.judgeCriteria.trim()
      ? String(row.judgeCriteria)
          .split(/[,，|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : []

  const info: ContestInfo = {
    name: String(row.name ?? '').trim(),
    shortName: String(row.shortName ?? '').trim() || undefined,
    theme: String(row.theme ?? '').trim(),
    description: String(row.description ?? '').trim(),
    officialUrl: String(row.officialUrl ?? '').trim(),
    organizer: String(row.organizer ?? '').trim() || undefined,
    startAt: String(row.startAt ?? '').trim(),
    endAt: String(row.endAt ?? '').trim(),
    rulesSummary: String(row.rulesSummary ?? '').trim() || undefined,
    judgeCriteria,
    notes: String(row.notes ?? '').trim() || undefined,
  }
  return { info, ready: isContestReady(info) }
}

function splitCsvLine(line: string): string[] {
  const result: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') inQuotes = false
      else cur += ch
    } else if (ch === '"') inQuotes = true
    else if (ch === ',') {
      result.push(cur)
      cur = ''
    } else cur += ch
  }
  result.push(cur)
  return result
}

function parseTags(v: string): string[] | undefined {
  if (!v.trim()) return undefined
  return v
    .split(/[|｜]/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function parseWorksCsv(text: string): { works: WorkItem[]; ready: boolean } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 1) throw new Error('CSV 不能为空')
  const headers = splitCsvLine(lines[0]).map((x) => x.trim())
  const need = ['id', 'title', 'summary']
  for (const k of need) {
    if (!headers.includes(k)) throw new Error(`CSV 表头必须包含 ${need.join(', ')}`)
  }
  const works: WorkItem[] = []
  const seen = new Set<string>()
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i])
    const row: Record<string, string> = {}
    headers.forEach((key, idx) => {
      row[key] = cols[idx] ?? ''
    })
    const id = String(row.id || '').trim()
    if (!id || id === 'example') continue
    const title = String(row.title || '').trim()
    const summary = String(row.summary || '').trim()
    if (!title || !summary) throw new Error(`第 ${i + 1} 行缺少 title 或 summary`)
    if (seen.has(id)) throw new Error(`作品 id 重复：${id}`)
    seen.add(id)
    const votesRaw = String(row.votes || '').trim()
    works.push({
      id,
      title,
      summary,
      url: String(row.url || '').trim() || undefined,
      votes: votesRaw !== '' && !Number.isNaN(Number(votesRaw)) ? Number(votesRaw) : 0,
      tags: parseTags(String(row.tags || '')),
      updatedAt: String(row.updatedAt || '').trim() || undefined,
      notes: String(row.notes || '').trim() || undefined,
    })
  }
  if (works.length < 1) {
    throw new Error('至少需要 1 条有效作品（id/title/summary 齐全；示例行 id=example 会跳过）')
  }
  return { works, ready: true }
}
