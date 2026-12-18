import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { teamIdForMapObject } from '../../shared/team-map.mjs'
import { teamSchema } from '../../shared/team-schema.mjs'
import { deriveTeam } from '../../server/team-transition.mjs'

const read = path => JSON.parse(readFileSync(new URL('../../' + path, import.meta.url), 'utf8'))
const teams = read('server/seed/teams.json')
const scene = read('public/assets/ny2027/manifest.json')

test('all 42 envelopes resolve to unique teams including the three executive profiles', () => {
  const cards = scene.objects.filter(o => o.envelope)
  assert.equal(new Set(cards.map(o => o.envelope)).size, 42)
  assert.equal(cards.length, 42)
  assert.deepEqual(['E01', 'E02', 'E03'].map(code => teamIdForMapObject(cards.find(o => o.envelope === code))), ['0:1747', '0:1805', '7:93'])
  assert.deepEqual(scene.objects.map(teamIdForMapObject).filter(Boolean).sort(), teams.map(t => t.id).sort())
  assert.equal(new Set(teams.map(t => t.id)).size, 42)
  for (const team of teams) teamSchema.parse(team)
  for (const team of teams.filter(t => ['industry', 'development-school', 'stem', 'management-lab'].includes(t.id))) {
    assert.ok(Object.entries(team).every(([key, value]) => ['name', 'id'].includes(key) || !value.length))
  }
})

test('office split and IT grouping use saved data instead of bundled examples', () => {
  const get = id => teams.find(t => t.id === id)
  const teachers = get('office-teachers')
  const saved = new Map([['0:1738', {
    children: [{ ...teachers, description: 'Edited description' }],
    achievements: [{ title: teachers.name, description: 'Edited goal' }, { title: 'Офис студентов' }],
  }]])
  const office = deriveTeam(teachers, saved)
  assert.equal(office.about, 'Edited description')
  assert.deepEqual(office.achievements.map(a => a.description), ['Edited goal'])
  const it = get('it-platform')
  for (const department of it.children) {
    saved.set(department.id, { ...department, about: 'Edited ' + department.id, achievements: [] })
  }
  const migrated = deriveTeam(it, saved)
  assert.equal(migrated.children.length, 4)
  assert.ok(migrated.children.every(c => c.description === 'Edited ' + c.id))
  assert.deepEqual(migrated.achievements, [])
})
