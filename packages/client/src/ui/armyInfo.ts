import { foodEaten, forageCheck, ravageCheck, trainCapacity, type GameState } from 'sim'

export interface ArmyInfo {
  id: string
  name: string
  units: { id: string; name: string; men: number }[]
  totalMen: number
  movementLeft: number
  food: number
  capacity: number
  /** Food bought from the treasury at the end of last season. */
  bought: number
  /** Whole seasons the train lasts; null when the army eats nothing. */
  seasonsLeft: number | null
  followers: { index: number; name: string }[]
  /** Why Forage / Ravage is not allowed now, or null. */
  forage: string | null
  ravage: string | null
  /** Name of the city this army besieges, or null. */
  besieging: string | null
}

export function armyInfo(state: GameState, armyId: string): ArmyInfo | null {
  const army = state.armies[armyId]
  if (!army) return null
  const units = army.units.map(u => ({ id: u.id, name: state.unitDefs[u.defId]!.name, men: u.men }))
  const eats = foodEaten(army)
  return {
    id: army.id,
    name: army.name,
    units,
    totalMen: units.reduce((sum, u) => sum + u.men, 0),
    movementLeft: army.movementLeft,
    food: army.train.food,
    bought: army.train.bought ?? 0,
    capacity: trainCapacity(state, army),
    seasonsLeft: eats === 0 ? null : Math.floor(army.train.food / eats),
    followers: army.train.followers.map((id, index) => ({ index, name: state.supply.followers[id]?.name ?? id })),
    forage: forageCheck(state, armyId),
    ravage: ravageCheck(state, armyId),
    besieging: state.map.settlements.find(s => s.siege?.armyId === armyId)?.name ?? null,
  }
}
