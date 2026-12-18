import { DotResponse } from './DotResponse'
import { nonBreakingText } from '../../shared/typography.mjs'
import { playSound } from '../audio/player'
import { useEffect, useId, useRef, useState } from 'react'
import { ApiError, signIn, type Session } from '../teams/api'
import { reducedMotionQuery } from '../motion/tokens'
import { LoginArt } from './LoginArt'
import { LoginIntro } from './LoginIntro'
import './login.css'

const codeLength = 4
const easterEggs: Record<string, string> = {
  '2077': 'Проснись, самурай. Нам город надо сжечь',
  '2007': 'Порезанные джинсы и кеды не по лукбуку',
  '1984': 'Большой Брат следит за тобой',
  '0000': 'Слишком оптимистично',
  '1234': 'Даже не старался',
  '1488': 'ОСУЖДАЕМ!',
  '6969': 'Ха-ха, тебе 12?',
  '4040': 'Not found',
  '0404': 'Not found',
  '6666': 'Храни вас Бог',
  '8800': 'Проще позвонить, чем у кого-то занимать',
  '5252': 'Да здравствует Санкт-Петербург, и это город наш!',
  '6767': 'Мы сейчас отменим твоё приглашение',
}
type Phase = 'type' | 'check' | 'ok' | 'no'

function CodeHint() {
  const [mode, setMode] = useState<'closed' | 'preview' | 'pinned'>('closed')
  const open = mode !== 'closed'
  const anchor = useRef<HTMLSpanElement>(null)
  const hintId = useId()

  useEffect(() => {
    if (!open) return
    function dismiss(event: PointerEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !anchor.current?.contains(event.target as Node)) {
        setMode('closed')
      }
    }
    document.addEventListener('keydown', dismiss)
    document.addEventListener('pointerdown', dismiss)
    return () => {
      document.removeEventListener('keydown', dismiss)
      document.removeEventListener('pointerdown', dismiss)
    }
  }, [open])

  return (
    <span ref={anchor} className="login-hint"
      onPointerEnter={event => { if (event.pointerType === 'mouse' && !open) setMode('preview') }}
      onPointerLeave={event => { if (event.pointerType === 'mouse' && mode === 'preview') setMode('closed') }}
    >
      <button type="button" aria-label="Подсказка к коду доступа" aria-describedby={hintId}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setMode('preview') }}
        onBlur={() => setMode('closed')}
        onClick={() => setMode(mode === 'pinned' ? 'closed' : 'pinned')}
      >?</button>
      <span role="tooltip" id={hintId} hidden={!open}>Какой следующий год?</span>
    </span>
  )
}

