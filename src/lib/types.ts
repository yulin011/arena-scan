export type ExtraValue = string | number | boolean | string[]

export type ExtraFieldDef = {
  key: string
  label: string
  type: 'string' | 'number' | 'boolean' | 'string[]'
  forJudging?: boolean
  description?: string
}

export type ArenaType = 'official' | 'user'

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
  category?: string
  extras?: Record<string, ExtraValue>
}

export type ContestSnapshot = {
  id: string
  name: string
  title: string
  type: ArenaType
  source: string
  createdAt: string
  lastUpdatedAt?: string
  lastUpdateKind?: string
  lastUpdateNote?: string
  workCount: number
  works: WorkItem[]
  contestInfo?: ContestInfo | null
  extraFieldDefs?: ExtraFieldDef[]
  notes?: string
}

export type ArenaListItem = {
  id: string
  name: string
  title: string
  type: ArenaType
  source: string
  workCount: number
  createdAt: string
  lastUpdatedAt?: string
  lastUpdateKind?: string
  contestReady: boolean
  worksReady: boolean
  canEnter: boolean
}

export type ArenaStats = {
  workCount: number
  sumVotes: number
  avgVotes: number
  p50: number
  p90: number
  crowdedCategories: { name: string; count: number; share: number; crowdScore: number }[]
  topKeywords: { word: string; count: number }[]
  topTags: { tag: string; count: number }[]
  opportunityHints: string[]
  workRows: {
    id: string
    title: string
    votes: number
    category: string
    relativeOpportunity: number
    url?: string
    extras: Record<string, ExtraValue>
    updatedAt?: string
    daysAgo?: number | null
  }[]
  disclaimer: string
  opportunityFormula?: {
    title: string
    meta?: string
    meaning?: string
    steps: string[]
    note: string
  }
  time?: {
    note: string
    calendar: { date: string; count: number; votes: number }[]
    maxDayCount: number
    freshnessBars: { key: string; label: string; count: number }[]
    freshness: { d3: number; d7: number; d14: number; older: number; unknown: number }
    recent7: number
    scatter: {
      id: string
      title: string
      votes: number
      daysAgo: number
      x: number
      y: number
      category: string
    }[]
    maxVotes: number
    freshHot: { id: string; title: string; votes: number; daysAgo: number; tag: string }[]
    stalePopular: { id: string; title: string; votes: number; daysAgo: number; tag: string }[]
  }
  structure?: {
    withDemo: number
    demoRate: number
    mentionsInfini: number
    richViz: number
    exposesTaskId: number
    officialCount: number
    playerCount: number
    withUpdatedAt: number
    updatedCoverage: number
  }
  sourceMix?: { name: string; count: number; share: number }[]
  voteOppScatter?: {
    id: string
    title: string
    votes: number
    opportunity: number
    x: number
    y: number
    category: string
  }[]
}

export type TopicDraft = {
  title: string
  pitch: string
  dataPlan: string
  usesInfini: boolean
}

export type JudgeRound = {
  scores: { persona: string; score: number; reason: string }[]
  overall: number
  dissent: string
  taskId?: string
  mode: 'mock' | 'live'
  markdown?: string
}

export type AnalysisReport = {
  id?: string
  kind?: 'analyze' | 'classify' | 'jury' | 'chat'
  title?: string
  markdown: string
  taskId: string
  mode: 'mock' | 'live'
  status: string
  createdAt?: string
  updatedAt?: string
}
