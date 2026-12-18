import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { createApp } from '../server/app.mjs'
import { isInfoOnlyTeam } from '../shared/team-map.mjs'
import { nonBreakingText } from '../shared/typography.mjs'

const dataDir = mkdtempSync(path.join(tmpdir(), 'ny-map-check-'))
const teams = JSON.parse(readFileSync('server/seed/teams.json', 'utf8'))
const gifts = JSON.parse(readFileSync('server/seed/gifts.json', 'utf8'))
const giftCodes = Object.fromEntries(Object.keys(gifts).map((id, i) => [id, 'QA-GIFT-' + i]))
const app = createApp({ dataDir, password: '1234', sessionSecret: 'q'.repeat(32), staticDir: path.resolve('dist'), giftCodes })
let browser
try {
  const base = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(9000)
  await page.addInitScript(() => {
    // Keep synthetic codes out of the system clipboard.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text } } })
  })
  await page.goto(base)
  await page.locator('#login-code').fill('1234')
  await page.locator('[data-phase=entered]').waitFor()
  assert.equal(await page.locator('[data-envelope]').count(), 42)
  assert.equal(await page.locator('[data-team-id]').count(), 42)
  for (const code of ['E01', 'E02', 'E03']) {
    const top = page.locator(`[data-envelope="${code}"]`)
    const id = await top.getAttribute('data-team-id')
    assert.ok(isInfoOnlyTeam(id))
    await top.dispatchEvent('click')
    await page.getByRole('tab', { name: 'Обо мне' }).waitFor()
    const profile = teams.find(t => t.id === id)
    assert.deepEqual(await page.locator('.td-ticket-title > *').allTextContents(), [
      nonBreakingText(profile.leaderName), nonBreakingText(profile.role),
    ])
    assert.equal(await page.locator('.td-about-lead').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('.td-panel').waitFor({ state: 'detached' })
  }
  const checkWidth = async (selector, id) => {
    const overflow = await page.locator(selector).evaluate(el => el.scrollWidth - el.clientWidth)
    assert.ok(overflow <= 1, id + ' overflow ' + overflow)
  }
  const close = async selector => {
    await page.keyboard.press('Escape')
    await page.locator(selector).waitFor({ state: 'detached' })
  }
  for (const [id, code] of Object.entries(giftCodes)) {
    await page.locator(`[data-object="${id}"][data-gift-id][role=button]`).press('Enter')
    const gift = page.locator('.gift-dialog')
    await gift.locator('.gift-copy').waitFor()
    assert.equal(await gift.locator('.gift-code strong').textContent(), code)
    await checkWidth('.gift-dialog', id)
    await gift.locator('.gift-copy').tap()
    await gift.locator('.gift-copy-status').waitFor()
    assert.equal(await page.evaluate(() => window.copied), code)
    await close('.gift-dialog')
  }
  await page.locator('.gift-progress-pill').tap()
  await page.locator('.found-gifts-list').waitFor()
  assert.equal(await page.locator('.found-gift-item').count(), Object.keys(giftCodes).length)
  await checkWidth('.found-gifts-list', 'gifts')
  await close('.found-gifts-panel')
  console.log('PASS gift codes, copy and collection:', Object.keys(giftCodes).length)

  for (const team of teams) {
    await page.locator(`[data-team-id="${team.id}"]`).press('Enter')
    const title = page.locator('#team-drawer-team-name')
    await title.waitFor()
    assert.equal(await title.textContent(), nonBreakingText(isInfoOnlyTeam(team.id) ? team.leaderName : team.name))
    await checkWidth('.td-scroll-area', team.id)
    if (await page.getByRole('tab').count()) {
      await page.getByRole('tab').nth(1).tap()
      await checkWidth('.td-scroll-area', team.id)
    }
    await close('.td-panel')
  }
  assert.deepEqual(errors, [])
  console.log('PASS team cards:', teams.length)
} finally {
  await browser?.close()
  await app.close()
  rmSync(dataDir, { recursive: true, force: true })
}
