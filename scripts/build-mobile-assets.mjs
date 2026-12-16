import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const root = 'public/assets/ny2027'
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
for (const tier of ['mobile', 'desktop']) mkdirSync(join(root, tier), { recursive: true })
const seen = new Set()
for (const { asset } of manifest.objects) {
  if (!asset?.pixels || !['webp', 'png'].includes(asset.format) || seen.has(asset.file)) continue
  seen.add(asset.file)
  for (const [tier, scale] of [['mobile', .5], ['desktop', .75]]) {
    const [width, height] = asset.pixels.map(n => Math.max(1, Math.round(n * scale)))
    execFileSync('convert', [join(root, asset.file), '-resize', width + 'x' + height + '!', '-quality', '85', join(root, tier, asset.file)])
  }
}
console.log('Generated mobile assets:', seen.size)
