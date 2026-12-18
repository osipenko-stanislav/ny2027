import { useEffect, useRef, useState } from 'react'
import { assetBase } from './manifest'

// Contours per glyph in the two outlined lines of 0-1656.svg, including counters.
const contours = [
  [2,2,2,2,1,2,1,2,2,2,1],
  [1,2,1,1,2,2,1,2,1,2,1,2, 1,1,1,3,2,2,1,1,1,2,1,2],
]

export function TitleSwap() {
  const ref = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<string[][]>([])
  useEffect(() => {
    const title = ref.current!.parentElement!
    const media = matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)')
    const controller = new AbortController()
    async function prepare() {
      if (!media.matches || lines.length) return
      try {
        const response = await fetch(assetBase + '0-1656.svg', { signal: controller.signal })
        if (!response.ok) return
        const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml')
        const paths = svg.querySelectorAll('path')
        const rows = contours.map((counts, i) => {
          const parts = paths[i]?.getAttribute('d')?.match(/M[^M]+/g) ?? []
          if (parts.length !== counts.reduce((a,b) => a+b)) return []
          return counts.map(count => parts.splice(0, count).join(''))
        })
        if (rows.every(row => row.length)) setLines(rows)
      } catch { /* The original image remains in place if the optional effect fails. */ }
    }
    function play() {
      const layer = ref.current!
      if (!media.matches || !lines.length || title.dataset.titleReveal !== 'playing' ||
          title.closest('[data-moving]') || title.querySelector('img')?.getAnimations().some(a => a.playState === 'running') ||
          layer.hasAttribute('data-playing')) return
      layer.setAttribute('data-playing', '')
      const animations = layer.getAnimations({ subtree: true })
      void Promise.allSettled(animations.map(a => a.finished)).then(() => layer.removeAttribute('data-playing'))
    }
    title.addEventListener('pointerenter', play)
    title.addEventListener('animationend', onReveal)
    function onReveal(event: AnimationEvent) {
      if (event.pseudoElement === '::after' && title.matches(':hover')) play()
    }
    void prepare()
    media.addEventListener('change', prepare)
    return () => {
      controller.abort()
      media.removeEventListener('change', prepare)
      title.removeEventListener('pointerenter', play)
      title.removeEventListener('animationend', onReveal)
    }
  }, [lines])
  return <div ref={ref} className="title-swap" aria-hidden="true">
    {lines.map((row, i) => <svg key={i} viewBox={i ? '0 100 847 74' : '0 0 847 100'} fill="white">
      {row.map((d, j) => <g key={j} style={{ animationDelay: (i * 65 + j * (i ? 14 : 24)) + 'ms' }}>
        <path d={d} /><path d={d} transform={i ? 'translate(0 74)' : 'translate(0 100)'} />
      </g>)}
    </svg>)}
  </div>
}
