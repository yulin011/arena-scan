import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { api } from '../lib/api'
import { useArena } from '../lib/arenaContext'
import { useJobs } from '../lib/jobContext'

export function Shell() {
  const { arena, setArenaBundle } = useArena()
  const { jobs, running, dismissJob, clearFinished, anyAgentRunning } = useJobs()
  const [health, setHealth] = useState<{
    mock: boolean
    hasKey: boolean
    gallery?: {
      lastSyncAt: string | null
      lastSyncCount: number | null
      lastSyncError: string | null
      intervalMs: number
    }
  } | null>(null)
  const lastSyncRef = useRef<string | null>(null)

  useEffect(() => {
    const pull = () => {
      api
        .health()
        .then(async (h) => {
          setHealth(h)
          const at = h.gallery?.lastSyncAt || null
          if (at && lastSyncRef.current && at !== lastSyncRef.current && arena?.id) {
            try {
              const data = await api.getArena(arena.id)
              setArenaBundle(data.arena, data.stats, data.topic)
            } catch {
              /* ignore */
            }
          }
          if (at) lastSyncRef.current = at
        })
        .catch(() => setHealth(null))
    }
    pull()
    const t = setInterval(pull, 15000)
    return () => clearInterval(t)
  }, [arena?.id, setArenaBundle])

  const agentLive = Boolean(health && !health.mock && health.hasKey)
  const agentLabel = !health
    ? 'Agent: …'
    : health.mock
      ? 'Agent: MOCK'
      : health.hasKey
        ? 'Agent: LIVE · InfiniSynapse'
        : 'Agent: 无 Key'

  const recent = jobs.filter((j) => j.status !== 'running').slice(0, 3)
  const showDock = running.length > 0 || recent.length > 0

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-mini">赛场扫描仪 · ARENA SCAN</div>
        <nav className="nav-links">
          <NavLink to="/" end>
            大厅
          </NavLink>
          <NavLink to="/arena">看板</NavLink>
          <NavLink to="/workshop">选题</NavLink>
          <NavLink to="/report">报告</NavLink>
        </nav>
        <div className="topbar-right">
          <span
            className={`agent-pill ${health && !health.mock ? 'live' : 'mock'}${agentLive ? ' is-online' : ''}`}
            title={agentLive ? '已连接 InfiniSynapse Agent' : undefined}
          >
            <i className={`agent-status-dot${agentLive ? ' on' : ''}`} aria-hidden />
            {agentLabel}
          </span>
          {anyAgentRunning ? (
            <span className="agent-pill live" title="切换页面不会中断任务">
              任务进行中 · {running.length}
            </span>
          ) : null}
          <div className="status-chip" title={arena?.lastUpdateNote || arena?.name || arena?.title || '尚未加载赛场'}>
            {arena ? <>当前赛场：{arena.name || arena.title}</> : '当前赛场：未加载'}
          </div>
        </div>
      </header>

      {showDock ? (
        <div className="job-dock" role="status">
          <div className="job-dock-inner">
            {running.map((j) => (
              <div className="job-chip running" key={j.id}>
                <span className="job-dot" />
                <strong>{j.label}</strong>
                <span className="muted">执行中 · 可切换页面</span>
              </div>
            ))}
            {recent.map((j) => (
              <div className={`job-chip ${j.status}`} key={j.id}>
                <strong>{j.label}</strong>
                <span className="muted">{j.status === 'done' ? j.message || '完成' : j.message || '失败'}</span>
                {j.status === 'done' && j.goReport ? (
                  <Link className="job-link" to="/report" onClick={() => dismissJob(j.id)}>
                    去报告
                  </Link>
                ) : null}
                <button type="button" className="job-x" onClick={() => dismissJob(j.id)} aria-label="关闭">
                  ×
                </button>
              </div>
            ))}
            {recent.length ? (
              <button type="button" className="job-clear" onClick={clearFinished}>
                清除已完成
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <main className="page">
        <Outlet />
      </main>
      <footer className="footer-bar">
        <span>ARENA SCAN v1.0 · SCAN · COMPARE · DECIDE</span>
        <span>长廊自动同步 · Agent 任务跨页保持</span>
      </footer>
    </div>
  )
}
