// UI-only fixtures: inspect first-open/reopen frames and preserve later tab transitions.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
const pw = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:5173'
const out = process.env.QA_OUTPUT ?? 'audit/drawer-opening'
const seeds = JSON.parse(await readFile(new URL('../server/seed/teams.json', import.meta.url), 'utf8'))
await mkdir(out, { recursive: true })
const results = []
for (const engine of ['chromium', 'webkit']) {
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {})
  try {
    for (const reduce of [false, true]) {
      const context = await browser.newContext({ viewport: engine === 'webkit' ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, hasTouch: engine === 'webkit', isMobile: engine === 'webkit', reducedMotion: reduce ? 'reduce' : 'no-preference' })
      try {
        let responseDelay = 0
        await context.route('**/api/**', async route => {
          if (new URL(route.request().url()).pathname === '/api/session') return route.fulfill({ json: { authenticated: true, giftLabels: {}, csrfToken: 'opening-test' } })
          await new Promise(resolve => setTimeout(resolve, responseDelay))
          return route.fulfill({ json: { team: { ...seeds[1], user: '@audit' }, revision: 1 } })
        })
        const page = await context.newPage()
        await page.goto(base)
        await page.getByLabel('Код доступа').fill('0000')
        await page.locator('[data-phase=entered]').waitFor()
        await page.locator('.scene').waitFor()
        for (const delay of [0, 180, 600]) {
          responseDelay = delay
          await page.evaluate(() => {
            window.qaOpeningFrames = []
            window.qaSampling = true
            const sample = () => {
              const panel = document.querySelector('.td-panel')
              const tabs = document.querySelector('.td-tabs')
              const indicator = tabs?.querySelector('.td-tab-indicator')
              const badge = document.querySelector('.td-account-badge')
              if (panel && tabs && indicator && badge) {
                const content = tabs.nextElementSibling
                const indicatorRect = indicator.getBoundingClientRect()
                const tabRect = tabs.querySelector('.td-tab.is-active').getBoundingClientRect()
                const appearance = element => ({ opacity: Number(getComputedStyle(element).opacity), transform: getComputedStyle(element).transform, filter: getComputedStyle(element).filter })
                window.qaOpeningFrames.push({ content: appearance(content), badge: appearance(badge), text: appearance(badge.firstElementChild), indicator: appearance(indicator), dx: indicatorRect.x - tabRect.x, dw: indicatorRect.width - tabRect.width })
              }
              if (window.qaSampling) requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
          })
          await page.locator('[data-team-id="0:1650"]').press('Enter')
          await page.locator('.td-account-badge').waitFor()
          await page.waitForTimeout(500)
          const frames = await page.evaluate(() => { window.qaSampling = false; return window.qaOpeningFrames })
          await writeFile(`${out}/${engine}-${reduce}-${delay}.json`, JSON.stringify(frames, null, 2))
          assert.ok(frames.length > 2)
          for (const frame of frames) {
            for (const element of [frame.content, frame.badge, frame.text, frame.indicator]) {
              assert.equal(element.opacity, 1, 'opening must not fade the badge or tab background')
              assert.ok(element.transform === 'none' || element.transform === 'matrix(1, 0, 0, 1, 0, 0)', JSON.stringify({ engine, reduce, delay, element, frame }))
              assert.ok(element.filter === 'none' || element.filter === 'blur(0px)')
            }
            assert.ok(Math.abs(frame.dx) < 1 && Math.abs(frame.dw) < 1, 'tab indicator must start on its final tab')
          }
          const switching = await page.evaluate(() => {
            document.querySelectorAll('.td-tab')[1].click()
            const content = document.querySelector('.td-tabs').nextElementSibling
            return new Promise(resolve => requestAnimationFrame(() => resolve({ animations: content.getAnimations().length, opacity: Number(getComputedStyle(content).opacity) })))
          })
          assert.ok(switching.animations > 0 && switching.opacity < 1, 'user tab switching must still animate')
          await page.waitForTimeout(400)
          await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
          await page.getByRole('dialog').waitFor({ state: 'detached' })
          results.push({ engine, reduce, delay, samples: frames.length, switching })
        }
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
console.log(`Drawer opening: ${results.length} browser/motion/loading combinations passed`)
