import { playSound } from '../audio/player'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { reducedMotionQuery } from '../motion/tokens'
import { getGift, type Gift } from '../teams/api'
import './gift-dialog.css'

export function GiftDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  const drag = useRef<{ pointer: number; y: number } | null>(null)
  const [gift, setGift] = useState<Gift>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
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
    <dialog ref={dialog} className="gift-dialog" aria-labelledby="gift-heading"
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
        <button type="button" className="gift-close" aria-label="Закрыть" onClick={dismiss}>
          <img src="/assets/team-drawer/close.svg" width="24" height="24" alt="" />
        </button>
        <h2 id="gift-heading">Отлично, ты нашел промокод!</h2>
        <div className="gift-ticket" role="status" aria-atomic="true">
          {gift ? <>
            <p>{gift.description}</p>
            <strong>{gift.code}</strong>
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
