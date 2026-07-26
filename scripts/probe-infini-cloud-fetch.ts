/**
 * 只测 InfiniSynapse 云端能力（不在本机爬作品站）。
 * 依据：Server API autoApprovalSettings.enableWebSearch / enableBrowser / useSandbox
 *       + GET /api/ai_browser/session
 *       + 官方长廊 GET https://infinisynapse.cn/api/contest/gallery
 *
 * Run: npx tsx scripts/probe-infini-cloud-fetch.ts
 */
import 'dotenv/config'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const apiKey = process.env.INFINISYNAPSE_API_KEY?.trim()
const server = (process.env.INFINISYNAPSE_SERVER || 'https://app.infinisynapse.cn').replace(/\/$/, '')

if (!apiKey) {
  console.error('NO_KEY')
  process.exit(1)
}

const h = (extra?: Record<string, string>) => ({
  Authorization: `Bearer ${apiKey}`,
  'Content-Type': 'application/json',
  'x-lang': 'zh_CN',
  ...extra,
})

async function decode(res: Response) {
  const text = await res.text()
  const out: { http: number; raw: string; data?: unknown; code?: number; message?: string } = {
    http: res.status,
    raw: text.slice(0, 800),
  }
  try {
    const parsed = JSON.parse(text) as { code?: number; message?: string; data?: unknown }
    out.code = parsed.code
    out.message = parsed.message
    out.data = parsed.data ?? parsed
  } catch {
    /* keep raw */
  }
  return out
}

