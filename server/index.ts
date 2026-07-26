import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { getAgentConfig, runAgentToCompletion, useMockAgent } from './infini/client.js'
import { mockChat, mockJury, mockOverview } from './infini/mock.js'
import { extractClassifyMap, extractJuryPayload, presentJuryMarkdown } from './infini/parseResult.js'
import { buildChatPrompt, buildClassifyPrompt, buildJuryPrompt, buildOverviewPrompt } from './infini/prompts.js'
import { canEnterArena, contestTemplateJson, emptyContestInfo, isContestReady, isWorksReady, normalizeArena, OFFICIAL_CONTEST_INFO, parseContestJson, parseWorksCsv, worksTemplateCsv } from './arenaModel.js'
import { applyHeuristicCategories, BASE_CATEGORIES } from './categories.js'
import { DEMO_ARENA_ID, GALLERY_API, GALLERY_PAGE, syncOfficialGalleryToDisk } from './gallerySync.js'
import { parseCsvImport, parseJsonImport } from './importWorks.js'
import { resolveJudges } from './judges.js'
import { computeStats } from './stats.js'
import { store, touchArena } from './store.js'
import type { ContestSnapshot, TopicDraft } from './types.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const demoPath = path.join(root, 'data/demo/infinisynapse-gallery.json')
const GALLERY_SYNC_INTERVAL_MS = Number(process.env.GALLERY_SYNC_INTERVAL_MS || 30 * 60 * 1000)

const app = express()
app.use(cors())
app.use(express.json({ limit: '4mb' }))
app.use(express.text({ type: ['text/csv', 'text/plain'], limit: '4mb' }))

function loadDemo(): ContestSnapshot {
  const raw = JSON.parse(fs.readFileSync(demoPath, 'utf-8')) as ContestSnapshot
  raw.workCount = raw.works.length
  raw.source = 'demo_infinisynapse'
  raw.type = 'official'
  raw.name = raw.name || 'InfiniSynapse Vibe Coding'
  raw.contestInfo = { ...OFFICIAL_CONTEST_INFO, ...(raw.contestInfo || {}) }
  return applyHeuristicCategories(normalizeArena(raw))
}

function requireArena(id: string) {
  const arena = store.getArena(id)
  if (!arena) {
    const err = new Error('赛场不存在，请先加载演示包或导入清单')
    ;(err as Error & { status: number }).status = 404
    throw err
  }
  return arena
}

app.get('/api/health', (_req, res) => {
  const m = store.getMeta()
  res.json({
    ok: true,
    name: '赛场扫描仪 Arena Scan',
    mock: useMockAgent(),
    hasKey: Boolean(process.env.INFINISYNAPSE_API_KEY?.trim()),
    gallery: {
      api: GALLERY_API,
      page: GALLERY_PAGE,
      lastSyncAt: m.lastGallerySyncAt || null,
      lastSyncCount: m.lastGallerySyncCount ?? null,
      lastSyncError: m.lastGallerySyncError || null,
      intervalMs: GALLERY_SYNC_INTERVAL_MS,
    },
  })
})

app.get('/api/demo/infinisynapse', (req, res) => {
  const reset = String(req.query.reset || '') === '1'
  const demoId = DEMO_ARENA_ID
  const existing = store.getArena(demoId)
  if (!reset && existing) {
    res.json({
      arena: existing,
      stats: computeStats(existing),
      restored: true,
      message: existing.lastUpdatedAt
        ? `已恢复本地赛场（最近更新 ${existing.lastUpdatedAt}）`
        : '已恢复本地赛场快照',
    })
    return
  }
  const snapshot = store.saveArena(
    touchArena(loadDemo(), 'demo', reset ? '已重置为原始演示包' : '首次装载演示包'),
  )
  res.json({
    arena: snapshot,
    stats: computeStats(snapshot),
    restored: false,
    message: reset ? '已用原始演示包覆盖本地快照' : '已装载演示包',
  })
})

app.get('/api/arenas', (_req, res) => {
  res.json({ arenas: store.listArenas() })
})

