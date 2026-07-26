import { BASE_CATEGORIES } from '../server/categories.js'
import { extractClassifyMap, extractJuryPayload } from '../server/infini/parseResult.js'

const raw = `{"items":[
{"id":"w08","category":"经营与增长运营","reason":"x"},
{"id":"w18","category":"个人生活决策","reason":"y"},
{"id":"w01","category":"1. 个人生活决策","reason":"z"}
]}`

const fenced = '```json\n' + raw + '\n```'

const a = extractClassifyMap(raw, BASE_CATEGORIES)
const b = extractClassifyMap(fenced, BASE_CATEGORIES)
console.log('raw mapped', a.map.size, a.map.get('w08'), a.map.get('w18'), a.map.get('w01'))
console.log('fenced mapped', b.map.size, b.map.get('w08'))

const juryRaw = '{"scores":[{"persona":"A","score":8,"reason":"ok"}],"overall":8,"dissent":"无"}'
const j = extractJuryPayload(juryRaw)
console.log('jury', j)

if (a.map.size !== 3 || b.map.size !== 3 || a.map.get('w01') !== '个人生活决策' || !j) {
  console.error('PARSE TEST FAIL', a.map.size, a.map.get('w01'))
  process.exit(1)
}
console.log('PARSE TEST PASS')
