import { useEffect, useRef } from 'react'

// Paint only the small neighbourhood around the pointer over the existing CSS grid.
export function DotResponse({ step, radius, color, x, y }: {
  step: number; radius: number; color: string; x?: number; y?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const surface = canvas.parentElement!
    const target = surface.closest('.map-viewport') ?? surface
    const media = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)')
    const size = step * 6
    let frame = 0
    let idle = 0
    function hide() {
      clearTimeout(idle)
      cancelAnimationFrame(frame)
      frame = 0
      canvas.style.opacity = '0'
    }
    function move(event: Event) {
      const e = event as PointerEvent
      if (!media.matches || e.buttons || e.pointerType === 'touch' || target.hasAttribute('data-moving')) return hide()
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        const rect = surface.getBoundingClientRect()
        const width = surface.offsetWidth
        const height = surface.offsetHeight
        if (!rect.width || !rect.height) return hide()
        const px = (e.clientX - rect.left) * width / rect.width
        const py = (e.clientY - rect.top) * height / rect.height
        const ox = x ?? width / 2
        const oy = y ?? height / 2
        const left = ox + Math.round((px - ox) / step) * step - size / 2
        const top = oy + Math.round((py - oy) / step) * step - size / 2
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.setTransform(2, 0, 0, 2, 0, 0)
        ctx.clearRect(0, 0, size, size)
        for (let i = step; i < size; i += step) {
          for (let j = step; j < size; j += step) {
            const dx = i + left - px
            const dy = j + top - py
            const distance = Math.hypot(dx, dy)
            const strength = Math.max(0, 1 - distance / (2.4 * step)) ** 2
            if (!strength) continue
            const push = strength * step * .09 / Math.max(distance, step * .24)
            ctx.fillStyle = '#141414'
            ctx.fillRect(i-6,j-6,12,12)
            ctx.beginPath()
            ctx.arc(i + dx * push, j + dy * push, radius + strength * .55, 0, 2 * Math.PI)
            ctx.fillStyle = color
            ctx.fill()
            ctx.fillStyle = 'rgba(255,255,255,' + strength * .19 + ')'
            ctx.fill()
          }
        }
        canvas.style.transform = 'translate(' + left + 'px,' + top + 'px)'
        canvas.style.opacity = '1'
        clearTimeout(idle)
        idle = window.setTimeout(hide, 320)
      })
    }
    const controller = new AbortController()
    const options = { signal: controller.signal, passive: true }
    target.addEventListener('pointermove', move, options)
    for (const type of ['pointerleave', 'pointerdown', 'pointercancel', 'wheel']) target.addEventListener(type, hide, options)
    media.addEventListener('change', hide, options)
    window.addEventListener('resize', hide, options)
    return () => { controller.abort(); hide() }
  }, [step, radius, color, x, y])
  return <canvas aria-hidden="true" ref={ref} className="dot-response" width={step * 12} height={step * 12} style={{ width: step * 6, height: step * 6 }} />
}
