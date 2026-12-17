import { DrawerButton } from '../teams/beui-motion'
import { playSound } from '../audio/player'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { reducedMotionQuery } from '../motion/tokens'
import { getGift, type Gift } from '../teams/api'
import './gift-dialog.css'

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
      <button className="ui-icon-button gift-copy" type="button" aria-label="Скопировать промокод"
        title={state === 'copied' ? 'Скопировано' : 'Скопировать промокод'} onClick={copy}>
        {state === 'copied'
          ? <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 10l5 5 9-10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          : <img src="/assets/gift-copy.svg" width="20" height="20" alt="" />}
      </button>
      {state === 'copied' && <span className="gift-copy-status">Промокод скопирован</span>}
    </div>
    {state === 'failed' && <small className="gift-copy-error">Не удалось скопировать. Скопируй код вручную.</small>}
  </>
}

const repeatHeadings = [
  "Шерлок, это уже было!",
  "Следствие ведут знатоки",
  "Старый знакомый!",
  "И снова здравствуйте!",
  "Улики на месте",
  "Дело уже раскрыто",
  "Сыщик возвращается на место находки",
  "Любовь с первого промокода",
  "Хорошего подарка много не бывает",
  "Проверка показала: подарок всё ещё здесь",
  "Дежавю под Новый год",
  "Кажется, у кого-то появился любимчик",
  "Ёлки-палки, опять ты!",
  "Повторение — мать расследования",
  "По второму кругу вокруг ёлки",
  "Бюро находок помнит тебя",
  "Ничего не пропало. Проверено!",
  "Этот подарок уже в твоём досье",
  "Новогоднее чудо под наблюдением",
  "Агент, объект уже обнаружен!"
]

export function GiftDialog({ id, onClose, onFound, alreadyFound = false }: { id: string; onClose: () => void; onFound: (id: string) => void; alreadyFound?: boolean }) {
  const [heading] = useState(() => alreadyFound ? repeatHeadings[Math.floor(Math.random() * repeatHeadings.length)] : 'Промокод найден!')
  const foundCallback = useRef(onFound)
  foundCallback.current = onFound
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const drag = useRef<{ pointer: number; y: number } | null>(null)
  const [gift, setGift] = useState<Gift>()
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
        <h2 id="gift-heading">{gift ? heading : failed ? "Не удалось загрузить подарок" : "Ищем подарок…"}</h2>
        <div className="gift-ticket" role="status" aria-atomic="true">
          {gift ? <>
            <p>{gift.description}</p>
            <GiftCode code={gift.code} />
          </> : failed ? 'Не удалось загрузить подарок' : 'Загружаем подарок…'}
        </div>
        {failed ? (
          <button className="gift-action" type="button" onClick={() => {
            setFailed(false)
            setAttempt(value => value + 1)
          }}>Повторить</button>
        ) : (
          <button className="gift-action" type="button" disabled>Забрать подарок</button>
        )}
      </div>
    </dialog>
  )
}
