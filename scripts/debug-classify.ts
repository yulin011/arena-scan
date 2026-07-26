/**
 * Reproduce classify: call Infini, dump markdown + parse stats.
 * Run: npx tsx scripts/debug-classify.ts
 */
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { getAgentConfig, runAgentToCompletion, useMockAgent } from '../server/infini/client.js'
import { buildClassifyPrompt } from '../server/infini/prompts.js'
import { applyHeuristicCategories, BASE_CATEGORIES } from '../server/categories.js'
import type { ContestSnapshot } from '../server/types.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const demoPath = path.join(root, 'data/demo/infinisynapse-gallery.json')

function extractItems(markdown: string) {
  const attempts: { label: string; ok: boolean; count: number; sample?: string; err?: string }[] = []
  const map = new Map<string, string>()

  const fence = markdown.match(/```json\s*([\s\S]*?)```/i)
  if (fence) {
    try {
      const parsed = JSON.parse(fence[1]) as { items?: { id: string; category: string }[] }
      const items = parsed.items || []
      attempts.push({ label: '```json fence', ok: true, count: items.length, sample: JSON.stringify(items[0]) })
      for (const item of items) {
        if (BASE_CATEGORIES.includes(item.category as (typeof BASE_CATEGORIES)[number])) {
          map.set(item.id, item.category)
        } else {
          attempts.push({
            label: `reject category ${item.id}`,
            ok: false,
            count: 0,
            sample: item.category,
          })
        }
      }
    } catch (e) {
      attempts.push({ label: '```json fence', ok: false, count: 0, err: String(e) })
    }
  } else {
    attempts.push({ label: '```json fence', ok: false, count: 0, err: 'no fence' })
  }

  // fallback: raw JSON object
  if (map.size === 0) {
    const raw = markdown.match(/\{[\s\S]*"items"\s*:\s*\[[\s\S]*\][\s\S]*\}/)
    if (raw) {
      try {
        const parsed = JSON.parse(raw[0]) as { items?: { id: string; category: string }[] }
        const items = parsed.items || []
        attempts.push({ label: 'raw items object', ok: true, count: items.length, sample: JSON.stringify(items[0]) })
        for (const item of items) {
          if (BASE_CATEGORIES.includes(item.category as (typeof BASE_CATEGORIES)[number])) {
            map.set(item.id, item.category)
          }
        }
      } catch (e) {
        attempts.push({ label: 'raw items object', ok: false, count: 0, err: String(e) })
      }
    }
  }

  return { map, attempts }
}

async function main() {
  console.log('mock=', useMockAgent())
  const config = getAgentConfig()
  if (!config) {
    console.error('no key')
    process.exit(1)
  }
  const raw = JSON.parse(fs.readFileSync(demoPath, 'utf-8')) as ContestSnapshot
  const arena = applyHeuristicCategories(raw)
  console.log('works', arena.works.length)
  console.log('prompt bytes', buildClassifyPrompt(arena).length)
  console.log('running agent…')
  const started = Date.now()
  const result = await runAgentToCompletion(config, buildClassifyPrompt(arena), {
    timeoutMs: 300_000,
    intervalMs: 2500,
  })
  console.log('done in', Date.now() - started, 'ms taskId=', result.taskId)
  console.log('markdown length', result.markdown.length)
  console.log('--- markdown head ---')
  console.log(result.markdown.slice(0, 800))
  console.log('--- markdown tail ---')
  console.log(result.markdown.slice(-400))
  const { map, attempts } = extractItems(result.markdown)
  console.log('parse attempts', JSON.stringify(attempts, null, 2))
  console.log('mapped', map.size, '/', arena.works.length)
  console.log('mapped sample', [...map.entries()].slice(0, 5))
  fs.writeFileSync(path.join(root, 'tmp-classify-result.md'), result.markdown, 'utf-8')
  console.log('wrote tmp-classify-result.md')
}

main().catch((e) => {
  console.error('FAIL', e)
  process.exit(1)
})
