import { useEffect, useRef, useState } from 'react'

/** 顺序：默认扫描隐喻 → 其余能力轮播 */
const VARIANTS = [
  {
    id: 'optic',
    title: '赛场扫描',
    blurb: '把散落的作品数据，扫成可行动的赛场洞察',
  },
  {
    id: 'lens',
    title: '近距细看',
    blurb: '放大单件与热点分布，看清拥挤处与空白处',
  },
  {
    id: 'spectrum',
    title: '赛道光谱',
    blurb: '标签与热度起伏——一眼读出机会指数',
  },
  {
    id: 'jury',
    title: '模拟评委',
    blurb: '多角色打分视角，提前压力测试你的作品叙事',
  },
  {
    id: 'pipeline',
    title: '分析流水线',
    blurb: '作品入料 → Agent 拆解 → 报告产出',
  },
  {
    id: 'radar',
    title: '全局雷达',
    blurb: '全局扫描作品分布，定位值得深挖的信号',
  },
] as const

type VariantId = (typeof VARIANTS)[number]['id']

const AUTO_MS = 4200
const PAUSE_AFTER_MANUAL_MS = 10000

function StageRadar() {
  return (
    <div className="stage-art stage-radar">
      <div className="stage-radar-disc">
        <span className="stage-radar-sweep" />
        <span className="stage-radar-cross" />
        <i className="blip a" />
        <i className="blip b" />
        <i className="blip c" />
      </div>
      <p className="stage-radar-label">FIELD SCAN</p>
    </div>
  )
}

function StageLens() {
  return (
    <div className="stage-art stage-lens">
      <div className="stage-grid" aria-hidden>
        {Array.from({ length: 36 }).map((_, i) => (
          <span key={i} className={i % 5 === 0 ? 'hot' : undefined} />
        ))}
      </div>
      <div className="stage-magnifier" aria-hidden>
        <div className="stage-mag-glass" />
        <div className="stage-mag-handle" />
      </div>
      <p className="stage-lens-label">ZOOM IN</p>
    </div>
  )
}

function StageSpectrum() {
  const bars = [42, 78, 55, 90, 36, 68, 48, 82]
  return (
    <div className="stage-art stage-spectrum">
      <div className="stage-spectrum-frame">
        <div className="stage-spectrum-bars">
          {bars.map((h, i) => (
            <span key={i} style={{ ['--h' as string]: `${h}%`, animationDelay: `${i * 0.12}s` }} />
          ))}
        </div>
        <div className="stage-spectrum-tags">
          <em>AI</em>
          <em>RAG</em>
          <em>Agent</em>
          <em>UI</em>
        </div>
      </div>
      <p className="stage-radar-label">CROWD MAP</p>
    </div>
  )
}

function StageJury() {
  return (
    <div className="stage-art stage-jury">
      <div className="stage-jury-row">
        {[
          { role: '技术', score: '8.6', delay: '0s' },
          { role: '创意', score: '9.1', delay: '0.35s' },
          { role: '落地', score: '7.8', delay: '0.7s' },
        ].map((j) => (
          <div className="stage-juror" key={j.role} style={{ animationDelay: j.delay }}>
            <div className="stage-juror-face" />
            <strong>{j.role}</strong>
            <span className="stage-juror-score">{j.score}</span>
          </div>
        ))}
      </div>
      <p className="stage-radar-label">MULTI JUDGE</p>
    </div>
  )
}

function StagePipeline() {
  return (
    <div className="stage-art stage-pipeline">
      <div className="stage-pipe-track">
        <div className="stage-pipe-node">
          <span className="box in" />
          <em>作品</em>
        </div>
        <span className="stage-pipe-arrow" />
        <div className="stage-pipe-node">
          <span className="box spin" />
          <em>拆解</em>
        </div>
        <span className="stage-pipe-arrow" />
        <div className="stage-pipe-node">
          <span className="box out" />
          <em>报告</em>
        </div>
        <i className="stage-pipe-packet" aria-hidden />
      </div>
      <p className="stage-radar-label">ANALYZE FLOW</p>
    </div>
  )
}

function StageOptic() {
  return (
    <div className="stage-art stage-optic">
      <div className="stage-optic-scene" aria-hidden>
        <div className="stage-optic-source">
          <span className="chip" />
          <span className="chip" />
          <span className="chip" />
          <em>作品群</em>
        </div>
        <div className="stage-optic-rays">
          <i className="ray r1" />
          <i className="ray r2" />
          <i className="ray r3" />
          <i className="ray r4" />
          <i className="ray r5" />
        </div>
        <div className="stage-optic-lens">
          <span className="lens-body" />
          <span className="lens-shine" />
        </div>
        <div className="stage-optic-focus-rays">
          <i className="fray f1" />
          <i className="fray f2" />
          <i className="fray f3" />
        </div>
        <div className="stage-optic-focus">
          <span className="focus-core" />
          <em>洞察</em>
        </div>
      </div>
      <p className="stage-radar-label">FOCUS · REFRACT</p>
    </div>
  )
}

function renderVariant(id: VariantId) {
  switch (id) {
    case 'radar':
      return <StageRadar />
    case 'lens':
      return <StageLens />
    case 'spectrum':
      return <StageSpectrum />
    case 'jury':
      return <StageJury />
    case 'pipeline':
      return <StagePipeline />
    case 'optic':
      return <StageOptic />
  }
}

export function LobbyHeroStage() {
  const [i, setI] = useState(0)
  const pauseUntil = useRef(0)
  const v = VARIANTS[i]
  const step = `${String(i + 1).padStart(2, '0')} / ${String(VARIANTS.length).padStart(2, '0')}`

  function goTo(idx: number) {
    pauseUntil.current = Date.now() + PAUSE_AFTER_MANUAL_MS
    setI(idx)
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (Date.now() < pauseUntil.current) return
      setI((x) => (x + 1) % VARIANTS.length)
    }, AUTO_MS)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <aside className="pixel-stage" data-variant={v.id} aria-roledescription="carousel">
      <div className="stage-preview-bar stage-preview-bar-solo">
        <div className="stage-preview-meta">
          <span className="stage-preview-eyebrow">能力速览 · {step}</span>
          <strong key={`t-${v.id}`} className="stage-preview-title">
            {v.title}
          </strong>
          <span key={`b-${v.id}`} className="muted stage-preview-blurb">
            {v.blurb}
          </span>
          <span className="stage-preview-dots" role="tablist" aria-label="舞台帧">
            {VARIANTS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`stage-dot-btn${idx === i ? ' on' : ''}`}
                aria-label={item.title}
                aria-current={idx === i ? 'true' : undefined}
                onClick={() => goTo(idx)}
              />
            ))}
          </span>
        </div>
      </div>
      <div className="stage-preview-body" key={v.id}>
        {renderVariant(v.id)}
      </div>
    </aside>
  )
}
