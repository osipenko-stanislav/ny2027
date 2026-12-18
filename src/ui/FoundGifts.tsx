import { nonBreakingText } from '../../shared/typography.mjs'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence, useReducedMotion, useDragControls } from 'motion/react'
import { slideIn, slideOut, easeOut, layoutSpring } from '../motion/tokens'
import { DrawerButton } from '../teams/beui-motion'
import { playSound } from '../audio/player'
import { cachedGift, getGift, type Gift } from '../teams/api'
import { GiftCode, GiftIcon, GiftTitle, giftRedeemUrl } from './GiftDialog'
import '../teams/team-drawer.css'
import './found-gifts.css'

export function FoundGifts({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const trigger = useRef(document.activeElement as HTMLElement | null)
  const [items, setItems] = useState<Record<string, Gift>>(() => Object.fromEntries(ids.flatMap(id => { const gift = cachedGift(id); return gift ? [[id, gift] as const] : [] })))
  const opened = useRef(false)
  const stableIds = useRef(ids).current
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [closing, setClosing] = useState(false)
  const query = '(max-width: 600px), (max-width: 900px) and (max-height: 500px) and (pointer: coarse)'
  const [compact, setCompact] = useState(() => matchMedia(query).matches)
  const reduce = useReducedMotion()
  const dragControls = useDragControls()
  const panel = useRef<HTMLElement>(null)
  function dismiss() {
    if (closing) return
    playSound('close')
    setClosing(true)
  }
  useEffect(() => {
    const media = matchMedia(query)
    const update = () => setCompact(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useLayoutEffect(() => {
    if (opened.current) return
    opened.current = true
    panel.current?.focus({ preventScroll: true })
    playSound('drawer')
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    const pending = stableIds.filter(id => !cachedGift(id))
    async function loadNext() {
      while (!controller.signal.aborted && pending.length) {
        const id = pending.shift()!
        try {
          const gift = await getGift(id, controller.signal)
          if (!controller.signal.aborted) setItems(previous => ({ ...previous, [id]: gift }))
        } catch {
          if (!controller.signal.aborted) setFailed(true)
        }
      }
    }
    // Show each result as soon as it arrives, with at most four requests in flight.
    for (let i = 0; i < 4; i++) void loadNext()
    return () => controller.abort()
  }, [stableIds, attempt])
  return createPortal(<div className="td-layer found-gifts-dialog">
    <AnimatePresence onExitComplete={() => { onClose(); trigger.current?.focus({ preventScroll: true }) }}>
    {!closing && <motion.button key="backdrop" className="td-backdrop" type="button" aria-label="Закрыть" tabIndex={-1} onClick={dismiss}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: .2, ease: easeOut } }}
      transition={{ duration: .25, ease: easeOut }} />}
    {!closing && <motion.section key="panel" layoutRoot ref={panel} role="dialog" aria-modal="true" aria-labelledby="found-gifts-title" tabIndex={-1}
      transformTemplate={compact ? undefined : ({ x }, transform) => typeof x === 'string' && x.endsWith('%') ? `translateX(calc(${x} + ${parseFloat(x)/100} * var(--viewport-gap)))` : transform}
      onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); dismiss() }
        if (event.key !== 'Tab') return
        const controls = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]') ?? [])
        const first = controls[0], last = controls[controls.length - 1]
        if (!first) { event.preventDefault(); return }
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }} className="td-panel found-gifts-panel"
      initial={reduce ? { opacity: 0, x: 0, y: 0 } : compact ? { y: '100%' } : { x: '100%' }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={reduce ? { opacity: 0, transition: { duration: .15, ease: easeOut } } : compact ? { y: '100%', transition: slideOut } : { x: '100%', transition: slideOut }}
      transition={reduce ? { duration: .2, ease: easeOut } : slideIn}
      drag={compact ? 'y' : 'x'} dragControls={dragControls} dragListener={false}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={reduce ? 0 : compact ? { top: .04, bottom: 1 } : { left: .04, right: 1 }}
      dragMomentum={false}
      dragTransition={{ bounceStiffness: layoutSpring.stiffness, bounceDamping: layoutSpring.damping }}
      onPointerDown={event => {
        if (compact || reduce || event.pointerType === 'mouse' || (event.target instanceof Element && event.target.closest('button, a'))) return
        dragControls.start(event)
      }}
      onDragEnd={(_, info) => {
        const offset = compact ? info.offset.y : info.offset.x
        const velocity = compact ? info.velocity.y : info.velocity.x
        const size = compact ? panel.current?.offsetHeight : panel.current?.offsetWidth
        if ((velocity > 500 && (!compact || offset > 12)) || offset > (size ?? 320) * (compact ? .25 : .35)) dismiss()
      }}>
      {compact && <div className="td-sheet-handle" aria-hidden="true"
        onPointerDown={event => { if (event.isPrimary && event.button === 0) dragControls.start(event) }} />}
      <header className="td-top-actions found-gifts-heading">
        <h1 id="found-gifts-title">Найденные подарки</h1>
        <DrawerButton className="ui-icon-button td-close-button" type="button" aria-label="Закрыть" onClick={dismiss}><img src="/assets/team-drawer/close.svg" alt="" /></DrawerButton>
      </header>
      <motion.div layoutScroll className="td-scroll-area found-gifts-list">
        {!ids.length && <p className="found-gifts-empty">{nonBreakingText('Пока нет найденных подарков. Исследуйте карту!')}</p>}
        {ids.map(id => items[id] ? <article className="td-achievement-card found-gift-item" key={id}>
          <GiftTitle gift={items[id]} /><div className="found-gift-actions"><GiftCode code={items[id].code} /><button className="gift-redeem-icon" type="button" aria-label="Забрать подарок" onClick={() => window.open(giftRedeemUrl, '_blank', 'noopener,noreferrer')}><GiftIcon /></button></div>
        </article> : null)}
        {ids.some(id => !items[id]) && (failed ? <DrawerButton className="td-button td-button-outline" onClick={() => { playSound('tap'); setAttempt(n => n + 1) }}>Попробовать ещё раз</DrawerButton> : <p role="status">Загружаем подарки…</p>)}
      </motion.div>
    </motion.section>}
    </AnimatePresence>
  </div>, document.body)
}
