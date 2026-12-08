import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseMap } from '../src/map/parse'

const dir = fileURLToPath(new URL('./fixtures/tiny/', import.meta.url))
const read = (f: string) => readFileSync(dir + f, 'utf8')

export function tinyMap() {
  return parseMap(read('terrain.txt'), JSON.parse(read('settlements.json')), JSON.parse(read('roads.json')))
}

export const tinyScenario = {
  playerFactionId: 'romans',
  factions: [
    { id: 'romans', name: 'Rome', culture: 'roman', isPlayer: true },
    { id: 'carthage', name: 'Carthage', culture: 'punic', isPlayer: false },
  ],
  armies: [
    { id: 'legio1', name: 'Legio I', factionId: 'romans', col: 1, row: 2 },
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
