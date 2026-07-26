import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArenaInsightFan } from '../components/ArenaInsightFan'
import { api } from '../lib/api'
import { formatUpdatedAt, useArena } from '../lib/arenaContext'
import { useJobs } from '../lib/jobContext'

export function ArenaPage() {
  const nav = useNavigate()
  const { arena, stats, setArenaBundle, hydrating } = useArena()
  const { startJob, isKindRunning, anyAgentRunning } = useJobs()
  const [localBusy, setLocalBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [sort, setSort] = useState<'opp' | 'votes' | 'cat'>('opp')
  const [gallery, setGallery] = useState<{
    lastSyncAt: string | null
    lastSyncCount: number | null
    lastSyncError: string | null
    intervalMs: number
  } | null>(null)
  const [enterAnim, setEnterAnim] = useState(true)
  const busy = localBusy || anyAgentRunning

  useEffect(() => {
    setEnterAnim(true)
    const t = window.setTimeout(() => setEnterAnim(false), 2200)
    return () => window.clearTimeout(t)
  }, [arena?.id])

  useEffect(() => {
    const pull = () => {
      api
        .galleryStatus()
        .then(setGallery)
        .catch(() => setGallery(null))
    }
    pull()
    const t = setInterval(pull, 15000)
    return () => clearInterval(t)
  }, [])

  const rankedWorks = useMemo(() => {
    if (!stats) return []
    const rows = [...stats.workRows]
    if (sort === 'votes') rows.sort((a, b) => b.votes - a.votes)
    else if (sort === 'cat') rows.sort((a, b) => a.category.localeCompare(b.category, 'zh') || b.votes - a.votes)
    else rows.sort((a, b) => b.relativeOpportunity - a.relativeOpportunity)
    return rows
  }, [stats, sort])

  if (hydrating) {
    return (
      <div className="panel">
        <h2>正在恢复本地赛场…</h2>
        <p className="muted">从磁盘快照回填，请稍候。</p>
      </div>
    )
  }

  if (!arena || !stats) {
    return (
      <div className="panel">
        <h2>尚未加载赛场</h2>
        <p className="muted">请先回大厅加载 InfiniSynapse 演示包或导入清单。</p>
        <Link className="btn btn-primary" to="/" style={{ marginTop: 12, display: 'inline-flex' }}>
          去大厅
        </Link>
      </div>
    )
  }

  async function dataInsight() {
    if (!arena || isKindRunning('classify') || localBusy) return
    const official = arena.type === 'official' || arena.source === 'demo_infinisynapse'
    setError('')
    setInfo(official ? '正在同步作品并刷新洞察…' : '正在刷新洞察统计…')
    setLocalBusy(true)
    try {
      if (official) {
        const synced = await api.syncGallery()
        setArenaBundle(synced.arena, synced.stats)
        const g = await api.galleryStatus().catch(() => null)
        if (g) setGallery(g)
      } else {
        const data = await api.getArena(arena.id)
        setArenaBundle(data.arena, data.stats, data.topic)
      }
      setLocalBusy(false)
      const res = await startJob({
        kind: 'classify',
        label: '数据洞察',
        goReport: false,
        run: () => api.classify(arena.id),
      })
      setArenaBundle(res.arena, res.stats)
      setInfo(res.message || '数据洞察已更新：作品与各项统计已刷新')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLocalBusy(false)
    }
  }

  async function deepAnalyze() {
    if (!arena || isKindRunning('analyze')) return
    setError('')
    setInfo('深度报告任务已提交，可切换页面；完成后可在报告页查看。')
    try {
      await startJob({
        kind: 'analyze',
        label: '深度赛场报告',
        goReport: true,
        run: () => api.analyze(arena.id),
      })
      nav('/report')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const topOpp = rankedWorks[0]
  const topCat = stats.crowdedCategories[0]
  const maxCrowd = Math.max(...stats.crowdedCategories.map((c) => c.count), 1)

  const displayName = arena.name || arena.title
  const isOfficial = arena.type === 'official' || arena.source === 'demo_infinisynapse'
  const syncLabel =
    !isOfficial || !gallery
      ? ''
      : gallery.lastSyncError
        ? '长廊同步失败'
        : gallery.lastSyncAt
          ? `长廊同步 ${formatUpdatedAt(gallery.lastSyncAt)}${
              gallery.lastSyncCount != null ? ` · ${gallery.lastSyncCount} 件` : ''
            }`
          : '长廊同步：等待首次…'

  const note = arena.lastUpdateNote || ''
  const noteIsGallerySync = /自动同步长廊|gallery|startup|manual/i.test(note)

  return (
    <div className={`arena-page${enterAnim ? ' arena-enter' : ''}`} key={arena.id}>
      <div className="arena-meta-row arena-enter-stickers" aria-label="页面属性">
        <span className="arena-meta-tag">赛场扫描</span>
        <span className="arena-meta-tag">确定性统计</span>
        <span className="arena-meta-tag">手册内页图表</span>
        {anyAgentRunning ? <span className="arena-meta-tag is-live">Agent 工作中（跨页保持）…</span> : null}
      </div>
      <div className="arena-page-head arena-enter-title">
        <h1 className="pixel-title" style={{ fontSize: 36, margin: 0 }}>
          赛场看板
        </h1>
        <p className="arena-page-arena-name">{displayName}</p>
      </div>
      <p className="sub arena-enter-sub">
        {arena.lastUpdatedAt ? (
          <>
            <span className="stamp">更新 {formatUpdatedAt(arena.lastUpdatedAt)}</span>
            {syncLabel ? (
              <span
                className={`gallery-sync-chip inline${gallery?.lastSyncError ? ' is-error' : ''}`}
                title={
                  gallery?.lastSyncError ||
                  `官方长廊每 ${Math.round((gallery?.intervalMs || 1800000) / 60000)} 分钟自动同步`
                }
              >
                {syncLabel}
              </span>
            ) : null}
            {note && !noteIsGallerySync ? <span className="muted"> · {note}</span> : null}
          </>
        ) : (
          <span className="muted">尚未记录更新时间</span>
        )}
      </p>
      {error ? <div className="error-banner">{error}</div> : null}
      {info ? <p className="muted">{info}</p> : null}

      <div className="kpi-strip arena-enter-kpis">
        <div className="kpi">
          <span className="kpi-label">作品</span>
          <span className="kpi-value">{stats.workCount}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">拥挤头牌</span>
          <span className="kpi-value kpi-sm">{topCat?.name || '—'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">最高机会指数</span>
          <span className="kpi-value">{topOpp?.relativeOpportunity ?? '—'}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">票 P90</span>
          <span className="kpi-value">{stats.p90}</span>
        </div>
        <div className="kpi">
          <span className="kpi-label">近 7 日更新</span>
          <span className="kpi-value">{stats.time?.recent7 ?? '—'}</span>
        </div>
      </div>

      <div className="arena-action-bar arena-enter-actions">
        <div className="arena-action-label">
          <strong className="arena-action-title">本页操作</strong>
          <em className="muted">调用 InfiniSynapse Agent 执行任务</em>
        </div>
        <div className="arena-action-btns">
          <button
            className="btn btn-primary arena-action-primary"
            disabled={busy || isKindRunning('analyze')}
            onClick={deepAnalyze}
          >
            {isKindRunning('analyze') ? 'Agent 分析中…' : '生成深度报告'}
          </button>
          <button
            className="btn arena-action-secondary"
            disabled={busy || localBusy || isKindRunning('classify')}
            title={
              isOfficial
                ? '同步官方作品，并刷新品类、机会指数与下方各项洞察'
                : '重新加载作品并刷新品类、机会指数与下方各项洞察'
            }
            onClick={() => void dataInsight()}
          >
            {localBusy || isKindRunning('classify') ? '洞察更新中…' : '数据洞察'}
          </button>
        </div>
      </div>

      <ArenaInsightFan stats={stats} maxCrowd={maxCrowd} />

      <section className="panel arena-hints-board arena-enter-hints-board">
        <div className="arena-hints-head">
          <div>
            <h2>机会提示</h2>
            <p className="muted">{stats.disclaimer}</p>
          </div>
          <span className="stamp arena-hints-stamp">READ BEFORE PICK</span>
        </div>
        <div className="arena-hint-cards arena-enter-hints">
          {stats.opportunityHints.map((h, i) => (
            <article className="arena-hint-card" key={h}>
              <span className="arena-hint-n">{String(i + 1).padStart(2, '0')}</span>
              <p>{h}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel arena-enter-works">
        <div className="formula-banner" aria-label="机会指数含义与公式">
          <div className="formula-head">
            <div className="formula-title">
              {stats.opportunityFormula?.title || '机会指数'}
            </div>
            <span className="formula-meta">
              {stats.opportunityFormula?.meta || '多因子加权 · 本地确定性 · 非获奖预测'}
            </span>
          </div>
          <p className="formula-meaning">
            <span className="formula-meaning-label">含义</span>
            {stats.opportunityFormula?.meaning ||
              '表示该作品所在赛道的「可切入空白」：综合赛道拥挤、相对热度、能否公网体验、近期是否仍在更新。分数越高，越可能还有选题空间；不是获奖概率，也不是质量评分。'}
          </p>
          <ol className="formula-steps">
            {(
              stats.opportunityFormula?.steps || [
                '稀疏度 42%：1 − √(本品类作品占比)',
                '冷热度 28%：1 / (1 + 票数÷全场 P90)',
                '可体验 15%：有公网演示加权更高',
                '活跃度 15%：按最近更新时间分档',
                '合成后钳制在 8–92',
              ]
            ).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="formula-note">
            {stats.opportunityFormula?.note ||
              '四项权重合计 100%。指数随作品集与品类变化重算，不是获奖预测。'}
          </p>
        </div>

        <div className="works-head">
          <div>
            <h2>参赛票卡 · 作品一览</h2>
            <p className="muted">大数字 = 官方票数；条上分数 = 机会指数（赛道可切入空白，非获奖预测）</p>
          </div>
          <div className="sort-pills" role="group" aria-label="排序">
            <button
              type="button"
              className={sort === 'opp' ? 'on' : ''}
              onClick={() => {
                setEnterAnim(false)
                setSort('opp')
              }}
            >
              按机会指数
            </button>
            <button
              type="button"
              className={sort === 'votes' ? 'on' : ''}
              onClick={() => {
                setEnterAnim(false)
                setSort('votes')
              }}
            >
              按票数
            </button>
            <button
              type="button"
              className={sort === 'cat' ? 'on' : ''}
              onClick={() => {
                setEnterAnim(false)
                setSort('cat')
              }}
            >
              按品类
            </button>
          </div>
        </div>

        <div className="ticket-grid arena-enter-tickets">
          {rankedWorks.map((w, i) => (
            <article className="ticket-card" key={w.id} style={{ ['--ticket-i' as string]: String(Math.min(i, 11)) }}>
              <div className="ticket-rank">#{i + 1}</div>
              <div className="ticket-votes">
                <span className="ticket-votes-n">{w.votes}</span>
                <span className="ticket-votes-l">VOTES</span>
              </div>
              <h3 className="ticket-title">{w.title}</h3>
              <div className="ticket-ribbon">{w.category || '未归类'}</div>
              <div className="ticket-opp">
                <div className="ticket-opp-label">
                  <span>机会指数</span>
                  <strong>{w.relativeOpportunity}</strong>
                </div>
                <div className="bar">
                  <span style={{ width: `${Math.min(100, w.relativeOpportunity)}%` }} />
                </div>
              </div>
              {w.url ? (
                <a className="ticket-link" href={w.url} target="_blank" rel="noreferrer">
                  体验 →
                </a>
              ) : (
                <span className="ticket-link muted">暂无公网链接</span>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
