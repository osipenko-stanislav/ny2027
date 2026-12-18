import { nonBreakingText } from '../../shared/typography.mjs'
import { DrawerButton } from '../teams/beui-motion'
import { playSound } from '../audio/player'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { reducedMotionQuery } from '../motion/tokens'
import { cachedGift, getGift, type Gift } from '../teams/api'
import './gift-dialog.css'

export function GiftTitle({ gift }: { gift: Gift }) {
  const text = gift.description.trim()
  // Three single-line entries end with a presenter or team credit.
  const split = text.includes('\n') ? text.indexOf('\n') : text.search(/ (?=(?:от|с) (?:[А-ЯЁ]|команды ))/u)
  const title = split < 0 ? text : text.slice(0, split).trimEnd()
  const description = split < 0 ? '' : text.slice(split + 1).trim()
  return <div className="gift-copy-block">
    <h3 className="gift-title">{nonBreakingText(title)}</h3>
    {description && <p className="gift-description">{nonBreakingText(description)}</p>}
  </div>
}

export const giftRedeemUrl = 'https://docs.google.com/forms/d/e/1FAIpQLSdSTirv3U9OvRFsQ2AJEVgV3kmREh7NcpHlH7WYmwmBLpU9Rw/viewform?usp=publish-editor'

export function GiftIcon() {
  return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="8" width="18" height="4" rx="1" />
    <path d="M5 12v9h14v-9M12 8v13M12 8H8.5A2.5 2.5 0 1 1 11 5.5L12 8Zm0 0h3.5A2.5 2.5 0 1 0 13 5.5L12 8Z" />
  </svg>
}

export function GiftCode({ code }: { code: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const value = useRef<HTMLElement>(null)
  const reset = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(reset.current), [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      if (!value.current) return
      setState('copied')
      playSound('select')
      window.clearTimeout(reset.current)
      reset.current = window.setTimeout(() => setState('idle'), 1800)
    } catch {
      if (!value.current) return
      window.clearTimeout(reset.current)
      setState('failed')
      window.getSelection()?.selectAllChildren(value.current)
    }
  }

  return <>
    <div className="gift-code">
      <strong ref={value}>{code}</strong>
      <button className="ui-icon-button gift-copy" type="button" aria-label="Скопировать секретный код"
        title={state === 'copied' ? 'Скопировано' : 'Скопировать секретный код'} onClick={copy}>
        {state === 'copied'
          ? <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 10l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          : <img src="/assets/gift-copy.svg" width="20" height="20" alt="" />}
      </button>
      {state === 'copied' && <span className="gift-copy-status">Секретный код скопирован</span>}
    </div>
    {state === 'failed' && <small className="gift-copy-error">{nonBreakingText('Не удалось скопировать. Скопируйте код вручную.')}</small>}
  </>
}

const repeatHeadings = [
  'Старый знакомый!',
  'И снова здравствуйте!',
  'Проверка показала: подарок всё ещё здесь',
  'Кажется, у кого-то появился любимчик',
  'Ничего не пропало. Проверено!',
  'Нам тоже нравится этот подарок',
  'Кажется, у нас дежавю',
  'Стоит поискать и в других местах',
]

export function GiftDialog({ id, onClose, onFound, alreadyFound = false }: { id: string; onClose: () => void; onFound: (id: string) => void; alreadyFound?: boolean }) {
  const [heading] = useState(() => alreadyFound ? repeatHeadings[Math.floor(Math.random() * repeatHeadings.length)] : 'Секретный код найден!')
  const foundCallback = useRef(onFound)
  foundCallback.current = onFound
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const drag = useRef<{ pointer: number; y: number } | null>(null)
  const [gift, setGift] = useState<Gift | undefined>(() => cachedGift(id))
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.focus({ preventScroll: true })
    // Establish the folded position before starting the transition.
    element.getBoundingClientRect()
    element.dataset.visible = ''
    return () => {
      delete element.dataset.visible
      element.close()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    getGift(id, controller.signal).then(value => {
      if (controller.signal.aborted || closing.current) return
      playSound('gift')
      setGift(value)
      foundCallback.current(id)
    }).catch(() => {
      if (controller.signal.aborted || closing.current) return
      playSound('error')
      setFailed(true)
    })
    return () => controller.abort()
  }, [id, attempt])

  function dismiss() {
    const element = dialog.current
    if (!element || closing.current) return
    closing.current = true
    playSound('close')
    delete element.dataset.visible
    // Keep the native modal and focus trap alive through the reverse transition.
    const animations = element.getAnimations()
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (element.open) onClose()
    })
  }

  function finishDrag(event: React.PointerEvent, cancelled = false) {
    const start = drag.current
    const element = dialog.current
    if (!start || start.pointer !== event.pointerId || !element) return
    drag.current = null
    delete element.dataset.dragging
    element.style.removeProperty('--sheet-offset')
    if (!cancelled && event.clientY - start.y > Math.min(90, element.offsetHeight * 0.2)) dismiss()
  }

  return (
    <dialog ref={dialog} tabIndex={-1} className="gift-dialog" aria-labelledby="gift-heading"
      onCancel={event => { event.preventDefault(); dismiss() }}
      onClick={event => { if (event.target === event.currentTarget) dismiss() }}>
      <div className="gift-panel">
        <div className="gift-handle" aria-hidden="true"
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0 || closing.current) return
            event.currentTarget.setPointerCapture(event.pointerId)
            drag.current = { pointer: event.pointerId, y: event.clientY }
          }}
          onPointerMove={event => {
            const start = drag.current
            const element = dialog.current
            if (!start || start.pointer !== event.pointerId || !element || closing.current ||
                matchMedia(reducedMotionQuery).matches) return
            element.dataset.dragging = ''
            element.style.setProperty('--sheet-offset', Math.max(0, event.clientY - start.y) + 'px')
          }}
          onPointerUp={event => finishDrag(event)}
          onLostPointerCapture={event => finishDrag(event, true)}
        />
        <DrawerButton type="button" className="ui-icon-button gift-close" aria-label="Закрыть" onClick={dismiss}>
          <img src="/assets/team-drawer/close.svg" width="24" height="24" alt="" />
        </DrawerButton>
        <h2 id="gift-heading">{nonBreakingText(failed ? "Не удалось загрузить подарок" : heading)}</h2>
        <div className="gift-ticket" role="status" aria-atomic="true">
          {gift ? <>
            <GiftTitle gift={gift} />
            <GiftCode code={gift.code} />
          </> : failed ? null : 'Загружаем подарок…'}
        {failed ? (
          <button className="gift-action" type="button" onClick={() => {
            setFailed(false)
            setAttempt(value => value + 1)
          }}>Повторить</button>
        ) : (
          <button className="gift-action" type="button" onClick={() => window.open(giftRedeemUrl, '_blank', 'noopener,noreferrer')}><GiftIcon />Забрать подарок</button>
        )}
        </div>
      </div>
    </dialog>
  )
}
