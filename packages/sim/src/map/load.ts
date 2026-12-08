import { hexDistance, hexKey } from '../hex'
import type { MapData } from '../types'

/** Returns error messages; an empty array means the map is valid. */
export function validateMap(m: MapData): string[] {
  const errors: string[] = []
  const terrainAt = (h: { q: number; r: number }) => m.cells[hexKey(h)]?.terrain

  const seen = new Set<string>()
  for (const s of m.settlements) {
    if (seen.has(s.id)) errors.push(`duplicate settlement id '${s.id}'`)
    seen.add(s.id)
    const t = terrainAt(s.hex)
    if (t === undefined) errors.push(`settlement '${s.id}' is off the map`)
    else if (t === 'water') errors.push(`settlement '${s.id}' is on water`)
  }

  const roadIds = new Set<string>()
  for (const road of m.roads) {
    if (roadIds.has(road.id)) errors.push(`duplicate road id '${road.id}'`)
    roadIds.add(road.id)
    if (road.path.length < 2) errors.push(`road '${road.id}' has fewer than 2 hexes`)
    road.path.forEach((h, i) => {
      const t = terrainAt(h)
      if (t === undefined) errors.push(`road '${road.id}' hex ${i} is off the map`)
      else if (t === 'water') errors.push(`road '${road.id}' hex ${i} is on water`)
      const prev = road.path[i - 1]
      if (prev && hexDistance(prev, h) !== 1) errors.push(`road '${road.id}' hexes ${i - 1} and ${i} are not adjacent`)
    })
  }
  return errors
}
