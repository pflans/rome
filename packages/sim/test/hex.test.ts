import { test, expect } from 'vitest'
import { hexKey, parseHexKey, neighbors, hexDistance, hexesInRange, offsetToAxial, hexToPixel, pixelToHex } from '../src/hex'

test('hexKey round-trips', () => expect(parseHexKey(hexKey({ q: -3, r: 7 }))).toEqual({ q: -3, r: 7 }))
test('hexKey format', () => expect(hexKey({ q: -3, r: 7 })).toBe('-3,7'))
test('neighbors are all distance 1', () => {
  const ns = neighbors({ q: 2, r: -1 })
  expect(ns).toHaveLength(6)
  ns.forEach(n => expect(hexDistance(n, { q: 2, r: -1 })).toBe(1))
})
test('neighbors order E, NE, NW, W, SW, SE', () =>
  expect(neighbors({ q: 0, r: 0 })).toEqual([{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }]))
test('hexDistance', () => expect(hexDistance({ q: 0, r: 0 }, { q: 3, r: -1 })).toBe(3))
test('hexesInRange radius 2 has 19 hexes', () => expect(hexesInRange({ q: 0, r: 0 }, 2)).toHaveLength(19))
test('offsetToAxial odd row shifts', () => {
  expect(offsetToAxial(0, 1)).toEqual({ q: 0, r: 1 })
  expect(offsetToAxial(0, 2)).toEqual({ q: -1, r: 2 })
})
test('pixel round-trip', () => {
  const h = { q: 5, r: -2 }
  const p = hexToPixel(h, 24)
  expect(pixelToHex(p.x + 3, p.y - 2, 24)).toEqual(h)
})
