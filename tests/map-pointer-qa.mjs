import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
if (!process.env.APP_PASSWORD) throw new Error('Set APP_PASSWORD or run node --env-file=.env')
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const url = process.env.QA_URL ?? 'http://127.0.0.1:4288'
const out = process.env.QA_OUTPUT ?? 'audit/regression/pass3'
await mkdir(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
const result = {}
try {
  for (const touch of [false, true]) {
    const context = await browser.newContext({ viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch, reducedMotion: 'no-preference' })
    await context.tracing.start({ screenshots: true, snapshots: true })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    const mode = touch ? 'tap' : 'click'
    const run = result[mode] = { opened: [], unreachable: [], failures: [] }
    try {
      await page.goto(url)
      await page.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
      const scene = page.locator('.scene')
      await scene.waitFor()
      await page.waitForFunction(() => Boolean(document.querySelector('.scene')?.style.transform))
      const targets = page.locator('[data-team-id]')
      const ids = await targets.evaluateAll(elements => elements.map(element => element.dataset.teamId))
      assert.equal(ids.length, 40)
      const cdp = await context.newCDPSession(page)
      await cdp.send('Performance.enable')
      async function snapshot() {
        await cdp.send('HeapProfiler.collectGarbage')
        const { metrics } = await cdp.send('Performance.getMetrics')
        return Object.fromEntries(metrics.filter(item => /Heap|Listeners|Layout|Recalc|Nodes|TaskDuration/.test(item.name)).map(item => [item.name, item.value]))
      }
      run.before = await snapshot()
      for (const [index, id] of ids.entries()) {
        const entry = targets.nth(index)
        const box = await entry.boundingBox()
        const viewport = page.viewportSize()
        await page.locator('.map-viewport').dispatchEvent('wheel', {
          deltaX: box.x + box.width / 2 - viewport.width / 2,
          deltaY: box.y + box.height / 2 - viewport.height / 2,
          cancelable: true,
        })
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const centered = await entry.evaluate(async el => {
          for (let i = 0; i < 18; i++) {
            const rect = el.getBoundingClientRect()
            if (rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight) return true
            await new Promise(requestAnimationFrame)
          }
          return false
        })
        if (!centered) { run.unreachable.push(id); continue }
        const point = await entry.evaluate(el => {
          const r = el.getBoundingClientRect()
          for (let y = Math.max(4, r.top + 5); y < Math.min(innerHeight - 4, r.bottom - 4); y += 3) {
            for (let x = Math.max(4, r.left + 5); x < Math.min(innerWidth - 4, r.right - 4); x += 3) {
              if (document.elementFromPoint(x, y)?.closest('[data-team-id]') === el) return { x, y }
            }
          }
        })
        if (!point) { run.unreachable.push(id); continue }
        try {
          const response = page.waitForResponse(r => decodeURIComponent(new URL(r.url()).pathname) === '/api/teams/' + id)
          await Promise.all([response, touch ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y)])
          assert.equal((await (await response).json()).team.id, id)
          await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
          await page.getByRole('dialog').waitFor({ state: 'detached' })
          run.opened.push(id)
        } catch (error) {
          run.failures.push({ id, message: String(error) })
          if (await page.getByRole('dialog').count()) {
            await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
            await page.getByRole('dialog').waitFor({ state: 'detached' })
          }
        }
      }
      await page.mouse.move(0, 0)
      await page.waitForTimeout(1200)
      run.after = await snapshot()
      run.activeAnimations = await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)
    } finally {
      await context.tracing.stop({ path: out + '/' + mode + '.zip' })
      await context.close()
      await writeFile(out + '/pointer.json', JSON.stringify(result, null, 2))
    }
  }
  assert.ok(Object.values(result).every(run => run.opened.length === 40))
} finally { await browser.close() }
