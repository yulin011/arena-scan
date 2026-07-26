import { randomUUID } from 'crypto'
import type { ContestSnapshot, ExtraFieldDef, ExtraValue, WorkItem } from './types.js'

const CORE = new Set(['id', 'title', 'summary', 'url', 'votes', 'tags', 'updatedAt', 'category_guess', 'category', 'notes'])

function parseTags(v: unknown): string[] | undefined {
  if (Array.isArray(v)) return v.map(String)
  if (typeof v === 'string' && v.trim()) {
    return v.split(/[,，|]/).map((s) => s.trim()).filter(Boolean)
  }
  return undefined
}

function coerceExtra(v: string): ExtraValue {
  const t = v.trim()
  if (t === 'true') return true
  if (t === 'false') return false
  if (t !== '' && !Number.isNaN(Number(t)) && /^-?\d+(\.\d+)?$/.test(t)) return Number(t)
  if (t.includes(',') || t.includes('，')) return parseTags(t) ?? t
  return t
}

export function parseJsonImport(raw: unknown, title = '自定义赛事清单'): ContestSnapshot {
  if (raw && typeof raw === 'object' && Array.isArray((raw as ContestSnapshot).works)) {
    const body = raw as ContestSnapshot
    const works = body.works.map(normalizeWork)
    return {
      id: body.id || randomUUID(),
      name: body.name || body.title || title,
      title: body.title || title,
      type: 'user',
      source: 'json',
      createdAt: new Date().toISOString(),
      workCount: works.length,
      works,
      contestInfo: body.contestInfo || null,
      extraFieldDefs: body.extraFieldDefs,
      notes: body.notes,
    }
  }
  if (Array.isArray(raw)) {
    const works = raw.map(normalizeWork)
    return {
      id: randomUUID(),
      name: title,
      title,
      type: 'user',
      source: 'json',
      createdAt: new Date().toISOString(),
      workCount: works.length,
      works,
      contestInfo: null,
      extraFieldDefs: defaultDefsFromWorks(works),
    }
  }
  throw new Error('JSON 需为 { works: [...] } 或作品数组')
}

function normalizeWork(input: Record<string, unknown> | WorkItem): WorkItem {
  const row = input as Record<string, unknown>
  const extras: Record<string, ExtraValue> = { ...(row.extras as Record<string, ExtraValue> | undefined) }
  for (const [k, v] of Object.entries(row)) {
    if (CORE.has(k) || k === 'extras' || k === 'metrics') continue
    if (v !== undefined && v !== null && v !== '') extras[k] = v as ExtraValue
  }
  const cat = row.category_guess ?? row.category
  if (cat !== undefined && extras.category_guess === undefined) extras.category_guess = String(cat)

  const title = String(row.title ?? '').trim()
  const summary = String(row.summary ?? '').trim()
  if (!title || !summary) throw new Error('每条作品必须包含 title 与 summary')

  return {
    id: String(row.id ?? randomUUID()),
    title,
    summary,
    url: row.url ? String(row.url) : undefined,
    votes: row.votes !== undefined && row.votes !== '' ? Number(row.votes) : undefined,
    tags: parseTags(row.tags),
    updatedAt: row.updatedAt ? String(row.updatedAt) : undefined,
    notes: row.notes ? String(row.notes) : undefined,
    metrics: row.metrics as WorkItem['metrics'],
    extras: Object.keys(extras).length ? extras : undefined,
  }
}

export function parseCsvImport(text: string, title = 'CSV 导入赛事'): ContestSnapshot {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) throw new Error('CSV 至少需要表头与一行数据')
  const headers = splitCsvLine(lines[0]).map((h) => h.trim())
  if (!headers.includes('title') || !headers.includes('summary')) {
    throw new Error('CSV 表头必须包含 title, summary')
  }
  const works: WorkItem[] = []
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i])
    const row: Record<string, string> = {}
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? ''
    })
    const extras: Record<string, ExtraValue> = {}
    for (const [k, v] of Object.entries(row)) {
      if (CORE.has(k) || !v) continue
      extras[k] = coerceExtra(v)
    }
    works.push(
      normalizeWork({
        title: row.title,
        summary: row.summary,
        url: row.url,
        votes: row.votes,
        tags: row.tags,
        extras,
      }),
    )
  }
  return {
    id: randomUUID(),
    name: title,
    title,
    type: 'user',
    source: 'csv',
    createdAt: new Date().toISOString(),
    workCount: works.length,
    works,
    contestInfo: null,
    extraFieldDefs: defaultDefsFromWorks(works),
  }
}

function defaultDefsFromWorks(works: WorkItem[]): ExtraFieldDef[] {
  const keys = new Set<string>()
  for (const w of works) Object.keys(w.extras ?? {}).forEach((k) => keys.add(k))
  return [...keys].map((key) => ({
    key,
    label: key,
    type: 'string' as const,
    forJudging: true,
  }))
}

function splitCsvLine(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"'
        i++
      } else inQ = !inQ
      continue
    }
    if (ch === ',' && !inQ) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += ch
  }
  out.push(cur)
  return out
}
