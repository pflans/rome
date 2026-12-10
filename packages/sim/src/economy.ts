import { growPopulation, taxFor } from './city'
import type { Army, GameState, Settlement, Unit } from './types'

export const DESERTION_RATE = 0.1
export const RAVAGED_TAX_MULTIPLIER = 0.5
export const MARKED_GROWTH_MULTIPLIER = 0.5

const ravaged = (state: GameState, s: Settlement) => state.turn < (s.ravagedUntil ?? 0)
const foraged = (state: GameState, s: Settlement) => state.turn < (s.foragedUntil ?? 0)

/** A city's tax this season; halved while it is ravaged, whoever owns it now. */
export function settlementTax(state: GameState, s: Settlement): number {
  const tax = taxFor(s.population, state.season)
  return ravaged(state, s) ? Math.floor(tax * RAVAGED_TAX_MULTIPLIER) : tax
}

function grow(state: GameState, s: Settlement): number {
  if (s.siege) return s.population
  const grown = growPopulation(s.population, state.season)
  if (!ravaged(state, s) && !foraged(state, s)) return grown
  return s.population + Math.floor((grown - s.population) * MARKED_GROWTH_MULTIPLIER)
}

/** Tax the player's cities pay this season. */
export function seasonIncome(state: GameState): number {
  return state.map.settlements
    .filter(s => s.factionId === state.playerFactionId)
    .reduce((sum, s) => sum + settlementTax(state, s), 0)
}

/** Upkeep the player's units cost this season. */
export function seasonUpkeep(state: GameState): number {
  let total = 0
  for (const a of Object.values(state.armies)) {
    if (a.factionId !== state.playerFactionId) continue
    for (const u of a.units) total += state.unitDefs[u.defId]!.upkeep
    for (const f of a.train.followers) total += state.supply.followers[f]?.upkeep ?? 0
  }
  return total
}

/** End-of-season bookkeeping: pay and charge the treasury, grow every city, desert if broke. */
export function applySeasonEconomy(state: GameState): GameState {
  const net = state.treasury + seasonIncome(state) - seasonUpkeep(state)
  const settlements = state.map.settlements.map(s => ({ ...s, population: grow(state, s) }))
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
