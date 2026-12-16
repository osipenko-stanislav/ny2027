import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { teamSchema } from '../shared/team-schema.mjs'
import { decorativeEnvelopeId } from '../shared/team-map.mjs'

const seedFile = new URL('./seed/teams.json', import.meta.url)
const knownIds = new Set(JSON.parse(fs.readFileSync(seedFile, 'utf8')).map(team => team.id))

// Drafts may have missing accounts, as the initial server seed does. All other
// constraints stay intact; the PATCH API continues to require completed accounts.
export function readTeamImport(filename) {
  const source = JSON.parse(fs.readFileSync(filename, 'utf8'))
  if (!Array.isArray(source)) throw new Error('Expected an array of teams')
  const teams = [], skipped = [], normalized = [], incomplete = []
  const rootIds = new Set()
  for (const original of source) {
    const team = structuredClone(original)
    function normalize(node, location) {
      if (Array.isArray(node.user) && node.user.length === 0) {
        node.user = ''
        normalized.push({ teamId: team.id, path: `${location}user`, from: [], to: '' })
      }
      if (Array.isArray(node.children)) node.children.forEach((child, index) => normalize(child, `${location}children.${index}.`))
    }
    normalize(team, '')
    const parsed = teamSchema.safeParse(team)
    if (!parsed.success) {
      const errors = parsed.error.issues.filter(issue => {
        const value = issue.path.reduce((node, key) => node?.[key], team)
        const missingAccount = issue.path.at(-1) === 'user' && value === ''
          && (issue.code === 'too_small' || (issue.code === 'custom' && issue.message === 'Укажите аккаунт'))
        if (missingAccount) incomplete.push({ teamId: team.id, path: issue.path.join('.') })
        return !missingAccount
      })
      if (errors.length) throw new Error(`Invalid team ${team.id}: ${JSON.stringify(errors)}`)
    }
    if (rootIds.has(team.id)) throw new Error(`Duplicate team ID: ${team.id}`)
    rootIds.add(team.id)
    const ids = new Set([team.id])
    function unique(id) {
      if (ids.has(id)) throw new Error(`Duplicate record ID in ${team.id}: ${id}`)
      ids.add(id)
    }
    function visit(node) { node.children.forEach(child => { unique(child.id); visit(child) }) }
    visit(team)
    team.achievements.forEach(achievement => unique(achievement.id))
    if (team.id === decorativeEnvelopeId) {
      const hasContent = Object.entries(team).some(([key, value]) => !['id', 'name'].includes(key) && (Array.isArray(value) ? value.length : value))
      if (hasContent) throw new Error('The decorative envelope has content but no drawer; assign its destination before import')
      skipped.push({ id: team.id, reason: 'empty decorative envelope has no drawer' })
      continue
    }
    if (!knownIds.has(team.id)) throw new Error(`No existing drawer for team: ${team.id}`)
    teams.push(team)
  }
  return { teams, skipped, normalized, incomplete: incomplete.filter(issue => knownIds.has(issue.teamId)) }
}

export function importTeams({ filename, dataDir = process.env.DATA_DIR ?? 'data', apply = false }) {
  const input = readTeamImport(filename)
  const database = path.resolve(dataDir, 'teams.sqlite')
  if (!fs.existsSync(database)) throw new Error(`Database not found: ${database}; start the server once to initialize it`)
  const db = new DatabaseSync(database)
  let transaction = false
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    // Lock before planning so a checked revision cannot change during the import.
    if (apply) { db.exec('BEGIN IMMEDIATE'); transaction = true }
    const changes = input.teams.flatMap(team => {
      const current = db.prepare('SELECT data_json, revision FROM teams WHERE id = ?').get(team.id)
      if (!current) throw new Error(`Existing database has no team: ${team.id}`)
      const serialized = JSON.stringify(team)
      return JSON.stringify(JSON.parse(current.data_json)) === serialized ? [] : [{ team, serialized, current }]
    })
    let backup
    if (apply && changes.length) {
      // VACUUM cannot run inside a transaction. The native backup uses a separate
      // read connection while this connection holds the write lock.
      const backupDir = path.resolve(dataDir, 'backups')
      fs.mkdirSync(backupDir, { recursive: true })
      backup = path.join(backupDir, `teams-before-import-${new Date().toISOString().replaceAll(':', '-')}.sqlite`)
      const reader = new DatabaseSync(database)
      try { reader.prepare('VACUUM INTO ?').run(backup) } finally { reader.close() }
      const timestamp = new Date().toISOString()
      const update = db.prepare('UPDATE teams SET name = ?, data_json = ?, revision = ?, updated_at = ? WHERE id = ?')
      const history = db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)')
      const prune = db.prepare('DELETE FROM team_history WHERE id IN (SELECT id FROM team_history WHERE team_id = ? ORDER BY revision DESC LIMIT -1 OFFSET 100)')
      for (const { team, serialized, current } of changes) {
        const revision = current.revision + 1
        update.run(team.name, serialized, revision, timestamp, team.id)
        history.run(team.id, revision, current.data_json, serialized, timestamp)
        prune.run(team.id)
      }
    }
    if (transaction) { db.exec('COMMIT'); transaction = false }
    return {
      applied: apply, total: input.teams.length, changed: changes.length,
      unchanged: input.teams.length - changes.length, backup,
      skipped: input.skipped, normalized: input.normalized,
      missingAccounts: input.incomplete.length,
    }
  } catch (error) {
    if (transaction) db.exec('ROLLBACK')
    throw error
  } finally { db.close() }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const filename = args.find(arg => !arg.startsWith('--')) ?? fileURLToPath(seedFile)
  if (args.some(arg => arg.startsWith('--') && arg !== '--apply')) throw new Error('Supported option: --apply')
  console.log(JSON.stringify(importTeams({ filename, apply: args.includes('--apply') }), null, 2))
}
