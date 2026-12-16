// beUI lib/ease.ts and the Drawer, Tabs, Collapsible and Toast recipes.
export const easeOut = [0.16, 1, 0.3, 1] as const
export const easeInOut = [0.77, 0, 0.175, 1] as const
const easeDrawer = [0.32, 0.72, 0, 1] as const

export const springs = {
  press: { stiffness: 500, damping: 30, mass: 0.6 },
  layout: { stiffness: 360, damping: 32, mass: 0.6 },
  mouse: { stiffness: 200, damping: 15, mass: 0.3 },
} as const

export const timings = {
  press: 160,
  drawerEnter: 450,
  drawerExit: 300,
  drawerReducedExit: 200,
  toastHold: 4200,
  toastEnter: 300,
  toastExit: 250,
  toastContentExit: 100,
  fade: 150,
} as const

export const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
export const slideIn = { duration: timings.drawerEnter / 1000, ease: easeDrawer }
export const slideOut = { duration: timings.drawerExit / 1000, ease: easeDrawer }
export const contentIn = { duration: 0.18, ease: easeOut }
export const contentOut = { duration: 0.12, ease: easeOut }
export const layoutSpring = { type: 'spring', ...springs.layout } as const
export const pressSpring = { type: 'spring', ...springs.press } as const

// Sample the damped oscillator once for CSS transitions. No frame loop for UI.
export function springEasing({ stiffness, damping, mass }: typeof springs.press | typeof springs.layout) {
  const decay = damping / (2 * mass)
  const omega0 = Math.sqrt(stiffness / mass)
  const disc = omega0 ** 2 - decay ** 2
  const sample = (t: number) => {
    if (disc > 1e-9) {
      // Underdamped: decaying oscillation
      const freq = Math.sqrt(disc)
      return 1 - Math.exp(-decay * t) * (Math.cos(freq * t) + decay / freq * Math.sin(freq * t))
    }
    if (disc < -1e-9) {
      // Overdamped: no oscillation, hyperbolic decay
      const freq = Math.sqrt(-disc)
      return 1 - Math.exp(-decay * t) * (Math.cosh(freq * t) + decay / freq * Math.sinh(freq * t))
    }
    // Critically damped: fastest non-oscillating return
    return 1 - Math.exp(-decay * t) * (1 + decay * t)
  }
  return `linear(${Array.from({ length: 25 }, (_, i) => {
    const t = i / 24 * 0.3
    return i === 24 ? '1' : sample(t).toFixed(5)
  }).join(', ')})`
}

export const layoutEasing = springEasing(springs.layout)

export function installMotionTokens(root: HTMLElement) {
  root.style.setProperty('--motion-press-ease', springEasing(springs.press))
  root.style.setProperty('--motion-press', `${timings.press}ms`)
  root.style.setProperty('--motion-layout-ease', layoutEasing)
  root.style.setProperty('--motion-drawer-exit', `${timings.drawerExit}ms`)
  root.style.setProperty('--motion-toast-exit', `${timings.toastExit}ms`)
}
