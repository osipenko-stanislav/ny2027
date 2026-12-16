import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.mjs'

const directory = path.dirname(fileURLToPath(import.meta.url))
const staticDir = process.env.NODE_ENV === 'production'
  ? path.resolve(directory, '../dist')
  : undefined
const host = process.env.HOST ?? (staticDir ? '0.0.0.0' : '127.0.0.1')
const app = createApp({ staticDir })
const port = Number(process.env.PORT ?? (staticDir ? 4173 : 4174))

try {
  await app.listen({ host, port })
} catch (error) {
  app.log.error(error)
  process.exitCode = 1
}
