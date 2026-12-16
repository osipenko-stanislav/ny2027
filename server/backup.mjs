import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dataDir = path.resolve(process.env.DATA_DIR ?? 'data')
const databasePath = path.join(dataDir, 'teams.sqlite')
if (!fs.existsSync(databasePath)) throw new Error(`Database not found: ${databasePath}`)
const backupDir = path.resolve(process.argv[2] ?? path.join(dataDir, 'backups'))
fs.mkdirSync(backupDir, { recursive: true })
const filename = `teams-${new Date().toISOString().replaceAll(':', '-')}.sqlite`
const destination = path.join(backupDir, filename)
const db = new DatabaseSync(databasePath)
try {
  const quotedPath = destination.replaceAll("'", "''")
  db.exec(`VACUUM INTO '${quotedPath}'`)
  console.log(destination)
} finally {
  db.close()
}
