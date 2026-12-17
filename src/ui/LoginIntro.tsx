import { nonBreakingText } from '../../shared/typography.mjs'
import { Fragment, memo } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { easeOut } from '../motion/tokens'

const paragraphs = [
  'За этот год у нас накопилось немало достижений и открытий, появились новые коллеги, навыки и увлечения. Предлагаем заглянуть в Бюро находок, чтобы узнать друг о друге больше и найти подарки от коллег.',
  'Исследуйте праздничные гирлянды, знакомьтесь с командами, рассказывайте о своей и присматривайтесь к деталям. С предметами можно взаимодействовать — за любым из них может скрываться подарок.',
  'Нашли секретный код? Нажимайте кнопку «Забрать подарок» и следуйте инструкции. Каждый код можно активировать только один раз, так что не откладывайте находку на потом.',
]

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
