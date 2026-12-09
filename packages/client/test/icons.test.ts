import { test, expect } from 'vitest'
import { settlementIcon } from '../src/render/icons'

test('icon radius grows with tier', () => {
  expect((['village', 'town', 'city', 'large_city', 'metropolis'] as const).map(t => settlementIcon(t).radius)).toEqual([4, 6, 8, 10, 12])
})

test('walls from town up', () => {
  expect(settlementIcon('village').walls).toBe(false)
  expect(settlementIcon('town').walls).toBe(true)
  expect(settlementIcon('metropolis').walls).toBe(true)
})
