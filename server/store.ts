import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import { fileURLToPath } from 'url'
import { canEnterArena, isContestReady, isWorksReady, normalizeArena } from './arenaModel.js'
import type {
  ArenaListItem,
  ContestInfo,
  ContestSnapshot,
  JudgeRound,
  ReportArtifact,
  TopicDraft,
  WorkItem,
} from './types.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const runtimeDir = path.join(root, 'data', 'runtime')
const persistFile = path.join(runtimeDir, 'persist.json')

type PersistShape = {
  version: 2
  arenas: Record<string, ContestSnapshot>
  artifacts: Record<string, ReportArtifact[]>
  reports?: Record<string, ReportArtifact>
  juries: Record<string, JudgeRound>
  topics: Record<string, TopicDraft>
  meta?: {
    lastGallerySyncAt?: string
    lastGallerySyncCount?: number
    lastGallerySyncError?: string
  }
}

const arenas = new Map<string, ContestSnapshot>()
const artifacts = new Map<string, ReportArtifact[]>()
const juries = new Map<string, JudgeRound>()
const topics = new Map<string, TopicDraft>()
let meta: PersistShape['meta'] = {}

function ensureDir() {
  if (!fs.existsSync(runtimeDir)) fs.mkdirSync(runtimeDir, { recursive: true })
}

/** 历史产物/文案里的旧品牌统一改写（赛场透镜 → 赛场扫描仪） */
function rewriteLegacyBrandText(text: string): string {
  return text
    .replaceAll('赛场透镜', '赛场扫描仪')
    .replaceAll('Arena Lens', 'Arena Scan')
    .replaceAll('时间透镜', '时间扫描')
}

function rewriteArtifactBrand(a: ReportArtifact): ReportArtifact {
  const markdown = rewriteLegacyBrandText(a.markdown || '')
  const title = rewriteLegacyBrandText(a.title || '')
  const message = a.message ? rewriteLegacyBrandText(a.message) : a.message
  if (markdown === a.markdown && title === a.title && message === a.message) return a
  return { ...a, markdown, title, message }
}

