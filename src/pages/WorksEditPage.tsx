import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ImportGuideComicModal } from '../components/ImportGuideComicModal'
import { api } from '../lib/api'
import type { WorkItem } from '../lib/types'

function blankWork(): WorkItem {
  return { id: '', title: '', summary: '', url: '', votes: 0, tags: [], notes: '' }
}

export function WorksEditPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [works, setWorks] = useState<WorkItem[]>([])
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [guideOpen, setGuideOpen] = useState(true)

  useEffect(() => {
    if (!id) return
    api
      .getWorks(id)
      .then((r) => {
        if (r.type === 'official') {
          setError('官方赛场不可整包编辑作品集')
          return
        }
        setWorks(r.works.length ? r.works : [])
        setReady(r.worksReady)
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [id])

  function updateRow(idx: number, patch: Partial<WorkItem>) {
    setWorks((prev) => prev.map((w, i) => (i === idx ? { ...w, ...patch } : w)))
  }

  async function onUpload(file: File) {
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const text = await file.text()
      const preview = await api.importWorksPreview(id, text)
      setWorks(preview.works)
      setReady(preview.worksReady)
      setInfo(`已填充 ${preview.works.length} 条作品，请确认后保存（整包覆盖）`)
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
      const cleaned = works.map((w) => ({
        ...w,
        id: String(w.id || '').trim(),
        title: String(w.title || '').trim(),
        summary: String(w.summary || '').trim(),
        url: w.url || undefined,
        votes: Number(w.votes) || 0,
        tags: Array.isArray(w.tags)
          ? w.tags
          : String(w.tags || '')
              .split(/[|｜,，]/)
              .map((s) => s.trim())
              .filter(Boolean),
        notes: w.notes || undefined,
      }))
      const res = await api.saveWorks(id, cleaned)
      setWorks(res.works)
      setReady(true)
      setInfo('作品集已保存')
      setTimeout(() => nav('/'), 600)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {guideOpen ? <ImportGuideComicModal variant="works" onClose={() => setGuideOpen(false)} /> : null}
      <div className="sticker-row">
        <span className="sticker">作品集</span>
        <span className="sticker outline">{ready ? '已就绪' : '未就绪'}</span>
      </div>
      <h1 className="pixel-title" style={{ fontSize: 32 }}>
        编辑作品集
      </h1>
      <p className="sub">CSV 模板：id,title,summary,url,votes,tags,updatedAt,notes。上传为整包覆盖；保存后至少 1 条有效作品才就绪。</p>
      {error ? <div className="error-banner">{error}</div> : null}
      {info ? <p className="muted">{info}</p> : null}

      <div className="btn-row">
        <a className="btn" href={api.worksTemplateUrl(id)} download="works.csv">
          下载 works.csv 模板
        </a>
        <label className="btn" style={{ cursor: 'pointer' }}>
          上传 CSV 填充
          <input
            type="file"
            accept=".csv,text/csv"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void onUpload(f)
              e.target.value = ''
            }}
          />
        </label>
        <button className="btn" disabled={busy} onClick={() => setWorks((prev) => [...prev, blankWork()])}>
          添加一行
        </button>
        <Link className="btn" to="/">
          回大厅
        </Link>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        {!works.length ? <p className="muted">暂无作品。请上传 CSV 或点击「添加一行」。</p> : null}
        <div className="works-edit-list">
          {works.map((w, idx) => (
            <div className="works-edit-row" key={`${w.id}-${idx}`}>
              <input placeholder="id *" value={w.id} onChange={(e) => updateRow(idx, { id: e.target.value })} />
              <input placeholder="title *" value={w.title} onChange={(e) => updateRow(idx, { title: e.target.value })} />
              <input
                placeholder="summary *"
                value={w.summary}
                onChange={(e) => updateRow(idx, { summary: e.target.value })}
              />
              <input placeholder="url" value={w.url || ''} onChange={(e) => updateRow(idx, { url: e.target.value })} />
              <input
                placeholder="votes"
                type="number"
                value={w.votes ?? 0}
                onChange={(e) => updateRow(idx, { votes: Number(e.target.value) })}
              />
              <input
                placeholder="tags 用 | 分隔"
                value={Array.isArray(w.tags) ? w.tags.join('|') : ''}
                onChange={(e) =>
                  updateRow(idx, {
                    tags: e.target.value
                      .split(/[|｜]/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
              />
              <input
                placeholder="notes"
                value={w.notes || ''}
                onChange={(e) => updateRow(idx, { notes: e.target.value })}
              />
              <button className="btn" type="button" onClick={() => setWorks((prev) => prev.filter((_, i) => i !== idx))}>
                删
              </button>
            </div>
          ))}
        </div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn btn-primary" disabled={busy || works.length < 1} onClick={() => void save()}>
            {busy ? '保存中…' : '保存作品集（整包覆盖）'}
          </button>
        </div>
      </section>
    </div>
  )
}
