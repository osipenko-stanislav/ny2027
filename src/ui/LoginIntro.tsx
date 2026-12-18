import { nonBreakingText } from '../../shared/typography.mjs'
import { Fragment, memo } from 'react'

const paragraphs = ["Ищем вдохновение на следующий год среди проектов, увлечений и подарков от коллег.","Разглядывайте праздничные гирлянды, открывайте конверты и заполняйте карточки своих команд. Взаимодействуйте с предметами на карте: за ними могут скрываться подарки.","Нашли секретный код? Скорее забирайте! Не ограничивайтесь одной находкой — ищите всё, что вам понравится.","29 декабря подведём итоги и объявим победителей."]

// Fold whole words to preserve line breaks and nonbreaking spaces.
export function Reveal({ text, delay, stagger = 0.021 }: { text: string; delay: number; stagger?: number }) {
  return <>{nonBreakingText(text).split(' ').map((word, index) => {
    const start = delay + index * stagger
    return <Fragment key={index}>{index > 0 && ' '}<span className="login-word" style={{ animationDelay: start + 's' }}>{word}</span></Fragment>
  })}</>
}

export const LoginIntro = memo(function LoginIntro() {
  return <header className="login-intro">
    <h1><Reveal text="Бюро находок" delay={0} stagger={0.09} /><br />
      <Reveal text="Центрального университета" delay={0.18} stagger={0.09} /></h1>
    <div className="login-copy">{paragraphs.map((text, i) =>
      <p key={text}><Reveal text={text} delay={0.22 + i * 0.24} /></p>)}</div>
    <p className="login-wish"><Reveal text="Удачных поисков!" delay={1.1} /></p>
  </header>
})
