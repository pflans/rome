import { findPath, moveCost, type GameState, type Hex } from 'sim'

export interface PathPreview {
  path: Hex[]
  /** How many hexes of `path` the army can reach this turn. */
  reachable: number
  cost: number
}

export function planPreview(state: GameState, armyId: string, to: Hex): PathPreview | null {
  const army = state.armies[armyId]
  if (!army) return null
  const route = findPath(state, army.hex, to)
  if (!route) return null
  let left = army.movementLeft
  let from = army.hex
  let reachable = 0
  for (const step of route.path) {
    const c = moveCost(state, from, step)!
    if (c > left) break
    left -= c
    from = step
    reachable++
  }
  return { path: route.path, reachable, cost: route.cost }
}
