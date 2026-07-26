/**
 * Feasibility probe: can InfiniSynapse Agent fetch a gallery work's public URL
 * and write a short analysis markdown?
 *
 * Run: npx tsx scripts/probe-work-fetch.ts
 * Docs: Vibe Coding Guide + Server API (autoApproval enableWebSearch / enableBrowser / sandbox)
 */
import 'dotenv/config'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outFile = path.join(root, 'tmp-probe-work-fetch.md')

const apiKey = process.env.INFINISYNAPSE_API_KEY?.trim()
const server = (process.env.INFINISYNAPSE_SERVER || 'https://app.infinisynapse.cn').replace(/\/$/, '')

if (!apiKey) {
  console.error('NO INFINISYNAPSE_API_KEY')
  process.exit(1)
}

const work = {
  title: '智析账本 BillLens',
  url: 'http://120.48.158.101:8080',
  description:
    '智析账本是一款基于 InfiniSynapse 的个人财务数据 AI 智能分析 Web 应用。用户上传账单/流水 Excel 或 CSV，AI 自动完成消费结构分析、异常预警、节省建议，生成可视化 Markdown 报告和 PDF。',
  galleryId: '5bf3ecb1-cf35-4f81-90ad-656183961cda',
}

function headers(extra?: Record<string, string>) {
  return {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'x-lang': 'zh_CN',
    ...extra,
  }
}

async function decode(res: Response) {
  const text = await res.text()
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 300)}`)
  const parsed = JSON.parse(text) as { code?: number; message?: string; data?: unknown }
  if (typeof parsed.code === 'number' && parsed.code !== 200) {
    throw new Error(`API ${parsed.code}: ${parsed.message}`)
  }
  return parsed.data ?? parsed
}

const REPORT = 'work-probe-report.md'

const prompt = `你是赛事作品侦察员。请对下列「单个参赛作品」做公开信息采集与简要画像，并把结果写入工作区文件 ${REPORT}。

作品元数据（来自官方长廊 API，仅作线索）：
- 标题：${work.title}
- 公网演示 URL：${work.url}
- 长廊简介：${work.description}
- gallery_id：${work.galleryId}

【必须执行】
1. 使用沙箱能力访问公网演示 URL（可用 curl / wget / python requests 等），抓取首页 HTML 或可见文案。
2. 若网页搜索可用，可补充检索该作品名，但以演示站一手信息为主。
3. 不要编造你没抓到的功能；抓不到就明确写「未能访问」。

【输出 Markdown 结构】
# 作品侦察：${work.title}
## 访问结果（HTTP 状态 / 标题 / 关键可见文案摘录）
## 功能推断（仅基于抓取证据）
## 与 InfiniSynapse 的关系（证据）
## 对差异化选题的启示（3 条短建议）
`

async function main() {
  const connId = randomUUID()
  const taskId = randomUUID()
  console.log('taskId', taskId)
  console.log('target', work.url)

  const controller = new AbortController()
  let sseError = ''
  let completed = false
  const toolHints: string[] = []

  const ssePromise = fetch(`${server}/api/ai/events?connId=${encodeURIComponent(connId)}`, {
    headers: headers({ Accept: 'text/event-stream' }),
    signal: controller.signal,
    cache: 'no-store',
  }).then(async (res) => {
    if (!res.ok || !res.body) throw new Error(`SSE HTTP ${res.status}`)
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buf = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buf += decoder.decode(value, { stream: true })
      const parts = buf.split('\n\n')
      buf = parts.pop() || ''
      for (const chunk of parts) {
        const dataLine = chunk
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.replace(/^data:\s?/, ''))
          .join('\n')
        if (!dataLine || dataLine === '[DONE]') continue
        try {
          const p = JSON.parse(dataLine) as {
            type?: string
            notification?: { type?: string; message?: string }
            message?: { ask?: string; say?: string; text?: string }
          }
          if (p?.type === 'sse_error') sseError = String((p as { message?: string }).message || 'sse')
          if (p?.notification?.type === 'error') sseError = p.notification.message || 'notif'
          if (p?.message?.ask === 'completion_result' || p?.message?.say === 'completion_result') completed = true
          const t = p?.message?.text || ''
          if (/curl|http|fetch|wget|sandbox|访问|抓取/i.test(t)) {
            toolHints.push(t.slice(0, 160).replace(/\s+/g, ' '))
          }
        } catch {
          /* ignore */
        }
      }
    }
  })

  await new Promise((r) => setTimeout(r, 800))

  const post = await fetch(`${server}/api/ai/message`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      type: 'newTask',
      taskId,
      text: prompt,
      images: [],
      connId,
      autoApprovalSettings: {
        enabled: true,
        actions: {
          useMcp: true,
          useSandbox: true,
          useRag: true,
          useDatabase: true,
        },
        maxRequests: 50,
        maxSubAgentRequests: 4,
        enableNotifications: true,
        enableWebSearch: true,
        enableReadImage: true,
        enableBrowser: false,
      },
      chatSettings: { mode: 'act' },
    }),
    cache: 'no-store',
  })
  const postData = (await decode(post)) as { success?: boolean; error?: string }
  if (postData && postData.success === false) throw new Error(postData.error || 'submit rejected')
  console.log('submitted')

  const start = Date.now()
  const timeoutMs = 180_000
  let markdown = ''

  while (Date.now() - start < timeoutMs) {
    if (sseError) throw new Error(sseError)

    const wsRes = await fetch(`${server}/api/ai_task/getTaskWorkspace/${encodeURIComponent(taskId)}`, {
      headers: headers(),
      cache: 'no-store',
    })
    const ws = (await decode(wsRes)) as { files?: string[] }
    const files = ws.files || []
    const hit =
      files.find((f) => f.endsWith(REPORT) || f === REPORT) ||
      files.find((f) => f.toLowerCase().endsWith('.md'))

    if (hit) {
      const name = hit.split('/').pop() || hit
      const prev = await fetch(`${server}/api/ai_task/previewFile`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify({ taskId, fileName: name }),
        cache: 'no-store',
      })
      const content = (await decode(prev)) as { content?: string }
      if (content.content?.trim()) {
        markdown = content.content
        console.log('got report via', name, 'len', markdown.length)
        break
      }
    }

    if (completed) {
      console.log('completion_result seen, waiting for file…')
    }

    await new Promise((r) => setTimeout(r, 4000))
  }

  controller.abort()
  await ssePromise.catch(() => undefined)

  const summary = {
    ok: Boolean(markdown),
    taskId,
    targetUrl: work.url,
    markdownChars: markdown.length,
    toolHintSamples: toolHints.slice(0, 8),
    mentionsUrl: /120\.48\.158\.101|BillLens|智析账本/i.test(markdown),
    mentionsFetchFail: /未能访问|无法访问|timeout|超时|连接失败|抓取失败/i.test(markdown),
    preview: markdown.slice(0, 800),
  }

  fs.writeFileSync(outFile, markdown || JSON.stringify(summary, null, 2), 'utf-8')
  fs.writeFileSync(path.join(root, 'tmp-probe-work-fetch.summary.json'), JSON.stringify(summary, null, 2), 'utf-8')
  console.log(JSON.stringify(summary, null, 2))
  if (!markdown) process.exit(2)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
