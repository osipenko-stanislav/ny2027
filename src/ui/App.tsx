import { nonBreakingText } from '../../shared/typography.mjs'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { playObjectClick, playSound } from '../audio/player'
import { SoundToggle } from './SoundToggle'
import { Scene } from '../scene/Scene'
import { assetBase, loadManifest, type SceneManifest } from '../scene/manifest'
import { useMapDrag } from '../interactions/useMapDrag'
import { useSceneHover } from '../interactions/useSceneHover'
import { MotionPlayground } from '../motion-playground/MotionPlayground'
import { type Session } from '../teams/api'
import { GiftDialog } from './GiftDialog'
import { Login } from './Login'
import { SaveToast } from './SaveToast'
import { MapHelp } from './MapHelp'

const FoundGifts = lazy(() => import('./FoundGifts').then(({ FoundGifts }) => ({ default: FoundGifts })))
const TeamDrawer = lazy(() => import('../teams/TeamDrawer').then(({ TeamDrawer }) => ({ default: TeamDrawer })))

type Overlay =
  | { kind: 'team'; id: string; trigger: HTMLElement | null }
  | { kind: 'gift'; id: string }
  | { kind: 'help' | 'found' }

function RenewSession({ onSuccess }: { onSuccess: (session: Session) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="session-renew" ref={ref} aria-label="Сессия завершилась. Введи код повторно"
    onCancel={event => event.preventDefault()}>
    <Login onSuccess={onSuccess} />
  </dialog>
}

function Map({ manifest, session }: { manifest: SceneManifest; session: Session }) {
  const [foundGifts, setFoundGifts] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('ny2027-found-gifts') ?? '[]')
      return Array.isArray(saved) ? [...new Set(saved.filter((id): id is string => typeof id === 'string'))] : []
    } catch { return [] }
  })
  const [overlay, setOverlay] = useState<Overlay>()
  const selected = overlay?.kind === 'team' ? overlay : undefined
  const giftId = overlay?.kind === 'gift' ? overlay.id : undefined
  const closeOverlay = () => setOverlay(undefined)
  const giftTotal = Object.keys(session.giftLabels).length
  const giftCount = foundGifts.filter(id => Object.prototype.hasOwnProperty.call(session.giftLabels, id)).length
  useEffect(() => {
    try { localStorage.setItem('ny2027-found-gifts', JSON.stringify(foundGifts)) } catch { /* storage unavailable */ }
  }, [foundGifts])
  const viewportRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const [saveNotice, setSaveNotice] = useState(0)
  useMapDrag(viewportRef, sceneRef, manifest.world)
  useSceneHover(viewportRef, sceneRef, manifest)

  function openTeam(id: string) {
    playObjectClick(id, 'envelope')
    setOverlay({ kind: 'team', id, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null })
  }

  function openGift(id: string) {
    playObjectClick(id)
    setOverlay({ kind: 'gift', id })
  }

  return (
    <>
      <main ref={viewportRef} className="map-viewport" tabIndex={0} aria-label="Новогодний бал Центрального университета. Перемещение по карте клавишами со стрелками">
        <Scene sceneRef={sceneRef} manifest={manifest} giftLabels={session.giftLabels}
          onOpenGift={openGift} onOpenTeam={openTeam} />
      </main>
      {giftId && <GiftDialog id={giftId} alreadyFound={foundGifts.includes(giftId)} onClose={closeOverlay} onFound={id => setFoundGifts(previous => previous.includes(id) ? previous : [...previous, id])} />}
      <Suspense fallback={null}>
        {selected && <TeamDrawer key={selected.id} teamId={selected.id} csrfToken={session.csrfToken} trigger={selected.trigger} onClose={closeOverlay} onSaved={() => setSaveNotice(notice => notice + 1)} />}
      </Suspense>
      <button className="map-control map-center" type="button" aria-label="Вернуться в центр" title="Вернуться в центр" onClick={() => { playSound('tap'); viewportRef.current?.dispatchEvent(new Event('map-recenter')) }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="12" cy="12" r="6"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>
      </button>
      {(['out', 'in'] as const).map(direction => (
        <button key={direction} className={`map-control map-zoom-${direction}`} type="button" aria-label={direction === 'in' ? 'Приблизить карту' : 'Отдалить карту'} title={direction === 'in' ? 'Приблизить карту' : 'Отдалить карту'} onClick={() => { playSound('tap'); viewportRef.current?.dispatchEvent(new Event(`map-zoom-${direction}`)) }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d={direction === 'in' ? 'M5 12h14M12 5v14' : 'M5 12h14'} /></svg>
        </button>
      ))}
      <button className="map-control map-help" type="button" aria-label="Как искать подарки" title="Как искать подарки" aria-haspopup="dialog" onClick={() => setOverlay({ kind: 'help' })}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M8.5 8a3.5 3.5 0 1 1 5.2 3.1c-1.2.7-1.7 1.4-1.7 3"/><circle cx="12" cy="18" r=".8" fill="currentColor"/></svg>
      </button>
      {overlay?.kind === 'help' && <MapHelp onClose={closeOverlay} />}
      <div className="gift-progress-region" role="status" aria-live="polite">
        <button type="button" className="ui-pill gift-progress-pill" aria-haspopup="dialog" onClick={() => setOverlay({ kind: 'found' })}>Подарки <span>{giftCount}/{giftTotal}</span></button>
      </div>
      <Suspense fallback={null}>
        {overlay?.kind === 'found' && <FoundGifts ids={foundGifts.filter(id => Object.prototype.hasOwnProperty.call(session.giftLabels, id))} onClose={closeOverlay} />}
      </Suspense>
      <div className="save-toast-region" role="status" aria-live="polite" aria-atomic="true">
        {saveNotice > 0 && <SaveToast notice={saveNotice} />}
      </div>
    </>
  )
}

function ShimmerWave({ text }: { text: string }) {
  return <><span className="loader-copy">{text}</span><span aria-hidden="true">{Array.from(text, (letter, i) =>
    <span className="loader-letter" key={i} style={{ animationDelay: i * 36 + 'ms' }}>{letter === ' ' ? '\u00a0' : letter}</span>)}</span></>
}

export default function App() {
  const [manifest, setManifest] = useState<SceneManifest>()
  const [failed, setFailed] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [phase, setPhase] = useState<'login' | 'leaving' | 'arriving' | 'entered'>('login')
  const destination = useRef<HTMLDivElement>(null)
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    const expire = () => setExpired(true)
    const refresh = (event: Event) => setSession((event as CustomEvent<Session>).detail)
    window.addEventListener('session-expired', expire)
    window.addEventListener('session-refreshed', refresh)
    return () => {
      window.removeEventListener('session-expired', expire)
      window.removeEventListener('session-refreshed', refresh)
    }
  }, [])

  useEffect(() => {
    if (!manifest || !destination.current) return
    let active = true
    const visible = Array.from(destination.current.querySelectorAll<HTMLImageElement>('.scene img')).filter(image => {
      const rect = image.getBoundingClientRect()
      return rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight
    })
    const show = () => {
      if (!active) return
      active = false
      setPhase('leaving')
    }
    // An unresponsive illustration must not keep an authenticated visitor on the login screen.
    const started = performance.now()
    let minimum: number | undefined
    const timeout = window.setTimeout(show, 10000)
    Promise.allSettled(visible.map(image => {
      if (!image.hasAttribute('src') && image.dataset.mobileSrc) image.src = image.dataset.mobileSrc
      return image.decode()
    })).then(() => {
      minimum = window.setTimeout(show, Math.max(0, 4000 - (performance.now() - started)))
    })
    return () => { active = false; window.clearTimeout(timeout); window.clearTimeout(minimum) }
  }, [manifest])

  // Keep navigation functional if a browser cancels CSS animations.
  useEffect(() => {
    if (phase !== 'leaving' && phase !== 'arriving') return
    const timeout = window.setTimeout(() => {
      setPhase(current => current === phase ? (phase === 'leaving' ? 'arriving' : 'entered') : current)
    }, phase === 'leaving' ? 1200 : 2500)
    return () => window.clearTimeout(timeout)
  }, [phase])

  useEffect(() => {
    if (phase !== 'entered') return
    const viewport = destination.current?.querySelector('.map-viewport')
    const title = viewport?.querySelector<HTMLElement>('[data-object="0:1656"]')
    if (!viewport || !title) return
    const image = title.querySelector('img')
    let visible = false
    let played = false
    let revealTimer: number | undefined
    title.dataset.titleReveal = 'waiting'
    const start = () => {
      window.clearTimeout(revealTimer)
      if (!visible || played || !image?.complete || !image.naturalWidth) return
      revealTimer = window.setTimeout(() => {
        if (!visible || played) return
        played = true
        title.dataset.titleReveal = 'playing'
        observer.disconnect()
      }, 350)
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= .45)
      start()
    }, { root: viewport, threshold: [.45] })
    observer.observe(title)
    image?.addEventListener('load', start)
    return () => { window.clearTimeout(revealTimer); observer.disconnect(); image?.removeEventListener('load', start) }
  }, [phase])

  useEffect(() => {
    if (phase === 'entered') destination.current?.querySelector<HTMLElement>('.map-viewport')?.focus({ preventScroll: true })
  }, [phase])

  useEffect(() => {
    if (!session) return
    let active = true
    loadManifest().then(value => {
      if (active) setManifest(value)
    }).catch(() => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [session])
  if (failed) return <p role="alert">{nonBreakingText('Не удалось загрузить карту. Обновите страницу.')}</p>
  return <>
    <SoundToggle />
    {expired && <RenewSession onSuccess={value => { setSession(value); setExpired(false) }} />}
    {session && manifest && <div ref={destination} className="scenario-screen" data-phase={phase} inert={phase !== 'entered'}
      onAnimationEnd={event => {
        if (event.animationName !== 'scenario-enter' && event.animationName !== 'scenario-zoom') return
        setPhase(current => current === 'arriving' ? 'entered' : current)
      }}>
      {window.location.pathname === '/motion-playground'
        ? <MotionPlayground manifest={manifest} />
        : <Map manifest={manifest} session={session} />}
    </div>}
    {(phase === 'login' || phase === 'leaving') && <div className="login-screen" data-leaving={phase === 'leaving'} inert={phase === 'leaving'}
      onAnimationEnd={event => {
        if (event.target !== event.currentTarget || event.animationName !== 'login-screen-exit') return
        playSound('arrival')
        setPhase(current => current === 'leaving' ? 'arriving' : current)
      }}>
      {session ? <div role="status" aria-live="polite" className="telegram-loader">
        <div className="telegram-loader-content">
        <div className="telegram-sparkles" aria-hidden="true">
          {[1, 2, 3].map(index => <img key={index} src={assetBase + `0-2354-${index}.svg`} alt="" />)}
        </div>
        <span key={phase === 'leaving' ? 'welcome' : manifest ? 'telegram' : 'connection'} style={{ animation: 'motion-fade-in var(--motion-swap) var(--motion-out) both' }}>
          <ShimmerWave text={phase === 'leaving' ? 'Прячем последние подарки' : manifest ? 'Запечатываем конверты' : 'Зажигаем свечи'} />
        </span>
        </div>
      </div> : <Login onSuccess={setSession} />}
    </div>}
  </>
}
