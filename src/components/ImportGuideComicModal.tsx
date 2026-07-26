import { useEffect, useState } from 'react'

export type GuideVariant = 'contest' | 'works'

type Panel = {
  n: string
  title: string
  caption: string
  scene: 'need' | 'agents' | 'format' | 'upload'
}

const CONTEST_PANELS: Panel[] = [
  {
    n: '01',
    title: '赛场需要赛事信息',
    caption: '名称、主题、说明、链接与赛期——装进这页表单，赛场才算就绪。',
    scene: 'need',
  },
  {
    n: '02',
    title: '先找外部 Agent',
    caption: '用 Cursor、Claude 等自己收集官网/手册里的文字，本页不会替你爬。',
    scene: 'agents',
  },
  {
    n: '03',
    title: '整理成 contest.json',
    caption: '先下载模板，让 Agent 按字段填好合法 JSON。',
    scene: 'format',
  },
  {
    n: '04',
    title: '上传填充再保存',
    caption: '「上传 JSON 填充」核对后点保存——整包写入当前赛场。',
    scene: 'upload',
  },
]

const WORKS_PANELS: Panel[] = [
  {
    n: '01',
    title: '赛场需要作品集',
    caption: '至少 1 条有效作品，才能进入赛场扫描与 Agent 深研。',
    scene: 'need',
  },
  {
    n: '02',
    title: '先找外部 Agent',
    caption: '用 Cursor、Claude 等整理参赛作品清单；本页只接收结构化结果。',
    scene: 'agents',
  },
  {
    n: '03',
    title: '整理成 works.csv',
    caption: '下载 CSV 模板，让 Agent 填 id / title / summary / tags 等列。',
    scene: 'format',
  },
  {
    n: '04',
    title: '上传覆盖再保存',
    caption: '上传为整包覆盖；确认后保存，作品集才标记就绪。',
    scene: 'upload',
  },
]

function PixelHero() {
  return (
    <svg className="comic-pixel" viewBox="0 0 64 48" aria-hidden>
      <rect width="64" height="48" fill="#ebe8dc" />
      <rect x="22" y="10" width="20" height="16" fill="#1a1a1a" />
      <rect x="26" y="14" width="4" height="4" fill="#f2e27a" />
      <rect x="34" y="14" width="4" height="4" fill="#f2e27a" />
      <rect x="24" y="26" width="16" height="12" fill="#2f6fed" />
      <rect x="18" y="28" width="6" height="4" fill="#2f6fed" />
      <rect x="40" y="28" width="6" height="4" fill="#2f6fed" />
      <rect x="24" y="38" width="6" height="6" fill="#1a1a1a" />
      <rect x="34" y="38" width="6" height="6" fill="#1a1a1a" />
    </svg>
  )
}

function PixelAgents() {
  return (
    <svg className="comic-pixel" viewBox="0 0 96 48" aria-hidden>
      <rect width="96" height="48" fill="#ebe8dc" />
      <rect x="8" y="8" width="28" height="28" fill="#1a1a1a" />
      <rect x="12" y="12" width="20" height="12" fill="#f2f0e6" />
      <rect x="14" y="14" width="8" height="2" fill="#1a1a1a" />
      <rect x="14" y="18" width="14" height="2" fill="#1a1a1a" />
      <text x="10" y="44" fontSize="7" fontFamily="monospace" fill="#1a1a1a">
        CURSOR
      </text>
      <rect x="52" y="8" width="28" height="28" fill="#d9773a" />
      <rect x="58" y="14" width="6" height="6" fill="#1a1a1a" />
      <rect x="68" y="14" width="6" height="6" fill="#1a1a1a" />
      <rect x="60" y="24" width="12" height="4" fill="#1a1a1a" />
      <text x="54" y="44" fontSize="7" fontFamily="monospace" fill="#1a1a1a">
        CLAUDE
      </text>
      <text x="40" y="26" fontSize="12" fontFamily="monospace" fill="#1a1a1a">
        +
      </text>
    </svg>
  )
}

