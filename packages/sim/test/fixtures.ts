import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseMap } from '../src/map/parse'
import type { UnitDef } from '../src/types'

const dir = fileURLToPath(new URL('./fixtures/tiny/', import.meta.url))
const read = (f: string) => readFileSync(dir + f, 'utf8')

export function tinyMap() {
  return parseMap(read('terrain.txt'), JSON.parse(read('settlements.json')), JSON.parse(read('roads.json')))
}

/** Neutral combat stats for test unit definitions. */
export const COMBAT = { class: 'heavy_infantry', strength: 5, defense: 5, charge: 0, missile: 0, morale: 60, speed: 4 } as const

export const tinyUnitDefs: UnitDef[] = [
  { id: 'hastati', name: 'Hastati', culture: 'roman', men: 300, gold: 400, upkeep: 30, minTier: 'town', ...COMBAT },
  { id: 'velites', name: 'Velites', culture: 'roman', men: 150, gold: 150, upkeep: 15, minTier: 'village', ...COMBAT },
]

export const tinyScenario = {
  playerFactionId: 'romans',
  treasury: 1000,
  factions: [
    { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
    { id: 'carthage', name: 'Carthage', culture: 'punic', isPlayer: false },
  ],
  armies: [
    { id: 'legio1', name: 'Legio I', factionId: 'romans', col: 1, row: 2, units: ['hastati', 'hastati'] },
    { id: 'punic1', name: 'Punic host', factionId: 'carthage', col: 5, row: 2 },
  ],
}

export function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.values(o).forEach(deepFreeze)
    Object.freeze(o)
  }
  return o
}
