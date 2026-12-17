// Production build with a disposable database, two real tabs and synthetic gift codes.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright'
import { createApp } from '../server/app.mjs'

const dataDir = mkdtempSync(path.join(tmpdir(), 'ny-stability-'))
const ids = ['0:1648', '0:2149']
const app = createApp({
  dataDir, password: '1234', sessionSecret: 'q'.repeat(32), staticDir: path.resolve('dist'),
  giftCodes: { [ids[0]]: 'QA-BALL', [ids[1]]: 'QA-GLASS' },
})
let browser
try {
  const base = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(15000)
  await page.addInitScript(ids => localStorage.setItem('ny2027-found-gifts', JSON.stringify(ids)), ids)
  await page.goto(base)
  await page.locator('#login-code').fill('1234')
  await page.locator('[data-phase=entered]').waitFor()

  const manifest = JSON.parse(readFileSync('dist/assets/ny2027/manifest.json', 'utf8'))
  const files = new Set(manifest.objects.map(o => o.asset?.file).filter(f => /\.(png|webp)$/i.test(f)))
  for (const file of files) {
    const response = await context.request.get(base + '/assets/ny2027/mobile/' + file)
    assert.equal(response.status(), 200, file)
    assert.match(response.headers()['content-type'], /^image\//, file)
  }
  assert.equal((await context.request.get(base + '/assets/ny2027/mobile/absent.png')).status(), 404)
  console.log('PASS mobile assets:', files.size)

  // Interrupt recentering with trackpad input.
  const wheel = deltaX => page.locator('.map-viewport').dispatchEvent('wheel', { deltaX, deltaMode: 0, cancelable: true })
  const transform = () => page.locator('.scene').evaluate(el => el.style.transform)
  const origin = await transform()
  await wheel(1600)
  await page.locator('.map-center').click()
  await page.waitForTimeout(100)
  await wheel(300)
  await page.waitForTimeout(100)
  const interrupted = await transform()
  assert.notEqual(interrupted, origin)
  await page.waitForTimeout(850)
  assert.equal(await transform(), interrupted)
  console.log('PASS interrupt recenter')

  // One gift stalls. The other is usable, and closing cancels the pending panel.
  let release
  const wait = new Promise(resolve => { release = resolve })
  await page.route('**/api/gifts/*1648', async route => {
    await wait
    await route.continue()
  }, { times: 1 })
  await page.locator('.gift-progress-pill').click()
  const panel = page.locator('.found-gifts-panel')
  await panel.getByText('QA-GLASS').waitFor()
  assert.equal(await panel.locator('.found-gift-item').count(), 1)
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  await page.locator('.map-help').click()
  release()
  await page.locator('.map-help-dialog').waitFor()
  assert.equal(await page.locator('dialog[open], [role=dialog]').count(), 1)
  await page.keyboard.press('Escape')
  await page.locator('.map-help-dialog').waitFor({ state: 'detached' })
  await page.locator('.gift-progress-pill').click()
  await panel.getByText('QA-BALL').waitFor()
  assert.equal(await panel.locator('.found-gift-item').count(), 2)
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'detached' })
  console.log('PASS slow gifts and exclusive overlays')

  const edit = page.getByRole('button', { name: 'Редактировать', exact: true })
  const leader = page.getByRole('textbox', { name: 'Имя руководителя', exact: true }).first()
  const save = page.getByRole('button', { name: 'Сохранить изменения', exact: true })
  const writes = []
  page.on('response', response => {
    if (response.request().method() === 'PATCH') writes.push(response.status())
  })
  await page.locator('[data-team-id="0:1650"]').press('Enter')
  await edit.click()
  await leader.fill('QA first tab')
  const other = await context.newPage()
  await other.goto(base)
  await other.locator('#login-code').fill('1234')
  await other.locator('.telegram-loader').waitFor()
  await other.close()
  await save.click()
  await edit.waitFor()
  assert.deepEqual(writes, [403, 200])
  await edit.click()
  assert.equal(await leader.inputValue(), 'QA first tab')
  console.log('PASS session rotation across tabs')

  await leader.fill('QA preserved draft')
  await context.clearCookies()
  await save.click()
  await page.locator('.session-renew #login-code').fill('1234')
  await page.locator('.session-renew').waitFor({ state: 'detached' })
  assert.equal(await leader.inputValue(), 'QA preserved draft')
  assert.deepEqual(writes, [403, 200, 401])
  await save.click()
  await edit.waitFor()
  assert.deepEqual(writes, [403, 200, 401, 200])
  assert.deepEqual(errors, [])
  console.log('PASS expired session, draft and explicit resave')
} finally {
  await browser?.close()
  await app.close()
  rmSync(dataDir, { recursive: true, force: true })
}