function PixelFormat({ kind }: { kind: 'json' | 'csv' }) {
  const label = kind === 'json' ? 'contest.json' : 'works.csv'
  return (
    <svg className="comic-pixel" viewBox="0 0 72 48" aria-hidden>
      <rect width="72" height="48" fill="#ebe8dc" />
      <rect x="18" y="4" width="36" height="34" fill="#fff" />
      <rect x="18" y="4" width="36" height="34" fill="none" stroke="#1a1a1a" strokeWidth="2" />
      <polygon points="42,4 54,4 54,16" fill="#c4bfa8" />
      <rect x="24" y="18" width="20" height="2" fill="#1a1a1a" />
      <rect x="24" y="24" width="16" height="2" fill="#1a1a1a" />
      <rect x="24" y="30" width="18" height="2" fill="#1a1a1a" />
      <text x="14" y="46" fontSize="7" fontFamily="monospace" fill="#1a1a1a">
        {label}
      </text>
    </svg>
  )
}

function PixelUpload() {
  return (
    <svg className="comic-pixel" viewBox="0 0 72 48" aria-hidden>
      <rect width="72" height="48" fill="#ebe8dc" />
      <rect x="10" y="28" width="52" height="12" fill="#1a1a1a" />
      <rect x="14" y="32" width="8" height="4" fill="#f2e27a" />
      <rect x="26" y="32" width="8" height="4" fill="#2f6fed" />
      <rect x="38" y="32" width="8" height="4" fill="#e85d4c" />
      <rect x="30" y="8" width="12" height="14" fill="#2f6fed" />
      <polygon points="36,2 26,12 46,12" fill="#2f6fed" />
    </svg>
  )
}

function SceneArt({ scene, variant }: { scene: Panel['scene']; variant: GuideVariant }) {
  if (scene === 'need') return <PixelHero />
  if (scene === 'agents') return <PixelAgents />
  if (scene === 'format') return <PixelFormat kind={variant === 'contest' ? 'json' : 'csv'} />
  return <PixelUpload />
}

type Props = {
  variant: GuideVariant
  onClose: () => void
}

export function ImportGuideComicModal({ variant, onClose }: Props) {
  const panels = variant === 'contest' ? CONTEST_PANELS : WORKS_PANELS
  const [index, setIndex] = useState(0)
  const title = variant === 'contest' ? '赛事信息怎么准备' : '作品集怎么准备'
  const last = panels.length - 1

  function go(delta: number) {
    setIndex((i) => Math.min(last, Math.max(0, i + delta)))
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose()
        return
      }
      if (e.key === 'ArrowLeft') {
        setIndex((i) => Math.max(0, i - 1))
      }
      if (e.key === 'ArrowRight') {
        setIndex((i) => Math.min(last, i + 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, last])

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-panel comic-guide-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-guide-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="comic-guide-head">
          <h2 id="import-guide-title" className="pixel-title" style={{ fontSize: 22, margin: 0 }}>
            {title}
          </h2>
          <button type="button" className="comic-guide-close" aria-label="关闭教程" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="muted" style={{ margin: '6px 0 10px' }}>
          点箭头或圆点翻格 · Esc / × 关闭
        </p>

        <div className="comic-strip-viewport" aria-live="polite">
          <div
            className="comic-strip-track"
            style={{ transform: `translateX(-${index * 100}%)` }}
          >
            {panels.map((panel) => (
              <article className="comic-cell" key={panel.n}>
                <div className="comic-cell-art">
                  <span className="comic-cell-n">{panel.n}</span>
                  <SceneArt scene={panel.scene} variant={variant} />
                </div>
                <strong className="comic-cell-title">{panel.title}</strong>
                <p className="comic-cell-caption">{panel.caption}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="comic-guide-nav">
          <button type="button" className="btn" disabled={index === 0} onClick={() => go(-1)}>
            ← 上一格
          </button>
          <div className="comic-dots" role="tablist" aria-label="分镜进度">
            {panels.map((p, i) => (
              <button
                key={p.n}
                type="button"
                className={`comic-dot${i === index ? ' active' : ''}`}
                aria-label={`第 ${i + 1} 格`}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <button type="button" className="btn" disabled={index === last} onClick={() => go(1)}>
            下一格 →
          </button>
        </div>
      </div>
    </div>
  )
}
