import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import type { ContestSnapshot, WorkItem } from './types.js'

/** 官方作品长廊公开接口（与官网前端同源） */
export const GALLERY_API = 'https://infinisynapse.cn/api/contest/gallery'
export const GALLERY_PAGE = 'https://infinisynapse.cn/contest/vibe-coding/gallery'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const DEMO_GALLERY_PATH = path.join(ROOT, 'data/demo/infinisynapse-gallery.json')
export const DEMO_ARENA_ID = 'demo-infinisynapse-gallery'

type GalleryItem = {
  id: string
  app_name: string
  app_description?: string
  app_url?: string
  repo_url?: string
  vote_count?: number
  is_official?: boolean
  updated_at?: string
}

function inferExtras(item: GalleryItem) {
  const text = `${item.app_name} ${item.app_description || ''}`.toLowerCase()
  const url = (item.app_url || '').trim()
  return {
    has_public_demo: Boolean(url && !url.includes('github.com')),
    mentions_infinisynapse: /infinisynapse|infini/.test(text),
    data_source_type: text.includes('上传') || text.includes('csv') || text.includes('excel')
      ? 'upload'
      : text.includes('联网') || text.includes('github')
        ? 'web'
        : text.includes('内置') || text.includes('示例')
          ? 'builtin'
          : 'mixed',
    has_3d_or_rich_viz: /3d|可视化|视口|图表/.test(text),
    exposes_task_id: /taskid|task id|可核验/.test(text),
    is_official: Boolean(item.is_official),
    gallery_id: item.id,
    repo_url: item.repo_url || '',
  }
}

export function tagsFrom(item: GalleryItem): string[] {
  const tags: string[] = []
  if (item.is_official) tags.push('官方样板')
  const d = `${item.app_name} ${item.app_description || ''}`
  if (/求职|简历|offer|就业|入职|跳槽/.test(d)) tags.push('求职')
  if (/财务|账单|理财|股票|财报|流水/.test(d)) tags.push('财务')
  // 不用单独的「健康」：避免 SEO Health 等被误打成医疗
  if (/医疗|医院|挂号|药品|医保|问诊/.test(d)) tags.push('医疗')
  if (/\bSEO\b|投放|私域|补货|增长|运营复盘|开源周报/.test(d)) tags.push('运营')
  if (/科研|期刊|论文|OpenReview|专家发现|投稿/.test(d)) tags.push('科研')
  // 不用单独的「生活」：避免任意「生活」字样放大
  if (/租房|旅游|装修|本地生活|通勤决策/.test(d)) tags.push('生活')
  // 「可审计 / 可核验」在 Infini 文案里太常见，不能一律打成「可信」
  if (/验数|数鉴|可信核验|证据链|不出域|勾稽/.test(d) || /数据[^。]{0,12}审计|审计[^。]{0,12}(口径|核验|可信)/.test(d)) {
    tags.push('可信')
  }
  return [...new Set(tags)].slice(0, 4)
}

export function mapGalleryItems(items: GalleryItem[]): WorkItem[] {
  return items
    .slice()
    .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0))
    .map((item, i) => {
      const summary = (item.app_description || item.app_name || '').replace(/\s+/g, ' ').trim().slice(0, 280)
      return {
        id: `w${String(i + 1).padStart(2, '0')}`,
        title: item.app_name,
        summary: summary || item.app_name,
        url: item.app_url || undefined,
        votes: Number(item.vote_count) || 0,
        tags: tagsFrom(item),
        updatedAt: item.updated_at,
        extras: inferExtras(item),
      }
    })
}

export async function fetchOfficialGalleryWorks(): Promise<WorkItem[]> {
  const res = await fetch(GALLERY_API, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`官方长廊接口 HTTP ${res.status}`)
  const items = (await res.json()) as GalleryItem[]
  if (!Array.isArray(items) || items.length === 0) throw new Error('官方长廊返回空列表')
  return mapGalleryItems(items)
}

const EXTRA_FIELD_DEFS: ContestSnapshot['extraFieldDefs'] = [
  {
    key: 'has_public_demo',
    label: '公网可体验',
    type: 'boolean',
    forJudging: true,
    description: '是否提供可访问公网 URL',
  },
  { key: 'mentions_infinisynapse', label: '简介提及 InfiniSynapse', type: 'boolean', forJudging: true },
  {
    key: 'data_source_type',
    label: '数据来源类型',
    type: 'string',
    forJudging: true,
    description: 'upload | builtin | web | self_generated | mixed',
  },
  { key: 'has_3d_or_rich_viz', label: '强可视化/3D', type: 'boolean', forJudging: false },
  { key: 'exposes_task_id', label: '可核验 taskId', type: 'boolean', forJudging: true },
  { key: 'is_official', label: '官方样板', type: 'boolean', forJudging: true },
  { key: 'gallery_id', label: '官方长廊 ID', type: 'string', forJudging: false },
]

export function buildGallerySnapshot(works: WorkItem[], syncedAt = new Date().toISOString()): ContestSnapshot {
  return {
    id: DEMO_ARENA_ID,
    name: 'InfiniSynapse Vibe Coding',
    title: 'InfiniSynapse Vibe Coding 作品长廊快照',
    type: 'official',
    source: 'demo_infinisynapse',
    createdAt: syncedAt,
    notes: `自官方公开接口同步（${GALLERY_API}），共 ${works.length} 件。来源页：${GALLERY_PAGE}`,
    extraFieldDefs: EXTRA_FIELD_DEFS,
    contestInfo: {
      name: 'InfiniSynapse Vibe Coding',
      shortName: 'Vibe Coding',
      theme: '泛数据分析应用开发',
      description:
        '用 InfiniSynapse 构建可演示的数据分析应用：监测赛场、挖掘空白机会、辅助差异化选题。',
      officialUrl: 'https://infinisynapse.cn/contest/vibe-coding',
      organizer: 'InfiniSynapse',
      startAt: '2026-07-01',
      endAt: '2026-07-31',
      rulesSummary: '截止前可迭代更新作品；需体现数据分析与 InfiniSynapse 能力。',
      judgeCriteria: ['数据可信', '产品完成度', '创意差异', '平台贴合'],
      notes: '默认官方赛场，由长廊同步维护。',
    },
    works,
    workCount: works.length,
  }
}

/** 拉取官网最新作品，写入演示 JSON，并返回快照（未归类） */
export async function syncOfficialGalleryToDisk(): Promise<ContestSnapshot> {
  const works = await fetchOfficialGalleryWorks()
  const snapshot = buildGallerySnapshot(works)
  fs.mkdirSync(path.dirname(DEMO_GALLERY_PATH), { recursive: true })
  fs.writeFileSync(DEMO_GALLERY_PATH, JSON.stringify(snapshot, null, 2), 'utf-8')
  return snapshot
}
