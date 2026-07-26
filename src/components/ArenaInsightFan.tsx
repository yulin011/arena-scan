import { useState } from 'react'
import type { ArenaStats } from '../lib/types'

const FACES = [
  { id: 'crowd', label: '赛道拥挤' },
  { id: 'time', label: '时间扫描' },
  { id: 'structure', label: '结构切片' },
] as const

function faceSlot(active: number, index: number): 'center' | 'left' | 'right' {
  const n = FACES.length
  const rel = (index - active + n) % n
  if (rel === 0) return 'center'
  if (rel === 1) return 'right'
  return 'left'
}

type Props = {
  stats: ArenaStats
  maxCrowd: number
}

export function ArenaInsightFan({ stats, maxCrowd }: Props) {
  const [active, setActive] = useState(0)
  const hasTime = Boolean(stats.time)
  const hasStructure = Boolean(stats.structure && stats.sourceMix && stats.voteOppScatter)

  function select(i: number) {
    setActive(i)
  }

  return (
    <div className="arena-fan arena-enter-fan">
      <div className="arena-fan-meta">
        <strong className="arena-fan-current">{FACES[active].label}</strong>
        <span className="muted">点左右露出的面板切换</span>
      </div>

      <div className="arena-fan-stage" aria-roledescription="carousel">
        {FACES.map((face, index) => {
          const slot = faceSlot(active, index)
          const clickable = slot !== 'center'
          return (
            <div
              key={face.id}
              className={`arena-fan-face is-${slot}`}
              data-face={face.id}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-hidden={slot !== 'center'}
              aria-label={clickable ? `切换到${face.label}` : undefined}
              onClick={() => {
                if (clickable) select(index)
              }}
              onKeyDown={(e) => {
                if (!clickable) return
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  select(index)
                }
              }}
            >
              <div
                className={`arena-fan-face-inner${slot === 'center' ? ' fan-face-live' : ''}`}
                key={slot === 'center' ? `live-${face.id}-${active}` : `side-${face.id}`}
              >
                {face.id === 'crowd' ? <CrowdFace stats={stats} maxCrowd={maxCrowd} /> : null}
                {face.id === 'time' ? <TimeFace stats={stats} ready={hasTime} /> : null}
                {face.id === 'structure' ? <StructureFace stats={stats} ready={hasStructure} /> : null}
              </div>
              {slot !== 'center' ? (
                <div className="arena-fan-peek-label" aria-hidden>
                  {face.label}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <div className="arena-fan-nav">
        <div className="arena-fan-dots" role="tablist" aria-label="分析扇面">
          {FACES.map((f, i) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={i === active}
              className={`arena-fan-dot${i === active ? ' on' : ''}`}
              onClick={() => select(i)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

function CrowdFace({ stats, maxCrowd }: { stats: ArenaStats; maxCrowd: number }) {
  return (
    <div className="arena-analytics">
      <section className="panel">
        <h2>赛道拥挤度</h2>
        <p className="muted">基础赛道分布 · 墨条越长越扎堆（确定性统计）</p>
        <div className="ink-bars" role="img" aria-label="赛道拥挤度条形图">
          {stats.crowdedCategories.map((c) => (
            <div className="ink-bar-row" key={c.name}>
              <div className="ink-bar-meta">
                <strong>{c.name}</strong>
                <span>
                  {c.count} 件 · {Math.round(c.share * 100)}%
                </span>
              </div>
              <div className="bar ink-bar-track">
                <span style={{ width: `${Math.max(8, (c.count / maxCrowd) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>关键词墨点</h2>
        <p className="muted">标题/摘要高频词 · 辅助看题材扎堆</p>
        <div className="keyword-cloud">
          {stats.topKeywords.map((k) => (
            <span className="kw" key={k.word} style={{ fontSize: 12 + Math.min(10, k.count) }}>
              {k.word}
              <em>{k.count}</em>
            </span>
          ))}
        </div>
      </section>
    </div>
  )
}

function TimeFace({ stats, ready }: { stats: ArenaStats; ready: boolean }) {
  if (!ready || !stats.time) {
    return (
      <section className="panel">
        <h2>时间扫描 · 更新节奏</h2>
        <p className="muted">当前赛场暂无足够的 updatedAt 数据。</p>
      </section>
    )
  }
  const time = stats.time
  return (
    <section className="panel arena-time-board">
      <div className="arena-hints-head">
        <div>
          <h2>时间扫描 · 更新节奏</h2>
          <p className="muted">{time.note}</p>
        </div>
        <span className="stamp arena-hints-stamp">UPDATED_AT</span>
      </div>

      <div className="arena-time-grid">
        <div className="arena-time-cal">
          <h3>按日更新量</h3>
          <div className="time-cal-bars" role="img" aria-label="按日更新柱状图">
            {time.calendar.map((d, i) => {
              const labelEvery = time.calendar.length > 14 ? 2 : 1
              const showLabel = i % labelEvery === 0 || i === time.calendar.length - 1
              return (
                <div className="time-cal-col" key={d.date} title={`${d.date} · ${d.count} 件`}>
                  <div className="time-cal-bar-wrap">
                    <span
                      style={{
                        height: `${Math.max(d.count ? 12 : 2, (d.count / time.maxDayCount) * 100)}%`,
                      }}
                    />
                  </div>
                  <em>{showLabel ? d.date.slice(8) : ''}</em>
                </div>
              )
            })}
          </div>
        </div>

        <div className="arena-time-fresh">
          <h3>新鲜度分层</h3>
          <div className="ink-bars">
            {time.freshnessBars.map((b) => (
              <div className="ink-bar-row" key={b.key}>
                <div className="ink-bar-meta">
                  <strong>{b.label}</strong>
                  <span>{b.count} 件</span>
                </div>
                <div className="bar ink-bar-track">
                  <span
                    style={{
                      width: `${Math.max(b.count ? 8 : 0, (b.count / Math.max(stats.workCount, 1)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="arena-time-scatter">
          <h3>新鲜度 × 票数</h3>
          <p className="muted" style={{ marginBottom: 8 }}>
            左=新 · 右=旧 · 上=高票
          </p>
          <div className="scatter-plot" role="img" aria-label="新鲜度与票数散点">
            <span className="scatter-axis y">票</span>
            <span className="scatter-axis x">旧 →</span>
            {time.scatter.map((p) => (
              <i
                key={p.id}
                className="scatter-dot"
                style={{ left: `${p.x}%`, bottom: `${p.y}%` }}
                title={`${p.title} · ${p.votes} 票 · ${p.daysAgo} 日前更新`}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="arena-time-lists">
        <div>
          <h3>新且热</h3>
          <ul className="arena-signal-list">
            {time.freshHot.length ? (
              time.freshHot.map((w) => (
                <li key={w.id}>
                  <span className="stamp">{w.tag}</span>
                  <strong>{w.title}</strong>
                  <em>
                    {w.votes} 票 · {w.daysAgo}d
                  </em>
                </li>
              ))
            ) : (
              <li className="muted">近 7 日暂无高票更新</li>
            )}
          </ul>
        </div>
        <div>
          <h3>旧而红</h3>
          <ul className="arena-signal-list">
            {time.stalePopular.length ? (
              time.stalePopular.map((w) => (
                <li key={w.id}>
                  <span className="stamp">{w.tag}</span>
                  <strong>{w.title}</strong>
                  <em>
                    {w.votes} 票 · {w.daysAgo}d
                  </em>
                </li>
              ))
            ) : (
              <li className="muted">暂无「长期未更但高票」样本</li>
            )}
          </ul>
        </div>
      </div>
    </section>
  )
}

function StructureFace({ stats, ready }: { stats: ArenaStats; ready: boolean }) {
  if (!ready || !stats.structure || !stats.sourceMix || !stats.voteOppScatter) {
    return (
      <section className="panel">
        <h2>结构切片</h2>
        <p className="muted">当前赛场暂无结构 extras。</p>
      </section>
    )
  }
  return (
    <div className="arena-structure-grid">
      <section className="panel">
        <h2>结构切片</h2>
        <p className="muted">来自长廊 extras · 本地确定性计数</p>
        <div className="structure-meters">
          <div className="structure-meter">
            <span>公网可体验</span>
            <strong>
              {stats.structure.withDemo}/{stats.workCount}
            </strong>
            <div className="bar">
              <span style={{ width: `${Math.round(stats.structure.demoRate * 100)}%` }} />
            </div>
          </div>
          <div className="structure-meter">
            <span>提及 InfiniSynapse</span>
            <strong>{stats.structure.mentionsInfini}</strong>
          </div>
          <div className="structure-meter">
            <span>强可视化 / 3D</span>
            <strong>{stats.structure.richViz}</strong>
          </div>
          <div className="structure-meter">
            <span>可核验 taskId</span>
            <strong>{stats.structure.exposesTaskId}</strong>
          </div>
          <div className="structure-meter">
            <span>官方样板 / 选手</span>
            <strong>
              {stats.structure.officialCount} / {stats.structure.playerCount}
            </strong>
          </div>
          <div className="structure-meter">
            <span>时间字段覆盖</span>
            <strong>{Math.round(stats.structure.updatedCoverage * 100)}%</strong>
          </div>
        </div>
        <h3 style={{ marginTop: 16 }}>数据来源类型</h3>
        <div className="ink-bars">
          {stats.sourceMix.map((s) => (
            <div className="ink-bar-row" key={s.name}>
              <div className="ink-bar-meta">
                <strong>{s.name}</strong>
                <span>
                  {s.count} · {Math.round(s.share * 100)}%
                </span>
              </div>
              <div className="bar ink-bar-track">
                <span style={{ width: `${Math.max(8, s.share * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>票数 × 机会指数</h2>
        <p className="muted">右上=高票高机会（少见）· 左上=低票高机会（相对空档）</p>
        <div className="scatter-plot scatter-plot-tall" role="img" aria-label="票数与机会指数散点">
          <span className="scatter-axis y">机会</span>
          <span className="scatter-axis x">票 →</span>
          {stats.voteOppScatter.map((p) => (
            <i
              key={p.id}
              className="scatter-dot accent"
              style={{ left: `${p.x}%`, bottom: `${p.y}%` }}
              title={`${p.title} · ${p.votes} 票 · 机会指数 ${p.opportunity}`}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
