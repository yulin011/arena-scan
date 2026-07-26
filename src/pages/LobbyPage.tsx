import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LobbyHeroStage } from '../components/LobbyHeroStage'
import { api } from '../lib/api'
import { formatUpdatedAt, useArena } from '../lib/arenaContext'
import type { ArenaListItem } from '../lib/types'

const STEPS = [
  { n: '01', t: '装载赛场', d: '进入「InfiniSynapse Vibe Coding」，或新建赛场并导入赛事信息 + 作品集' },
  { n: '02', t: '数据洞察', d: '拥挤度、关键词、机会指数——本地确定性统计秒出' },
  { n: '03', t: 'Agent 深研', d: 'InfiniSynapse 长任务：深度报告 / 多评委 / 选题对话' },
]

export function LobbyPage() {
  const nav = useNavigate()
  const { setArenaBundle, arena } = useArena()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [list, setList] = useState<ArenaListItem[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)

  async function refreshList() {
    const r = await api.listArenas()
    setList(r.arenas)
  }

  useEffect(() => {
    refreshList().catch(() => setList([]))
  }, [arena?.lastUpdatedAt, arena?.id])

  async function enterOfficial() {
    setLoading(true)
    setError('')
    setInfo('')
    try {
      const data = await api.loadDemo({ reset: false })
      setArenaBundle(data.arena, data.stats)
      setInfo(data.message || '已进入 InfiniSynapse Vibe Coding')
      await refreshList()
      nav('/arena')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function enterArena(id: string) {
    setLoading(true)
    setError('')
    try {
      const data = await api.enterArena(id)
      setArenaBundle(data.arena, data.stats, data.topic)
      nav('/arena')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function createArena() {
    const name = newName.trim()
    if (!name) {
      setError('请填写赛场名称')
      return
    }
    setCreating(true)
    setError('')
    try {
      await api.createArena(name)
      setNewName('')
      setShowCreate(false)
      setInfo(`已新建赛场「${name}」，请分别完善赛事信息与作品集后再进入`)
      await refreshList()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  async function removeArena(id: string, name: string) {
    if (!confirm(`确定删除赛场「${name}」？作品、草稿与报告将一并删除。`)) return
    setLoading(true)
    setError('')
    try {
      await api.deleteArena(id)
      await refreshList()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  async function syncOfficial() {
    setLoading(true)
    setError('')
    try {
      await api.syncGallery()
      await refreshList()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <div className="lobby-layout">
        <section>
          <div className="sticker-row">
            <span className="sticker">2026 赛季指南</span>
            <span className="sticker outline">VIBE CODING</span>
            <span className="sticker outline">SCAN · COMPARE · DECIDE</span>
          </div>
          <p className="muted" style={{ fontFamily: 'var(--font-pixel)', marginTop: 12 }}>
            --- + CONTEST HANDBOOK + ---
          </p>
          <h1 className="pixel-title hero-title">赛场扫描仪</h1>
          <p className="pixel-title" style={{ fontSize: 22, marginTop: 8 }}>
            = ARENA SCAN =
          </p>
          <p className="hero-slogan">分析赛场数据，看清拥挤态势，辅助参赛选题。</p>
          {error ? <div className="error-banner">{error}</div> : null}
          {info ? <p className="muted">{info}</p> : null}
          <div className="btn-row">
            <button
              className="btn btn-primary"
              disabled={loading}
              title="进入默认官方赛场"
              onClick={() => void enterOfficial()}
            >
              {loading ? '进入中…' : '进入 InfiniSynapse Vibe Coding'}
            </button>
            <button
              className="btn"
              disabled={loading || creating}
              onClick={() => {
                setError('')
                setNewName('')
                setShowCreate(true)
              }}
            >
              新建赛场
            </button>
          </div>
        </section>
        <LobbyHeroStage />
      </div>

      <section className="panel">
        <h2>赛场列表</h2>
        {!list.length ? <p className="muted">暂无赛场。可先进入官方赛场，或新建一个。</p> : null}
        <ul className="arena-list">
          {list.map((a) => (
            <li key={a.id} className="arena-list-row">
              <div className="arena-list-main">
                <strong>{a.name || a.title}</strong>
                <span className="muted">
                  {a.type === 'official' ? (
                    <span className="stamp" style={{ marginRight: 6 }}>
                      默认
                    </span>
                  ) : null}
                  {a.workCount} 件作品
                  {a.lastUpdatedAt ? ` · 更新 ${formatUpdatedAt(a.lastUpdatedAt)}` : ''}
                  {!a.canEnter && a.type === 'user' ? (
                    <>
                      {' '}
                      · 未就绪（赛事 {a.contestReady ? '✓' : '✗'} / 作品 {a.worksReady ? '✓' : '✗'}）
                    </>
                  ) : null}
                </span>
              </div>
              <div className="arena-list-actions">
                {a.type === 'official' ? (
                  <>
                    <button className="btn btn-primary" disabled={loading} onClick={() => void enterArena(a.id)}>
                      进入
                    </button>
                    <button className="btn" disabled={loading} onClick={() => void syncOfficial()}>
                      同步作品长廊
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="btn btn-primary"
                      disabled={loading || !a.canEnter}
                      title={!a.canEnter ? '请先完善赛事信息与作品集' : '进入赛场'}
                      onClick={() => void enterArena(a.id)}
                    >
                      进入
                    </button>
                    <Link className="btn" to={`/arenas/${a.id}/contest`}>
                      赛事信息
                    </Link>
                    <Link className="btn" to={`/arenas/${a.id}/works`}>
                      作品集
                    </Link>
                    <button className="btn" disabled={loading} onClick={() => void removeArena(a.id, a.name || a.title)}>
                      删除
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel flow-panel">
        <h2>开工路径 · 三步</h2>
        <div className="flow-grid">
          {STEPS.map((s) => (
            <div className="flow-card" key={s.n}>
              <div className="flow-n">{s.n}</div>
              <strong>{s.t}</strong>
              <p className="muted">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      {showCreate ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => !creating && setShowCreate(false)}
        >
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-arena-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="create-arena-title" className="pixel-title" style={{ fontSize: 22 }}>
              新建赛场
            </h2>
            <p className="muted">输入名称后创建空壳赛场，再分别导入赛事信息与作品集。</p>
            <label className="modal-field">
              赛场名称
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void createArena()
                  if (e.key === 'Escape') setShowCreate(false)
                }}
                placeholder="例如：外滩黑客松 2026"
              />
            </label>
            <div className="btn-row" style={{ marginTop: 14 }}>
              <button className="btn btn-primary" disabled={creating} onClick={() => void createArena()}>
                {creating ? '创建中…' : '创建'}
              </button>
              <button className="btn" disabled={creating} onClick={() => setShowCreate(false)}>
                取消
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
