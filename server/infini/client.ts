/**
 * InfiniSynapse Agent 客户端
 * 依据：
 * - https://infinisynapse.cn/zh/docs/InfiniSynapse%20Server%20API%20Reference （先 SSE 再 newTask）
 * - https://infinisynapse.cn/zh/docs/InfiniSynapse%20Vibe%20Coding%20Guide
 * - https://github.com/chaozwn/infini_app web-demo/lib/agent-client.ts
 */
import { randomUUID } from 'crypto'
import { REPORT_FILE_NAME } from './prompts.js'

export type AgentConfig = {
  server: string
  apiKey: string
  language?: string
}

function headers(config: AgentConfig, extra?: Record<string, string>) {
  const token = config.apiKey.startsWith('Bearer ') ? config.apiKey : `Bearer ${config.apiKey}`
  return {
    Authorization: token,
    'Content-Type': 'application/json',
    'x-lang': config.language || 'zh_CN',
    ...extra,
  }
}

async function decodeApiResponse(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`InfiniSynapse HTTP ${response.status}: ${text.slice(0, 300)}`)
  }
  try {
    const parsed = JSON.parse(text) as { code?: number; message?: string; data?: unknown }
    if (typeof parsed.code === 'number' && parsed.code !== 200) {
      throw new Error(`InfiniSynapse API ${parsed.code}: ${parsed.message || 'unknown error'}`)
    }
    return parsed.data ?? parsed
  } catch (error) {
    if (error instanceof SyntaxError) return text
    throw error
  }
}

/** 官方要求：先订阅 /api/ai/events，再发 newTask */
function openSse(config: AgentConfig, connId: string, onEvent: (payload: unknown) => void) {
  const controller = new AbortController()
  const url = `${config.server}/api/ai/events?connId=${encodeURIComponent(connId)}`
  const done = fetch(url, {
    headers: headers(config, { Accept: 'text/event-stream' }),
    signal: controller.signal,
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok || !res.body) {
        throw new Error(`SSE 连接失败 HTTP ${res.status}`)
      }
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buf = ''
      while (true) {
        const { value, done: streamDone } = await reader.read()
        if (streamDone) break
        buf += decoder.decode(value, { stream: true })
        const chunks = buf.split('\n\n')
        buf = chunks.pop() || ''
        for (const chunk of chunks) {
          const dataLine = chunk
            .split('\n')
            .filter((l) => l.startsWith('data:'))
            .map((l) => l.replace(/^data:\s?/, ''))
            .join('\n')
          if (!dataLine || dataLine === '[DONE]') continue
          try {
            onEvent(JSON.parse(dataLine))
          } catch {
            onEvent({ raw: dataLine })
          }
        }
      }
    })
    .catch((err: Error) => {
      if (err.name !== 'AbortError') {
        onEvent({ type: 'sse_error', message: err.message })
      }
    })

  return {
    close: () => controller.abort(),
    ready: done,
  }
}

export async function submitAgentTask(config: AgentConfig, prompt: string, connId: string, taskId: string) {
  const postResponse = await fetch(`${config.server}/api/ai/message`, {
    method: 'POST',
    headers: headers(config),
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
        maxRequests: 40,
        maxSubAgentRequests: 4,
        enableNotifications: true,
        enableWebSearch: false,
        enableReadImage: true,
        enableBrowser: false,
      },
      chatSettings: { mode: 'act' },
    }),
    cache: 'no-store',
  })

  const postData = (await decodeApiResponse(postResponse)) as {
    success?: boolean
    error?: string
    notification?: { title?: string; message?: string }
  }

  if (postData && typeof postData === 'object' && postData.success === false) {
    const note = postData.notification
    const msg = note
      ? [note.title, note.message].filter(Boolean).join('：')
      : postData.error || '任务提交被拒绝'
    throw new Error(msg)
  }

  return { taskId, connId }
}

async function previewTaskFile(config: AgentConfig, taskId: string, fileName: string) {
  const response = await fetch(`${config.server}/api/ai_task/previewFile`, {
    method: 'POST',
    headers: headers(config),
    body: JSON.stringify({ taskId, fileName }),
    cache: 'no-store',
  })
  const data = await decodeApiResponse(response)
  if (data && typeof data === 'object' && 'content' in data && typeof (data as { content: unknown }).content === 'string') {
    return (data as { content: string }).content
  }
  return ''
}

async function fetchWorkspaceFiles(config: AgentConfig, taskId: string) {
  const response = await fetch(
    `${config.server}/api/ai_task/getTaskWorkspace/${encodeURIComponent(taskId)}`,
    { headers: headers(config), cache: 'no-store' },
  )
  const data = await decodeApiResponse(response)
  if (data && typeof data === 'object' && 'files' in data && Array.isArray((data as { files: unknown }).files)) {
    return ((data as { files: unknown[] }).files).filter((i): i is string => typeof i === 'string')
  }
  return []
}

