import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ImportGuideComicModal } from '../components/ImportGuideComicModal'
import { api } from '../lib/api'
import type { ContestInfo } from '../lib/types'

const empty: ContestInfo = {
  name: '',
  shortName: '',
  theme: '',
  description: '',
  officialUrl: '',
  organizer: '',
  startAt: '',
  endAt: '',
  rulesSummary: '',
  judgeCriteria: [],
  notes: '',
}

export function ContestEditPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [form, setForm] = useState<ContestInfo>(empty)
  const [criteriaText, setCriteriaText] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [guideOpen, setGuideOpen] = useState(true)

  useEffect(() => {
    if (!id) return
    api
      .getContest(id)
      .then((r) => {
        if (r.type === 'official') {
          setError('官方赛场不可编辑赛事信息')
          return
        }
        setForm({ ...empty, ...r.contestInfo })
        setCriteriaText((r.contestInfo.judgeCriteria || []).join('、'))
        setReady(r.contestReady)
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [id])

  function patch<K extends keyof ContestInfo>(key: K, value: ContestInfo[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function onUpload(file: File) {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      const preview = await api.importContestPreview(id, data)
      setForm({ ...empty, ...preview.contestInfo })
      setCriteriaText((preview.contestInfo.judgeCriteria || []).join('、'))
      setReady(preview.contestReady)
      setInfo(preview.contestReady ? '已填充表单，请确认后保存' : '已填充，但仍缺必填字段，请补全后保存')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const judgeCriteria = criteriaText
        .split(/[,，、|]/)
        .map((s) => s.trim())
        .filter(Boolean)
      const payload = { ...form, judgeCriteria }
      const res = await api.saveContest(id, payload)
      setReady(res.contestReady)
      setInfo('赛事信息已保存')
      setTimeout(() => nav('/'), 600)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {guideOpen ? <ImportGuideComicModal variant="contest" onClose={() => setGuideOpen(false)} /> : null}
      <div className="sticker-row">
        <span className="sticker">赛事信息</span>
        <span className="sticker outline">{ready ? '已就绪' : '未就绪'}</span>
      </div>
      <h1 className="pixel-title" style={{ fontSize: 32 }}>
        编辑赛事信息
      </h1>
      <p className="sub">必填：名称、主题、说明、官方链接、开始/结束日期。可下载模板后用外部 Agent 整理再上传。</p>
      {error ? <div className="error-banner">{error}</div> : null}
      {info ? <p className="muted">{info}</p> : null}

      <div className="btn-row">
        <a className="btn" href={api.contestTemplateUrl(id)} download="contest.json">
          下载 contest.json 模板
        </a>
        <label className="btn" style={{ cursor: 'pointer' }}>
          上传 JSON 填充
          <input
            type="file"
            accept=".json,application/json"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void onUpload(f)
              e.target.value = ''
            }}
          />
        </label>
        <Link className="btn" to="/">
          回大厅
        </Link>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="form-grid">
          <label>
            比赛全称 *
            <input value={form.name} onChange={(e) => patch('name', e.target.value)} />
          </label>
          <label>
            短名
            <input value={form.shortName || ''} onChange={(e) => patch('shortName', e.target.value)} />
          </label>
          <label>
            主题 *
            <input value={form.theme} onChange={(e) => patch('theme', e.target.value)} />
          </label>
          <label>
            官方链接 *
            <input value={form.officialUrl} onChange={(e) => patch('officialUrl', e.target.value)} />
          </label>
          <label>
            开始日 *
            <input value={form.startAt} onChange={(e) => patch('startAt', e.target.value)} placeholder="YYYY-MM-DD" />
          </label>
          <label>
            结束日 *
            <input value={form.endAt} onChange={(e) => patch('endAt', e.target.value)} placeholder="YYYY-MM-DD" />
          </label>
          <label style={{ gridColumn: '1 / -1' }}>
            比赛说明 *
            <textarea rows={4} value={form.description} onChange={(e) => patch('description', e.target.value)} />
          </label>
          <label>
            主办方
            <input value={form.organizer || ''} onChange={(e) => patch('organizer', e.target.value)} />
          </label>
          <label>
            评委维度（顿号/逗号分隔）
            <input value={criteriaText} onChange={(e) => setCriteriaText(e.target.value)} />
          </label>
          <label style={{ gridColumn: '1 / -1' }}>
            规则摘要
            <textarea rows={3} value={form.rulesSummary || ''} onChange={(e) => patch('rulesSummary', e.target.value)} />
          </label>
          <label style={{ gridColumn: '1 / -1' }}>
            备注
            <textarea rows={2} value={form.notes || ''} onChange={(e) => patch('notes', e.target.value)} />
          </label>
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn btn-primary" disabled={busy} onClick={() => void save()}>
            {busy ? '保存中…' : '保存赛事信息'}
          </button>
        </div>
      </section>
    </div>
  )
}
