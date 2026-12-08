import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseMap } from '../src/map/parse'

const dir = fileURLToPath(new URL('./fixtures/tiny/', import.meta.url))
const read = (f: string) => readFileSync(dir + f, 'utf8')

export function tinyMap() {
  return parseMap(read('terrain.txt'), JSON.parse(read('settlements.json')), JSON.parse(read('roads.json')))
}
