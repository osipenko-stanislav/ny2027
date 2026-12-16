import { useEffect, useRef, useState } from 'react'
import { getGift, type Gift } from '../teams/api'
import { GiftCode } from './GiftDialog'
import '../teams/team-drawer.css'
import './found-gifts.css'

export function FoundGifts({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [items, setItems] = useState<Record<string, Gift>>({})
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const drag = useRef<number | null>(null)
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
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
  return <dialog ref={dialog} className="found-gifts-dialog td-layer" aria-labelledby="found-gifts-title"
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="td-panel found-gifts-panel">
      <div className="td-sheet-handle" aria-hidden="true"
        onPointerDown={event => { drag.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId) }}
        onPointerUp={event => { if (drag.current !== null && event.clientY - drag.current > 70) onClose(); drag.current = null }}
        onPointerCancel={() => { drag.current = null }} />
      <header className="td-top-actions found-gifts-heading">
        <h1 id="found-gifts-title">Найденные подарки</h1>
        <button className="td-close-button" type="button" aria-label="Закрыть" onClick={onClose}><img src="/assets/team-drawer/close.svg" alt="" /></button>
      </header>
      <div className="td-scroll-area found-gifts-list">
        {!ids.length && <p className="found-gifts-empty">Пока нет найденных подарков. Исследуйте карту!</p>}
        {ids.map(id => items[id] ? <article className="td-achievement-card found-gift-item" key={id}>
          <p>{items[id].description}</p><GiftCode code={items[id].code} />
        </article> : null)}
        {ids.some(id => !items[id]) && (failed ? <button className="td-button td-button-outline" onClick={() => setAttempt(n => n + 1)}>Попробовать ещё раз</button> : <p role="status">Загружаем подарки…</p>)}
      </div>
    </section>
  </dialog>
}
