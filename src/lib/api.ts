import type {
  AnalysisReport,
  ArenaListItem,
  ArenaStats,
  ContestInfo,
  ContestSnapshot,
  JudgeRound,
  TopicDraft,
  WorkItem,
} from './types'

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error || res.statusText)
  return data as T
}

export type ReportListItem = {
  id: string
  kind: 'analyze' | 'jury' | 'chat'
  title: string
  taskId: string
  mode: string
  createdAt: string
  status: string
}

export const api = {
  health: () =>
    req<{
      ok: boolean
      mock: boolean
      hasKey: boolean
      gallery?: {
        lastSyncAt: string | null
        lastSyncCount: number | null
        lastSyncError: string | null
        intervalMs: number
      }
    }>('/api/health'),
  galleryStatus: () =>
    req<{
      lastSyncAt: string | null
      lastSyncCount: number | null
      lastSyncError: string | null
      intervalMs: number
      page: string
    }>('/api/gallery/status'),
  syncGallery: () =>
    req<{ arena: ContestSnapshot; stats: ArenaStats; lastSyncAt: string; message: string }>(
      '/api/gallery/sync',
      { method: 'POST' },
    ),
  loadDemo: (opts?: { reset?: boolean }) =>
    req<{
      arena: ContestSnapshot
      stats: ArenaStats
      restored?: boolean
      message?: string
    }>(`/api/demo/infinisynapse${opts?.reset ? '?reset=1' : ''}`),
  listArenas: () => req<{ arenas: ArenaListItem[] }>('/api/arenas'),
  createArena: (name: string) =>
    req<{ arena: ContestSnapshot; listItem?: ArenaListItem }>('/api/arenas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  deleteArena: (id: string) =>
    req<{ ok: boolean; id: string }>(`/api/arenas/${id}`, { method: 'DELETE' }),
  enterArena: (id: string) =>
    req<{ arena: ContestSnapshot; stats: ArenaStats; topic: TopicDraft | null }>(
      `/api/arenas/${id}/enter`,
      { method: 'POST' },
    ),
  getArena: (id: string) =>
    req<{
      arena: ContestSnapshot
      stats: ArenaStats
      topic: TopicDraft | null
      contestReady?: boolean
      worksReady?: boolean
      canEnter?: boolean
    }>(`/api/arena/${id}`),
  getContest: (id: string) =>
    req<{ contestInfo: ContestInfo; contestReady: boolean; type: string }>(`/api/arenas/${id}/contest`),
  saveContest: (id: string, contestInfo: ContestInfo) =>
    req<{ arena: ContestSnapshot; contestInfo: ContestInfo; contestReady: boolean }>(
      `/api/arenas/${id}/contest`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contestInfo }),
      },
    ),
  importContestPreview: (id: string, data: unknown) =>
    req<{ contestInfo: ContestInfo; contestReady: boolean; preview: boolean }>(
      `/api/arenas/${id}/contest/import`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data }),
      },
    ),
  contestTemplateUrl: (id: string) => `/api/arenas/${id}/contest/template`,
  getWorks: (id: string) =>
    req<{ works: WorkItem[]; worksReady: boolean; type: string }>(`/api/arenas/${id}/works`),
  saveWorks: (id: string, works: WorkItem[]) =>
    req<{ arena: ContestSnapshot; works: WorkItem[]; worksReady: boolean; stats: ArenaStats }>(
      `/api/arenas/${id}/works`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ works }),
      },
    ),
  importWorksPreview: async (id: string, csv: string) => {
    const res = await fetch(`/api/arenas/${id}/works/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv' },
      body: csv,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error((data as { error?: string }).error || res.statusText)
    return data as { works: WorkItem[]; worksReady: boolean; preview: boolean }
  },
  worksTemplateUrl: (id: string) => `/api/arenas/${id}/works/template`,
  importJson: (data: unknown, title?: string) =>
    req<{ arena: ContestSnapshot; stats: ArenaStats }>('/api/works/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data, title }),
    }),
  importCsv: (csv: string, title?: string) =>
    req<{ arena: ContestSnapshot; stats: ArenaStats }>(
      `/api/works/import?title=${encodeURIComponent(title || 'CSV 导入赛事')}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv' },
        body: csv,
      },
    ),
  saveTopic: (id: string, topic: TopicDraft) =>
    req<{ topic: TopicDraft }>(`/api/arena/${id}/topic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(topic),
    }),
  classify: (id: string) =>
    req<{
      arena: ContestSnapshot
      stats: ArenaStats
      mode: string
      message?: string
      taskId?: string
      mapped?: number
    }>(`/api/arena/${id}/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  analyze: (id: string) => req<AnalysisReport>(`/api/arena/${id}/analyze`, { method: 'POST' }),
  jury: (id: string, topic?: TopicDraft, judgeIds?: string[]) =>
    req<JudgeRound>(`/api/arena/${id}/jury`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic, judgeIds }),
    }),
  chat: (id: string, question: string) =>
    req<{ markdown: string; taskId: string; mode: string }>(`/api/arena/${id}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
    }),
  listReports: (id: string) => req<{ reports: ReportListItem[] }>(`/api/arena/${id}/reports`),
  getReportItem: (id: string, reportId: string) =>
    req<AnalysisReport>(`/api/arena/${id}/reports/${reportId}`),
  deleteReport: (id: string, reportId: string) =>
    req<{ ok: boolean; id: string }>(`/api/arena/${id}/reports/${reportId}`, { method: 'DELETE' }),
  report: (id: string) => req<AnalysisReport>(`/api/arena/${id}/report`),
}
