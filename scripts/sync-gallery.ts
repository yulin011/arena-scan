import { syncOfficialGalleryToDisk } from '../server/gallerySync.js'

async function main() {
  const snap = await syncOfficialGalleryToDisk()
  console.log(`wrote ${snap.workCount} works`)
  console.log(
    'top5',
    snap.works.slice(0, 5).map((w) => `${w.title}(${w.votes})`),
  )
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
