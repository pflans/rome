import { growPopulation, taxFor } from './city'
import type { Army, GameState, Unit } from './types'

export const DESERTION_RATE = 0.1

/** Tax the player's cities pay this season. */
export function seasonIncome(state: GameState): number {
  return state.map.settlements
    .filter(s => s.factionId === state.playerFactionId)
    .reduce((sum, s) => sum + taxFor(s.population, state.season), 0)
}

/** Upkeep the player's units cost this season. */
export function seasonUpkeep(state: GameState): number {
  let total = 0
  for (const a of Object.values(state.armies)) {
    if (a.factionId !== state.playerFactionId) continue
    for (const u of a.units) total += state.unitDefs[u.defId]!.upkeep
  }
  return total
}

/** End-of-season bookkeeping: pay and charge the treasury, grow every city, desert if broke. */
export function applySeasonEconomy(state: GameState): GameState {
  const net = state.treasury + seasonIncome(state) - seasonUpkeep(state)
  const settlements = state.map.settlements.map(s => ({ ...s, population: growPopulation(s.population, state.season) }))
  const next: GameState = { ...state, treasury: Math.max(0, net), map: { ...state.map, settlements } }
  return net < 0 ? desert(next) : next
}

function desert(state: GameState): GameState {
  const armies: Record<string, Army> = {}
  for (const [id, a] of Object.entries(state.armies)) {
    if (a.factionId !== state.playerFactionId) {
      armies[id] = a
      continue
    }
    const units: Unit[] = a.units
      .map(u => ({ ...u, men: u.men - Math.max(1, Math.floor(u.men * DESERTION_RATE)) }))
      .filter(u => u.men > 0)
    if (units.length > 0) armies[id] = { ...a, units }
  }
  return { ...state, armies }
}
