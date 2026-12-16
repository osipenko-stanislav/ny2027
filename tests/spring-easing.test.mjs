import { test } from 'node:test'
import assert from 'node:assert/strict'
import { springEasing, springs } from '../src/motion/tokens.ts'

test('layout spring easing is a valid linear() without NaN', () => {
  const easing = springEasing(springs.layout)
  assert.ok(easing.startsWith('linear('))
  assert.ok(easing.endsWith(')'))
  assert.ok(!easing.includes('NaN'))
  assert.ok(easing.includes(' 1)'))
})

test('press spring easing keeps its underdamped shape', () => {
  const easing = springEasing(springs.press)
  assert.ok(!easing.includes('NaN'))
  const values = easing.slice('linear('.length, -1).split(',').map(Number)
  assert.ok(values[0] === 0 && values.at(-1) === 1)
  assert.ok(values.some(value => value > 1), 'underdamped spring should overshoot')
})

test('springEasing handles overdamped, critical and underdamped regimes', () => {
  const overdamped = springEasing({ stiffness: 360, damping: 32, mass: 0.6 })
  const critical = springEasing({ stiffness: 144, damping: 48, mass: 1 })
  const underdamped = springEasing({ stiffness: 500, damping: 30, mass: 0.6 })
  for (const easing of [overdamped, critical, underdamped]) {
    assert.ok(!easing.includes('NaN'), `expected no NaN in ${easing.slice(0, 40)}`)
    const values = easing.slice('linear('.length, -1).split(',').map(Number)
    assert.ok(values[0] === 0 && values.at(-1) === 1)
  }
})