import { test, expect } from 'vitest'
import { hexKey, offsetToAxial, neighbors } from '../src/hex'
import { validateMap } from '../src/map/load'
import { parseMap } from '../src/map/parse'
import { tinyMap } from './fixtures'

const at = (col: number, row: number) => hexKey(offsetToAxial(col, row))

test('parses terrain dimensions and water', () => {
  const m = tinyMap()
  expect(m.cols).toBe(8)
  expect(m.rows).toBe(6)
  expect(Object.keys(m.cells)).toHaveLength(48)
  expect(m.cells[at(7, 3)]!.terrain).toBe('water')
  expect(m.cells[at(2, 1)]!.terrain).toBe('mountains')
  expect(m.cells[at(0, 0)]!.terrain).toBe('plains')
})

test('water hexes have no province', () => {
  expect(tinyMap().cells[at(7, 0)]!.provinceId).toBeNull()
})

test('every land hex gets nearest settlement province', () => {
  const m = tinyMap()
  for (const n of neighbors(offsetToAxial(1, 2))) expect(m.cells[hexKey(n)]!.provinceId).toBe('a')
  expect(m.cells[at(6, 5)]!.provinceId).toBe('b')
  expect(m.provinces).toEqual([
    { id: 'a', name: 'Alba', settlementId: 'a' },
    { id: 'b', name: 'Bova', settlementId: 'b' },
  ])
})

test('ties go to the settlement listed first', () => {
  // (3,2) is distance 2 from a at (1,2) and from b at (5,2)
  expect(tinyMap().cells[at(3, 2)]!.provinceId).toBe('a')
})

test('settlement hex belongs to its own province', () => {
  const m = tinyMap()
  for (const s of m.settlements) expect(m.cells[hexKey(s.hex)]!.provinceId).toBe(s.id)
})

test('land unreachable by land has no province', () => {
  const m = parseMap('..~.\n..~.\n', [{ id: 'a', name: 'Alba', col: 0, row: 0, factionId: 'romans', population: 1 }], [])
  expect(m.cells[at(3, 0)]!.provinceId).toBeNull()
  expect(m.cells[at(1, 1)]!.provinceId).toBe('a')
})

test('validateMap flags settlement on water', () => {
  const m = tinyMap()
  m.settlements[0]!.hex = offsetToAxial(7, 2)
  expect(validateMap(m).join('\n')).toContain('on water')
})

test('validateMap flags non-adjacent road step', () => {
  const m = tinyMap()
  m.roads[0]!.path.splice(2, 1)
  expect(validateMap(m).join('\n')).toContain('not adjacent')
})

test('validateMap flags duplicate settlement ids', () => {
  const m = tinyMap()
  m.settlements[1]!.id = 'a'
  expect(validateMap(m).join('\n')).toContain('duplicate')
})

test('tiny fixture is valid', () => expect(validateMap(tinyMap())).toEqual([]))
