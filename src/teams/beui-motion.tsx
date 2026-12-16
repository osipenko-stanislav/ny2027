import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { contentIn, contentOut, easeOut, layoutSpring, pressSpring } from '../motion/tokens'
import { nonBreakingText } from '../../shared/typography.mjs'

// Motion settings from beUI lib/ease.ts and components/motion/.
const swapSpring = { type: 'spring', stiffness: 460, damping: 30, mass: 0.55 } as const

export function TabContent({ activeKey, children }: { activeKey: string; children: ReactNode }) {
  const node = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | undefined>(undefined)
  const reduce = useReducedMotion()
  const previous = useRef({ activeKey, reduce })
  useLayoutEffect(() => {
    const changed = previous.current.activeKey !== activeKey
      || previous.current.reduce !== reduce
    previous.current = { activeKey, reduce }
    // The drawer supplies the entrance. Only subsequent tab changes animate.
    if (!changed) return
    const element = node.current!
    const interrupted = animation.current?.playState === 'running'
    const style = getComputedStyle(element)
    const from = {
      opacity: interrupted ? style.opacity : 0,
      transform: reduce ? 'none' : interrupted ? style.transform : 'translateY(4px)',
    }
    animation.current?.cancel()
    animation.current = element.animate([from, { opacity: 1, transform: 'none' }], {
      duration: contentIn.duration * 1000, easing: `cubic-bezier(${easeOut})`,
    })
  }, [activeKey, reduce])
  useLayoutEffect(() => () => animation.current?.cancel(), [])
  return <div ref={node}>{children}</div>
}

export function DrawerButton(props: ComponentProps<typeof motion.button>) {
  const reduce = useReducedMotion()
  return <motion.button {...props} whileTap={reduce || props.disabled ? undefined : { scale: 0.97 }} transition={pressSpring} />
}

export function TooltipButton({ label, children, ...props }: ComponentProps<typeof motion.button> & { label: string }) {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [instant, setInstant] = useState(false)
  return (
    <span className="td-tooltip-anchor"
      onPointerEnter={event => {
        if (event.pointerType === 'touch' || !matchMedia('(hover: hover)').matches) return
        setInstant(false)
        setOpen(true)
      }}
      onPointerLeave={() => setOpen(false)}>
      <DrawerButton {...props} aria-label={label}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) { setInstant(true); setOpen(true) } }}
        onBlur={() => setOpen(false)}
        onKeyDown={event => {
          if (event.key === 'Escape' && open) {
            event.stopPropagation()
            setOpen(false)
          }
        }}>
        {children}
      </DrawerButton>
      <AnimatePresence>
        {open && <span className="td-tooltip-position">
          <motion.span className="td-tooltip" role="tooltip" aria-hidden="true"
            initial={{ opacity: 0, scale: reduce ? 1 : 0.97 }}
            animate={{ opacity: 1, scale: 1, transition: instant ? { duration: 0 } : contentIn }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.97, transition: contentOut }}>
            {nonBreakingText(label)}
          </motion.span>
        </span>}
      </AnimatePresence>
    </span>
  )
}

export function Disclosure({ open, children }: { open: boolean; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  const reduce = useReducedMotion()
  useLayoutEffect(() => {
    const node = inner.current!
    const measure = () => setHeight(node.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.div className="motion-disclosure" data-open={open} inert={!open}
      initial={false} layout={!reduce} transition={{ layout: layoutSpring }}
      style={{ height: open ? height || 'auto' : 1, originY: 0 }}>
      <motion.div ref={inner} layout={reduce ? false : 'position'} style={{ originY: 0 }} initial={false}
        animate={{ opacity: open ? 1 : 0 }}
        transition={{ opacity: open ? contentIn : contentOut, layout: layoutSpring }}>
        {children}
      </motion.div>
    </motion.div>
  )
}

export function Chevron({ expanded, src }: { expanded: boolean; src: string }) {
  const reduce = useReducedMotion()
  return <motion.img src={src} alt="" initial={false} animate={{ rotate: expanded ? 180 : 0 }}
    transition={reduce ? { duration: 0 } : layoutSpring} />
}

export function FieldError({ message, id }: { message?: string; id: string }) {
  const reduce = useReducedMotion()
  const concealed = { opacity: 0, y: reduce ? 0 : -4 }
  return <AnimatePresence initial={false}>{message && (
    <motion.span id={id} className="td-field-error" role="alert" initial={concealed}
      animate={{ opacity: 1, y: 0 }} exit={{ ...concealed, transition: contentOut }} transition={contentIn}>
      {nonBreakingText(message)}
    </motion.span>
  )}</AnimatePresence>
}

export function AccountBadge({ user }: { user: string }) {
  const reduce = useReducedMotion()
  return <motion.span initial={false} layout={!reduce} layoutDependency={user} transition={layoutSpring} className="td-account-badge">
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={user} initial={reduce ? false : { opacity: 0, y: '90%', filter: 'blur(3px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: reduce ? { duration: 0 } : swapSpring }}
        exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: '-90%', filter: 'blur(3px)', transition: { duration: 0.14, ease: easeOut } }}>
        {user}
      </motion.span>
    </AnimatePresence>
  </motion.span>
}