function flush() {
  ensureDir()
  const payload: PersistShape = {
    version: 2,
    arenas: Object.fromEntries(arenas),
    artifacts: Object.fromEntries(artifacts),
    juries: Object.fromEntries(juries),
    topics: Object.fromEntries(topics),
    meta,
  }
  const tmp = `${persistFile}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf-8')
  fs.renameSync(tmp, persistFile)
}

function hydrate() {
  try {
    if (!fs.existsSync(persistFile)) return
    const raw = JSON.parse(fs.readFileSync(persistFile, 'utf-8')) as PersistShape
    if (raw.juries) for (const [k, v] of Object.entries(raw.juries)) juries.set(k, v)
    if (raw.topics) for (const [k, v] of Object.entries(raw.topics)) topics.set(k, v)
    if (raw.meta) meta = raw.meta

    if (raw.artifacts) {
      for (const [k, list] of Object.entries(raw.artifacts)) {
        artifacts.set(
          k,
          (Array.isArray(list) ? list : []).map((a) => rewriteArtifactBrand(a)),
        )
      }
    }
    if (raw.reports) {
      for (const [arenaId, report] of Object.entries(raw.reports)) {
        const list = artifacts.get(arenaId) || []
        const normalized = rewriteArtifactBrand({
          id: report.id || randomUUID(),
          arenaId,
          kind: report.kind || 'analyze',
          title: report.title || '历史报告',
          markdown: report.markdown,
          taskId: report.taskId,
          mode: report.mode,
          status: report.status || 'completed',
          createdAt: report.createdAt || report.updatedAt || new Date().toISOString(),
          updatedAt: report.updatedAt,
          message: report.message,
        })
        if (!list.some((a) => a.taskId === normalized.taskId && a.markdown === normalized.markdown)) {
          list.push(normalized)
          artifacts.set(arenaId, list)
        }
      }
    }
    let purged = false
    for (const [arenaId, list] of artifacts) {
      const next = list.filter((a) => a.kind !== 'classify')
      if (next.length !== list.length) {
        artifacts.set(arenaId, next)
        purged = true
      }
    }

    if (raw.arenas) {
      for (const [k, v] of Object.entries(raw.arenas)) {
        arenas.set(k, normalizeArena(v as ContestSnapshot))
      }
    }
    if (purged) flush()
    else flush()
    console.log(
      `[赛场扫描仪] 已从磁盘恢复 ${arenas.size} 个赛场 / ${[...artifacts.values()].reduce((n, a) => n + a.length, 0)} 条产物`,
    )
  } catch (e) {
    console.warn('[赛场扫描仪] 持久化读取失败，使用空库', e)
  }
}

hydrate()

export function touchArena(
  arena: ContestSnapshot,
  kind: ContestSnapshot['lastUpdateKind'],
  note?: string,
): ContestSnapshot {
  return normalizeArena({
    ...arena,
    lastUpdatedAt: new Date().toISOString(),
    lastUpdateKind: kind,
    lastUpdateNote: note || arena.lastUpdateNote,
  })
}

const KIND_TITLE: Record<ReportArtifact['kind'], string> = {
  analyze: '深度赛场报告',
  classify: '重新归类结果',
  jury: '模拟评委报告',
  chat: '选题对话',
}

function toListItem(a: ContestSnapshot): ArenaListItem {
  const contestReady = isContestReady(a.contestInfo)
  const worksReady = isWorksReady(a.works)
  return {
    id: a.id,
    name: a.name,
    title: a.title,
    type: a.type,
    source: a.source,
    workCount: a.workCount,
    createdAt: a.createdAt,
    lastUpdatedAt: a.lastUpdatedAt,
    lastUpdateKind: a.lastUpdateKind,
    contestReady,
    worksReady,
    canEnter: canEnterArena(a),
  }
}

export const store = {
  saveArena(snapshot: ContestSnapshot) {
    const normalized = normalizeArena({ ...snapshot, workCount: (snapshot.works || []).length })
    arenas.set(normalized.id, normalized)
    flush()
    return normalized
  },
  getArena(id: string) {
    const a = arenas.get(id)
    return a ? normalizeArena(a) : undefined
  },
  createUserArena(name: string) {
    const id = randomUUID()
    const now = new Date().toISOString()
    const arena = normalizeArena({
      id,
      name: name.trim(),
      title: name.trim(),
      type: 'user',
      source: 'user',
      createdAt: now,
      lastUpdatedAt: now,
      lastUpdateKind: 'demo',
      lastUpdateNote: '新建空赛场',
      workCount: 0,
      works: [],
      contestInfo: null,
    })
    arenas.set(id, arena)
    flush()
    return arena
  },
  deleteArena(id: string) {
    const arena = arenas.get(id)
    if (!arena) return false
    if (normalizeArena(arena).type === 'official') {
      throw Object.assign(new Error('官方赛场不可删除'), { status: 400 })
    }
    arenas.delete(id)
    artifacts.delete(id)
    juries.delete(id)
    topics.delete(id)
    flush()
    return true
  },
  listArenas() {
    return [...arenas.values()]
      .map((a) => toListItem(normalizeArena(a)))
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'official' ? -1 : 1
        return String(b.lastUpdatedAt || b.createdAt).localeCompare(String(a.lastUpdatedAt || a.createdAt))
      })
  },
  setContestInfo(arenaId: string, info: ContestInfo) {
    const arena = store.getArena(arenaId)
    if (!arena) throw Object.assign(new Error('赛场不存在'), { status: 404 })
    if (arena.type === 'official') throw Object.assign(new Error('官方赛场不可编辑赛事信息'), { status: 400 })
    const next = touchArena(
      {
        ...arena,
        contestInfo: info,
        title: info.name || arena.title,
        name: arena.name || info.name,
      },
      'contest',
      '赛事信息已保存',
    )
    return store.saveArena(next)
  },
  setWorks(arenaId: string, works: WorkItem[]) {
    const arena = store.getArena(arenaId)
    if (!arena) throw Object.assign(new Error('赛场不存在'), { status: 404 })
    if (arena.type === 'official') throw Object.assign(new Error('官方赛场不可整包覆盖作品集'), { status: 400 })
    const next = touchArena(
      {
        ...arena,
        works,
        workCount: works.length,
        source: 'csv',
      },
      'import',
      `作品集已保存 · ${works.length} 件`,
    )
    return store.saveArena(next)
  },
  setTopic(arenaId: string, topic: TopicDraft) {
    topics.set(arenaId, topic)
    const arena = arenas.get(arenaId)
    if (arena) {
      arenas.set(arenaId, touchArena(arena, 'topic', '选题草稿已保存'))
    }
    flush()
    return topic
  },
  getTopic(arenaId: string) {
    return topics.get(arenaId) ?? null
  },
  addArtifact(
    arenaId: string,
    input: {
      kind: ReportArtifact['kind']
      title?: string
      markdown: string
      taskId: string
      mode: 'mock' | 'live'
      status?: ReportArtifact['status']
      message?: string
    },
  ) {
    const now = new Date().toISOString()
    const artifact: ReportArtifact = {
      id: randomUUID(),
      arenaId,
      kind: input.kind,
      title: input.title || KIND_TITLE[input.kind],
      markdown: input.markdown,
      taskId: input.taskId,
      mode: input.mode,
      status: input.status || 'completed',
      createdAt: now,
      updatedAt: now,
      message: input.message,
    }
    const list = artifacts.get(arenaId) || []
    list.unshift(artifact)
    artifacts.set(arenaId, list)
    flush()
    return artifact
  },
  listArtifacts(arenaId: string) {
    return [...(artifacts.get(arenaId) || [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },
  listReportArtifacts(arenaId: string) {
    return store.listArtifacts(arenaId).filter((a) => a.kind !== 'classify')
  },
  getArtifact(arenaId: string, artifactId: string) {
    return (artifacts.get(arenaId) || []).find((a) => a.id === artifactId) || null
  },
  deleteArtifact(arenaId: string, artifactId: string) {
    const list = artifacts.get(arenaId) || []
    const next = list.filter((a) => a.id !== artifactId)
    if (next.length === list.length) return false
    artifacts.set(arenaId, next)
    flush()
    return true
  },
  getReport(arenaId: string) {
    const list = store.listReportArtifacts(arenaId)
    return list.find((a) => a.kind === 'analyze') || list[0] || undefined
  },
  setReport(
    arenaId: string,
    report: {
      markdown: string
      taskId: string
      mode: 'mock' | 'live'
      status?: ReportArtifact['status']
      message?: string
      updatedAt?: string
      kind?: ReportArtifact['kind']
      title?: string
    },
  ) {
    return store.addArtifact(arenaId, {
      kind: report.kind || 'analyze',
      title: report.title,
      markdown: report.markdown,
      taskId: report.taskId,
      mode: report.mode,
      status: report.status,
      message: report.message,
    })
  },
  setJury(arenaId: string, jury: JudgeRound) {
    juries.set(arenaId, jury)
    flush()
    return jury
  },
  getJury(arenaId: string) {
    return juries.get(arenaId)
  },
  getMeta() {
    return { ...meta }
  },
  setGallerySyncMeta(info: { at: string; count: number; error?: string }) {
    meta = {
      ...meta,
      lastGallerySyncAt: info.at,
      lastGallerySyncCount: info.count,
      lastGallerySyncError: info.error,
    }
    flush()
  },
}
