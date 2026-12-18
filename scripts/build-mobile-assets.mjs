import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const root = 'public/assets/ny2027'
const manifest = JSON.parse(await readFile(join(root, 'manifest.json'), 'utf8'))
const files = new Set(manifest.objects.flatMap(({ asset, openVariant }) => [asset?.file, openVariant?.asset.file]).filter(file => /\.(png|webp)$/i.test(file)))
const output = join(root, 'mobile')
await mkdir(output, { recursive: true })
for (const file of files) {
  const image = sharp(join(root, file))
  const { width, height } = await image.metadata()
  await image.resize(Math.ceil(width / 2), Math.ceil(height / 2), { fit: 'fill' })
    .toFile(join(output, file))
}
console.log('Generated mobile assets:', files.size)
