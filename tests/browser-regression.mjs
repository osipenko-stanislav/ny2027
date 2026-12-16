import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
if (!process.env.APP_PASSWORD) throw new Error('Set APP_PASSWORD or run node --env-file=.env')
const pw = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:4287'
const out = process.env.QA_OUTPUT ?? 'audit/regression'
await mkdir(out, { recursive: true })
const results = []
for (const engine of ['chromium', 'firefox', 'webkit']) {
  let browser
  try {
    browser = await pw[engine].launch(engine === 'chromium' ? { channel: 'chrome' } : {})
    for (const dpr of [1, 2]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dpr, hasTouch: dpr === 2, reducedMotion: dpr === 2 ? 'reduce' : 'no-preference' })
      page.setDefaultTimeout(5000)
      await page.goto(base)
      await page.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
      const scene = page.locator('.scene')
      await scene.waitFor()
      const targets = page.locator('[data-team-id]')
      const ids = await targets.evaluateAll(nodes => nodes.map(node => node.dataset.teamId))
      assert.ok(ids.length > 0)
      const before = await scene.evaluate(e => e.style.transform)
      await targets.first().press('Enter')
      const panel = page.getByRole('dialog')
      await page.getByRole('button', { name: 'Редактировать' }).waitFor()
      for (const width of [320, 375, 390, 768, 1024, 1440, 1920, 2560]) {
        await page.setViewportSize({ width, height: width < 768 ? 844 : 900 })
        const geometry = await panel.evaluate(e => {
          const scroll = e.querySelector('.td-scroll-area')
          return [e.offsetWidth, innerWidth, devicePixelRatio, scroll.scrollWidth - scroll.clientWidth]
        })
        assert.deepEqual(geometry, [width <= 600 ? width : 600, width, dpr, 0])
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByRole('button', { name: 'Редактировать' }).click()
      const account = page.getByRole('textbox', { name: 'Аккаунт', exact: true }).first()
      await account.fill('@qa.name')
      const footer = page.locator('.td-edit-footer')
      const y = (await footer.boundingBox()).y
      await page.locator('.td-scroll-area').evaluate(e => { e.scrollTop = e.scrollHeight })
      assert.equal((await footer.boundingBox()).y, y)
      await page.getByRole('button', { name: 'Отмена', exact: true }).click()
      await page.getByRole('alertdialog').waitFor()
      await page.screenshot({ path: `${out}/${engine}-dpr${dpr}-draft.png` })
      const focus = await page.evaluate(() => !!document.activeElement?.closest('[role=alertdialog]'))
      await page.keyboard.press('Shift+Tab')
      const trapped = await page.evaluate(() => !!document.activeElement?.closest('[role=alertdialog]'))
      await page.keyboard.press('Escape')
      const restored = await page.evaluate(() => document.activeElement?.textContent === 'Отмена')
      assert.equal(await account.inputValue(), '@qa.name')
      if (focus) { assert.ok(trapped); assert.ok(restored) }
      results.push({ engine, dpr, ids: ids.length, widths: 8, footer: true, discardFocus: focus, cameraBefore: before })
      await page.close()
    }
  } catch (error) {
    results.push({ engine, error: String(error) })
  } finally { await browser?.close() }
}
console.log(JSON.stringify(results, null, 2))
await writeFile(`${out}/browser.json`, JSON.stringify(results, null, 2))
if (results.some(row => row.error || !row.discardFocus)) process.exitCode = 1
