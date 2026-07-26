import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'
import type { ArenaStats, ContestSnapshot, TopicDraft } from './types'

type ArenaState = {
  arena: ContestSnapshot | null
  stats: ArenaStats | null
  topic: TopicDraft | null
  hydrating: boolean
  setArenaBundle: (arena: ContestSnapshot, stats: ArenaStats, topic?: TopicDraft | null) => void
  setTopic: (topic: TopicDraft | null) => void
  clear: () => void
}

const Ctx = createContext<ArenaState | null>(null)

export function ArenaProvider({ children }: { children: ReactNode }) {
  const [arena, setArena] = useState<ContestSnapshot | null>(null)
  const [stats, setStats] = useState<ArenaStats | null>(null)
  const [topic, setTopic] = useState<TopicDraft | null>(null)
  const [hydrating, setHydrating] = useState(true)

  useEffect(() => {
    const id = sessionStorage.getItem('arenaId')
    if (!id) {
      setHydrating(false)
      return
    }
    let cancelled = false
    api
      .getArena(id)
      .then((data) => {
        if (cancelled) return
        setArena(data.arena)
        setStats(data.stats)
        setTopic(data.topic)
        sessionStorage.setItem('arenaId', data.arena.id)
      })
      .catch(() => {
        if (!cancelled) sessionStorage.removeItem('arenaId')
      })
      .finally(() => {
        if (!cancelled) setHydrating(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo<ArenaState>(
    () => ({
      arena,
      stats,
      topic,
      hydrating,
      setArenaBundle: (a, s, t = null) => {
        setArena(a)
        setStats(s)
        setTopic(t)
        sessionStorage.setItem('arenaId', a.id)
      },
      setTopic,
      clear: () => {
        setArena(null)
        setStats(null)
        setTopic(null)
        sessionStorage.removeItem('arenaId')
      },
    }),
    [arena, stats, topic, hydrating],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useArena() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useArena outside provider')
  return ctx
}

/** 展示本地时间 */
export function formatUpdatedAt(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-CN', { hour12: false })
}

/** 相对/分档时间，更易扫读；完整时刻可放 title */
export function formatFriendlyTime(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const now = Date.now()
  const diff = now - d.getTime()
  if (diff >= 0) {
    const sec = Math.floor(diff / 1000)
    if (sec < 60) return '刚刚'
    const min = Math.floor(sec / 60)
    if (min < 60) return `${min} 分钟前`
    const hr = Math.floor(min / 60)
    if (hr < 24) return `${hr} 小时前`
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const today = new Date()
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const startThat = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const dayDiff = Math.round((startToday - startThat) / 86400000)
  if (dayDiff === 0) return `今天 ${hm}`
  if (dayDiff === 1) return `昨天 ${hm}`
  if (d.getFullYear() === today.getFullYear()) {
    return `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
  }
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
}
