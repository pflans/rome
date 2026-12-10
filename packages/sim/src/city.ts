import { hexKey } from './hex'
import type { GameState, Season, Settlement, Tier, Unit, UnitDef } from './types'

export const TIER_ORDER: Tier[] = ['village', 'town', 'city', 'large_city', 'metropolis']
export const TIER_MIN: Record<Tier, number> = { village: 0, town: 2000, city: 6000, large_city: 12000, metropolis: 20000 }

export function tierOf(population: number): Tier {
  let tier: Tier = 'village'
  for (const t of TIER_ORDER) if (population >= TIER_MIN[t]) tier = t
  return tier
}

/** Towns and above have walls. */
export function hasWalls(tier: Tier): boolean {
  return tier !== 'village'
}

/** An army holds at most this many units. */
export const ARMY_MAX_UNITS = 8

export const POPULATION_CAP = 30000
export const SEASON_GROWTH: Record<Season, number> = { spring: 0.012, summer: 0.012, autumn: 0.006, winter: 0.002 }

/** Logistic growth toward the cap; never shrinks a city. */
export function growPopulation(population: number, season: Season): number {
  if (population >= POPULATION_CAP) return population
  const grown = Math.floor(population + population * SEASON_GROWTH[season] * (1 - population / POPULATION_CAP))
  return Math.max(population, grown)
}

export const TAX_RATE = 0.02
export const AUTUMN_TAX_MULTIPLIER = 1.5

export function taxFor(population: number, season: Season): number {
  return Math.floor(population * TAX_RATE * (season === 'autumn' ? AUTUMN_TAX_MULTIPLIER : 1))
}

/** Def ids of a city's garrison: one more unit per tier, cycling through its culture's roster. */
export function garrisonDefIds(culture: string, tier: Tier, defs: UnitDef[]): string[] {
  const roster = defs.filter(d => d.culture === culture)
  if (roster.length === 0) return []
  const count = TIER_ORDER.indexOf(tier) + 2
  return Array.from({ length: count }, (_, i) => roster[i % roster.length]!.id)
}

/**
 * Units defending a city: its stored garrison (independents) plus every unit of the owner's armies standing in it.
 * An army on its own city's hex counts as that city's garrison automatically.
 */
export function cityGarrison(state: GameState, city: Settlement): Unit[] {
  const here = hexKey(city.hex)
  const stationed = Object.values(state.armies)
    .filter(a => a.factionId === city.factionId && hexKey(a.hex) === here)
    .flatMap(a => a.units)
  return [...city.garrison, ...stationed]
}
