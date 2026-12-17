import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { createApp } from '../../server/app.mjs'

test('authenticated edits allow empty accounts, detect conflicts and survive restart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ny2027-test-'))
  const options = { dataDir: dir, password: 'test-password', sessionSecret: 'a'.repeat(32) }
  let app = createApp(options)
  const origin = 'http://example.test'
  try {
    assert.equal((await app.inject({ method: 'GET', url: '/api/teams' })).statusCode, 401)
    const login = await app.inject({ method: 'POST', url: '/api/session', headers: { origin, host: 'example.test' }, payload: { password: 'test-password' } })
    assert.equal(login.statusCode, 200)
    const cookie = login.headers['set-cookie'].split(';')[0]
    const headers = { cookie, origin, host: 'example.test', 'x-csrf-token': login.json().csrfToken }
    const teams = await app.inject({ method: 'GET', url: '/api/teams', headers })
    const id = teams.json().teams[0].id
    const record = (await app.inject({ method: 'GET', url: `/api/teams/${id}`, headers })).json()
    const secondLogin = await app.inject({ method: 'POST', url: '/api/session', headers: { origin, host: 'example.test' }, payload: { password: 'test-password' } })
    assert.equal(secondLogin.statusCode, 200)
    const secondHeaders = { ...headers, cookie: secondLogin.headers['set-cookie'].split(';')[0], 'x-csrf-token': secondLogin.json().csrfToken }
    const team = { ...record.team, user: '', children: [{ id: 'child', name: 'Child', description: '', leaderName: '', role: '', user: 'a'.repeat(65), children: [] }] }
    const patch = payload => app.inject({ method: 'PATCH', url: `/api/teams/${id}`, headers, payload })
    assert.equal((await patch({ revision: record.revision, team })).statusCode, 400)
    team.children[0].user = ''
    const saved = await patch({ revision: record.revision, team })
    assert.equal(saved.statusCode, 200)
    assert.equal((await app.inject({ method: 'PATCH', url: `/api/teams/${id}`, headers: secondHeaders, payload: { revision: record.revision, team } })).statusCode, 409)
    assert.equal((await app.inject({ method: 'PATCH', url: `/api/teams/${id}`, headers: { cookie, origin, host: 'example.test' }, payload: { revision: 2, team } })).statusCode, 403)
    const snapshot = execFileSync(process.execPath, ['server/backup.mjs'], {
      env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8',
    }).trim()
    const restoredDir = path.join(dir, 'restored')
    fs.mkdirSync(restoredDir)
    fs.copyFileSync(snapshot, path.join(restoredDir, 'teams.sqlite'))
    const restored = createApp({ ...options, dataDir: restoredDir })
    try {
      const copy = await restored.inject({ method: 'GET', url: `/api/teams/${id}`, headers })
      assert.equal(copy.json().revision, saved.json().revision)
      assert.deepEqual(copy.json().team, saved.json().team)
    } finally {
      await restored.close()
    }
    await app.close()
    app = createApp(options)
    const persisted = await app.inject({ method: 'GET', url: `/api/teams/${id}`, headers })
    assert.equal(persisted.json().team.children[0].user, '')
    assert.equal(persisted.json().team.user, '')
    assert.equal(persisted.json().revision, 2)
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
