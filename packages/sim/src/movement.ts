import { hexDistance, hexKey, neighbors, parseHexKey, type Hex, type HexKey } from './hex'
import { updateFog } from './fog'
import type { CommandResult, GameState, RoadTier, Terrain } from './types'

export const TERRAIN_COST: Record<Terrain, number | null> = {
  plains: 4, forest: 6, hills: 6, marsh: 8, mountains: 12, water: null,
}
export const ROAD_COST: Record<RoadTier, number> = { dirt: 3, paved: 2, highway: 1 }
export const WINTER_MULTIPLIER = 2

/** Cost of one step between adjacent hexes; null if `to` is water or off the map. */
export function moveCost(state: GameState, from: Hex, to: Hex): number | null {
  const cell = state.map.cells[hexKey(to)]
  if (!cell) return null
  const terrainCost = TERRAIN_COST[cell.terrain]
  if (terrainCost === null) return null
  const road = roadStepCost(state, from, to)
  const base = road ?? terrainCost
  return state.season === 'winter' ? base * WINTER_MULTIPLIER : base
}

/** Cheapest road cost if from→to are consecutive hexes on some road, else null. */
function roadStepCost(state: GameState, from: Hex, to: Hex): number | null {
  const a = hexKey(from)
  const b = hexKey(to)
  let best: number | null = null
  for (const road of state.map.roads) {
    for (let i = 1; i < road.path.length; i++) {
      const p = hexKey(road.path[i - 1]!)
      const q = hexKey(road.path[i]!)
      if ((p === a && q === b) || (p === b && q === a)) {
        const c = ROAD_COST[road.tier]
        if (best === null || c < best) best = c
      }
    }
  }
  return best
}

/** A* search. `path` excludes `from` and includes `to`. */
export function findPath(state: GameState, from: Hex, to: Hex): { path: Hex[]; cost: number } | null {
  const goal = hexKey(to)
  const start = hexKey(from)
  if (start === goal) return { path: [], cost: 0 }
  const target = state.map.cells[goal]
  if (!target || TERRAIN_COST[target.terrain] === null) return null

  const g: Record<HexKey, number> = { [start]: 0 }
  const cameFrom: Record<HexKey, HexKey> = {}
  const open: { key: HexKey; f: number }[] = [{ key: start, f: hexDistance(from, to) }]
  const closed = new Set<HexKey>()

  while (open.length > 0) {
    let bi = 0
    for (let i = 1; i < open.length; i++) if (open[i]!.f < open[bi]!.f) bi = i
    const { key } = open.splice(bi, 1)[0]!
    if (closed.has(key)) continue
    if (key === goal) {
      const path: Hex[] = []
      for (let k = goal; k !== start; k = cameFrom[k]!) path.unshift(parseHexKey(k))
      return { path, cost: g[goal]! }
    }
    closed.add(key)
    const cur = parseHexKey(key)
    for (const n of neighbors(cur)) {
      const nk = hexKey(n)
      if (closed.has(nk)) continue
      const c = moveCost(state, cur, n)
      if (c === null) continue
      const ng = g[key]! + c
      if (g[nk] === undefined || ng < g[nk]!) {
        g[nk] = ng
        cameFrom[nk] = key
        open.push({ key: nk, f: ng + hexDistance(n, to) })
      }
    }
  }
  return null
}

export function moveArmy(state: GameState, armyId: string, to: Hex): CommandResult {
  const army = state.armies[armyId]
  if (!army) return { ok: false, state, error: 'No such army' }
  const route = findPath(state, army.hex, to)
  if (!route) return { ok: false, state, error: "Can't reach there" }

  let next = state
  let moved = 0
  for (const step of route.path) {
    const current = next.armies[armyId]!
    const c = moveCost(next, current.hex, step)!
    if (c > current.movementLeft) break
    const armies = { ...next.armies, [armyId]: { ...current, hex: step, movementLeft: current.movementLeft - c } }
    next = updateFog({ ...next, armies }, army.factionId)
    moved++
  }
  if (route.path.length > 0 && moved === 0) return { ok: false, state, error: 'No movement left' }
  return { ok: true, state: next }
}
