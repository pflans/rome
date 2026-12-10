import { WALL_DEFENSE } from './battle'
import { garrisonDefIds, tierOf } from './city'
import { hexDistance, hexesInRange, hexKey } from './hex'
import { updateAllFog } from './fog'
import { followerTotal, STARVE_RATE } from './supply'
import { assaultCheck, CAPTURE_POPULATION } from './assault'
import type { CommandResult, GameState, Settlement } from './types'

export const SIEGE_RING_RADIUS = 1
/** Share of the ring's food a city can gather in when a siege starts. */
export const SIEGE_RING_SHARE = 0.5
export const POP_PER_STORE = 500
/** Share of a fresh stock a city's food recovers per season when not besieged. */
export const SIEGE_FOOD_REFILL = 0.25
export const BASE_WALL_DAMAGE = 0.25
export const SIEGE_WORK_DAMAGE = 0.5
export const WALL_REPAIR = 0.25
export const STARVING_MORALE = 0.7
export const SURRENDER_SHARE = 0.5

/** Food a city holds when a fresh siege starts: half the food on and around its hex, plus stores by population. */
export function siegeFoodStock(state: GameState, city: Settlement): number {
  let ring = 0
  for (const h of hexesInRange(city.hex, SIEGE_RING_RADIUS)) ring += state.food[hexKey(h)] ?? 0
  return Math.floor(SIEGE_RING_SHARE * ring) + Math.floor(city.population / POP_PER_STORE)
}

/** Food a besieged city eats in a season: its people and its garrison. */
export function cityFoodEaten(_state: GameState, city: Settlement): number {
  const men = city.garrison.reduce((t, u) => t + u.men, 0)
  return Math.ceil(city.population / 1000) + Math.ceil(men / 100)
}

/** The city's wall defense after siege damage. */
export function effectiveWalls(_state: GameState, city: Settlement): number {
  return Math.max(0, WALL_DEFENSE[tierOf(city.population)] - (city.wallDamage ?? 0))
}

/** Men in the city's garrison at full strength for its tier and owner's culture. */
export function fullGarrisonMen(state: GameState, city: Settlement): number {
  const culture = state.factions.find(f => f.id === city.factionId)?.culture ?? ''
  return garrisonDefIds(culture, tierOf(city.population), Object.values(state.unitDefs))
    .reduce((t, id) => t + state.unitDefs[id]!.men, 0)
}

export function isStarving(city: Settlement): boolean {
  return city.siege !== undefined && (city.siegeFood ?? 1) <= 0
}

/** Why this army can't start a siege of this city now, or null if it can. */
export function siegeCheck(state: GameState, armyId: string, settlementId: string): string | null {
  const error = assaultCheck(state, armyId, settlementId)
  if (error) return error
  if (state.map.settlements.find(s => s.id === settlementId)!.siege) return 'Already under siege'
  return null
}

export function siege(state: GameState, armyId: string, settlementId: string): CommandResult {
  const error = siegeCheck(state, armyId, settlementId)
  if (error) return { ok: false, state, error }
  const settlements = state.map.settlements.map(s => s.id === settlementId
    ? { ...s, siege: { armyId, turns: 0 }, siegeFood: s.siegeFood ?? siegeFoodStock(state, s) }
    : s)
  const army = state.armies[armyId]!
  return { ok: true, state: { ...state, map: { ...state.map, settlements }, armies: { ...state.armies, [armyId]: { ...army, movementLeft: 0 } } } }
}

/** Ends the siege of a city; the city keeps the food and walls it lost. */
export function liftSiege(state: GameState, settlementId: string): CommandResult {
  const city = state.map.settlements.find(s => s.id === settlementId)
  if (!city) return { ok: false, state, error: 'No such city' }
  if (!city.siege) return { ok: false, state, error: 'Not under siege' }
  if (state.armies[city.siege.armyId]?.factionId !== state.playerFactionId) return { ok: false, state, error: 'Not your siege' }
  return { ok: true, state: endSieges(state, s => s.id === settlementId) }
}

/** Removes the siege from every city matching `which`, keeping its progress. */
export function endSieges(state: GameState, which: (s: Settlement) => boolean): GameState {
  if (!state.map.settlements.some(s => s.siege && which(s))) return state
  const settlements = state.map.settlements.map(s => {
    if (!s.siege || !which(s)) return s
    const { siege: _ended, ...rest } = s
    return rest
  })
  return { ...state, map: { ...state.map, settlements } }
}

/**
 * End of season, after supply: each siege runs its clocks (food, then starvation; walls), a starving city with a weak
 * garrison surrenders, and sieges whose army is gone or no longer next to the city end. Cities not under siege refill
 * their siege food and repair their walls slowly.
 */
export function applySeasonSieges(state: GameState): GameState {
  let armies = state.armies
  const settlements = state.map.settlements.map(city => {
    let s = city
    if (s.siege) {
      const army = armies[s.siege.armyId]
      if (!army || hexDistance(army.hex, s.hex) !== 1) {
        const { siege: _ended, ...rest } = s
        s = rest
      }
    }
    if (!s.siege) {
      const next = { ...s }
      if (s.siegeFood !== undefined) {
        const stock = siegeFoodStock(state, s)
        next.siegeFood = Math.min(stock, s.siegeFood + Math.ceil(SIEGE_FOOD_REFILL * stock))
      }
      if (s.wallDamage !== undefined) next.wallDamage = Math.max(0, s.wallDamage - WALL_REPAIR)
      return next
    }
    const besieger = armies[s.siege.armyId]!
    const food = s.siegeFood ?? siegeFoodStock(state, s)
    const garrison = food <= 0
      ? s.garrison.map(u => ({ ...u, men: u.men - Math.max(1, Math.floor(u.men * STARVE_RATE)) })).filter(u => u.men > 0)
      : s.garrison
    const walls = WALL_DEFENSE[tierOf(s.population)]
    const wallDamage = Math.min(walls, (s.wallDamage ?? 0) + BASE_WALL_DAMAGE + SIEGE_WORK_DAMAGE * followerTotal(state, besieger, 'siegeWork'))
    const fed = { ...s, garrison, wallDamage, siege: { ...s.siege, turns: s.siege.turns + 1 } }
    const next = { ...fed, siegeFood: Math.max(0, food - cityFoodEaten(state, fed)) }
    const garrisonMen = garrison.reduce((t, u) => t + u.men, 0)
    if (isStarving(next) && garrisonMen < SURRENDER_SHARE * fullGarrisonMen(state, next)) {
      armies = { ...armies, [besieger.id]: { ...besieger, hex: s.hex, movementLeft: 0 } }
      const { siege: _ended, ...rest } = next
      return { ...rest, factionId: besieger.factionId, population: Math.floor(s.population * CAPTURE_POPULATION), garrison: [] }
    }
    return next
  })
  return updateAllFog({ ...state, armies, map: { ...state.map, settlements } })
}
