// Read-only UI/API verification against the local persistent database.
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { createApp } from '../server/app.mjs'
import { readTeamImport } from '../server/import-teams.mjs'
import { nonBreakingText } from '../shared/typography.mjs'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const out = process.env.QA_OUTPUT ?? 'audit/team-content-import'
await mkdir(out, { recursive: true })
const password = String(crypto.randomInt(1000, 10000))
const app = createApp({ dataDir: process.env.QA_DATA_DIR ?? 'data', password, sessionSecret: crypto.randomBytes(32).toString('hex'), staticDir: path.resolve('dist') })
const expected = readTeamImport(process.env.QA_IMPORT_FILE ?? 'server/seed/teams.json').teams
const results = { apiTeams: 0, views: [] }
let browser
try {
  const base = await app.listen({ host: '127.0.0.1', port: 0 })
  const origin = { origin: base }
  const login = await fetch(base + '/api/session', { method: 'POST', headers: { ...origin, 'content-type': 'application/json' }, body: JSON.stringify({ password }) })
  assert.equal(login.status, 200)
  const cookie = login.headers.get('set-cookie').split(';')[0]
  for (const team of expected) {
    const response = await fetch(base + '/api/teams/' + encodeURIComponent(team.id), { headers: { cookie } })
    assert.equal(response.status, 200)
    const record = await response.json()
    assert.deepEqual(record.team, team)
    results.apiTeams++
  }
  browser = await chromium.launch({ channel: 'chrome' })
  for (const mobile of [false, true]) {
    const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: 2 })
    try {
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', error => errors.push(String(error)))
      await page.goto(base)
      await page.getByLabel('Код доступа').fill(password)
      await page.locator('[data-phase=entered]').waitFor()
      for (const id of ['0:1563', 'office-students', 'office-teachers', 'it-platform', '0:1822', '0:2050']) {
        const team = expected.find(team => team.id === id)
        await page.locator(`[data-team-id="${id}"]`).press('Enter')
        await page.getByRole('button', { name: 'Редактировать', exact: true }).waitFor()
        await page.waitForTimeout(500)
        assert.equal(await page.locator('#team-drawer-team-name').textContent(), nonBreakingText(team.name))
        if (team.about) await page.locator('.td-about-text p').filter({ hasText: team.about.split('\n')[0] }).first().waitFor()
        if (team.user) await page.getByText(team.user, { exact: true }).first().waitFor()
        const nestedNames = await page.locator('.td-subteams-view h3').allTextContents()
        for (const child of team.children) assert.ok(nestedNames.includes(nonBreakingText(child.name)))
        const overflow = await page.locator('.td-scroll-area').evaluate(el => el.scrollWidth - el.clientWidth)
        assert.ok(overflow <= 1, `horizontal overflow for ${id}: ${overflow}`)
        await page.screenshot({ path: `${out}/${id.replace(':', '-')}-${mobile ? 'mobile' : 'desktop'}-about.png` })
        await page.getByRole('tab').filter({ hasText: 'Итоги года' }).click()
        await page.waitForTimeout(250)
        assert.deepEqual(await page.locator('.td-achievement-view h2').allTextContents(), team.achievements.map(item => nonBreakingText(item.title)))
        await page.screenshot({ path: `${out}/${id.replace(':', '-')}-${mobile ? 'mobile' : 'desktop'}-goals.png` })
        results.views.push({ id, mobile, children: nestedNames.length, achievements: team.achievements.length, overflow })
        await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
        await page.getByRole('dialog').waitFor({ state: 'detached' })
      }
      assert.deepEqual(errors, [])
    } finally { await context.close() }
  }
} finally {
  await browser?.close()
  await app.close()
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
}
console.log(`Team content: ${results.apiTeams} API records match; ${results.views.length} desktop/mobile drawer checks passed`)
