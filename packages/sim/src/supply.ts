import { hexDistance, hexKey, type Hex } from './hex'
import type { Army, FollowerEffect, GameState, Season, SupplyRules } from './types'

export const BASE_MOVEMENT = 24
export const BASE_TRAIN_CAPACITY = 20
export const FOOD_PRICE = 5
export const STARVE_RATE = 0.1
export const REGROW_SHARE: Record<Season, number> = { spring: 0.25, summer: 0.25, autumn: 0.25, winter: 0 }
export const SETTLEMENT_FOOD_RADIUS = 2
export const SETTLEMENT_FOOD_MULTIPLIER = 2
export const FOLLOWER_MOVEMENT_PENALTY = 2
export const MAX_FOLLOWERS = 4
/** Each repeat of a follower kind adds this share of the one before. */
export const FOLLOWER_DIMINISH = 0.5

export const DEFAULT_SUPPLY: SupplyRules = {
  terrainFood: { water: 0, plains: 6, forest: 3, hills: 3, marsh: 2, mountains: 1 },
  followers: [],
}

/** Most food a hex holds: its terrain's yield, doubled near a settlement. */
export function foodCap(state: GameState, hex: Hex): number {
  const cell = state.map.cells[hexKey(hex)]
  if (!cell) return 0
  const base = state.supply.terrainFood[cell.terrain] ?? 0
  const near = state.map.settlements.some(s => hexDistance(s.hex, hex) <= SETTLEMENT_FOOD_RADIUS)
  return base * (near ? SETTLEMENT_FOOD_MULTIPLIER : 1)
}

/** Sum of one effect over the army's followers; the n-th group of a kind adds half of the one before. */
export function followerTotal(state: GameState, army: Army, field: keyof FollowerEffect): number {
  const seen: Record<string, number> = {}
  let total = 0
  for (const id of army.train.followers) {
    const n = seen[id] ?? 0
    seen[id] = n + 1
    total += (state.supply.followers[id]?.effect[field] ?? 0) * FOLLOWER_DIMINISH ** n
  }
  return total
}

export function trainCapacity(state: GameState, army: Army): number {
  return BASE_TRAIN_CAPACITY + Math.floor(followerTotal(state, army, 'capacity'))
}

export function armyMovement(army: Army): number {
  return BASE_MOVEMENT - FOLLOWER_MOVEMENT_PENALTY * army.train.followers.length
}

export function armyMen(army: Army): number {
  return army.units.reduce((sum, u) => sum + u.men, 0)
}

/** Food an army eats in a season: one per 100 men, rounded up. */
export function foodEaten(army: Army): number {
  return Math.ceil(armyMen(army) / 100)
}
