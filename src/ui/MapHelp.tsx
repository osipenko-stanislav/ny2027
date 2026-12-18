import { nonBreakingText } from '../../shared/typography.mjs'
import { useLayoutEffect, useRef } from 'react'
import { DrawerButton } from '../teams/beui-motion'
import { playSound } from '../audio/player'
import './map-controls.css'

export function MapHelp({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const closing = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.focus({ preventScroll: true })
    el.getBoundingClientRect()
    el.dataset.visible = ''
    playSound('drawer')
    return () => { el.close() }
  }, [])
  function dismiss() {
    const el = ref.current
    if (!el || closing.current) return
    closing.current = true
    playSound('close')
    delete el.dataset.visible
    void Promise.allSettled(el.getAnimations().map(a => a.finished)).then(onClose)
  }
  return <dialog ref={ref} tabIndex={-1} className="gift-dialog map-help-dialog" aria-labelledby="map-help-title"
    onCancel={e => { e.preventDefault(); dismiss() }} onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
    <div className="gift-panel">
      <DrawerButton className="ui-icon-button gift-close" type="button" aria-label="Закрыть" onClick={dismiss}><img src="/assets/team-drawer/close.svg" width="24" height="24" alt="" /></DrawerButton>
      <h2 id="map-help-title">Как искать подарки</h2>
      <svg className="map-help-art" viewBox="0 0 320 180" aria-hidden="true">
        <g className="demo-map">
          <path d="M-20 20 Q160 170 380 20" fill="none" stroke="#777" strokeWidth="2"/>
          {[32,100,208,280,350].map((x,i) => <g key={x} transform={'translate('+x+' '+[54,78,88,67,35][i]+')'}><path d="M0 -12V0" stroke="#999"/><circle cy="17" r="17" fill={i===2?'#f2364f':'#75424a'}/><path d="M-5 10Q-9 17 -5 22" fill="none" stroke="#ffffff70" strokeWidth="2"/></g>)}
        </g>
        <g className="demo-finger" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M145 145v-30a5 5 0 0 1 10 0v15l5-4 6 3 6-1 6 5v13q0 12-12 17h-10z" fill="#252525"/><path d="M145 101v-6m-10 10-5-4m25 0 5-4"/></g>
        <g className="demo-ticket"><rect x="83" y="46" width="154" height="90" rx="12" fill="#151515" stroke="#777"/><path d="M148 68h24v20h-24z M145 63h30v6h-30z M160 63v25 M160 63q-18-15-13-3l13 3q18-15 13-3z" fill="none" stroke="#f2364f" strokeWidth="2"/><text x="160" y="110" textAnchor="middle" fill="white" fontSize="12">Подарок найден!</text></g>
      </svg>
      <p>{nonBreakingText("Перемещайтесь по карте и нажимайте на предметы — за ними могут скрываться подарки.")}</p>
      <p>{nonBreakingText("Открывайте конверты, знакомьтесь с командами и заполняйте карточку своей команды. Найденные секретные коды сохраняются в разделе «Подарки».")}</p>
      <button className="gift-action" type="button" onClick={dismiss}>Всё понятно</button>
    </div>
  </dialog>
}
