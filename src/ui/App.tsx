import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { playObjectClick, playSound, prepareMapAudio } from '../audio/player'
import { SoundToggle } from './SoundToggle'
import { Scene } from '../scene/Scene'
import { loadManifest, type SceneManifest } from '../scene/manifest'
import { useMapDrag } from '../interactions/useMapDrag'
import { useSceneHover } from '../interactions/useSceneHover'
const MotionPlayground = lazy(() => import('../motion-playground/MotionPlayground').then(({ MotionPlayground }) => ({ default: MotionPlayground })))
import { type Session } from '../teams/api'
import { GiftDialog } from './GiftDialog'
import { Login } from './Login'
import { SaveToast } from './SaveToast'

const TeamDrawer = lazy(() => import('../teams/TeamDrawer').then(({ TeamDrawer }) => ({ default: TeamDrawer })))

function Map({ manifest, session }: { manifest: SceneManifest; session: Session }) {
  const [giftId, setGiftId] = useState<string>()
  const viewportRef = useRef<HTMLElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<{ id: string; trigger: HTMLElement | null }>()
  const [saveNotice, setSaveNotice] = useState(0)
  useMapDrag(viewportRef, sceneRef, manifest.world)
  useSceneHover(viewportRef, sceneRef, manifest)

  function openTeam(id: string) {
    playObjectClick(id, 'envelope')
    setSelected({ id, trigger: document.activeElement instanceof HTMLElement ? document.activeElement : null })
  }

  function openGift(id: string) {
    playObjectClick(id)
    setGiftId(id)
  }

  function closeGift() {
    setGiftId(undefined)
  }

  return (
    <>
      <main ref={viewportRef} className="map-viewport" tabIndex={0} aria-label="Новогодний бал Центрального университета. Перемещение по карте клавишами со стрелками">
        <Scene sceneRef={sceneRef} manifest={manifest} giftLabels={session.giftLabels}
          onOpenGift={openGift} onOpenTeam={openTeam} />
      </main>
      {giftId && <GiftDialog id={giftId} onClose={closeGift} />}
      <Suspense fallback={null}>
        {selected && <TeamDrawer key={selected.id} teamId={selected.id} csrfToken={session.csrfToken} trigger={selected.trigger} onClose={() => setSelected(undefined)} onSaved={() => setSaveNotice(notice => notice + 1)} />}
      </Suspense>
      <div className="save-toast-region" role="status" aria-live="polite" aria-atomic="true">
        {saveNotice > 0 && <SaveToast notice={saveNotice} />}
      </div>
    </>
  )
}

export default function App() {
  const [manifest, setManifest] = useState<SceneManifest>()
  const [failed, setFailed] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [phase, setPhase] = useState<'login' | 'leaving' | 'arriving' | 'entered'>('login')
  const destination = useRef<HTMLDivElement>(null)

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
    const timeout = window.setTimeout(show, 12000)
    Promise.allSettled(visible.map(async image => {
      if (!image.hasAttribute('src') && image.dataset.mobileSrc) image.src = image.dataset.mobileSrc
      try { await image.decode() } catch {
        if (image.hasAttribute('src') && !image.complete) {
          await new Promise<void>(resolve => {
            image.addEventListener('load', () => resolve(), { once: true })
            image.addEventListener('error', () => resolve(), { once: true })
          })
        }
      }
    })).then(() => {
      window.clearTimeout(timeout)
      show()
    })
    return () => { active = false; window.clearTimeout(timeout) }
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
    if (phase === 'entered') {
      prepareMapAudio()
      destination.current?.querySelector<HTMLElement>('.map-viewport')?.focus({ preventScroll: true })
    }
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
  if (failed) return <p role="alert">Не удалось загрузить карту. Обновите страницу.</p>
  return <>
    <SoundToggle />
    {session && manifest && <div ref={destination} className="scenario-screen" data-phase={phase} inert={phase !== 'entered'}
      onAnimationEnd={event => {
        if (event.target === event.currentTarget && event.animationName === 'scenario-enter') setPhase(current => current === 'arriving' ? 'entered' : current)
      }}>
      {window.location.pathname === '/motion-playground'
        ? <Suspense fallback={null}><MotionPlayground manifest={manifest} /></Suspense>
        : <Map manifest={manifest} session={session} />}
    </div>}
    {(phase === 'login' || phase === 'leaving') && <div className="login-screen" data-leaving={phase === 'leaving'} inert={phase === 'leaving'}
      onAnimationEnd={event => {
        if (event.target !== event.currentTarget || event.animationName !== 'login-screen-exit') return
        playSound('arrival')
        setPhase(current => current === 'leaving' ? 'arriving' : current)
      }}>
      {session ? <div role="status" aria-live="polite" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', fontFamily: 'Graphik, system-ui, sans-serif', fontSize: 16 }}>
        <span key={phase === 'leaving' ? 'welcome' : manifest ? 'telegram' : 'connection'} style={{ animation: 'motion-fade-in var(--motion-swap) var(--motion-out) both' }}>
          {phase === 'leaving' ? 'Добро пожаловать!' : manifest ? 'Принимаем телеграмму…' : 'Устанавливаем связь…'}
        </span>
      </div> : <Login onSuccess={setSession} />}
    </div>}
  </>
}
