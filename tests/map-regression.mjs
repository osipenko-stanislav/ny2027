import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
if (!process.env.APP_PASSWORD) throw new Error('Set APP_PASSWORD or run node --env-file=.env')
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const base = process.env.QA_URL ?? 'http://127.0.0.1:4287'
const out = process.env.QA_OUTPUT ?? 'audit/regression/verified'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(5000)
  for (const url of ['/api/teams', '/assets/ny2027/manifest.json']) {
    assert.equal((await page.request.get(base + url)).status(), 401)
  }
  await page.goto(base)
  await page.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
  const scene = page.locator('.scene')
  await scene.waitFor()
  const sceneTransform = () => scene.evaluate(el => el.style.transform)
  const initial = await sceneTransform()
  await page.evaluate(() => {
    window.qaFrames = []
    window.qaLongTasks = []
    new PerformanceObserver(list => window.qaLongTasks.push(...list.getEntries().map(e => e.duration))).observe({ type: 'longtask' })
    const tick = time => {
      window.qaFrames.push(time)
      if (window.qaCollect) requestAnimationFrame(tick)
    }
    window.qaCollect = true
    requestAnimationFrame(tick)
  })
  await page.mouse.move(700, 450)
  await page.mouse.down()
  for (let i = 1; i <= 40; i++) {
    await page.mouse.move(700 + 8 * i, 450 + 3 * i)
    await page.evaluate(() => new Promise(requestAnimationFrame))
  }
  await page.mouse.up()
  const released = await sceneTransform()
  await page.waitForFunction(() => !document.querySelector('.map-viewport').dataset.moving)
  const settled = await sceneTransform()
  assert.notEqual(initial, released)
  assert.notEqual(released, settled)
  assert.equal(await page.getByRole('dialog').count(), 0)
  const metrics = await page.evaluate(() => {
    window.qaCollect = false
    const intervals = window.qaFrames.slice(1).map((t, i) => t - window.qaFrames[i])
    return { intervals, longTasks: window.qaLongTasks, usedJSHeapSize: performance.memory?.usedJSHeapSize }
  })
  await page.screenshot({ path: out + '/map-desktop.png' })
  const targets = page.locator('[data-team-id]')
  const ids = await targets.evaluateAll(nodes => nodes.map(node => node.dataset.teamId))
  for (const [index, id] of ids.entries()) {
    const response = page.waitForResponse(r => decodeURIComponent(new URL(r.url()).pathname) === '/api/teams/' + id)
    await targets.nth(index).press('Enter')
    const result = await response
    assert.equal(result.status(), 200)
    assert.equal((await result.json()).team.id, id)
    await page.getByRole('button', { name: 'Редактировать' }).waitFor()
    await page.getByRole('button', { name: 'Закрыть', exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    assert.equal(await sceneTransform(), settled)
  }
  await writeFile(out + '/map.json', JSON.stringify({ ids, metrics, initial, released, settled }, null, 2))
  console.log('Map drag, inertia, camera retention and team IDs:', ids.length)

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' })
  await phone.goto(base)
  await phone.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
  const phoneScene = phone.locator('.scene')
  await phoneScene.waitFor()
  const findPoint = () => phone.evaluate(() => {
    for (let y = 25; y < innerHeight - 25; y += 8) {
      for (let x = 25; x < innerWidth - 25; x += 8) {
        if (document.elementFromPoint(x, y)?.closest('[data-team-id]')) return { x, y }
      }
    }
  })
  let point = await findPoint()
  const viewport = phone.locator('.map-viewport')
  for (const key of ['ArrowRight','ArrowRight','ArrowDown','ArrowDown','ArrowLeft','ArrowLeft','ArrowUp','ArrowUp']) {
    if (point) break
    await viewport.press(key)
    await phone.evaluate(() => new Promise(requestAnimationFrame))
    point = await findPoint()
  }
  assert.ok(point, 'a team envelope is reachable by touch')
  await phone.touchscreen.tap(point.x, point.y)
  await phone.getByRole('button', { name: 'Закрыть', exact: true }).click()
  await phone.getByRole('dialog').waitFor({ state: 'detached' })
  const cdp = await phone.context().newCDPSession(phone)
  const beforeTouch = await phoneScene.evaluate(e => e.style.transform)
  const dx = point.x < 195 ? 100 : -100
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  for (let i = 1; i <= 8; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x + dx * i / 8, y: point.y }] })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await phone.waitForFunction(value => document.querySelector('.scene').style.transform !== value, beforeTouch)
  assert.equal(await phone.getByRole('dialog').count(), 0)
  const afterTouch = await phoneScene.evaluate(e => e.style.transform)
  assert.equal(await phone.locator('.map-viewport').getAttribute('data-moving'), null)
  await phone.setViewportSize({ width: 844, height: 390 })
  await phone.evaluate(() => new Promise(requestAnimationFrame))
  const coverage = await phoneScene.evaluate(e => {
    const rect = e.getBoundingClientRect()
    return rect.left <= 1 && rect.top <= 1 && rect.right >= innerWidth - 1 && rect.bottom >= innerHeight - 1
  })
  assert.ok(coverage)
  await phone.screenshot({ path: out + '/map-mobile-landscape.png' })
  await writeFile(out + '/touch.json', JSON.stringify({ point, beforeTouch, afterTouch, coverage }, null, 2))
} finally {
  await browser.close()
}
