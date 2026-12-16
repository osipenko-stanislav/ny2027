import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nonBreakingText } from '../shared/typography.mjs'
const nbsp = '\u00a0'

test('short words bind to their following word, including chains and opening quotes', () => {
  assert.equal(nonBreakingText('А в ЦУ и на карте, из-за дождя, для команды'), `А${nbsp}в${nbsp}ЦУ и${nbsp}на${nbsp}карте, из-за${nbsp}дождя, для${nbsp}команды`)
  assert.equal(nonBreakingText('О команде. С «Итогами года» и (планами)'), `О${nbsp}команде. С${nbsp}«Итогами года» и${nbsp}(планами)`)
  assert.equal(nonBreakingText('слова или цифры, но не пунктуация'), `слова или${nbsp}цифры, но${nbsp}не${nbsp}пунктуация`)
  assert.equal(nonBreakingText('дизайн-система, команда'), 'дизайн-система, команда')
})

test('only spaces change; paragraphs, emoji, punctuation and technical tokens survive', () => {
  const text = '🌟 Работа в команде\nи\nв новой строке.\n\nПиши в @team, на https://example.test/и?x=а и в #ЦУ. `в коде`\n```\nи в коде\n```'
  const result = nonBreakingText(text)
  assert.equal(result.length, text.length)
  for (let i = 0; i < text.length; i++) if (result[i] !== text[i]) assert.ok(text[i] === ' ' && result[i] === nbsp)
  assert.ok(result.includes('\nи\nв' + nbsp))
  assert.ok(result.includes('https://example.test/и?x=а и' + nbsp + 'в' + nbsp + '#ЦУ'))
  assert.ok(result.includes('`в коде`'))
  assert.ok(result.includes('```\nи в коде\n```'))
  assert.equal(nonBreakingText('https://example.test/и текст, email@site.test и @user'), `https://example.test/и текст, email@site.test и${nbsp}@user`)
})

test('numbers, units, initials, abbreviations and existing dashes only receive NBSP', () => {
  assert.equal(nonBreakingText('5 кг, № 7, А. С. Пушкин — автор, т. е. поэт'), `5${nbsp}кг, №${nbsp}7, А.${nbsp}С.${nbsp}Пушкин${nbsp}— автор, т.${nbsp}е. поэт`)
  assert.equal(nonBreakingText('10% и 10 % - без смены знаков'), `10% и${nbsp}10 % - без${nbsp}смены знаков`)
})

test('all imported copy is idempotent and changes only ordinary spaces', () => {
  const source = JSON.parse(readFileSync(new URL('../server/seed/teams.json', import.meta.url), 'utf8'))
  let changed = 0
  function inspect(value) {
    if (Array.isArray(value)) return value.forEach(inspect)
    if (value && typeof value === 'object') return Object.values(value).forEach(inspect)
    if (typeof value !== 'string') return
    const result = nonBreakingText(value)
    assert.equal(result.length, value.length)
    for (let i = 0; i < value.length; i++) if (result[i] !== value[i]) {
      assert.equal(value[i], ' ')
      assert.equal(result[i], nbsp)
      changed++
    }
    assert.equal(nonBreakingText(result), result)
  }
  inspect(source)
  assert.ok(changed > 100)
})
