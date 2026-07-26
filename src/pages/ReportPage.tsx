import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MarkdownBody } from '../components/MarkdownBody'
import { api, type ReportListItem } from '../lib/api'
import { formatFriendlyTime, formatUpdatedAt, useArena } from '../lib/arenaContext'
import type { AnalysisReport } from '../lib/types'

const KIND_LABEL: Record<ReportListItem['kind'], string> = {
  analyze: '深度报告',
  jury: '模拟评委',
  chat: '选题对话',
}

const KIND_ORDER: ReportListItem['kind'][] = ['analyze', 'jury', 'chat']

export function ReportPage() {
  const { arena } = useArena()
  const [list, setList] = useState<ReportListItem[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [report, setReport] = useState<AnalysisReport | null>(null)
  const [error, setError] = useState('')
  const [loadingList, setLoadingList] = useState(false)
  const [loadingBody, setLoadingBody] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [pendingDelete, setPendingDelete] = useState<ReportListItem | null>(null)

  useEffect(() => {
    if (!arena) return
    setLoadingList(true)
    setError('')
    api
      .listReports(arena.id)
      .then((r) => {
        setList(r.reports)
        const prefer =
          r.reports.find((x) => x.kind === 'analyze')?.id || r.reports[0]?.id || ''
        setSelectedId(prefer)
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingList(false))
  }, [arena])

  useEffect(() => {
    if (!arena || !selectedId) {
      setReport(null)
      return
    }
    setLoadingBody(true)
    api
      .getReportItem(arena.id, selectedId)
      .then(setReport)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoadingBody(false))
  }, [arena, selectedId])

  const grouped = useMemo(() => {
    const map = new Map<ReportListItem['kind'], ReportListItem[]>()
    for (const k of KIND_ORDER) map.set(k, [])
    for (const item of list) {
      const arr = map.get(item.kind) || []
      arr.push(item)
      map.set(item.kind, arr)
    }
    return KIND_ORDER.map((k) => ({ kind: k, items: map.get(k) || [] })).filter((g) => g.items.length)
  }, [list])

  async function confirmRemove() {
    if (!arena || !pendingDelete) return
    const id = pendingDelete.id
    setPendingDelete(null)
    setDeletingId(id)
    setError('')
    try {
      await api.deleteReport(arena.id, id)
      const next = list.filter((x) => x.id !== id)
      setList(next)
      if (selectedId === id) {
        const prefer = next.find((x) => x.kind === 'analyze')?.id || next[0]?.id || ''
        setSelectedId(prefer)
        if (!prefer) setReport(null)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setDeletingId('')
    }
  }

  function downloadMarkdown() {
    if (!report?.markdown) return
    const title = (report.title || 'report').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60)
    const blob = new Blob([report.markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${title}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!arena) {
    return (
      <div className="panel">
        <h2>请先加载赛场并生成报告</h2>
        <Link className="btn btn-primary" to="/">
          去大厅
        </Link>
      </div>
    )
  }

  return (
    <div className="report-page">
      <div className="sticker-row">
        <span className="sticker">产物档案</span>
        <span className="sticker outline">左选右读</span>
      </div>
      <h1 className="pixel-title" style={{ fontSize: 36 }}>
        分析报告
      </h1>
      <p className="sub">{arena.title} · 深度报告 / 评委 / 对话各自归档，不会互相覆盖</p>
      {error ? <div className="error-banner">{error}</div> : null}

      <div className="report-layout">
        <aside className="panel report-nav">
          <h2>产物列表</h2>
          {loadingList ? <p className="muted">加载中…</p> : null}
          {!loadingList && list.length === 0 ? (
            <p className="muted">暂无产物。可在看板生成深度报告，或在选题台跑评委 / 对话。</p>
          ) : null}
          {grouped.map((g) => (
            <div className="report-group" key={g.kind}>
              <div className="report-group-title">{KIND_LABEL[g.kind]}</div>
              <ul className="report-tree">
                {g.items.map((item) => (
                  <li key={item.id} className="report-tree-row">
                    <button
                      type="button"
                      className={item.id === selectedId ? 'on' : ''}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <strong>{item.title}</strong>
                      <span className="muted">
                        {formatUpdatedAt(item.createdAt)} · {item.mode.toUpperCase()}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="report-del"
                      disabled={deletingId === item.id}
                      title="删除"
                      aria-label={`删除 ${item.title}`}
                      onClick={(e) => {
                        e.stopPropagation()
                        setPendingDelete(item)
                      }}
                    >
                      {deletingId === item.id ? '…' : '删'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </aside>

        <section className="panel report-view">
          {!selectedId ? (
            <p className="muted">从左侧选择一条产物查看</p>
          ) : loadingBody ? (
            <p className="muted">加载正文…</p>
          ) : report ? (
            <>
              <div className="report-view-meta">
                <div className="report-view-meta-main">
                  <span className="stamp">
                    {KIND_LABEL[
                      report.kind === 'jury' || report.kind === 'chat' || report.kind === 'analyze'
                        ? report.kind
                        : 'analyze'
                    ]}
                  </span>
                  <span className="stamp">{report.mode.toUpperCase()}</span>
                  <time
                    className="report-time"
                    dateTime={report.createdAt || report.updatedAt || undefined}
                    title={formatUpdatedAt(report.createdAt || report.updatedAt)}
                  >
                    {formatFriendlyTime(report.createdAt || report.updatedAt)}
                  </time>
                </div>
                <button
                  type="button"
                  className="btn report-dl-btn"
                  disabled={!report.markdown}
                  title="下载 Markdown 原文"
                  onClick={downloadMarkdown}
                >
                  下载 Markdown
                </button>
              </div>
              <h2 className="pixel-title" style={{ fontSize: 22, margin: '12px 0' }}>
                {report.title}
              </h2>
              <MarkdownBody markdown={report.markdown} />
            </>
          ) : (
            <p className="muted">无法加载该报告</p>
          )}
        </section>
      </div>

      {pendingDelete ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setPendingDelete(null)}>
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-report-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="delete-report-title" className="pixel-title" style={{ fontSize: 22, margin: 0 }}>
              确认删除
            </h2>
            <p className="muted" style={{ marginTop: 10 }}>
              确定删除「{pendingDelete.title}」？删除后不可恢复。
            </p>
            <div className="btn-row" style={{ marginTop: 16 }}>
              <button type="button" className="btn btn-primary" onClick={() => void confirmRemove()}>
                确认删除
              </button>
              <button type="button" className="btn" onClick={() => setPendingDelete(null)}>
                取消
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
