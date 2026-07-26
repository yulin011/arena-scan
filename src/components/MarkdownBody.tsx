import type { Components } from 'react-markdown'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

type JuryPayload = {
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

function extractJuryFromText(text: string): JuryPayload | null {
  const comment = text.match(/<!--\s*ARENA_JURY\s*:\s*([\s\S]*?)-->/i)
  if (comment) {
    try {
      const hit = asJuryPayload(JSON.parse(comment[1].trim()))
      if (hit) return hit
    } catch {
      /* continue */
    }
  }
  try {
    return asJuryPayload(JSON.parse(text.trim()))
  } catch {
    return null
  }
}

/** 展示前清洗：去掉机器块；旧报告里的评委 JSON 改成表格 */
export function prepareReportMarkdown(raw: string): string {
  let md = raw || ''
  md = md.replace(/<!--\s*ARENA_JURY\s*:[\s\S]*?-->/gi, '')
  md = md.replace(/<<<ARENA_JURY>>>[\s\S]*?<<<END>>>/gi, '')

  const fences: { full: string; body: string; payload: JuryPayload }[] = []
  md = md.replace(/```(?:json)?\s*([\s\S]*?)```/gi, (full, body: string) => {
    const payload = extractJuryFromText(body)
    if (payload) {
      fences.push({ full, body, payload })
      return ''
    }
    return full
  })

  md = md.replace(/^#{1,3}\s*.*评委评分.*JSON.*$/gim, '')
  md = md.replace(/^#{1,3}\s*一[、.．]\s*评委评分.*$/gim, '')

  const payload = fences[0]?.payload
  const hasScoreTable = /\|\s*评委\s*\|\s*分数/.test(md)
  if (payload && !hasScoreTable) {
    const rows = payload.scores
      .map((s) => `| ${s.persona} | ${s.score} | ${s.reason.replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`)
      .join('\n')
    const table = `## 评委评分

| 评委 | 分数 | 理由 |
| --- | --- | --- |
${rows}

**综合分**：${payload.overall}

${payload.dissent ? `**分歧**：${payload.dissent}\n` : ''}`
    md = `${table}\n\n${md.trim()}`
  }

  return md.replace(/\n{3,}/g, '\n\n').trim()
}

function JuryScoreTable({ payload }: { payload: JuryPayload }) {
  return (
    <div className="jury-score-block">
      <table>
        <thead>
          <tr>
            <th>评委</th>
            <th>分数</th>
            <th>理由</th>
          </tr>
        </thead>
        <tbody>
          {payload.scores.map((s) => (
            <tr key={s.persona}>
              <td>{s.persona}</td>
              <td>{s.score}</td>
              <td>{s.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">
        综合分 <strong>{payload.overall}</strong>
        {payload.dissent ? ` · ${payload.dissent}` : ''}
      </p>
    </div>
  )
}

const components: Components = {
  code({ className, children, ...props }) {
    const text = String(children).replace(/\n$/, '')
    const isBlock = Boolean(className) || text.includes('\n')
    if (isBlock) {
      const payload = extractJuryFromText(text)
      if (payload) return <JuryScoreTable payload={payload} />
      return (
        <pre className="md-pre">
          <code className={className} {...props}>
            {children}
          </code>
        </pre>
      )
    }
    return (
      <code className={className} {...props}>
        {children}
      </code>
    )
  },
  pre({ children }) {
    // react-markdown wraps code in pre; our code handler already returns pre/table
    return <>{children}</>
  },
}

export function MarkdownBody({ markdown }: { markdown: string }) {
  const prepared = prepareReportMarkdown(markdown)
  return (
    <article className="markdown-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {prepared}
      </ReactMarkdown>
    </article>
  )
}
