import { hexDistance, hexKey, parseHexKey, type Hex } from './hex'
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

/**
 * End of season, after the economy: every army eats (starving if its train is short), smiths heal,
 * the player's armies next to their own cities refill from the treasury, then the land regrows.
 */
export function applySeasonSupply(state: GameState): GameState {
  let treasury = state.treasury
  const armies: Record<string, Army> = {}
  for (const [id, army] of Object.entries(state.armies)) {
    const need = foodEaten(army)
    const canBuy = army.factionId === state.playerFactionId
      && state.map.settlements.some(s => s.factionId === army.factionId && hexDistance(s.hex, army.hex) <= 1)
    const buy = (amount: number) => {
      const n = Math.max(0, Math.min(amount, Math.floor(treasury / FOOD_PRICE)))
      treasury -= n * FOOD_PRICE
      return n
    }
    let units = army.units
    let food = army.train.food
    let bought = 0
    // At home, buy what this season's meal is short of before eating, so an army in its own city never starves.
    if (canBuy && food < need) {
      const n = buy(need - food)
      food += n
      bought += n
    }
    const starved = food < need
    if (starved) {
      food = 0
      units = units.map(u => ({ ...u, men: u.men - Math.max(1, Math.floor(u.men * STARVE_RATE)) })).filter(u => u.men > 0)
    } else {
      food -= need
    }
    if (units.length === 0 && army.units.length > 0) continue
    const heal = followerTotal(state, army, 'heal')
    if (heal > 0 && !starved) {
      units = units.map(u => {
        const full = state.unitDefs[u.defId]!.men
        return u.men < full ? { ...u, men: Math.min(full, u.men + Math.floor(full * heal)) } : u
      })
    }
    const fed: Army = { ...army, units }
    if (canBuy) {
      const n = buy(trainCapacity(state, fed) - food)
      food += n
      bought += n
    }
    armies[id] = { ...fed, train: { ...army.train, food, bought } }
  }
  const foodMap: GameState['food'] = {}
  const scars: GameState['scars'] = {}
  for (const [k, amount] of Object.entries(state.food)) {
    const cap = foodCap(state, parseHexKey(k))
    const grown = Math.min(cap, amount + Math.ceil(cap * REGROW_SHARE[state.season]))
    foodMap[k] = grown
    const scar = state.scars[k]
    if (scar && grown < cap) scars[k] = scar
  }
  return { ...state, treasury, armies, food: foodMap, scars }
}

/** Gold the player's armies next to their own cities will spend on food at the end of this season (not capped by the treasury). */
export function expectedFoodCost(state: GameState): number {
  let total = 0
  for (const a of Object.values(state.armies)) {
    if (a.factionId !== state.playerFactionId) continue
    if (!state.map.settlements.some(s => s.factionId === a.factionId && hexDistance(s.hex, a.hex) <= 1)) continue
    total += Math.max(0, trainCapacity(state, a) - a.train.food + foodEaten(a)) * FOOD_PRICE
  }
  return total
}
