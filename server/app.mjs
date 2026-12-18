import { migrateEnvelopes } from './team-transition.mjs'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import { loginSchema, teamPatchSchema } from '../shared/team-schema.mjs'

const SESSION_COOKIE = 'ny2027_session'
const SESSION_TTL_SECONDS = 12 * 60 * 60
const MAX_LOGIN_ATTEMPTS = 8
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const seed = JSON.parse(fs.readFileSync(new URL('./seed/teams.json', import.meta.url), 'utf8'))

const activeTeamIds = new Set(seed.map(team => team.id))
const gifts = JSON.parse(fs.readFileSync(new URL('./seed/gifts.json', import.meta.url), 'utf8'))

function initializeDatabase(db) {
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `)
  const version = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get().version ?? 0
  if (version < 1) {
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        data_json TEXT NOT NULL,
        revision INTEGER NOT NULL CHECK (revision > 0),
        updated_at TEXT NOT NULL
      );
      CREATE TABLE team_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id TEXT NOT NULL REFERENCES teams(id),
        revision INTEGER NOT NULL,
        old_json TEXT NOT NULL,
        new_json TEXT NOT NULL,
        changed_at TEXT NOT NULL
      );
      CREATE INDEX team_history_by_team ON team_history(team_id, revision DESC);
      INSERT INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'));
      COMMIT;
    `)
  }
  const insert = db.prepare('INSERT OR IGNORE INTO teams (id, name, data_json, revision, updated_at) VALUES (?, ?, ?, 1, ?)')
  const seedDate = new Date().toISOString()
  db.exec('BEGIN IMMEDIATE')
  try {
    if (!db.prepare('SELECT version FROM schema_migrations WHERE version = 3').get()) {
      migrateEnvelopes(db, seed, seedDate)
    }
    for (const team of seed) insert.run(team.id, team.name, JSON.stringify(team), seedDate)
    if (!db.prepare('SELECT version FROM schema_migrations WHERE version = 2').get()) {
      const read = db.prepare('SELECT data_json, revision FROM teams WHERE id = ?')
      const update = db.prepare('UPDATE teams SET data_json = ?, revision = ?, updated_at = ? WHERE id = ?')
      const history = db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)')
      for (const team of seed) {
        const row = read.get(team.id)
        if (!row) continue
        const current = JSON.parse(row.data_json)
        let changed = false
        for (const item of current.achievements ?? []) {
          const revised = team.achievements.find(a => a.id === item.id)
          if (!revised?.description || item.description || item.title !== revised.description) continue
          item.description = revised.description
          item.title = revised.title
          changed = true
        }
        if (!changed) continue
        const serialized = JSON.stringify(current)
        update.run(serialized, row.revision + 1, seedDate, team.id)
        history.run(team.id, row.revision + 1, row.data_json, serialized, seedDate)
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (2, ?)').run(seedDate)
    }
    if (!db.prepare('SELECT version FROM schema_migrations WHERE version = 4').get()) {
      const contacts = {"0:1563":{"contacts":"","contactPeople":[{"id":"0:1563:contact:1","name":"Илья Кучеренко","telegram":"@Ilya_Kucherenko"},{"id":"0:1563:contact:2","name":"Елизавета Космидис","telegram":"@Kosmidis"},{"id":"0:1563:contact:3","name":"Олег Данилов","telegram":"@oldanilov_work"},{"id":"0:1563:contact:4","name":"Вероника Молчанова","telegram":"@veronicamolchanova"},{"id":"0:1563:contact:5","name":"Ульяна Видинеева","telegram":"@uabro02"},{"id":"0:1563:contact:6","name":"Александра Пахомова","telegram":"@alexa_pakhomova"},{"id":"0:1563:contact:7","name":"Екатерина Лисова","telegram":"@katyalisova"},{"id":"0:1563:contact:8","name":"Соня Антонова","telegram":"@sofya_edu"}]},"0:1650":{"contacts":"","contactPeople":[{"id":"0:1650:contact:1","name":"Екатерина Беляева, академический руководитель","telegram":"@katya_shtets"}]},"0:1741":{"contacts":"","contactPeople":[{"id":"0:1741:contact:1","name":"Владимир Бродский, академический руководитель","telegram":"@Vbrod"},{"id":"0:1741:contact:2","name":"Ксения Данилочкина, заместитель руководителя","telegram":"@White_March"}]},"0:1751":{"contacts":"","contactPeople":[{"id":"0:1751:contact:1","name":"Данила Шорох, руководитель команды дизайна ЦУ","time":"@d.shorokh","telegram":"@diiiopox"}]},"0:1813":{"contacts":"","contactPeople":[{"id":"0:1813:contact:1","name":"Ольга Малиновская, академический руководитель","telegram":"@omka82"}]},"0:1822":{"contacts":"","contactPeople":[{"id":"0:1822:contact:1","name":"Анна Габдурафикова, академический руководитель","telegram":"@anna_gabd"}]},"0:1834":{"contacts":"","contactPeople":[{"id":"0:1834:contact:1","name":"Ангелина Черноусова","telegram":"@anlicherrro"}]},"0:2058":{"contacts":"","contactPeople":[{"id":"0:2058:contact:1","name":"Олег Бурухин, руководитель команды","time":"@o.burukhin"}]},"0:2068":{"contacts":"","contactPeople":[{"id":"0:2068:contact:1","name":"Алена Зарянова, PR-менеджер","email":"a.zaryanova@tbank.ru"},{"id":"0:2068:contact:2","name":"Наталья Ивашкина, PR-менеджер","email":"n.ivashkina@tbank.ru"}]},"0:2073":{"contacts":"","contactPeople":[{"id":"0:2073:contact:1","name":"Алена Попова","telegram":"@alenaalyal"},{"id":"0:2073:contact:2","name":"Олег Игнатов","telegram":"@Oleg_imya"},{"id":"0:2073:contact:3","name":"Даня Пилипенко","telegram":"@SortedMap"},{"id":"0:2073:contact:4","name":"Аня Лунь","telegram":"@annais_lun"},{"id":"0:2073:contact:5","name":"Саша Фомина","telegram":"@alexatars"}]},"0:2078":{"contacts":"","contactPeople":[{"id":"0:2078:contact:1","name":"Александра Галанина","telegram":"@AlexandraGalanina"},{"id":"0:2078:contact:2","name":"Наталья Алабушева","telegram":"@alabusheva"}]},"0:2083":{"contacts":"","contactPeople":[{"id":"0:2083:contact:1","name":"Елизавета Балицкая","telegram":"@Balis20"},{"id":"0:2083:contact:2","name":"Павел Слакаев","telegram":"@slakaevpavel"},{"id":"0:2083:contact:3","name":"Павел Анников","telegram":"@pavelannikov"}]},"0:2118":{"contacts":"","contactPeople":[{"id":"0:2118:contact:1","name":"Тимофей Кузнецов","time":"@t.y.kuznetsov"},{"id":"0:2118:contact:2","name":"Елизавета Смирнова","time":"@e.g.smirnova"}]},"0:2508":{"contacts":"","contactPeople":[{"id":"0:2508:contact:1","name":"Анна Мартынова","telegram":"@ta_annamartynova"},{"id":"0:2508:contact:2","name":"Настя Фадеева","telegram":"@AF_Anastasiya"},{"id":"0:2508:contact:3","name":"Оля Гладченко","telegram":"@howtogladch"},{"id":"0:2508:contact:4","name":"Виктория Перникова","telegram":"@vpernikova"},{"id":"0:2508:contact:5","name":"Эльмира Файзуллина","telegram":"@elmirrka"},{"id":"0:2508:contact:6","name":"Светлана Атаманова","telegram":"@Svetlana_Atam"}]},"7:81":{"contacts":"","contactPeople":[{"id":"7:81:contact:1","name":"Анастасия Тимофеева, менеджер","telegram":"@yastanmit"},{"id":"7:81:contact:2","name":"Павел Рябов, академический руководитель","telegram":"@pnryabov"}]},"it-platform":{"contacts":"Продукт\nКанал в TiMe: ~cu-platform-ask\nПавел Мирошниченко: @pavelmir1\nАналитика\nКанал для заказчиков аналитики: https://time.tbank.ru/tinkoff/channels/tsu_analitika\nКанал по вопросам данных и инфраструктуры: https://time.tbank.ru/tinkoff/channels/cu-data-delivery\nРазработка\nПродуктовый дизайн","contactPeople":[{"id":"it-platform:contact:1","name":"Филипп Нехаев, технический директор","telegram":"@fnehaev"},{"id":"it-platform:contact:2","name":"Станислав Осипенко, руководитель команды","telegram":"@StWasp"}]}};
      const read = db.prepare('SELECT data_json, revision FROM teams WHERE id = ?')
      const update = db.prepare('UPDATE teams SET data_json = ?, revision = ?, updated_at = ? WHERE id = ?')
      const history = db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)')
      for (const original of seed) {
        const row = read.get(original.id)
        if (!row) continue
        const current = JSON.parse(row.data_json)
        const fields = contacts[original.id] ?? { contacts: original.contacts, contactPeople: [] }
        const serialized = JSON.stringify({ ...current, ...fields })
        if (serialized === row.data_json) continue
        update.run(serialized, row.revision + 1, seedDate, original.id)
        history.run(original.id, row.revision + 1, row.data_json, serialized, seedDate)
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (4, ?)').run(seedDate)
    }
    if (!db.prepare('SELECT version FROM schema_migrations WHERE version = 5').get()) {
      const contacts = {"0:1756":{"contacts":"","contactPeople":[{"id":"0:1756:extra:1","name":"Екатерина Процко, руководитель команды","telegram":"@eprotsko"}]},"0:2063":{"contacts":"","contactPeople":[{"id":"0:2063:extra:1","name":"Алина Балашева","telegram":"@Alishayay"}]},"0:2426":{"contacts":"","contactPeople":[{"id":"0:2426:extra:1","name":"Иван Сорокин, руководитель издательства","telegram":"@ivnsrkn"},{"id":"0:2426:extra:2","name":"Мария Грибова, ведущий редактор","telegram":"@mgrib"},{"id":"0:2426:extra:3","name":"Фира Четырина, управляющий редактор","telegram":"@ggglafira"}]},"it-platform":{"contacts":"","contactPeople":[{"id":"it-platform:contact:1","name":"Филипп Нехаев, технический директор","telegram":"@fnehaev"},{"id":"it-platform:contact:2","name":"Станислав Осипенко, руководитель команды","telegram":"@StWasp"},{"id":"it-platform:extra:1","name":"Канал команды","time":"~cu-platform-ask"},{"id":"it-platform:extra:2","name":"Павел Мирошниченко","telegram":"@pavelmir1"},{"id":"it-platform:extra:3","name":"Канал для заказчиков аналитики","time":"https://time.tbank.ru/tinkoff/channels/tsu_analitika"},{"id":"it-platform:extra:4","name":"Канал по вопросам данных и инфраструктуры","time":"https://time.tbank.ru/tinkoff/channels/cu-data-delivery"}]}};
      const read = db.prepare('SELECT data_json, revision FROM teams WHERE id = ?')
      const update = db.prepare('UPDATE teams SET data_json = ?, revision = ?, updated_at = ? WHERE id = ?')
      const history = db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)')
      for (const original of seed) {
        const row = read.get(original.id)
        if (!row) continue
        const current = JSON.parse(row.data_json)
        const fields = contacts[original.id]
        if (!fields) continue
        const serialized = JSON.stringify({ ...current, ...fields })
        if (serialized === row.data_json) continue
        update.run(serialized, row.revision + 1, seedDate, original.id)
        history.run(original.id, row.revision + 1, row.data_json, serialized, seedDate)
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (5, ?)').run(seedDate)
    }
    if (!db.prepare('SELECT version FROM schema_migrations WHERE version = 6').get()) {
      const row = db.prepare('SELECT data_json, revision FROM teams WHERE id = ?').get('it-platform')
      if (row) {
        const current = JSON.parse(row.data_json)
        const fields = { time: '@st.osipenko', email: 'st.osipenko@tbank.ru' }
        const isStas = name => /Станислав Осипенко|Осипенко Станислав/i.test(name ?? '')
        for (const person of current.contactPeople ?? []) {
          if (isStas(person.name)) Object.assign(person, fields)
        }
        const visit = node => {
          if (isStas(node.leaderName)) Object.assign(node, fields)
          for (const child of node.children ?? []) visit(child)
        }
        visit(current)
        const serialized = JSON.stringify(current)
        if (serialized !== row.data_json) {
          db.prepare('UPDATE teams SET data_json = ?, revision = ?, updated_at = ? WHERE id = ?').run(serialized, row.revision + 1, seedDate, 'it-platform')
          db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)').run('it-platform', row.revision + 1, row.data_json, serialized, seedDate)
        }
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (6, ?)').run(seedDate)
    }
    if (!db.prepare('SELECT version FROM schema_migrations WHERE version = 7').get()) {
      const edits = {"0:1822":{"superpower":["Управляем математическими курсами как исследователи, а не как администраторы. Каждое решение опирается на данные: метрики, пульс-опросы, корреляции, сравнение потоков.","Управляем математическими курсами как исследователи, а не как администраторы.\nКаждое решение опирается на данные: метрики, пульс-опросы, корреляции, сравнение потоков."]},"0:1840:child:1":{"description":["Центр компетенций в области ИИ в нашем университете. Делаем курсы направления ИИ, проводим тематические мероприятия, готовим студентов и школьников к участию в соревнованиях, работаем с лабораториями и дипломными проектами, разрабатываем школьную партнерскую программу и внешнее обучение.","Центр компетенций в области ИИ в нашем университете.\nДелаем курсы направления ИИ, проводим тематические мероприятия, готовим студентов и школьников к участию в соревнованиях, работаем с лабораториями и дипломными проектами, разрабатываем школьную партнерскую программу и внешнее обучение."]},"0:2050:child:1":{"description":["Обеспечиваем полный цикл запуска образовательных программ — от проработки концепции и документации до завершения обучения студентами. Координируем процессы и участников, управляем пайплайном работ, сроками и выполнением задач.","Обеспечиваем полный цикл запуска образовательных программ — от проработки концепции и документации до завершения обучения студентами.\nКоординируем процессы и участников, управляем пайплайном работ, сроками и выполнением задач."]},"0:2050:child:3":{"description":["Редактируем курсы, лонгриды, презентации, статьи, хендбуки и другие форматы текстов. Следим за tone of voice университета и единообразием текстов. Исправляем ошибки, следим за оформлением материалов и проверяем их на юридические риски. Генерируем идеи и концепции для контентных проектов команд. Работаем с книгами издательства ЦУ.","Редактируем курсы, лонгриды, презентации, статьи, хендбуки и другие форматы текстов.\nСледим за tone of voice университета и единообразием текстов.\nИсправляем ошибки, следим за оформлением материалов и проверяем их на юридические риски.\nГенерируем идеи и концепции для контентных проектов команд.\nРаботаем с книгами издательства ЦУ."]},"0:2050:child:4":{"description":["Отвечаем за визуал и оформление учебных материалов. Превращаем авторский контент в понятные, структурированные и визуально привлекательные образовательные продукты.","Отвечаем за визуал и оформление учебных материалов.\nПревращаем авторский контент в понятные, структурированные и визуально привлекательные образовательные продукты."]},"0:2078":{"superpower":["Сочетание человечности, легкости во взаимодействии и профессиональной экспертизы. Открытость к диалогу, новым идеям и экспериментам, умение находить решения в нестандартных ситуациях. Знание рынка, понимание культурного контекста и способность объединять талантливых людей, чтобы вместе создавать новое.","Сочетание человечности, легкости во взаимодействии и профессиональной экспертизы.\nОткрытость к диалогу, новым идеям и экспериментам, умение находить решения в нестандартных ситуациях. Знание рынка, понимание культурного контекста и способность объединять талантливых людей, чтобы вместе создавать новое."]},"office-teachers":{"about":["Организуем учебный процесс и сопровождаем преподавателей и ассистентов на всех этапах работы в ЦУ. Сопровождаем и помогаем решать текущие вопросы. Проводим мероприятия для адаптации и вовлечения преподавателей и ассистентов. Развиваем сервисы поддержки и оценки качества преподавания.","Организуем учебный процесс и сопровождаем преподавателей и ассистентов на всех этапах работы в ЦУ.\nСопровождаем и помогаем решать текущие вопросы.\nПроводим мероприятия для адаптации и вовлечения преподавателей и ассистентов.\nРазвиваем сервисы поддержки и оценки качества преподавания."]},"office-students":{"about":["Сопровождаем студентов бакалавриата и магистратуры. Организуем учебный процесс и составляет расписание. Ведем документооборот и сопровождает сетевые программы. Готовим и выдаем дипломы.","Сопровождаем студентов бакалавриата и магистратуры.\nОрганизуем учебный процесс и составляет расписание.\nВедем документооборот и сопровождает сетевые программы.\nГотовим и выдаем дипломы."]}}
      for (const row of db.prepare('SELECT id, data_json, revision FROM teams').all()) {
        const current = JSON.parse(row.data_json)
        const visit = node => {
          for (const [key, [before, after]] of Object.entries(edits[node.id] ?? {})) {
            if (node[key] === before) node[key] = after
          }
          for (const child of node.children ?? []) visit(child)
        }
        visit(current)
        const serialized = JSON.stringify(current)
        if (serialized !== row.data_json) {
          db.prepare('UPDATE teams SET data_json = ?, revision = ?, updated_at = ? WHERE id = ?').run(serialized, row.revision + 1, seedDate, row.id)
          db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)').run(row.id, row.revision + 1, row.data_json, serialized, seedDate)
        }
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (7, ?)').run(seedDate)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function safeSecretEqual(candidate, expected) {
  const left = crypto.createHash('sha256').update(candidate).digest()
  const right = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(left, right)
}

function signSession(payload, secret) {
  const value = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const signature = crypto.createHmac('sha256', secret).update(value).digest('base64url')
  return `${value}.${signature}`
}

function readSession(value, secret) {
  if (!value) return undefined
  const [encoded, signature] = value.split('.')
  if (!encoded || !signature) return undefined
  const expected = crypto.createHmac('sha256', secret).update(encoded).digest()
  let actual
  try { actual = Buffer.from(signature, 'base64url') } catch { return undefined }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return undefined
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    return payload.expires > Date.now() ? payload : undefined
  } catch {
    return undefined
  }
}

