import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion, useDragControls } from 'motion/react'
import { slideIn, slideOut, easeOut, layoutSpring } from '../motion/tokens'
import { DrawerButton } from '../teams/beui-motion'
import { playSound } from '../audio/player'
import { getGift, type Gift } from '../teams/api'
import { GiftCode } from './GiftDialog'
import '../teams/team-drawer.css'
import './found-gifts.css'

export function FoundGifts({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [items, setItems] = useState<Record<string, Gift>>({})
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
    const node = dialog.current!
    node.showModal()
    node.focus({ preventScroll: true })
    playSound('drawer')
    return () => node.close()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    setFailed(false)
    void (async () => {
      for (const id of ids) {
        try {
          const gift = await getGift(id, controller.signal)
          if (!controller.signal.aborted) setItems(previous => ({ ...previous, [id]: gift }))
        } catch {
          if (controller.signal.aborted) return
          setFailed(true)
        }
      }
    })()
    return () => controller.abort()
  }, [ids, attempt])
  return <dialog ref={dialog} tabIndex={-1} className="found-gifts-dialog td-layer" aria-labelledby="found-gifts-title"
    onCancel={event => { event.preventDefault(); dismiss() }}
    onClick={event => { if (event.target === event.currentTarget) dismiss() }}>
    <AnimatePresence onExitComplete={onClose}>
    {!closing && <motion.section key="panel" ref={panel} className="td-panel found-gifts-panel"
      initial={reduce ? { opacity: 0 } : compact ? { y: '100%' } : { x: '110%' }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={reduce ? { opacity: 0, transition: { duration: .15, ease: easeOut } } : compact ? { y: '100%', transition: slideOut } : { x: '110%', transition: slideOut }}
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
      <div className="td-scroll-area found-gifts-list">
        {!ids.length && <p className="found-gifts-empty">Пока нет найденных подарков. Исследуйте карту!</p>}
        {ids.map(id => items[id] ? <article className="td-achievement-card found-gift-item" key={id}>
          <p>{items[id].description}</p><GiftCode code={items[id].code} />
        </article> : null)}
        {ids.some(id => !items[id]) && (failed ? <DrawerButton className="td-button td-button-outline" onClick={() => { playSound('tap'); setAttempt(n => n + 1) }}>Попробовать ещё раз</DrawerButton> : <p role="status">Загружаем подарки…</p>)}
      </div>
    </motion.section>}
    </AnimatePresence>
  </dialog>
}