async function fetchUiMessages(config: AgentConfig, taskId: string) {
  const response = await fetch(
    `${config.server}/api/ai_task/getUiMessageById?id=${encodeURIComponent(taskId)}`,
    { headers: headers(config), cache: 'no-store' },
  )
  const data = await decodeApiResponse(response)
  return Array.isArray(data) ? data : []
}

function pickReportFile(files: string[]) {
  const preferred = files.find((f) => f === REPORT_FILE_NAME || f.endsWith(`/${REPORT_FILE_NAME}`))
  if (preferred) return preferred
  const md = files.find((f) => f.toLowerCase().endsWith('.md'))
  return md
}

function messageSaysComplete(messages: unknown[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as { ask?: string; say?: string; type?: string; text?: string } | null
    if (!m || typeof m !== 'object') continue
    if (m.ask === 'completion_result' || m.say === 'completion_result') return true
    if (typeof m.text === 'string' && m.text.includes('completion_result')) return true
  }
  return false
}

export async function pollAgentTask(config: AgentConfig, taskId: string) {
  const messages = await fetchUiMessages(config, taskId).catch(() => [] as unknown[])
  const files = await fetchWorkspaceFiles(config, taskId).catch(() => [] as string[])
  const reportName = pickReportFile(files)
  if (reportName) {
    const content = await previewTaskFile(config, taskId, reportName.split('/').pop() || reportName)
    if (content.trim()) {
      return {
        status: 'completed' as const,
        taskId,
        resultContent: content,
        message: '任务已完成',
      }
    }
  }
  if (messageSaysComplete(messages)) {
    // 完成但未必写出约定文件名：再扫一遍 md
    for (const f of files.filter((x) => x.toLowerCase().endsWith('.md'))) {
      const content = await previewTaskFile(config, taskId, f.split('/').pop() || f)
      if (content.trim()) {
        return { status: 'completed' as const, taskId, resultContent: content, message: '任务已完成' }
      }
    }
  }
  return {
    status: 'running' as const,
    taskId,
    message: '任务执行中…',
  }
}

export async function runAgentToCompletion(
  config: AgentConfig,
  prompt: string,
  opts?: { timeoutMs?: number; intervalMs?: number },
) {
  const timeoutMs = opts?.timeoutMs ?? 240_000
  const intervalMs = opts?.intervalMs ?? 3000
  const connId = randomUUID()
  const taskId = randomUUID()
  let sseError = ''
  let completedHint = false

  const sse = openSse(config, connId, (payload) => {
    const p = payload as { type?: string; notification?: { type?: string; message?: string }; message?: { ask?: string; say?: string } }
    if (p?.type === 'sse_error') sseError = String((p as { message?: string }).message || 'sse error')
    if (p?.notification?.type === 'error') sseError = p.notification.message || 'notification error'
    if (p?.message?.ask === 'completion_result' || p?.message?.say === 'completion_result') completedHint = true
  })

  // 给 SSE 一点建立时间（官方：先连再发）
  await new Promise((r) => setTimeout(r, 800))
  await submitAgentTask(config, prompt, connId, taskId)

  const start = Date.now()
  try {
    while (Date.now() - start < timeoutMs) {
      if (sseError) throw new Error(`InfiniSynapse SSE：${sseError}`)
      const polled = await pollAgentTask(config, taskId)
      if (polled.status === 'completed' && polled.resultContent) {
        return { taskId, markdown: polled.resultContent, mode: 'live' as const }
      }
      if (completedHint) {
        const again = await pollAgentTask(config, taskId)
        if (again.resultContent) {
          return { taskId, markdown: again.resultContent, mode: 'live' as const }
        }
      }
      await new Promise((r) => setTimeout(r, intervalMs))
    }
    throw new Error(`InfiniSynapse 任务超时：${taskId}（可在控制台 tasks 查看）`)
  } finally {
    sse.close()
  }
}

export function getAgentConfig(): AgentConfig | null {
  const apiKey = process.env.INFINISYNAPSE_API_KEY?.trim()
  if (!apiKey) return null
  return {
    server: (process.env.INFINISYNAPSE_SERVER || 'https://app.infinisynapse.cn').replace(/\/$/, ''),
    apiKey,
    language: 'zh_CN',
  }
}

export function useMockAgent() {
  const flag = (process.env.MOCK_AGENT ?? 'true').toLowerCase()
  if (flag === 'false' || flag === '0') {
    return !process.env.INFINISYNAPSE_API_KEY?.trim()
  }
  return true
}
