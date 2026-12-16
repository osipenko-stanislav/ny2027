import { playHover, playObjectClick } from '../audio/player'
import { useEffect, useRef } from 'react'
import { createSpringMotion } from '../motion/spring'
import { createSparkle } from '../motion/sparkle'
import { springProfiles, type MotionType } from '../motion/presets'

function Art({ name, file, motion }: { name: string; file: string; motion?: MotionType }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const wrapper = ref.current
    const image = wrapper?.firstElementChild
    if (!wrapper || !(image instanceof HTMLElement) || !motion) return
    const controller = motion === 'sparkle'
      ? createSparkle(image, { type: 'sparkle', origin: '50% 50%' })
      : createSpringMotion(image, motion)
    if (motion !== 'sparkle') image.style.transformOrigin = springProfiles[motion].origin
    const enter = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || !matchMedia('(any-hover: hover)').matches) return
      controller.setHovered(true)
      playHover(motion, name)
    }
    let tapReset: number | undefined
    const click = (event: MouseEvent) => {
      playObjectClick(name, motion)
      if ((event as PointerEvent).pointerType === 'touch' || !matchMedia('(any-hover: hover)').matches) {
        window.clearTimeout(tapReset)
        controller.setHovered(true)
        tapReset = window.setTimeout(() => controller.setHovered(false), 180)
      }
    }
    wrapper.addEventListener('click', click)
    const leave = () => controller.setHovered(false)
    wrapper.addEventListener('pointerenter', enter)
    wrapper.addEventListener('pointerleave', leave)
    return () => {
      window.clearTimeout(tapReset)
      wrapper.removeEventListener('click', click)
      wrapper.removeEventListener('pointerenter', enter)
      wrapper.removeEventListener('pointerleave', leave)
      controller.dispose()
    }
  }, [motion, name])
  return <span ref={ref} className={`login-art-piece ${name}`} data-reactive={motion}>
    <img src={`/assets/start/${file}`} alt="" draggable={false} />
  </span>
}

export function LoginArt() {
  return <div className="login-art" aria-hidden="true">
    <div className="login-stars">
      <Art name="star-main" file="star-large.svg" motion="sparkle" />
      <Art name="star-left" file="star-small.svg" motion="sparkle" />
      <Art name="star-right" file="star-small.svg" motion="sparkle" />
    </div>
    <Art name="login-fan" file="fan.webp" motion="tilt" />
    <Art name="login-envelope" file="envelope.webp" motion="envelope" />
    <div className="login-bell-group">
      <Art name="bell" file="bell.webp" motion="ornament" />
      <Art name="bell-star-first" file="star-small.svg" motion="sparkle" />
      <Art name="bell-star-second" file="star-small.svg" motion="sparkle" />
      <Art name="bell-star-third" file="star-small.svg" motion="sparkle" />
      <Art name="orbit-first" file="orbit-1.svg" />
      <Art name="orbit-second" file="orbit-2.svg" />
    </div>
  </div>
}
