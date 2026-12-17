// Run against Vite: QA_URL=http://127.0.0.1:5184 node tests/animation-regression.mjs
// API responses are isolated fixtures; no database or saved content is changed.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
const pw = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:5173'
const out = process.env.QA_OUTPUT ?? 'audit/animation-regression'
const seeds = JSON.parse(await readFile(new URL('../server/seed/teams.json', import.meta.url), 'utf8'))
await mkdir(out, { recursive: true })
const results = []
for (const engine of ['chromium', 'webkit']) {
  const browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {})
  try {
    for (const reduce of [false, true]) {
      const mobile = engine === 'webkit'
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, hasTouch: mobile, isMobile: mobile, reducedMotion: reduce ? 'reduce' : 'no-preference' })
      try {
        const page = await context.newPage()
        page.setDefaultTimeout(13000)
        const errors = []
        page.on('pageerror', error => errors.push(String(error)))
        await context.route('**/api/**', route => {
          const request = route.request(), url = new URL(request.url())
          if (url.pathname === '/api/session') return route.fulfill({ json: { authenticated: true, giftLabels: {}, csrfToken: 'animation-test' } })
          const id = decodeURIComponent(url.pathname.split('/').pop())
          const team = request.method() === 'PATCH' ? request.postDataJSON().team : { ...structuredClone(seeds.find(team => team.id === id)), user: '@audit', about: 'Motion regression content' }
          return route.fulfill({ json: { team, revision: 1 } })
        })
        await page.goto(base)
        await page.getByLabel('Код доступа').fill('0000')
        await page.locator('[data-phase=entered]').waitFor()
        await page.locator('.scene').waitFor()
        await page.locator('[data-team-id="0:1650"]').press('Enter')
        await page.getByRole('button', { name: 'Редактировать', exact: true }).waitFor()
        await page.waitForTimeout(500)
        const tabs = await page.evaluate(async () => {
          const nodes = [...document.querySelectorAll('.td-tab')]
          const content = document.querySelector('.td-tabs').nextElementSibling
          const frames = []
          for (let i = 0; i < 4; i++) {
            nodes[(i + 1) % 2].click()
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            frames.push({ sameNode: content === document.querySelector('.td-tabs').nextElementSibling, opacity: Number(getComputedStyle(content).opacity), transform: getComputedStyle(content).transform })
          }
          return frames
        })
        assert.ok(tabs.every(row => row.sameNode), 'tab surface must persist')
        assert.ok(tabs.slice(1).every((row, i) => row.opacity >= tabs[i].opacity - 0.02), 'quick tab changes must not restart at zero')
        if (reduce) assert.ok(tabs.every(row => row.transform === 'none' || row.transform === 'matrix(1, 0, 0, 1, 0, 0)'))
        const edit = () => page.getByRole('button', { name: 'Редактировать', exact: true }).click()
        const save = async () => {
          await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click()
          await page.getByRole('button', { name: 'Редактировать', exact: true }).waitFor()
        }
        await edit(); await save()
        const toast = page.locator('.save-toast')
        await page.waitForTimeout(350)
        await page.evaluate(() => { window.qaToast = document.querySelector('.save-toast') })
        await edit(); await save()
        const repeated = await toast.evaluate(el => ({ sameNode: el === window.qaToast, opacity: Number(getComputedStyle(el).opacity) }))
        assert.ok(repeated.sameNode && repeated.opacity > 0.95, 'repeated save must keep a visible toast')
        await edit()
        await page.waitForFunction(() => document.querySelector('.save-toast').dataset.phase === 'leaving')
        await save()
        const reversed = await toast.evaluate(el => ({ sameNode: el === window.qaToast, hidden: el.hidden, opacity: Number(getComputedStyle(el).opacity), phase: el.dataset.phase }))
        assert.ok(reversed.sameNode && !reversed.hidden && reversed.phase === 'visible' && reversed.opacity > 0, 'exit must reverse without resetting to zero')
        await page.waitForTimeout(350)
        if (reduce) assert.equal(await toast.evaluate(el => getComputedStyle(el).transform), 'none')
        await page.screenshot({ path: `${out}/${engine}-${reduce ? 'reduced' : 'normal'}.png` })
        await edit()
        await page.getByRole('textbox', { name: 'Аккаунт', exact: true }).first().fill('a'.repeat(65))
        await page.evaluate(() => {
          window.qaScrolls = []
          const original = Element.prototype.scrollIntoView
          Element.prototype.scrollIntoView = function (options) { window.qaScrolls.push(options); return original.call(this, options) }
        })
        await page.getByRole('button', { name: 'Сохранить изменения', exact: true }).click()
        await page.waitForFunction(() => window.qaScrolls.length > 0)
        const scrolls = await page.evaluate(() => window.qaScrolls)
        assert.ok(scrolls.some(options => options.behavior === (reduce ? 'auto' : 'smooth')))
        assert.equal(await page.locator('input[name="user"]').evaluate(el => el === document.activeElement), true)
        const controllers = await page.evaluate(async reduce => {
          const { createSpringMotion } = await import('/src/motion/spring.ts')
          const { createSparkle } = await import('/src/motion/sparkle.ts')
          const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
          const el = document.createElement('div'); document.body.append(el)
          const spring = createSpringMotion(el, 'rosette')
          spring.setHovered(true); await wait(70); spring.setVisible(false)
          const paused = el.style.transform; await wait(110); const stable = paused === el.style.transform
          spring.setVisible(true); await wait(70); const resumed = paused !== el.style.transform
          spring.dispose()
          const sparkle = createSparkle(el, { type: 'sparkle', origin: '50% 50%' })
          sparkle.setHovered(true); await wait(90)
          const previous = el.getAnimations()[0]
          const before = getComputedStyle(el).transform
          sparkle.setHovered(false); sparkle.setHovered(true)
          const after = getComputedStyle(el).transform
          const current = el.getAnimations()[0]
          sparkle.setVisible(false); await wait(40)
          const time = current?.currentTime; await wait(80)
          const stopped = time === current?.currentTime
          sparkle.setVisible(true); await wait(60)
          const continues = current?.currentTime > time
          sparkle.dispose(); el.remove()
          return { stable, resumed, continuity: before === after, replaced: previous !== current, stopped, continues, reduce }
        }, reduce)
        assert.ok(controllers.stable && controllers.continuity && controllers.stopped)
        if (!reduce) assert.ok(controllers.resumed && controllers.replaced && controllers.continues)
        assert.deepEqual(errors, [])
        results.push({ engine, reduce, tabs, repeated, reversed, scrolls, controllers })
        await page.goto(base + '/motion-playground')
        await page.getByLabel('Код доступа').fill('0000')
        await page.locator('[data-phase=entered]').waitFor()
        await page.locator('.motion-demo').first().waitFor()
        const profiles = await page.evaluate(async () => {
          const { motionForObject } = await import('/src/motion/presets.ts')
          const manifest = await (await fetch('/assets/ny2027/manifest.json')).json()
          return [...document.querySelectorAll('.motion-demo')].map(card => {
            const name = card.querySelector('h2').textContent
            const object = manifest.objects.find(object => object.name === name)
            const config = motionForObject(object)
            const origin = card.querySelector('.motion-demo-motion').style.transformOrigin
            return { name, actual: origin, expected: config.origin }
          })
        })
        assert.ok(profiles.length > 0 && profiles.every(profile => profile.actual === profile.expected), 'playground must use map origins')
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}
await writeFile(`${out}/results.json`, JSON.stringify(results, null, 2))
console.log(`Animation regression: ${results.length} browser/motion combinations passed`)
