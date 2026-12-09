import { assaultCheck, hasWalls, hexKey, tierOf, type GameState, type Unit } from 'sim'

export interface AssaultInfo {
  cityName: string
  armyName: string
  attacker: { units: number; men: number }
  /** Null when the player can't see the garrison. */
  defender: { units: number; men: number } | null
  walls: boolean
}

const strength = (units: Unit[]) => ({ units: units.length, men: units.reduce((sum, u) => sum + u.men, 0) })

/** What the stance dialog shows; null if this army can't assault this city now. */
export function assaultInfo(state: GameState, armyId: string, settlementId: string): AssaultInfo | null {
  if (assaultCheck(state, armyId, settlementId) !== null) return null
  const army = state.armies[armyId]!
  const city = state.map.settlements.find(s => s.id === settlementId)!
  const visible = state.fog[state.playerFactionId]?.[hexKey(city.hex)] === 'visible'
  return {
    cityName: city.name,
    armyName: army.name,
    attacker: strength(army.units),
    defender: visible ? strength(city.garrison) : null,
    walls: hasWalls(tierOf(city.population)),
  }
}
