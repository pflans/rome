import type { GameState } from 'sim'

export interface ArmyInfo {
  id: string
  name: string
  units: { id: string; name: string; men: number }[]
  totalMen: number
  movementLeft: number
}

export function armyInfo(state: GameState, armyId: string): ArmyInfo | null {
  const army = state.armies[armyId]
  if (!army) return null
  const units = army.units.map(u => ({ id: u.id, name: state.unitDefs[u.defId]!.name, men: u.men }))
  return { id: army.id, name: army.name, units, totalMen: units.reduce((sum, u) => sum + u.men, 0), movementLeft: army.movementLeft }
}
