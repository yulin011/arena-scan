import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useArena } from '../lib/arenaContext'
import { useJobs } from '../lib/jobContext'
import {
  BUILTIN_JUDGES,
  DEFAULT_JUDGE_IDS,
  MAX_JUDGES,
  MIN_JUDGES,
} from '../lib/judges'
import type { JudgeRound, TopicDraft } from '../lib/types'

const empty: TopicDraft = {
  title: '',
  pitch: '',
  dataPlan: '',
  usesInfini: true,
}

const QUICK_ASKS = [
  '这个方向是否太卷？如何差异化？',
  '评委席最可能卡我哪一关？',
  '如何用扩展字段打动技术评委？',
]

type CapMode = 'jury' | 'chat'

export function WorkshopPage() {
  const { arena, topic, setTopic } = useArena()
  const { startJob, isKindRunning, anyAgentRunning } = useJobs()
  const [form, setForm] = useState<TopicDraft>(topic || empty)
  const [mode, setMode] = useState<CapMode>('jury')
  const [judgeIds, setJudgeIds] = useState<string[]>([...DEFAULT_JUDGE_IDS])
  const [jury, setJury] = useState<JudgeRound | null>(null)
  const [chatQ, setChatQ] = useState(QUICK_ASKS[0])
  const [chatOut, setChatOut] = useState('')
  const [chatMeta, setChatMeta] = useState<{ taskId?: string; mode?: string }>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (topic) setForm(topic)
  }, [topic])

  if (!arena) {
    return (
      <div className="panel">
        <h2>请先加载赛场</h2>
        <Link className="btn btn-primary" to="/">
          去大厅
        </Link>
      </div>
    )
  }

  const displayName = arena.name || arena.title
  const locked = anyAgentRunning
  const judgeCountOk = judgeIds.length >= MIN_JUDGES && judgeIds.length <= MAX_JUDGES
  const draftReady = Boolean(form.title.trim())

  function switchMode(next: CapMode) {
    if (next === mode) return
    setMode(next)
  }

  function toggleJudge(id: string) {
    setJudgeIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= MIN_JUDGES) return prev
        return prev.filter((x) => x !== id)
      }
      if (prev.length >= MAX_JUDGES) return prev
      return [...prev, id]
    })
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      const res = await api.saveTopic(arena!.id, form)
      setTopic(res.topic)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  async function runJury() {
    if (isKindRunning('jury') || !judgeCountOk) return
    setError('')
    try {
      await api.saveTopic(arena!.id, form)
      setTopic(form)
      const res = await startJob({
        kind: 'jury',
        label: `模拟评委 · ${form.title || '草稿'}`,
        goReport: true,
        run: () => api.jury(arena!.id, form, judgeIds),
      })
      setJury(res)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function runChat() {
    if (isKindRunning('chat')) return
    setError('')
    try {
      const q = chatQ.trim()
      if (!q) {
        setError('请先填写问题')
        return
      }
      await api.saveTopic(arena!.id, form)
      setTopic(form)
      const res = await startJob({
        kind: 'chat',
        label: `选题顾问 · ${q.slice(0, 18)}`,
        goReport: true,
        run: () => api.chat(arena!.id, q),
      })
      setChatOut(res.markdown)
      setChatMeta({ taskId: res.taskId, mode: res.mode })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="workshop-page">
      <div className="workshop-top">
        {anyAgentRunning ? (
          <div className="arena-meta-row" aria-label="页面属性">
            <span className="arena-meta-tag is-live">任务跨页执行中…</span>
          </div>
        ) : null}
        <div className="arena-page-head">
          <h1 className="pixel-title" style={{ fontSize: 34, margin: 0 }}>
            选题台
          </h1>
          <p className="arena-page-arena-name">{displayName}</p>
        </div>
      </div>

      {error ? <div className="error-banner">{error}</div> : null}
      {isKindRunning('jury') || isKindRunning('chat') ? (
        <div className="wait-banner">Agent 执行中，可切页；完成后顶栏提示去报告。</div>
      ) : null}

      <div className="workshop-split-desk">
        <aside className="panel workshop-draft workshop-draft-rail">
          <div className="workshop-section-head">
            <div>
              <div className="workshop-rail-label">INPUT</div>
              <h2>选题草稿</h2>
            </div>
            <span className={`workshop-draft-status${draftReady ? ' ok' : ''}`}>
              {draftReady ? '稿已齐' : '缺标题'}
            </span>
          </div>

          <div className="workshop-draft-stack">
            <label>
              标题
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="例如：赛场扫描仪"
              />
            </label>
            <label>
              简介 / 价值主张
              <textarea
                rows={5}
                value={form.pitch}
                onChange={(e) => setForm({ ...form, pitch: e.target.value })}
                placeholder="解决什么问题？差异在哪？"
              />
            </label>
            <label>
              数据方案
              <textarea
                rows={3}
                value={form.dataPlan}
                onChange={(e) => setForm({ ...form, dataPlan: e.target.value })}
                placeholder="数据从哪来？"
              />
            </label>
            <label className="workshop-check">
              <input
                type="checkbox"
                checked={form.usesInfini}
                onChange={(e) => setForm({ ...form, usesInfini: e.target.checked })}
              />
              计划接入 InfiniSynapse
            </label>
          </div>

          <button className="btn workshop-draft-save" disabled={locked} onClick={() => void save()}>
            {saving ? '保存中…' : '保存草稿'}
          </button>
        </aside>

        <div className="workshop-right">
          <div className="workshop-mode-rail" role="tablist" aria-label="选题能力">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'jury'}
              className={`workshop-mode-tab${mode === 'jury' ? ' on' : ''}`}
              onClick={() => switchMode('jury')}
            >
              <span className="workshop-mode-n">01</span>
              模拟评委
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'chat'}
              className={`workshop-mode-tab${mode === 'chat' ? ' on' : ''}`}
              onClick={() => switchMode('chat')}
            >
              <span className="workshop-mode-n">02</span>
              选题对话
            </button>
          </div>

          <div className="workshop-stage">
            <section
              className={`panel workshop-cap workshop-cap-jury workshop-cap-solo${mode === 'jury' ? ' is-active' : ' is-idle'}`}
              role="tabpanel"
              aria-hidden={mode !== 'jury'}
              inert={mode !== 'jury' ? true : undefined}
            >
              <div className="workshop-cap-head">
                <div>
                  <div className="workshop-cap-badge">01</div>
                  <h2>模拟评委</h2>
                </div>
                <span className="muted">
                  {judgeIds.length}/{MAX_JUDGES}
                </span>
              </div>

              <div className="workshop-judge-grid" role="group" aria-label="选择评委">
                {BUILTIN_JUDGES.map((j) => {
                  const on = judgeIds.includes(j.id)
                  return (
                    <button
                      key={j.id}
                      type="button"
                      className={`workshop-judge-chip${on ? ' on' : ''}`}
                      disabled={locked || (!on && judgeIds.length >= MAX_JUDGES)}
                      aria-pressed={on}
                      tabIndex={mode === 'jury' ? 0 : -1}
                      onClick={() => toggleJudge(j.id)}
                    >
                      <span className="workshop-judge-tag">{j.tag}</span>
                      <strong>{j.persona}</strong>
                      <span className="muted">{j.focus}</span>
                      <span className="workshop-judge-mark" aria-hidden>
                        {on ? '✓' : '+'}
                      </span>
                    </button>
                  )
                })}
              </div>

              <button
                className="btn btn-primary workshop-cap-cta"
                disabled={locked || isKindRunning('jury') || !judgeCountOk || !draftReady}
                tabIndex={mode === 'jury' ? 0 : -1}
                onClick={() => void runJury()}
              >
                {isKindRunning('jury')
                  ? '评委审议中…'
                  : `开始审议（${judgeIds.length} 位）`}
              </button>

              {jury ? (
                <div className="workshop-jury-inline">
                  <div className="workshop-jury-overall">
                    <span className="stamp">OVERALL {jury.overall}</span>
                    <span className="muted">
                      {jury.mode.toUpperCase()} · taskId: {jury.taskId || '-'}
                    </span>
                  </div>
                  <p className="workshop-jury-dissent">{jury.dissent}</p>
                  <div className="score-grid workshop-score-grid">
                    {jury.scores.map((s) => (
                      <div className="score-card" key={s.persona}>
                        <div className="num">{s.score}</div>
                        <strong>{s.persona}</strong>
                        <p className="muted">{s.reason}</p>
                      </div>
                    ))}
                  </div>
                  <div className="workshop-after-row">
                    <Link className="btn" to="/report" tabIndex={mode === 'jury' ? 0 : -1}>
                      完整报告
                    </Link>
                    <button
                      type="button"
                      className="btn"
                      tabIndex={mode === 'jury' ? 0 : -1}
                      onClick={() => switchMode('chat')}
                    >
                      选题对话 →
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            <section
              className={`panel workshop-cap workshop-cap-chat workshop-cap-solo${mode === 'chat' ? ' is-active' : ' is-idle'}`}
              role="tabpanel"
              aria-hidden={mode !== 'chat'}
              inert={mode !== 'chat' ? true : undefined}
            >
              <div className="workshop-cap-head">
                <div>
                  <div className="workshop-cap-badge">02</div>
                  <h2>选题对话</h2>
                </div>
              </div>
              <div className="workshop-quick-asks" role="group" aria-label="快捷提问">
                {QUICK_ASKS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={`workshop-ask-chip${chatQ === q ? ' on' : ''}`}
                    disabled={locked}
                    tabIndex={mode === 'chat' ? 0 : -1}
                    onClick={() => setChatQ(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <label className="workshop-ask-label">
                问题
                <textarea
                  rows={3}
                  value={chatQ}
                  tabIndex={mode === 'chat' ? 0 : -1}
                  onChange={(e) => setChatQ(e.target.value)}
                />
              </label>
              <button
                className="btn btn-primary workshop-cap-cta"
                disabled={locked || isKindRunning('chat')}
                tabIndex={mode === 'chat' ? 0 : -1}
                onClick={() => void runChat()}
              >
                {isKindRunning('chat') ? '顾问思考中…' : '询问选题顾问'}
              </button>
              {chatOut ? (
                <div className="workshop-chat-out">
                  <p className="muted">
                    {(chatMeta.mode || '').toUpperCase()} · taskId: {chatMeta.taskId || '-'}
                  </p>
                  <pre>{chatOut}</pre>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