app.post('/api/arenas', (req, res) => {
  try {
    const name = String(req.body?.name || '').trim()
    if (!name) {
      res.status(400).json({ error: '请填写赛场名称' })
      return
    }
    const arena = store.createUserArena(name)
    res.status(201).json({ arena, listItem: store.listArenas().find((a) => a.id === arena.id) })
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.delete('/api/arenas/:id', (req, res) => {
  try {
    const ok = store.deleteArena(req.params.id)
    if (!ok) {
      res.status(404).json({ error: '赛场不存在' })
      return
    }
    res.json({ ok: true, id: req.params.id })
  } catch (e) {
    const status = (e as Error & { status?: number }).status || 500
    res.status(status).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.post('/api/arenas/:id/enter', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    if (!canEnterArena(arena)) {
      res.status(400).json({
        error: '赛场未就绪：请先完善赛事信息与作品集（至少 1 条作品）',
        contestReady: isContestReady(arena.contestInfo),
        worksReady: isWorksReady(arena.works),
      })
      return
    }
    res.json({ arena, stats: computeStats(arena), topic: store.getTopic(arena.id) })
  } catch (e) {
    res.status(404).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arenas/:id/contest', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    res.json({
      contestInfo: arena.contestInfo || emptyContestInfo(),
      contestReady: isContestReady(arena.contestInfo),
      type: arena.type,
    })
  } catch (e) {
    res.status(404).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.put('/api/arenas/:id/contest', (req, res) => {
  try {
    const parsed = parseContestJson(req.body?.contestInfo ?? req.body)
    if (!parsed.ready) {
      res.status(400).json({ error: '赛事信息必填字段未齐：name/theme/description/officialUrl/startAt/endAt' })
      return
    }
    const arena = store.setContestInfo(req.params.id, parsed.info)
    res.json({ arena, contestInfo: arena.contestInfo, contestReady: true })
  } catch (e) {
    const status = (e as Error & { status?: number }).status || 400
    res.status(status).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arenas/:id/contest/template', (_req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="contest.json"')
  res.send(contestTemplateJson())
})

app.post('/api/arenas/:id/contest/import', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    if (arena.type === 'official') {
      res.status(400).json({ error: '官方赛场不可导入赛事信息' })
      return
    }
    const parsed = parseContestJson(req.body?.data ?? req.body)
    res.json({ contestInfo: parsed.info, contestReady: parsed.ready, preview: true })
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arenas/:id/works', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    res.json({
      works: arena.works,
      worksReady: isWorksReady(arena.works),
      type: arena.type,
    })
  } catch (e) {
    res.status(404).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.put('/api/arenas/:id/works', (req, res) => {
  try {
    const works = Array.isArray(req.body?.works) ? req.body.works : null
    if (!works) {
      res.status(400).json({ error: '请提供 works 数组' })
      return
    }
    if (works.length < 1) {
      res.status(400).json({ error: '至少需要 1 条作品' })
      return
    }
    for (const w of works) {
      if (!w?.id || !w?.title || !w?.summary) {
        res.status(400).json({ error: '每条作品必须包含 id、title、summary' })
        return
      }
    }
    const ids = works.map((w: { id: string }) => w.id)
    if (new Set(ids).size !== ids.length) {
      res.status(400).json({ error: '作品 id 不可重复' })
      return
    }
    const arena = requireArena(req.params.id)
    const classified = applyHeuristicCategories({ ...arena, works })
    const saved = store.setWorks(req.params.id, classified.works)
    res.json({ arena: saved, works: saved.works, worksReady: true, stats: computeStats(saved) })
  } catch (e) {
    const status = (e as Error & { status?: number }).status || 400
    res.status(status).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arenas/:id/works/template', (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', 'attachment; filename="works.csv"')
  res.send(worksTemplateCsv())
})

app.post('/api/arenas/:id/works/import', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    if (arena.type === 'official') {
      res.status(400).json({ error: '官方赛场不可整包覆盖作品集' })
      return
    }
    const text = typeof req.body === 'string' ? req.body : String(req.body?.csv || req.body?.data || '')
    const parsed = parseWorksCsv(text)
    res.json({ works: parsed.works, worksReady: parsed.ready, preview: true })
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arena/:id', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    res.json({
      arena,
      stats: computeStats(arena),
      topic: store.getTopic(arena.id),
      contestReady: isContestReady(arena.contestInfo),
      worksReady: isWorksReady(arena.works),
      canEnter: canEnterArena(arena),
    })
  } catch (e) {
    res.status(404).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arena/:id/stats', (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    res.json(computeStats(arena))
  } catch (e) {
    res.status(404).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.post('/api/works/import', (req, res) => {
  const title = String(req.query.title || req.body?.title || '自定义赛事清单')
  let snapshot: ContestSnapshot
  const contentType = req.headers['content-type'] || ''
  if (contentType.includes('text/csv') || contentType.includes('text/plain') || typeof req.body === 'string') {
    const text = typeof req.body === 'string' ? req.body : String(req.body?.csv || '')
    snapshot = applyHeuristicCategories(parseCsvImport(text, title))
  } else {
    snapshot = applyHeuristicCategories(parseJsonImport(req.body?.data ?? req.body, title))
  }
  const stamped = store.saveArena(touchArena(snapshot, 'import', `导入 ${snapshot.workCount} 件作品`))
  res.json({ arena: stamped, stats: computeStats(stamped) })
})

app.post('/api/arena/:id/topic', (req, res) => {
  const arena = requireArena(req.params.id)
  const topic: TopicDraft = {
    title: String(req.body?.title || '').trim(),
    pitch: String(req.body?.pitch || '').trim(),
    dataPlan: String(req.body?.dataPlan || '').trim(),
    usesInfini: Boolean(req.body?.usesInfini),
  }
  if (!topic.title || !topic.pitch) {
    res.status(400).json({ error: 'title 与 pitch 必填' })
    return
  }
  store.setTopic(arena.id, topic)
  res.json({ topic })
})

/** 同步官方长廊：按 gallery_id 保留已有品类，新作品用启发式 */
async function runOfficialGallerySync(reason: string) {
  const at = new Date().toISOString()
  try {
    const fresh = await syncOfficialGalleryToDisk()
    const existing = store.getArena(DEMO_ARENA_ID)
    const byGid = new Map<string, string>()
    for (const w of existing?.works || []) {
      const gid = String(w.extras?.gallery_id || '')
      if (gid && w.category) byGid.set(gid, w.category)
    }
    const works = fresh.works.map((w) => {
      const gid = String(w.extras?.gallery_id || '')
      const kept = gid ? byGid.get(gid) : undefined
      if (kept) {
        return {
          ...w,
          category: kept,
          extras: { ...w.extras, category_guess: kept, category_source: w.extras?.category_source || 'infini' },
        }
      }
      return applyHeuristicCategories({ ...fresh, works: [w] }).works[0]
    })
    const prepared: ContestSnapshot = {
      ...fresh,
      id: DEMO_ARENA_ID,
      type: 'official',
      name: fresh.name || 'InfiniSynapse Vibe Coding',
      contestInfo: fresh.contestInfo || OFFICIAL_CONTEST_INFO,
      works,
      workCount: works.length,
    }
    const saved = store.saveArena(touchArena(prepared, 'sync', `自动同步长廊 ${works.length} 件 · ${reason}`))
    store.setGallerySyncMeta({ at, count: works.length })
    console.log(`[赛场扫描仪] 长廊同步完成 ${works.length} 件 (${reason})`)
    return saved
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    store.setGallerySyncMeta({ at, count: 0, error: msg })
    console.warn(`[赛场扫描仪] 长廊同步失败: ${msg}`)
    throw e
  }
}

app.get('/api/gallery/status', (_req, res) => {
  const m = store.getMeta()
  res.json({
    api: GALLERY_API,
    page: GALLERY_PAGE,
    intervalMs: GALLERY_SYNC_INTERVAL_MS,
    lastSyncAt: m.lastGallerySyncAt || null,
    lastSyncCount: m.lastGallerySyncCount ?? null,
    lastSyncError: m.lastGallerySyncError || null,
  })
})

app.post('/api/gallery/sync', async (_req, res) => {
  try {
    const saved = await runOfficialGallerySync('manual')
    res.json({
      arena: saved,
      stats: computeStats(saved),
      source: GALLERY_API,
      page: GALLERY_PAGE,
      lastSyncAt: store.getMeta().lastGallerySyncAt,
      message: `已从官方接口同步 ${saved.workCount} 件作品`,
    })
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.post('/api/arena/:id/classify', async (req, res) => {
  try {
    const arena = requireArena(req.params.id)

    if (useMockAgent()) {
      const next = store.saveArena(
        touchArena(applyHeuristicCategories(arena), 'classify', '本地规则归类'),
      )
      res.json({
        arena: next,
        stats: computeStats(next),
        mode: 'heuristic',
        categories: BASE_CATEGORIES,
        message: 'Mock 模式使用本地规则归类（品类已影响机会指数重算）。长廊作品由后台每 30 分钟自动同步。',
      })
      return
    }
    const config = getAgentConfig()
    if (!config) {
      res.status(400).json({ error: '未配置 INFINISYNAPSE_API_KEY' })
      return
    }
    const result = await runAgentToCompletion(config, buildClassifyPrompt(arena))
    const { map, rejected } = extractClassifyMap(result.markdown, BASE_CATEGORIES)
    const works = arena.works.map((w) => {
      const category = map.get(w.id) || applyHeuristicCategories({ ...arena, works: [w] }).works[0].category
      return {
        ...w,
        category,
        extras: { ...w.extras, category_guess: category!, category_source: map.has(w.id) ? 'infini' : 'heuristic' },
      }
    })
    const mapped = map.size
    const next = store.saveArena(
      touchArena(
        { ...arena, works, workCount: works.length },
        'classify',
        mapped > 0 ? `Infini 归类 ${mapped}/${works.length}` : '归类解析失败，已回退规则',
      ),
    )
    res.json({
      arena: next,
      stats: computeStats(next),
      mode: 'live',
      taskId: result.taskId,
      categories: BASE_CATEGORIES,
      mapped,
      rejected,
      message:
        mapped > 0
          ? `InfiniSynapse 已归类 ${mapped}/${works.length} 件（taskId ${result.taskId}）。品类已写入，机会指数已按公式重算。`
          : `Agent 已完成但未能解析品类 JSON，已回退规则归类（taskId ${result.taskId}）。`,
    })
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.post('/api/arena/:id/analyze', async (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    if (useMockAgent()) {
      const mock = mockOverview(arena)
      store.saveArena(touchArena(arena, 'analyze', '深度报告（Mock）'))
      const report = store.addArtifact(arena.id, {
        kind: 'analyze',
        title: '深度赛场报告（Mock）',
        markdown: mock.markdown,
        taskId: mock.taskId,
        mode: 'mock',
      })
      res.json(report)
      return
    }
    const config = getAgentConfig()
    if (!config) {
      res.status(400).json({ error: '未配置 INFINISYNAPSE_API_KEY' })
      return
    }
    const result = await runAgentToCompletion(config, buildOverviewPrompt(arena))
    store.saveArena(touchArena(arena, 'analyze', `深度报告 taskId ${result.taskId}`))
    const report = store.addArtifact(arena.id, {
      kind: 'analyze',
      title: '深度赛场报告',
      markdown: result.markdown,
      taskId: result.taskId,
      mode: 'live',
    })
    res.json(report)
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.post('/api/arena/:id/jury', async (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    const topic = (req.body?.topic as TopicDraft | undefined) || store.getTopic(arena.id)
    if (!topic?.title) {
      res.status(400).json({ error: '请先提交选题草稿' })
      return
    }
    const judges = resolveJudges(req.body?.judgeIds)
    store.setTopic(arena.id, topic)
    if (useMockAgent()) {
      const jury = mockJury(arena, topic, judges)
      store.setJury(arena.id, jury)
      store.saveArena(touchArena(store.getArena(arena.id) || arena, 'jury', '模拟评委（Mock）'))
      store.addArtifact(arena.id, {
        kind: 'jury',
        title: `模拟评委 · ${topic.title}`,
        markdown: presentJuryMarkdown(jury.markdown || '', {
          scores: jury.scores,
          overall: jury.overall,
          dissent: jury.dissent,
        }),
        taskId: jury.taskId || 'mock',
        mode: 'mock',
      })
      res.json(jury)
      return
    }
    const config = getAgentConfig()
    if (!config) {
      res.status(400).json({ error: '未配置 INFINISYNAPSE_API_KEY' })
      return
    }
    const result = await runAgentToCompletion(config, buildJuryPrompt(arena, topic, judges))
    let scores = [] as JudgeRoundLike['scores']
    let overall = 0
    let dissent = ''
    const juryParsed = extractJuryPayload(result.markdown)
    if (juryParsed) {
      scores = juryParsed.scores
      overall = juryParsed.overall
      dissent = juryParsed.dissent
    } else {
      dissent = '未能解析评委结构化结果，详见报告正文'
    }
    const displayMarkdown = presentJuryMarkdown(result.markdown, juryParsed)
    const jury = store.setJury(arena.id, {
      scores,
      overall,
      dissent,
      taskId: result.taskId,
      mode: 'live',
      markdown: displayMarkdown,
    })
    store.saveArena(touchArena(store.getArena(arena.id) || arena, 'jury', `评委 taskId ${result.taskId}`))
    store.addArtifact(arena.id, {
      kind: 'jury',
      title: `模拟评委 · ${topic.title}`,
      markdown: displayMarkdown,
      taskId: result.taskId,
      mode: 'live',
    })
    res.json(jury)
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

type JudgeRoundLike = {
  scores: { persona: string; score: number; reason: string }[]
  overall: number
  dissent: string
}

app.post('/api/arena/:id/chat', async (req, res) => {
  try {
    const arena = requireArena(req.params.id)
    const question = String(req.body?.question || '').trim()
    if (!question) {
      res.status(400).json({ error: 'question 必填' })
      return
    }
    const topic = store.getTopic(arena.id)
    if (useMockAgent()) {
      const mock = mockChat(question, topic)
      store.saveArena(touchArena(arena, 'chat', '选题对话（Mock）'))
      store.addArtifact(arena.id, {
        kind: 'chat',
        title: `选题对话 · ${question.slice(0, 24)}`,
        markdown: mock.markdown,
        taskId: mock.taskId,
        mode: 'mock',
      })
      res.json(mock)
      return
    }
    const config = getAgentConfig()
    if (!config) {
      res.status(400).json({ error: '未配置 INFINISYNAPSE_API_KEY' })
      return
    }
    const result = await runAgentToCompletion(config, buildChatPrompt(arena, topic, question))
    store.saveArena(touchArena(arena, 'chat', `对话 taskId ${result.taskId}`))
    store.addArtifact(arena.id, {
      kind: 'chat',
      title: `选题对话 · ${question.slice(0, 24)}`,
      markdown: result.markdown,
      taskId: result.taskId,
      mode: 'live',
    })
    res.json(result)
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : String(e) })
  }
})

app.get('/api/arena/:id/reports', (req, res) => {
  const list = store.listReportArtifacts(req.params.id).map((a) => ({
    id: a.id,
    kind: a.kind,
    title: a.title,
    taskId: a.taskId,
    mode: a.mode,
    createdAt: a.createdAt,
    status: a.status,
  }))
  res.json({ reports: list })
})

app.get('/api/arena/:id/reports/:reportId', (req, res) => {
  const report = store.getArtifact(req.params.id, req.params.reportId)
  if (!report || report.kind === 'classify') {
    res.status(404).json({ error: '报告不存在' })
    return
  }
  res.json(report)
})

app.delete('/api/arena/:id/reports/:reportId', (req, res) => {
  const existing = store.getArtifact(req.params.id, req.params.reportId)
  if (!existing) {
    res.status(404).json({ error: '报告不存在' })
    return
  }
  store.deleteArtifact(req.params.id, req.params.reportId)
  res.json({ ok: true, id: req.params.reportId })
})

app.get('/api/arena/:id/report', (req, res) => {
  const report = store.getReport(req.params.id)
  if (!report) {
    res.status(404).json({ error: '暂无报告' })
    return
  }
  res.json(report)
})

app.get('/api/arena/:id/jury', (req, res) => {
  const jury = store.getJury(req.params.id)
  if (!jury) {
    res.status(404).json({ error: '暂无评委结果' })
    return
  }
  res.json(jury)
})

app.use((err: Error & { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(err.status || 500).json({ error: err.message || '服务器错误' })
})

const dist = path.join(root, 'dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next()
    res.sendFile(path.join(dist, 'index.html'))
  })
}

const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '0.0.0.0'
app.listen(port, host, () => {
  console.log(`[赛场扫描仪] API http://${host}:${port}  mock=${useMockAgent()}`)
  console.log(`[赛场扫描仪] 长廊自动同步间隔 ${Math.round(GALLERY_SYNC_INTERVAL_MS / 60000)} 分钟`)
  // 启动稍后同步一次，再按间隔轮询
  setTimeout(() => {
    void runOfficialGallerySync('startup').catch(() => undefined)
  }, 5000)
  setInterval(() => {
    void runOfficialGallerySync('interval').catch(() => undefined)
  }, GALLERY_SYNC_INTERVAL_MS)
})