export function createApp({
  dataDir = process.env.DATA_DIR ?? path.resolve('data'),
  password = process.env.APP_PASSWORD,
  sessionSecret = process.env.SESSION_SECRET,
  cookieSecure = process.env.COOKIE_SECURE === 'true',
  giftCodes = JSON.parse(process.env.GIFT_CODES || '{}'),
  staticDir,
  logger = false,
} = {}) {
  if (!password) throw new Error('APP_PASSWORD is required')
  if (!sessionSecret || Buffer.byteLength(sessionSecret) < 32) throw new Error('SESSION_SECRET must contain at least 32 bytes')
  const availableGifts = new Map()
  const usedCodes = new Set()
  // Keep the legacy string format working until the paired catalog is deployed.
  for (const [id, assignment] of Object.entries(giftCodes)) {
    const code = typeof assignment === 'string' ? assignment : assignment?.code
    const description = typeof assignment === 'string' ? gifts[id]?.description : assignment?.description
    if (!Object.hasOwn(gifts, id) || typeof code !== 'string' || !code.trim() || usedCodes.has(code) ||
        typeof description !== 'string' || !description.trim()) {
      throw new Error('Invalid gift assignment in GIFT_CODES')
    }
    usedCodes.add(code)
    availableGifts.set(id, { description, code })
  }
  const giftLabels = Object.fromEntries(Array.from(availableGifts.keys(), id => [id, gifts[id].label]))
  const sessionKey = crypto.createHmac('sha256', sessionSecret).update(password).digest()
  fs.mkdirSync(dataDir, { recursive: true })
  const db = new DatabaseSync(path.join(dataDir, 'teams.sqlite'))
  initializeDatabase(db)
  const app = Fastify({ logger, bodyLimit: 1024 * 1024, trustProxy: false })
  const loginAttempts = new Map()

  app.register(cookie)

  app.addHook('onRequest', async (request, reply) => {
    if (staticDir && request.url.split('?')[0].startsWith('/assets/ny2027/') && !sessionFor(request)) {
      return reply.code(401).send({ error: 'authentication_required' })
    }
  })

  function originAllowed(request, reply) {
    const origin = request.headers.origin
    if (!origin) {
      reply.code(403).send({ error: 'origin_required' })
      return false
    }
    try {
      if (new URL(origin).host !== request.headers.host) {
        reply.code(403).send({ error: 'origin_mismatch' })
        return false
      }
    } catch {
      reply.code(403).send({ error: 'origin_invalid' })
      return false
    }
    return true
  }

  function sessionFor(request) {
    return readSession(request.cookies?.[SESSION_COOKIE], sessionKey)
  }

  async function requireSession(request, reply) {
    if (!sessionFor(request)) return reply.code(401).send({ error: 'authentication_required' })
  }

  async function requireMutation(request, reply) {
    if (!originAllowed(request, reply)) return
    const session = sessionFor(request)
    if (!session) return reply.code(401).send({ error: 'authentication_required' })
    if (!request.headers['x-csrf-token'] || request.headers['x-csrf-token'] !== session.csrf) {
      return reply.code(403).send({ error: 'csrf_validation_failed' })
    }
  }

  app.get('/api/health', async () => ({ ok: true }))

  function issueSession(reply) {
    const csrf = crypto.randomBytes(32).toString('base64url')
    const expires = Date.now() + SESSION_TTL_SECONDS * 1000
    reply.setCookie(SESSION_COOKIE, signSession({ csrf, expires }, sessionKey), {
      httpOnly: true,
      secure: cookieSecure,
      sameSite: 'strict',
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    })
    reply.header('Cache-Control', 'no-store')
    return { authenticated: true, csrfToken: csrf, giftLabels }
  }

  app.get('/api/session', async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const session = sessionFor(request)
    if (session) return { authenticated: true, csrfToken: session.csrf, giftLabels }
    return { authenticated: false }
  })

  app.post('/api/session', async (request, reply) => {
    if (!originAllowed(request, reply)) return
    const now = Date.now()
    const ip = request.ip
    const current = loginAttempts.get(ip) ?? { count: 0, startedAt: now }
    if (now - current.startedAt > LOGIN_WINDOW_MS) {
      current.count = 0
      current.startedAt = now
    }
    if (current.count >= MAX_LOGIN_ATTEMPTS) return reply.code(429).send({ error: 'too_many_attempts' })
    const parsed = loginSchema.safeParse(request.body)
    if (!parsed.success || !safeSecretEqual(parsed.data.password, password)) {
      current.count += 1
      loginAttempts.set(ip, current)
      return reply.code(401).send({ error: 'invalid_password' })
    }
    loginAttempts.delete(ip)
    return issueSession(reply)
  })

  app.delete('/api/session', { preHandler: requireMutation }, async (_request, reply) => {
    reply.clearCookie(SESSION_COOKIE, { path: '/', secure: cookieSecure, sameSite: 'strict', httpOnly: true })
    return { authenticated: false }
  })

  app.get('/api/gifts/:id', { preHandler: requireSession }, async (request, reply) => {
    reply.header('Cache-Control', 'no-store')
    const gift = availableGifts.get(request.params.id)
    if (!gift) return reply.code(404).send({ error: 'gift_not_found' })
    return gift
  })

  app.get('/api/teams', { preHandler: requireSession }, async () => {
    const rows = db.prepare('SELECT id, name, revision FROM teams ORDER BY name COLLATE NOCASE, id').all()
    return { teams: rows.filter(row => activeTeamIds.has(row.id)) }
  })

  app.get('/api/teams/:id', { preHandler: requireSession }, async (request, reply) => {
    if (!activeTeamIds.has(request.params.id)) return reply.code(404).send({ error: 'team_not_found' })
    const row = db.prepare('SELECT data_json, revision, updated_at FROM teams WHERE id = ?').get(request.params.id)
    if (!row) return reply.code(404).send({ error: 'team_not_found' })
    return { team: JSON.parse(row.data_json), revision: row.revision, updatedAt: row.updated_at }
  })

  app.patch('/api/teams/:id', { preHandler: requireMutation }, async (request, reply) => {
    if (!activeTeamIds.has(request.params.id)) return reply.code(404).send({ error: 'team_not_found' })
    const parsed = teamPatchSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: 'validation_failed', issues: parsed.error.issues })
    const { revision, team } = parsed.data
    if (team.id !== request.params.id) return reply.code(400).send({ error: 'team_id_mismatch' })
    const serialized = JSON.stringify(team)
    const updatedAt = new Date().toISOString()
    db.exec('BEGIN IMMEDIATE')
    try {
      const current = db.prepare('SELECT data_json, revision FROM teams WHERE id = ?').get(request.params.id)
      if (!current) {
        db.exec('ROLLBACK')
        return reply.code(404).send({ error: 'team_not_found' })
      }
      if (current.revision !== revision) {
        db.exec('ROLLBACK')
        return reply.code(409).send({ error: 'revision_conflict', currentRevision: current.revision })
      }
      const nextRevision = current.revision + 1
      db.prepare('UPDATE teams SET name = ?, data_json = ?, revision = ?, updated_at = ? WHERE id = ?')
        .run(team.name, serialized, nextRevision, updatedAt, team.id)
      db.prepare('INSERT INTO team_history (team_id, revision, old_json, new_json, changed_at) VALUES (?, ?, ?, ?, ?)')
        .run(team.id, nextRevision, current.data_json, serialized, updatedAt)
      db.prepare('DELETE FROM team_history WHERE id IN (SELECT id FROM team_history WHERE team_id = ? ORDER BY revision DESC LIMIT -1 OFFSET 100)')
        .run(team.id)
      db.exec('COMMIT')
      return { team, revision: nextRevision, updatedAt }
    } catch (error) {
      try { db.exec('ROLLBACK') } catch {}
      throw error
    }
  })

  if (staticDir) {
    app.register(fastifyStatic, { root: staticDir, prefix: '/', cacheControl: false })
    app.addHook('onSend', async (request, reply, payload) => {
      const pathname = request.url.split('?')[0]
      if (pathname.startsWith('/assets/ny2027/')) reply.header('Cache-Control', 'private, no-cache')
      else if (/^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.[^/]+$/.test(pathname) && reply.statusCode === 200) reply.header('Cache-Control', 'public, max-age=31536000, immutable')
      else if (!pathname.startsWith('/api/')) reply.header('Cache-Control', 'no-cache')
      return payload
    })
    app.setNotFoundHandler((request, reply) => {
      if (request.method === 'GET' && !request.url.startsWith('/api/') && !request.url.startsWith('/assets/')) return reply.sendFile('index.html')
      return reply.code(404).send({ error: 'not_found' })
    })
  }

  app.addHook('onClose', async () => db.close())
  return app
}
