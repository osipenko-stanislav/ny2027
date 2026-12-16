import { useLayoutEffect, useRef } from 'react'
import { contentIn, contentOut, easeOut, layoutEasing, reducedMotionQuery, timings } from '../motion/tokens'
import './save-toast.css'

export function SaveToast({ notice }: { notice: number }) {
  const shellRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const shell = shellRef.current!
    const content = contentRef.current!
    const reduced = matchMedia(reducedMotionQuery)
    let animations: Animation[] = []
    let leaving = false
    const point = getComputedStyle(shell).getPropertyValue('--toast-point').trim()
    const full = 'inset(0px round 999px)'

    function freeze() {
      for (const element of [shell, content]) {
        const style = getComputedStyle(element)
        const { opacity, transform, clipPath } = style
        Object.assign(element.style, { opacity, transform, clipPath })
      }
      animations.forEach(animation => animation.cancel())
      animations = []
    }

    function play() {
      freeze()
      const reduce = reduced.matches
      shell.dataset.phase = leaving ? 'leaving' : 'visible'
      if (reduce) {
        shell.style.transform = content.style.transform = 'none'
        shell.style.clipPath = 'none'
      }
      const shellStart = getComputedStyle(shell)
      const contentStart = getComputedStyle(content)
      const shellAnimation = shell.animate([
        { opacity: shellStart.opacity, transform: shellStart.transform, clipPath: shellStart.clipPath },
        { opacity: leaving ? 0 : 1, transform: reduce ? 'none' : `translateY(${leaving ? -10 : 0}px)`, clipPath: reduce ? 'none' : leaving ? point : full },
      ], {
        duration: leaving ? timings.toastExit : reduce ? timings.fade : timings.toastEnter,
        easing: leaving || reduce ? `cubic-bezier(${easeOut})` : layoutEasing,
        fill: 'both',
      })
      const contentAnimation = content.animate([
        { opacity: contentStart.opacity, transform: contentStart.transform },
        { opacity: leaving ? 0 : 1, transform: reduce ? 'none' : `translateY(${leaving ? -4 : 0}px)` },
      ], {
        duration: leaving ? timings.toastContentExit : contentIn.duration * 1000,
        delay: !leaving && Number(contentStart.opacity) === 0 && !reduce ? contentOut.duration * 1000 : 0,
        easing: `cubic-bezier(${easeOut})`, fill: 'both',
      })
      animations = [shellAnimation, contentAnimation]
      shellAnimation.onfinish = () => {
        if (leaving) {
          shell.hidden = true
          shell.dataset.phase = 'hidden'
        }
      }
    }

    // A new save reuses the visible surface, including an interrupted exit.
    if (shell.hidden) {
      shell.style.opacity = content.style.opacity = '0'
      shell.style.clipPath = point
      shell.style.transform = 'translateY(-10px)'
      content.style.transform = 'translateY(-4px)'
    }
    shell.hidden = false
    play()
    const timer = window.setTimeout(() => { leaving = true; play() }, timings.toastHold)
    reduced.addEventListener('change', play)
    return () => {
      window.clearTimeout(timer)
      reduced.removeEventListener('change', play)
      freeze()
    }
  }, [notice])

  return (
    <div ref={shellRef} className="ui-pill save-toast" data-phase="visible">
      <span ref={contentRef} className="save-toast-content">
        <span className="save-toast-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span key={notice}>Изменения сохранены</span>
      </span>
    </div>
  )
}
