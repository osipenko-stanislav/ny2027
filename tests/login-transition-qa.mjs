import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createApp } from '../server/app.mjs'

const { webkit, devices } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const dataDir = mkdtempSync(path.join(tmpdir(), 'ny-login-'))
const app = createApp({ dataDir, password: '1234', sessionSecret: 't'.repeat(32), staticDir: path.resolve('dist'), giftCodes: {} })
let browser
try {
  const base = await app.listen({ host: '127.0.0.1', port: 0 })
  browser = await webkit.launch()
  const page = await browser.newPage(devices['iPhone 12'])
  page.setDefaultTimeout(10000)
  const entered = page.locator('[data-phase=entered]')
  const code = page.locator('#login-code')
  let release
  const delayed = new Promise(resolve => { release = resolve })
  await page.route('**/0-1656.svg', async route => {
    await delayed
    await route.continue()
  }, { times: 1 })
  await page.goto(base)
  await code.fill('1234')
  await entered.waitFor({ timeout: 18000 })
  await page.evaluate(() => {
    window.returnedToLogin = false
    new MutationObserver(() => {
      if (document.querySelector('.login-screen')) window.returnedToLogin = true
    }).observe(document.body, { childList: true, subtree: true })
  })
  release()
  await page.locator('[data-object="0:1656"] img').evaluate(image => image.decode())
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.equal(await page.evaluate(() => window.returnedToLogin), false)
  await page.reload()
  await code.waitFor()
  assert.equal((await (await page.request.get(base + '/api/session')).json()).authenticated, true)
  await page.context().clearCookies()
  await page.reload()
  await code.waitFor()
  assert.equal((await page.request.get(base + '/assets/ny2027/manifest.json')).status(), 401)
  console.log('Late title, explicit code entry on reload and anonymous reload passed')
} finally {
  await browser?.close()
  await app.close()
  rmSync(dataDir, { recursive: true, force: true })
}