async function main() {
  const report: Record<string, unknown> = { server, checkedAt: new Date().toISOString() }

  // 1) 官方长廊 API：有没有「单作品深挖」接口？——先看列表字段
  const gallery = await fetch('https://infinisynapse.cn/api/contest/gallery')
  const galleryJson = await gallery.json()
  const items = Array.isArray(galleryJson) ? galleryJson : []
  const sample = items[0] || null
  report.galleryApi = {
    http: gallery.status,
    count: items.length,
    fields: sample ? Object.keys(sample) : [],
    sample: sample
      ? {
          id: sample.id,
          app_name: sample.app_name,
          app_url: sample.app_url,
          repo_url: sample.repo_url,
          hasScreenshot: Boolean(sample.screenshot_url),
          hasVideo: Boolean(sample.video_url),
          descriptionLen: String(sample.app_description || '').length,
        }
      : null,
    note: '长廊 API 只提供元数据/截图/视频 URL，没有「抓取演示站全文」类接口',
  }

  // 2) Browser Use 会话：是否已挂云端可用的浏览器插件
  const browserRes = await fetch(`${server}/api/ai_browser/session`, { headers: h() })
  const browser = await decode(browserRes)
  report.browserSession = {
    http: browser.http,
    code: browser.code,
    message: browser.message,
    data: browser.data,
    note: 'enableBrowser 依赖 Chrome 插件在线；无会话则无法走 Browser Use 爬页',
  }

  // 3) 云端 Agent：打开 WebSearch + Sandbox（不开本机爬虫），让 Agent 自己采证
  const work = sample || {
    app_name: '智析账本 BillLens',
    app_url: 'http://120.48.158.101:8080',
    app_description: '',
    id: 'unknown',
  }
  const connId = randomUUID()
  const taskId = randomUUID()
  const REPORT = 'cloud-fetch-probe.md'
  const prompt = `你在 InfiniSynapse 云端执行。请仅使用平台能力（网页搜索 / 沙箱联网若可用），不要假设调用方本机会帮你爬站。

目标作品：
- 名称：${work.app_name}
- 演示 URL：${work.app_url}
- 长廊简介：${work.app_description}
- gallery_id：${work.id}

任务：
1. 优先用网页搜索查该作品公开信息。
2. 若沙箱能访问公网，再尝试请求演示 URL 并摘录可见文案。
3. 若某步不可用，在报告里明确写「能力不可用/失败原因」，禁止编造。
4. 将结果写入 ${REPORT}。

结构：
# 云端采证探针
## 使用了哪些平台能力
## 采证结果
## 失败与限制
`

  // SSE
  const ac = new AbortController()
  let sseError = ''
  let completed = false
  const sse = fetch(`${server}/api/ai/events?connId=${encodeURIComponent(connId)}`, {
    headers: h({ Accept: 'text/event-stream' }),
    signal: ac.signal,
    cache: 'no-store',
  }).then(async (res) => {
    if (!res.ok || !res.body) throw new Error(`SSE ${res.status}`)
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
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
            notification?: { type?: string; message?: string }
            message?: { ask?: string; say?: string }
          }
          if (p.notification?.type === 'error') sseError = p.notification.message || 'error'
          if (p.message?.ask === 'completion_result' || p.message?.say === 'completion_result') completed = true
        } catch {
          /* ignore */
        }
      }
    }
  })

  await new Promise((r) => setTimeout(r, 800))

  const postRes = await fetch(`${server}/api/ai/message`, {
    method: 'POST',
    headers: h(),
    body: JSON.stringify({
      type: 'newTask',
      taskId,
      text: prompt,
      images: [],
      connId,
      autoApprovalSettings: {
        enabled: true,
        actions: { useMcp: true, useSandbox: true, useRag: false, useDatabase: false },
        maxRequests: 40,
        maxSubAgentRequests: 4,
        enableNotifications: true,
        enableWebSearch: true,
        enableReadImage: true,
        enableBrowser: false, // 纯云：先不依赖本机 Chrome 插件
      },
      chatSettings: { mode: 'act' },
    }),
    cache: 'no-store',
  })
  const post = await decode(postRes)
  report.agentSubmit = { http: post.http, code: post.code, message: post.message, taskId, connId }

  const start = Date.now()
  let markdown = ''
  while (Date.now() - start < 150_000) {
    if (sseError) {
      report.agentError = sseError
      break
    }
    const wsRes = await fetch(`${server}/api/ai_task/getTaskWorkspace/${encodeURIComponent(taskId)}`, {
      headers: h(),
      cache: 'no-store',
    })
    const ws = await decode(wsRes)
    const wsData = ws.data as { files?: string[] } | undefined
    const fileList = Array.isArray(wsData?.files) ? wsData.files : []
    const hit = fileList.find((f) => f.endsWith(REPORT) || f === REPORT) || fileList.find((f) => f.endsWith('.md'))
    if (hit) {
      const name = hit.split('/').pop() || hit
      const prev = await decode(
        await fetch(`${server}/api/ai_task/previewFile`, {
          method: 'POST',
          headers: h(),
          body: JSON.stringify({ taskId, fileName: name }),
          cache: 'no-store',
        }),
      )
      const content =
        typeof prev.data === 'object' && prev.data && 'content' in prev.data
          ? String((prev.data as { content?: string }).content || '')
          : ''
      if (content.trim()) {
        markdown = content
        break
      }
    }
    if (completed) {
      /* keep polling briefly for file */
    }
    await new Promise((r) => setTimeout(r, 4000))
  }

  ac.abort()
  await sse.catch(() => undefined)

  report.agentResult = {
    completedHint: completed,
    gotMarkdown: Boolean(markdown),
    markdownChars: markdown.length,
    preview: markdown.slice(0, 1200),
    mentionsCloudLimits: /不可用|失败|无法|未启用|没有权限|timeout|超时|不能访问/i.test(markdown),
  }

  // 结论字段（给人读）
  report.verdict = {
    galleryDeepFetchApi: false,
    cliIsJustClient: true,
    cloudWebSearchFlag: 'autoApprovalSettings.enableWebSearch（Server API 文档默认 true）',
    cloudSandboxFlag: 'actions.useSandbox',
    browserUseNeedsChromePlugin: true,
    browserApi: 'GET /api/ai_browser/session + enableBrowser',
  }

  const out = path.join(root, 'tmp-probe-infini-cloud.json')
  fs.writeFileSync(out, JSON.stringify(report, null, 2), 'utf-8')
  if (markdown) fs.writeFileSync(path.join(root, 'tmp-probe-infini-cloud.md'), markdown, 'utf-8')
  console.log(JSON.stringify(report, null, 2))
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
