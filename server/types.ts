export type ExtraValue = string | number | boolean | string[]

export type ExtraFieldDef = {
  key: string
  label: string
  type: 'string' | 'number' | 'boolean' | 'string[]'
  forJudging?: boolean
  description?: string
}

export type ArenaType = 'official' | 'user'

/** 赛事本身信息（与作品集分离） */
export type ContestInfo = {
  name: string
  shortName?: string
  theme: string
  description: string
  officialUrl: string
  organizer?: string
  startAt: string
  endAt: string
  rulesSummary?: string
  judgeCriteria?: string[]
  notes?: string
}

export type WorkItem = {
  id: string
  title: string
  summary: string
  url?: string
  votes?: number
  tags?: string[]
  updatedAt?: string
  notes?: string
  /** 基础品类（由启发式或 InfiniSynapse 归类） */
  category?: string
  metrics?: {
    popularity?: number
    qualityHint?: number
    engagement?: number
  }
  extras?: Record<string, ExtraValue>
}

export type ContestSnapshot = {
  id: string
  /** 赛场显示名 */
  name: string
  title: string
  type: ArenaType
  source: 'demo_infinisynapse' | 'csv' | 'json' | 'user'
  createdAt: string
  lastUpdatedAt?: string
  lastUpdateKind?:
    | 'demo'
    | 'import'
    | 'classify'
    | 'analyze'
    | 'jury'
    | 'chat'
    | 'topic'
    | 'sync'
    | 'contest'
  lastUpdateNote?: string
  workCount: number
  works: WorkItem[]
  contestInfo?: ContestInfo | null
  extraFieldDefs?: ExtraFieldDef[]
  notes?: string
}

export type TopicDraft = {
  title: string
  pitch: string
  dataPlan: string
  usesInfini: boolean
}

export type JudgeScore = {
  persona: string
  score: number
  reason: string
}

export type JudgeRound = {
  scores: JudgeScore[]
  overall: number
  dissent: string
  taskId?: string
  mode: 'mock' | 'live'
  markdown?: string
}

export type ReportKind = 'analyze' | 'classify' | 'jury' | 'chat'

export type ReportArtifact = {
  id: string
  arenaId: string
  kind: ReportKind
  title: string
  markdown: string
  taskId: string
  mode: 'mock' | 'live'
  status: 'completed' | 'running' | 'failed'
  createdAt: string
  updatedAt?: string
  message?: string
}

/** @deprecated 使用 ReportArtifact */
export type AnalysisReport = ReportArtifact

export type ArenaListItem = {
  id: string
  name: string
  title: string
  type: ArenaType
  source: ContestSnapshot['source']
  workCount: number
  createdAt: string
  lastUpdatedAt?: string
  lastUpdateKind?: ContestSnapshot['lastUpdateKind']
  contestReady: boolean
  worksReady: boolean
  canEnter: boolean
}
