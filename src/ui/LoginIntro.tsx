import { nonBreakingText } from '../../shared/typography.mjs'
import { Fragment, memo, useEffect, useState } from 'react'

const paragraphs = ["Ищем вдохновение на следующий год среди проектов, увлечений и подарков от коллег.","Разглядывайте праздничные гирлянды, открывайте конверты и заполняйте карточки своих команд. Взаимодействуйте с предметами на карте: за ними могут скрываться подарки.","Нашли секретный код? Скорее забирайте! Не ограничивайтесь одной находкой — ищите всё, что вам понравится.","29 декабря подведём итоги и объявим победителей."]

// Keep a single reading order even when the copy or its nonbreaking spaces change.
function buildIntro() {
  let next = 0
  function line(text: string, interval: number) {
    return nonBreakingText(text).split(' ').map((word, index) => {
      const delay = next
      next += interval
      return <Fragment key={index}>{index > 0 && ' '}<span className="login-word" style={{ animationDelay: delay + 'ms' }}>{word}</span></Fragment>
    })
  }
  return <>
    <h1>{line('Бюро находок', 80)}<br />{line('Центрального университета', 80)}</h1>
    <div className="login-copy">{paragraphs.map(text => <p key={text}>{line(text, 18)}</p>)}</div>
    <p className="login-wish">{line('Удачных поисков!', 21)}</p>
  </>
}

const intro = buildIntro()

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
  return <header className="login-intro" data-font={font}>{intro}</header>
})
