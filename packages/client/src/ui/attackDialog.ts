import { assaultCheck, cityFoodEaten, effectiveWalls, hexKey, isStarving, siegeCheck, type GameState, type Unit } from 'sim'

export interface AttackDialogInfo {
  cityName: string
  armyName: string
  attacker: { units: number; men: number }
  /** Null when the player can't see the garrison. */
  defender: { units: number; men: number } | null
  /** Wall defense after siege damage. */
  walls: number
  /** Set when this army is besieging this city. */
  siege: { turns: number; food: number; foodPerTurn: number; wallDamage: number; starving: boolean } | null
  /** Why each choice is blocked, or null. */
  attack: string | null
  startSiege: string | null
  withdraw: string | null
}

const strength = (units: Unit[]) => ({ units: units.length, men: units.reduce((sum, u) => sum + u.men, 0) })

/** What the attack dialog shows; null if this army can neither act on this city now nor is besieging it. */
export function attackDialog(state: GameState, armyId: string, settlementId: string): AttackDialogInfo | null {
  const army = state.armies[armyId]
  const city = state.map.settlements.find(s => s.id === settlementId)
  if (!army || !city) return null
  const attack = assaultCheck(state, armyId, settlementId)
  const besieging = city.siege?.armyId === armyId
  if (attack !== null && !besieging) return null
  const visible = state.fog[state.playerFactionId]?.[hexKey(city.hex)] === 'visible'
  return {
    cityName: city.name,
    armyName: army.name,
    attacker: strength(army.units),
    defender: visible ? strength(city.garrison) : null,
    walls: effectiveWalls(state, city),
    siege: besieging
      ? { turns: city.siege!.turns, food: city.siegeFood ?? 0, foodPerTurn: cityFoodEaten(state, city), wallDamage: city.wallDamage ?? 0, starving: isStarving(city) }
      : null,
    attack,
    startSiege: siegeCheck(state, armyId, settlementId),
    withdraw: attack,
  }
}

/**
 * After a move order onto a foreign city: open the attack dialog, or explain why not.
 * The message is null while the army is still on its way (not next to the city yet).
 */
export function attackPrompt(state: GameState, armyId: string, settlementId: string): { open: true } | { open: false; message: string | null } {
  if (attackDialog(state, armyId, settlementId)) return { open: true }
  const error = assaultCheck(state, armyId, settlementId)
  return { open: false, message: error === null || error === 'Not next to the city' ? null : error }
}
