/**
 * Infini Agent 常把结果写成纯 JSON 或带 markdown 围栏；两者都要能解析。
 */
export function extractJsonBlock(markdown: string): unknown | null {
  if (!markdown?.trim()) return null

  const fence = markdown.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) {
    try {
      return JSON.parse(fence[1].trim())
    } catch {
      /* continue */
    }
  }

  const trimmed = markdown.trim()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed)
    } catch {
      /* continue */
    }
  }

  const objectMatch = markdown.match(/\{[\s\S]*\}/)
  if (objectMatch) {
    try {
      return JSON.parse(objectMatch[0])
    } catch {
      /* continue */
    }
  }

  return null
}

/** Agent 常写成「1. 个人生活决策」或夹带空白，归一到基础品类 */
function normalizeCategory(raw: string, allowed: readonly string[]): string | null {
  let s = raw.trim().replace(/^["']|["']$/g, '')
  s = s.replace(/^\d+[\.、\)\]]\s*/, '').trim()
  if (allowed.includes(s)) return s
  const hit = allowed.find((c) => s === c || s.includes(c) || c.includes(s))
  return hit || null
}

export function extractClassifyMap(
  markdown: string,
  allowed: readonly string[],
): { map: Map<string, string>; rejected: string[] } {
  const map = new Map<string, string>()
  const rejected: string[] = []
  const parsed = extractJsonBlock(markdown) as { items?: { id?: string; category?: string }[] } | null
  const items = parsed?.items
  if (!Array.isArray(items)) return { map, rejected }

  for (const item of items) {
    if (!item?.id || !item.category) continue
    const category = normalizeCategory(String(item.category), allowed)
    if (category) {
      map.set(item.id, category)
    } else {
      rejected.push(`${item.id}:${item.category}`)
    }
  }
  return { map, rejected }
}

export type JuryPayload = {
  scores: { persona: string; score: number; reason: string }[]
  overall: number
  dissent: string
}

function asJuryPayload(parsed: unknown): JuryPayload | null {
  if (!parsed || typeof parsed !== 'object') return null
  const obj = parsed as {
    scores?: { persona: string; score: number; reason: string }[]
    overall?: number
    dissent?: string
  }
  if (!Array.isArray(obj.scores) || obj.scores.length === 0) return null
  return {
    scores: obj.scores.map((s) => ({
      persona: String(s.persona || ''),
      score: Number(s.score) || 0,
      reason: String(s.reason || ''),
    })),
    overall: Number(obj.overall) || 0,
    dissent: obj.dissent || '',
  }
}

export function isJuryScoresObject(value: unknown): boolean {
  return asJuryPayload(value) != null
}

export function extractJuryPayload(markdown: string): JuryPayload | null {
  if (!markdown?.trim()) return null

  const comment = markdown.match(/<!--\s*ARENA_JURY\s*:\s*([\s\S]*?)-->/i)
  if (comment) {
    try {
      const hit = asJuryPayload(JSON.parse(comment[1].trim()))
      if (hit) return hit
    } catch {
      /* continue */
    }
  }

  const marker = markdown.match(/<<<ARENA_JURY>>>\s*([\s\S]*?)<<<END>>>/i)
  if (marker) {
    try {
      const hit = asJuryPayload(JSON.parse(marker[1].trim()))
      if (hit) return hit
    } catch {
      /* continue */
    }
  }

  return asJuryPayload(extractJsonBlock(markdown))
}

/** 去掉评委分数机器块（HTML 注释 / 标记 / json 围栏） */
export function stripJuryMachineBlocks(markdown: string): string {
  let md = markdown
  md = md.replace(/<!--\s*ARENA_JURY\s*:[\s\S]*?-->/gi, '')
  md = md.replace(/<<<ARENA_JURY>>>[\s\S]*?<<<END>>>/gi, '')
  md = md.replace(/```(?:json)?\s*([\s\S]*?)```/gi, (full, body: string) => {
    try {
      if (isJuryScoresObject(JSON.parse(body.trim()))) return ''
    } catch {
      /* keep */
    }
    return full
  })
  // 纯 JSON 全文
  const trimmed = md.trim()
  if (trimmed.startsWith('{')) {
    try {
      if (isJuryScoresObject(JSON.parse(trimmed))) return ''
    } catch {
      /* keep */
    }
  }
  return md.replace(/\n{3,}/g, '\n\n').trim()
}

export function juryScoresToMarkdownTable(payload: JuryPayload): string {
  const rows = payload.scores
    .map((s) => `| ${s.persona} | ${s.score} | ${String(s.reason).replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`)
    .join('\n')
  return `## 评委评分

| 评委 | 分数 | 理由 |
| --- | --- | --- |
${rows}

**综合分**：${payload.overall}

${payload.dissent ? `**分歧**：${payload.dissent}\n` : ''}`
}

/**
 * 归档给人读的评委 Markdown：去掉机器 JSON；若正文无评分表则用解析结果补一张表。
 */
export function presentJuryMarkdown(raw: string, parsed?: JuryPayload | null): string {
  const payload = parsed ?? extractJuryPayload(raw)
  let body = stripJuryMachineBlocks(raw)

  // 去掉「一、评委评分 (JSON)」这类空壳标题（后面 JSON 已被剥掉）
  body = body.replace(/^#{1,3}\s*.*评委评分.*JSON.*$/gim, '')
  body = body.replace(/^#{1,3}\s*一[、.．]\s*评委评分.*$/gim, '')

  const hasScoreTable = /\|\s*评委\s*\|\s*分数/.test(body) || /\|\s*Persona\s*\|/i.test(body)
  if (payload && !hasScoreTable) {
    const table = juryScoresToMarkdownTable(payload)
    body = body.trim() ? `${table}\n\n${body.trim()}` : table
  }

  return body.replace(/\n{3,}/g, '\n\n').trim()
}
