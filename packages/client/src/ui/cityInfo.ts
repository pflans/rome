import { cityGarrison, hexKey, hireCheck, recruitCheck, tierOf, type GameState, type Tier } from 'sim'

export interface CityInfo {
  id: string
  name: string
  ownerName: string
  culture: string
  tier: Tier
  population: number
  /** Enemy garrison as scouted; null for your own cities, whose garrison is any army standing in them. */
  garrison: { name: string; men: number }[] | null
  /** One row per unit the owner's culture can field; null for cities that are not yours. */
  recruit: { defId: string; name: string; gold: number; men: number; blocked: string | null }[] | null
  /** Seasons left on a ravaged mark; 0 when not ravaged. */
  ravagedSeasons: number
  /** Camp followers for hire; null for cities that are not yours. */
  hire: { followerId: string; name: string; gold: number; blocked: string | null }[] | null
  /** Siege progress when the city is besieged, else null. */
  siege: { turns: number; food: number; wallDamage: number } | null
}

/** What the player may know about a city; null if it is not theirs and not currently in sight. */
export function cityInfo(state: GameState, settlementId: string): CityInfo | null {
  const city = state.map.settlements.find(s => s.id === settlementId)
  if (!city) return null
  const mine = city.factionId === state.playerFactionId
  if (!mine && state.fog[state.playerFactionId]?.[hexKey(city.hex)] !== 'visible') return null
  const owner = state.factions.find(f => f.id === city.factionId)
  const defs = Object.values(state.unitDefs)
  return {
    id: city.id,
    name: city.name,
    ownerName: owner?.name ?? city.factionId,
    culture: owner?.culture ?? 'unknown',
    tier: tierOf(city.population),
    population: city.population,
    garrison: mine ? null : cityGarrison(state, city).map(u => ({ name: state.unitDefs[u.defId]!.name, men: u.men })),
    recruit: mine
      ? defs
          .filter(def => def.culture === owner?.culture)
          .map(def => ({ defId: def.id, name: def.name, gold: def.gold, men: def.men, blocked: recruitCheck(state, city.id, def.id) }))
      : null,
    ravagedSeasons: Math.max(0, (city.ravagedUntil ?? 0) - state.turn),
    siege: city.siege ? { turns: city.siege.turns, food: city.siegeFood ?? 0, wallDamage: city.wallDamage ?? 0 } : null,
    hire: mine
      ? Object.values(state.supply.followers).map(f => ({ followerId: f.id, name: f.name, gold: f.gold, blocked: hireCheck(state, city.id, f.id) }))
      : null,
  }
}
