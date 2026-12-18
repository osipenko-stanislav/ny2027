import { nonBreakingText } from '../../shared/typography.mjs'
import { memo, useEffect, useState } from 'react'

const paragraphs = ["Ищем вдохновение на следующий год среди проектов, увлечений и подарков от коллег.","Разглядывайте праздничные гирлянды, открывайте конверты и заполняйте карточки своих команд. Взаимодействуйте с предметами на карте: за ними могут скрываться подарки.","Нашли секретный код? Скорее забирайте! Не ограничивайтесь одной находкой — ищите всё, что вам понравится.","29 декабря подведём итоги и объявим победителей."]

export const LoginIntro = memo(function LoginIntro() {
  const [font, setFont] = useState<'pending' | 'ready' | 'fallback'>('pending')
  useEffect(() => {
    // A slow font must not replace the text halfway through its entrance.
    let active = true
    function finish(result: 'ready' | 'fallback') {
      if (!active) return
      active = false
      clearTimeout(timer)
      setFont(result)
    }
    const timer = window.setTimeout(() => finish('fallback'), 800)
    Promise.all([400, 600].map(weight => document.fonts.load(weight + ' 16px Graphik', 'Бюро')))
      .then(faces => finish(faces.every(list => list.length) ? 'ready' : 'fallback'), () => finish('fallback'))
    return () => { active = false; clearTimeout(timer) }
  }, [])
  return <header className="login-intro" data-font={font}>
    <h1>Бюро находок<br />Центрального университета</h1>
    <div className="login-copy">
      {paragraphs.map((text, i) => <p key={text} style={{ animationDelay: `calc(var(--motion-text-stagger) * ${i + 1})` }}>{nonBreakingText(text)}</p>)}
    </div>
    <p className="login-wish" style={{ animationDelay: `calc(var(--motion-text-stagger) * ${paragraphs.length + 1})` }}>
      Удачных поисков!<br />
      <span id="login-password-tip">Пароль: следующий&nbsp;год</span>
    </p>
  </header>
})
