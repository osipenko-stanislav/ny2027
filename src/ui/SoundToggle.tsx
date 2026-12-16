import { useEffect, useState } from 'react'
import { setSoundEnabled, soundEnabled, syncMusicVisibility, unlockAudio } from '../audio/player'
import './sound-toggle.css'

export function SoundToggle() {
  const [enabled, setEnabled] = useState(soundEnabled)
  useEffect(() => {
    function unlock(event: Event) {
      if (event.isTrusted) unlockAudio()
    }
    document.addEventListener('visibilitychange', syncMusicVisibility)
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('pointerup', unlock, true)
    window.addEventListener('keydown', unlock, true)
    return () => {
      document.removeEventListener('visibilitychange', syncMusicVisibility)
      window.removeEventListener('pointerdown', unlock, true)
      window.removeEventListener('pointerup', unlock, true)
      window.removeEventListener('keydown', unlock, true)
    }
  }, [])

  if (!window.AudioContext) return null
  return (
    <button className="sound-toggle" type="button" aria-label="Звук" aria-pressed={enabled}
      title={enabled ? 'Выключить звук' : 'Включить звук'}
      onClick={() => {
        setSoundEnabled(!enabled)
        setEnabled(!enabled)
      }}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 4 5.5 9H2v6h3.5l5.5 5z" />
        {enabled
          ? <path d="M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
          : <path d="m16 10 5 5m0-5-5 5" />}
      </svg>
    </button>
  )
}
