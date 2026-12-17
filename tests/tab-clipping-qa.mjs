// Slow the test clock only. The application's spring constants remain unchanged.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:5173'
const out = process.env.QA_OUTPUT ?? 'audit/tabs-slow-fixed'
const seed = JSON.parse(await readFile(new URL('../server/seed/teams.json', import.meta.url), 'utf8'))[1]
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const results = { rate: 0.15, directions: [] }
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const page = await context.newPage()
  await context.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/session'
    ? { authenticated: true, giftLabels: {}, csrfToken: 'slow-tabs-test' } : { team: { ...seed, user: '@audit' }, revision: 1 } }))
  await page.goto(base)
  await page.getByLabel('Код доступа').fill('0000')
  await page.locator('[data-phase=entered]').waitFor()
  await page.locator('[data-team-id="0:1650"]').press('Enter')
  await page.locator('.td-tabs').waitFor()
  await page.waitForTimeout(600)
  await page.evaluate(() => {
    const now = performance.now.bind(performance), origin = now(), raf = requestAnimationFrame.bind(window)
    Object.defineProperty(performance, 'now', { value: () => origin + (now() - origin) * 0.15 })
    window.requestAnimationFrame = callback => raf(timestamp => callback(origin + (timestamp - origin) * 0.15))
    window.qaSharedIndicator = document.querySelector('.td-tab-indicator')
  })
  const cdp = await context.newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.15 })
  const tabs = page.locator('.td-tabs')
  for (const target of [1, 0]) {
    const box = await page.getByRole('tab').nth(target).boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(500)
    await page.mouse.up()
    const frames = []
    for (let i = 0; i < 10; i++) {
      const geometry = await tabs.evaluate(el => {
        const r = el.getBoundingClientRect(), indicator = el.querySelector('.td-tab-indicator'), q = indicator.getBoundingClientRect()
        const style = getComputedStyle(indicator)
        return { x: q.x - r.x, y: q.y - r.y, width: q.width, height: q.height, color: style.backgroundColor, radius: style.borderRadius, sameNode: indicator === window.qaSharedIndicator, directChild: indicator.parentElement === el, buttons: [...el.querySelectorAll('.td-tab')].map(button => ({ transform: getComputedStyle(button).transform, overflow: getComputedStyle(button).overflow, z: getComputedStyle(button).zIndex })) }
      })
      const png = await tabs.screenshot({ path: `${out}/${target === 1 ? 'right' : 'left'}-${i}.png` })
      const pixels = await page.evaluate(async ({ data, geometry: g }) => {
        const image = new Image(); image.src = 'data:image/png;base64,' + data; await image.decode()
        const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height
        const ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0)
        let red = 0, total = 0
        // Scan below the text, inside the rounded corners. Bounding boxes alone miss occlusion.
        const y = Math.min(canvas.height - 1, Math.floor(g.y + g.height - 5))
        for (let x = Math.max(0, Math.ceil(g.x + 18)); x < Math.min(canvas.width, g.x + g.width - 18); x += 2) {
          const pixel = ctx.getImageData(x, y, 1, 1).data
          if (pixel[0] > 170 && pixel[1] < 85 && pixel[2] < 110) red++
          total++
        }
        return { red, total, ratio: red / total }
      }, { data: png.toString('base64'), geometry })
      frames.push({ ...geometry, pixels })
      assert.ok(geometry.sameNode && geometry.directChild)
      assert.ok(geometry.buttons.every(button => button.transform === 'none'))
      assert.equal(geometry.color, 'rgb(242, 54, 79)')
      assert.equal(geometry.height, 38)
      assert.equal(geometry.radius, '8px')
      assert.ok(pixels.ratio > 0.95, `indicator was painted over: ${pixels.ratio}`)
      await page.waitForTimeout(85)
    }
    results.directions.push({ target, frames })
    await page.waitForTimeout(2500)
  }
  await page.getByRole('tab').nth(1).click()
  await page.waitForTimeout(220)
  const before = await tabs.evaluate(el => el.querySelector('.td-tab-indicator').getBoundingClientRect().x)
  await page.getByRole('tab').nth(0).click()
  const after = await tabs.evaluate(el => el.querySelector('.td-tab-indicator').getBoundingClientRect().x)
  assert.ok(Math.abs(after - before) < 30, 'reversal must continue from its current position')
  await page.mouse.move(10, 900)
  await page.waitForTimeout(180)
  await tabs.screenshot({ path: `${out}/rapid-reverse.png` })
  results.reversal = { before, after }
} finally {
  await browser.close()
  await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
}
console.log('Slow tabs: both directions remain whole; rapid reversal continues without a reset')
