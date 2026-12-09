import { test, expect } from 'vitest'
import { nextRandom } from '../src/rng'

test('nextRandom is deterministic', () => {
  expect(nextRandom(1)).toEqual(nextRandom(1))
  expect(nextRandom(12345)).toEqual(nextRandom(12345))
})

test('values stay in [0,1) and the seed advances', () => {
  let seed = 1
  let sum = 0
  for (let i = 0; i < 1000; i++) {
    const r = nextRandom(seed)
    expect(r.value).toBeGreaterThanOrEqual(0)
    expect(r.value).toBeLessThan(1)
    expect(r.seed).not.toBe(seed)
    sum += r.value
    seed = r.seed
  }
  const mean = sum / 1000
  expect(mean).toBeGreaterThan(0.45)
  expect(mean).toBeLessThan(0.55)
})
