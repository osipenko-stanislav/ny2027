import { nonBreakingText } from '../../shared/typography.mjs'
import { Fragment, memo } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { easeOut } from '../motion/tokens'

const paragraphs = ["Ищем вдохновение на следующий год среди проектов, увлечений и подарков от коллег.","Разглядывайте праздничные гирлянды, открывайте конверты и заполняйте карточки своих команд. Взаимодействуйте с предметами на карте: за ними могут скрываться подарки.","Нашли секретный код? Скорее забирайте! Не ограничивайтесь одной находкой — ищите всё, что вам понравится.","29 декабря подведём итоги и объявим победителей."]

// Word mode of beUI Text Reveal. Keep nonbreaking spaces from the Figma copy.
export function Reveal({ text, delay, stagger = 0.021 }: { text: string; delay: number; stagger?: number }) {
  const reduced = useReducedMotion()
  return <>{nonBreakingText(text).split(' ').map((word, index) => {
    const start = delay + index * stagger
    return <Fragment key={index}>{index > 0 && ' '}<motion.span className="login-word"
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: '40%', filter: 'blur(12px)' }}
      animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={reduced ? { duration: 0.25, ease: easeOut } : {
        y: { type: 'spring', stiffness: 140, damping: 26, mass: 1.2, delay: start },
        opacity: { duration: 0.7, ease: easeOut, delay: start },
        filter: { duration: 0.9, ease: easeOut, delay: start },
      }}>{word}</motion.span></Fragment>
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
