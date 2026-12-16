import { writeFile } from 'node:fs/promises'
if (!process.env.APP_PASSWORD) throw new Error('Set APP_PASSWORD or run node --env-file=.env')
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright')
const browser = await chromium.launch({ channel: 'chrome' })
const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' })
const out = process.env.QA_OUTPUT ?? 'audit/regression/pass4'
const page = await context.newPage()
const findings = []
try {
  await context.tracing.start({ screenshots: true })
  await page.goto(process.env.QA_URL ?? 'http://127.0.0.1:4288')
  await page.getByLabel('Код доступа').fill(process.env.APP_PASSWORD)
  await page.waitForFunction(() => document.querySelector('.scene')?.style.transform)
  for (const id of ['0:2317', '0:2014', '0:2371', '0:1918', '0:1922']) {
    const target = page.locator(`[data-object="${id}"]`)
    const box = await target.boundingBox()
    await page.locator('.map-viewport').dispatchEvent('wheel', { deltaX: box.x + box.width / 2 - 720, deltaY: box.y + box.height / 2 - 525, cancelable: true })
    await page.waitForTimeout(180)
    const points = await target.evaluate(async element => {
      const img = element.querySelector('img')
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 64
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, 64, 64)
      const alpha = ctx.getImageData(0, 0, 64, 64).data
      const s = element.closest('.scene')
      const rect = s.getBoundingClientRect()
      const scale = rect.width / s.offsetWidth
      const affine = new DOMMatrix(element.dataset.matrix)
      const { left, top, width, height } = element.style
      const candidates = []
      for (let v = 1; v < 64; v += 2) for (let u = 1; u < 64; u += 2) {
        if (alpha[(v * 64 + u) * 4 + 3] < 60) continue
        const p = affine.transformPoint({ x: parseFloat(left) + parseFloat(width) * (u + 0.5) / 64, y: parseFloat(top) + parseFloat(height) * (v + 0.5) / 64 })
        const x = Math.round(rect.left + p.x * scale)
        const y = Math.round(rect.top + p.y * scale)
        if (document.elementsFromPoint(x, y).includes(element)) candidates.push({ x, y, distance: Math.hypot(u - 32, v - 32) })
      }
      return candidates.sort((a, b) => a.distance - b.distance).slice(0, 120)
    })
    const bounds = await target.boundingBox()
    const x = Math.max(0, Math.floor(bounds.x - 35))
    const y = Math.max(0, Math.floor(bounds.y - 35))
    const clip = { x, y, width: Math.min(1440 - x, Math.ceil(bounds.x + bounds.width + 35) - x), height: Math.min(1050 - y, Math.ceil(bounds.y + bounds.height + 35) - y) }
    if (points.length) await page.screenshot({ path: `${out}/object-${id.replace(':', '-')}-rest.png`, clip })
    let hit
    for (const point of points) {
      await page.mouse.move(point.x, point.y)
      if (await target.getAttribute('data-hovered') !== null) { hit = point; break }
    }
    if (hit) await page.waitForTimeout(110)
    const state = await target.evaluate(el => ({ transform: getComputedStyle(el.firstElementChild).transform, clip: getComputedStyle(el.firstElementChild).clipPath, parentClip: getComputedStyle(el.parentElement).clipPath, animations: el.firstElementChild.getAnimations().length }))
    if (hit) await page.screenshot({ path: `${out}/object-${id.replace(':', '-')}-motion.png`, clip })
    findings.push({ id, candidates: points.length, hit, ...state })
    await page.mouse.move(0, 0)
  }
} finally {
  await context.tracing.stop({ path: `${out}/map-alpha-motion.zip` })
  await writeFile(`${out}/map-alpha-motion.json`, JSON.stringify(findings, null, 2))
  await browser.close()
}
