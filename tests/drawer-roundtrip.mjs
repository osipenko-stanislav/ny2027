import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
if (!process.env.APP_PASSWORD) throw new Error('Set APP_PASSWORD or run node --env-file=.env')
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:4287'
const out = process.env.QA_OUTPUT ?? 'audit/regression/pass2'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  async function open() {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 })
    await context.tracing.start({ screenshots: true, snapshots: true })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    await page.goto(base)
    await page.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
    await page.locator('[data-team-id]').first().press('Enter')
    await page.getByRole('button', { name: 'Редактировать', exact: true }).click()
    return { page, context }
  }
  const a = await open()
  const b = await open()
  try {
    const fill = (page, name, value, index = 0) => page.getByRole('textbox', { name, exact: true }).nth(index).fill(value)
    const button = (page, name) => page.getByRole('button', { name, exact: true })
    const root = {
      'Имя руководителя': 'QA Test', 'Роль': 'QA Role', 'Аккаунт': '@qa.name',
      'Чем занимается команда': 'QA About', 'С чем можно обращаться': 'QA Requests',
      'Суперсила': 'QA Power', 'Пространство команды': 'https://example.com/qa',
      'Контакты для связи': 'QA Contacts',
    }
    for (const [name, value] of Object.entries(root)) await fill(a.page, name, value)
    await button(a.page, 'Добавить команду').click()
    await button(a.page, 'Добавить подкоманду').click()
    for (let i = 0; i < 2; i++) {
      await fill(a.page, 'Название команды', 'QA Node ' + i, i)
      await fill(a.page, 'Описание', 'QA Description ' + i, i)
      await fill(a.page, 'Имя руководителя', 'QA Lead ' + i, i + 1)
      await fill(a.page, 'Роль', 'QA Role ' + i, i + 1)
      await fill(a.page, 'Аккаунт', '@qa.node' + i, i + 1)
    }
    await button(a.page, 'Добавить достижение').click()
    await fill(a.page, 'Заголовок итога', 'QA Goal')
    await fill(a.page, 'Описание итога', 'QA Goal Copy')
    const api = '**/api/teams/*'
    const abortPatch = route => route.request().method() === 'PATCH' ? route.abort() : route.continue()
    await a.page.route(api, abortPatch)
    await button(a.page, 'Сохранить изменения').click()
    await a.page.getByText('Не удалось сохранить изменения. Черновик остался открыт.').waitFor()
    assert.equal(await a.page.getByRole('textbox', { name: 'Заголовок итога', exact: true }).inputValue(), 'QA Goal')
    await a.page.unroute(api, abortPatch)
    async function save(page, expected) {
      const pending = page.waitForResponse(r => r.request().method() === 'PATCH')
      await button(page, 'Сохранить изменения').click()
      const response = await pending
      assert.equal(response.status(), expected)
      return response.json()
    }
    const saved = await save(a.page, 200)
    assert.equal(saved.team.user, '@qa.name')
    assert.equal(saved.team.children[0].children[0].user, '@qa.node1')
    assert.equal(saved.team.achievements[0].description, 'QA Goal Copy')
    await fill(b.page, 'Аккаунт', '@other.qa')
    await save(b.page, 409)
    await b.page.getByText(/Команду изменили в другой сессии/).waitFor()
    assert.equal(await b.page.getByRole('textbox', { name: 'Аккаунт', exact: true }).first().inputValue(), '@other.qa')
    await a.page.reload()
    await a.page.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
    await a.page.locator('[data-team-id]').first().press('Enter')
    await a.page.getByText('@qa.name', { exact: true }).waitFor()
    await button(a.page, 'Редактировать').click()
    await button(a.page, 'Удалить: QA Node 1').click()
    await button(a.page, 'Удалить: QA Node 0').click()
    await button(a.page, 'Удалить достижение 1').click()
    const removed = await save(a.page, 200)
    assert.deepEqual(removed.team.children, [])
    assert.deepEqual(removed.team.achievements, [])
    await writeFile(out + '/roundtrip.json', JSON.stringify({ networkRetry: 200, conflict: 409, reloadedUser: '@qa.name', populatedFields: Object.keys(root), deleted: ['level 3', 'level 2', 'achievement'] }, null, 2))
  } finally {
    await a.context.tracing.stop({ path: out + '/edit-retry.zip' })
    await b.context.tracing.stop({ path: out + '/conflict.zip' })
  }
} finally { await browser.close() }
