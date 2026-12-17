// Run against Vite with Playwright available via PLAYWRIGHT_MODULE or node resolution.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
const pw = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:5173'
const out = process.env.QA_OUTPUT ?? 'audit/tab-indicator'
const seeds = JSON.parse(await readFile(new URL('../server/seed/teams.json', import.meta.url), 'utf8'))
await mkdir(out, { recursive: true })
const results = []
for (const engine of ['chromium', 'webkit']) {
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {})
  try {
    for (const mobile of [false, true]) for (const reduce of [false, true]) {
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, hasTouch: mobile, isMobile: mobile, reducedMotion: reduce ? 'reduce' : 'no-preference' })
      try {
        await context.route('**/api/**', route => route.fulfill({ json: new URL(route.request().url()).pathname === '/api/session'
          ? { authenticated: true, giftLabels: {}, csrfToken: 'tab-test' }
          : { team: { ...seeds[1], user: '@audit' }, revision: 1 } }))
        const page = await context.newPage()
        await page.goto(base)
        await page.getByLabel('Код доступа').fill('0000')
        await page.locator('[data-phase=entered]').waitFor()
        await page.locator('[data-team-id="0:1650"]').press('Enter')
        const tabs = page.getByRole('tab')
        await tabs.first().waitFor()
        await page.waitForTimeout(500)
        const active = page.locator('.td-tab.is-active')
        await page.locator('.td-tabs').evaluate(el => { window.qaSharedIndicator = el.querySelector('.td-tab-indicator') })
        const colors = () => active.evaluate(el => ({ background: getComputedStyle(el).backgroundColor, indicator: getComputedStyle(el.closest('.td-tabs').querySelector('.td-tab-indicator')).backgroundColor }))
        const fill = await page.locator('.td-tab-indicator').evaluate(el => getComputedStyle(el).backgroundColor)
        for (const index of [1, 0]) {
          if (mobile) await tabs.nth(index).tap()
          else await tabs.nth(index).click()
          await page.waitForTimeout(400)
          if (!mobile) await tabs.nth(index).hover()
          await page.waitForTimeout(150)
          const hover = await colors()
          assert.equal(hover.indicator, fill, 'hover must not recolor the shared indicator')
          assert.notEqual(hover.background, hover.indicator, 'active button must not duplicate the moving indicator fill')
          if (!mobile) {
            await page.mouse.down()
            await page.waitForTimeout(180)
            const press = await colors()
            assert.equal(press.indicator, fill, 'press must not recolor the shared indicator')
            assert.notEqual(press.background, press.indicator, 'pressed active button must keep its own surface dark')
            await page.mouse.up()
          }
        }
        await tabs.first().focus()
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('ArrowLeft')
        await page.keyboard.press('End')
        await page.waitForTimeout(500)
        assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true')
        assert.equal(await page.locator('.td-tab-indicator').count(), 1)
        const shared = await page.locator('.td-tabs').evaluate(el => {
          const indicator = el.querySelector('.td-tab-indicator')
          return { sameNode: indicator === window.qaSharedIndicator, directChild: indicator.parentElement === el, color: getComputedStyle(indicator).backgroundColor, accent: getComputedStyle(el).getPropertyValue('--accent').trim(), isolated: getComputedStyle(el).isolation, transforms: [...el.querySelectorAll('.td-tab')].map(button => getComputedStyle(button).transform) }
        })
        assert.ok(shared.sameNode && shared.directChild && shared.isolated === 'isolate')
        assert.ok(shared.transforms.every(transform => transform === 'none'))
        const geometry = await active.evaluate(el => {
          const a = el.getBoundingClientRect(), b = el.closest('.td-tabs').querySelector('.td-tab-indicator').getBoundingClientRect()
          return { dx: Math.abs(a.x - b.x), dy: Math.abs(a.y - b.y), dw: Math.abs(a.width - b.width) }
        })
        assert.ok(Object.values(geometry).every(value => value < 1), 'indicator must settle on the active tab')
        results.push({ engine, mobile, reduce, geometry, colors: await colors() })
        await page.locator('.td-tabs').screenshot({ path: `${out}/${engine}-${mobile}-${reduce}.png` })
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
console.log(`Tab indicator: ${results.length} browser/device/motion combinations passed`)
