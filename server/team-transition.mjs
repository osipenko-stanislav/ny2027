// Build new records from the saved rows once. Source rows and their histories
// stay intact, including any fields that do not fit the new hierarchy.
export function deriveTeam(team, saved) {
  if (team.id === 'office-teachers' || team.id === 'office-students') {
    const offices = saved.get('0:1738')
    const office = offices?.children.find(child => child.name === team.name)
    if (!office) return team
    return {
      ...team, leaderName: office.leaderName, role: office.role, user: office.user,
      about: office.description, children: office.children,
      achievements: offices.achievements.filter(item => item.title.trim() === office.name),
    }
  }
  if (team.id === 'it-platform') {
    const departments = ['0:2123', '0:2128', '0:2133', '0:2138']
      .map(id => saved.get(id)).filter(Boolean)
    if (!departments.length) return team
    const children = departments.map(({ id, name, leaderName, role, user, about, children }) =>
      ({ id, name, leaderName, role, user, description: about, children }))
    const byDepartment = key => departments.filter(d => d[key])
      .map(d => d.name + '\n' + d[key]).join('\n\n')
    return {
      ...team, children, requests: byDepartment('requests'), superpower: byDepartment('superpower'),
      space: byDepartment('space'), contacts: byDepartment('contacts'),
      achievements: departments.flatMap(d => d.achievements.map(item => ({
        ...item, id: d.id + ':' + item.id,
      }))),
    }
  }
  return team
}

const previousNames = new Map([
  ['0:1563', 'Илья Кучеренко'], ['0:2022', 'Дизайн · 01'], ['0:2034', 'Центр Благополучия'],
  ['0:2063', 'Бренд'], ['0:2073', 'Школа технологий'], ['0:2078', 'Школа дизайна'],
  ['0:2083', 'Школа естественных наук'], ['0:2426', 'Павел Сорокин'],
  ['0:2508', 'Анна Мартынова'], ['11:121', 'Центр партнерства и карьеры'],
])

export function migrateEnvelopes(db, seed, now) {
  const rows = db.prepare('SELECT id, data_json, revision FROM teams').all()
  const saved = new Map(rows.map(row => [row.id, JSON.parse(row.data_json)]))
  const insert = db.prepare('INSERT INTO teams (id, name, data_json, revision, updated_at) VALUES (?, ?, ?, 1, ?)')
  const update = db.prepare('UPDATE teams SET name = ?, data_json = ?, revision = revision + 1, updated_at = ? WHERE id = ?')
  const history = db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)')
  for (const team of seed) {
    const row = rows.find(r => r.id === team.id)
    if (!row) {
      const derived = deriveTeam(team, saved)
      insert.run(team.id, team.name, JSON.stringify(derived), now)
      continue
    }
    const current = saved.get(team.id)
    if (current.name !== previousNames.get(team.id)) continue
    const json = JSON.stringify({ ...current, name: team.name })
    update.run(team.name, json, now, team.id)
    history.run(team.id, row.revision + 1, row.data_json, json, now)
  }
  db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (3, ?)').run(now)
}
