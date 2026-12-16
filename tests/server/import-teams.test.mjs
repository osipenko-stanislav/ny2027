import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createApp } from '../../server/app.mjs'
import { importTeams, readTeamImport } from '../../server/import-teams.mjs'

const seedFile = new URL('../../server/seed/teams.json', import.meta.url)

test('team import validates before writing, backs up, tracks revisions and is idempotent', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ny-team-import-'))
  const app = createApp({ dataDir: dir, password: 'import-test', sessionSecret: 'i'.repeat(32) })
  await app.close()
  const source = JSON.parse(fs.readFileSync(seedFile, 'utf8'))
  const original = structuredClone(source[0])
  const sourceFile = path.join(dir, 'teams.json')
  const write = data => fs.writeFileSync(sourceFile, JSON.stringify(data))
  try {
    source[0].about = 'Imported content'
    source[0].children = [{ id: 'import-child', name: 'Import team', description: '', leaderName: '', role: '', user: [], children: [] }]
    write(source)
    const parsed = readTeamImport(sourceFile)
    assert.equal(parsed.teams[0].children[0].user, '')
    const checked = importTeams({ filename: sourceFile, dataDir: dir })
    assert.equal(checked.applied, false)
    assert.equal(checked.changed, 1)
    const db = new DatabaseSync(path.join(dir, 'teams.sqlite'))
    assert.deepEqual(JSON.parse(db.prepare('SELECT data_json FROM teams WHERE id = ?').get(original.id).data_json), original)
    db.close()
    const applied = importTeams({ filename: sourceFile, dataDir: dir, apply: true })
    assert.equal(applied.changed, 1)
    assert.ok(fs.existsSync(applied.backup))
    const backup = new DatabaseSync(applied.backup, { readOnly: true })
    assert.deepEqual(JSON.parse(backup.prepare('SELECT data_json FROM teams WHERE id = ?').get(original.id).data_json), original)
    backup.close()
    const persisted = new DatabaseSync(path.join(dir, 'teams.sqlite'), { readOnly: true })
    const record = persisted.prepare('SELECT revision,data_json FROM teams WHERE id = ?').get(original.id)
    assert.equal(record.revision, 2)
    assert.equal(JSON.parse(record.data_json).about, 'Imported content')
    assert.equal(JSON.parse(record.data_json).children[0].user, '')
    assert.deepEqual(JSON.parse(persisted.prepare('SELECT old_json FROM team_history WHERE team_id = ?').get(original.id).old_json), original)
    persisted.close()
    const repeated = importTeams({ filename: sourceFile, dataDir: dir, apply: true })
    assert.equal(repeated.changed, 0)
    assert.equal(repeated.backup, undefined)
    source[0].about = 'Must not be partially applied'
    source[1].user = ['not-an-empty-placeholder']
    write(source)
    assert.throws(() => importTeams({ filename: sourceFile, dataDir: dir, apply: true }), /Invalid team/)
    const afterFailure = new DatabaseSync(path.join(dir, 'teams.sqlite'), { readOnly: true })
    assert.equal(JSON.parse(afterFailure.prepare('SELECT data_json FROM teams WHERE id = ?').get(original.id).data_json).about, 'Imported content')
    afterFailure.close()
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