export function Login({ onSuccess }: {
  onSuccess: (session: Session) => void
}) {
  const [code, setCode] = useState('')
  const [cursor, setCursor] = useState(0)
  const [error, setError] = useState('')
  const [phase, setPhase] = useState<Phase>('type')
  const filterId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const pending = useRef(false)
  useEffect(() => {
    const input = inputRef.current
    const viewport = window.visualViewport
    const login = input?.closest<HTMLElement>('.login')
    if (!input || !viewport || !login) return

    const revealCode = () => {
      if (document.activeElement !== input || viewport.scale !== 1) {
        login.style.removeProperty('padding-bottom')
        return
      }
      const bottom = viewport.offsetTop + viewport.height
      const covered = Math.max(0, login.getBoundingClientRect().bottom - bottom)
      login.style.paddingBottom = covered ? `${covered}px` : ''
      const rect = input.getBoundingClientRect()
      const errorRect = login.querySelector('#login-error')?.getBoundingClientRect()
      const targetBottom = Math.max(rect.bottom, errorRect?.bottom ?? rect.bottom)
      const margin = Math.min(20, Math.max(0, (viewport.height - rect.height) / 2))
      const below = targetBottom + margin - bottom
      const above = rect.top - margin - viewport.offsetTop
      if (below > 0 || above < 0) login.scrollTop += below > 0 ? below : above
    }

    const frame = window.requestAnimationFrame(revealCode)
    input.addEventListener('focus', revealCode)
    input.addEventListener('blur', revealCode)
    viewport.addEventListener('resize', revealCode)
    viewport.addEventListener('scroll', revealCode)
    return () => {
      window.cancelAnimationFrame(frame)
      input.removeEventListener('focus', revealCode)
      input.removeEventListener('blur', revealCode)
      viewport.removeEventListener('resize', revealCode)
      viewport.removeEventListener('scroll', revealCode)
    }
  }, [error])
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  async function submit(value: string) {
    if (pending.current || value.length !== codeLength) return
    const reduced = window.matchMedia(reducedMotionQuery).matches
    const started = performance.now()
    pending.current = true
    setPhase('check')
    setError('')
    function afterCheck(run: () => void) {
      if (!mounted.current) return
      timer.current = window.setTimeout(run, reduced ? 0 : Math.max(0, 420 - (performance.now() - started)))
    }
    try {
      const session = await signIn(value)
      afterCheck(() => {
        playSound('accepted')
        setPhase('ok')
        inputRef.current?.blur()
        timer.current = window.setTimeout(() => onSuccess(session), reduced ? 0 : 820)
      })
    } catch (failure) {
      afterCheck(() => {
        playSound('error')
        if (failure instanceof ApiError && failure.status === 401) {
          setError(easterEggs[value] ?? 'Неверный код')
          setPhase('no')
          timer.current = window.setTimeout(() => {
            setCode('')
            setCursor(0)
            setPhase('type')
            pending.current = false
          }, reduced ? 0 : 960)
        } else {
          setError(failure instanceof ApiError && failure.status === 429
            ? 'Слишком много попыток. Попробуйте позже.'
            : 'Не удалось подключиться к серверу. Попробуйте ещё раз.')
          pending.current = false
          setPhase('type')
        }
      })
    }
  }

  return (
    <main className="login">
      <div className="login-stage">
        <DotResponse step={42} radius={2.5} color="#303030" />
        <LoginArt />
        <div className="login-content">
          <LoginIntro />
          <form onSubmit={event => { event.preventDefault(); void submit(code) }} aria-busy={phase === 'check'}>
            <label htmlFor="login-code">Код доступа</label>
            <div className="login-code" data-phase={phase}>
              <svg className="login-filter" aria-hidden="true" width="0" height="0">
                <defs>
                  <filter id={filterId} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
                    <feGaussianBlur stdDeviation="3" />
                    <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -12" />
                  </filter>
                </defs>
              </svg>
              <div className="login-cells" aria-hidden="true" style={{ filter: `url("#${filterId}")` }}>
                {Array.from({ length: codeLength }, (_, index) => (
                  <span key={index} data-filled={Boolean(code[index])} />
                ))}
                <span className="login-capsule" />
              </div>
              <input
                id="login-code"
                ref={inputRef}
                type="text"
                inputMode="numeric"
                autoComplete="current-password"
                spellCheck={false}
                value={code}
                readOnly={phase !== 'type'}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'login-error' : undefined}
                onSelect={event => setCursor(event.currentTarget.selectionStart ?? code.length)}
                onChange={event => {
                  const { value, selectionStart } = event.currentTarget
                  const next = value.replace(/[^0-9]/g, '').slice(0, codeLength)
                  const position = Math.min(next.length, value.slice(0, selectionStart ?? value.length).replace(/[^0-9]/g, '').length)
                  event.currentTarget.value = next
                  event.currentTarget.setSelectionRange(position, position)
                  if (next !== code) playSound('digit')
                setCode(next)
                  setCursor(position)
                  setError('')
                  void submit(next)
                }}
              />
              <div className="login-slots" aria-hidden="true">
                {Array.from({ length: codeLength }, (_, index) => (
                  <span key={index}>
                    {code[index] && <b key={code[index]}><i>{code[index]}</i></b>}
                  </span>
                ))}
              </div>
              <span className="login-caret" aria-hidden="true" data-visible={cursor < codeLength && code.length < codeLength} style={{ translate: `${Math.min(cursor, codeLength - 1) * 43}px` }} />
              <span className="login-verified" role="status">
                {phase === 'ok' && <>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                    <path d="m3 7 2.5 2.5L11 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Код принят
                </>}
              </span>
            </div>
            {phase !== 'ok' && <CodeHint />}
            {error && <p id="login-error" role="alert">{nonBreakingText(error)}</p>}
            {phase === 'type' && code.length === codeLength && <button type="submit">Повторить вход</button>}
          </form>
        </div>
      </div>
    </main>
  )
}
