import { resolveBattle, type BattleInput } from './battle'
import { battleReport } from './battleReport'
import { updateAllFog, updateFog } from './fog'
import { hexDistance, hexKey, neighbors, type Hex } from './hex'
import { isForeignSettlement, moveCost } from './movement'
import { followerTotal } from './supply'
import { effectiveWalls, endSieges, isStarving, STARVING_MORALE } from './siege'
import type { Army, CommandResult, GameState } from './types'

/** Population a captured city keeps. */
export const CAPTURE_POPULATION = 0.85
/** Surgeons can never save more than this share of the men lost. */
export const MAX_BATTLE_SURVIVAL = 0.9

/** Why this army can't assault this city now, or null if it can. */
export function assaultCheck(state: GameState, armyId: string, settlementId: string): string | null {
  const army = state.armies[armyId]
  if (!army) return 'No such army'
  if (army.factionId !== state.playerFactionId) return 'Not your army'
  const city = state.map.settlements.find(s => s.id === settlementId)
  if (!city) return 'No such city'
  if (city.factionId === army.factionId) return 'Already yours'
  if (hexDistance(army.hex, city.hex) !== 1) return 'Not next to the city'
  if (army.units.length === 0) return 'No units'
  if (army.movementLeft <= 0) return 'No movement left'
  return null
}

export function assault(state: GameState, armyId: string, settlementId: string): CommandResult {
  const error = assaultCheck(state, armyId, settlementId)
  if (error) return { ok: false, state, error }
  const army = state.armies[armyId]!
  const city = state.map.settlements.find(s => s.id === settlementId)!
  const input: BattleInput = {
    attacker: army.units, defender: city.garrison, unitDefs: state.unitDefs,
    terrain: state.map.cells[hexKey(city.hex)]!.terrain,
    wallBonus: effectiveWalls(state, city), seed: state.rngSeed,
    defenderMorale: isStarving(city) ? STARVING_MORALE : 1,
    trains: { attacker: army.train },
  }
  const result = resolveBattle(input)
  const won = result.winner === 'attacker'
  const survival = Math.min(MAX_BATTLE_SURVIVAL, followerTotal(state, army, 'battleSurvival'))
  let saved = 0
  const survivors = result.attacker.filter(o => o.menAfter > 0).map(o => {
    const men = Math.min(o.unit.men, o.menAfter + Math.floor((o.unit.men - o.menAfter) * survival))
    saved += men - o.menAfter
    return { ...o.unit, men }
  })
  const extraLines: string[] = []
  if (saved > 0) extraLines.push(`Surgeons saved ${saved} men.`)
  if (survivors.length === 0) extraLines.push('The baggage train was taken.')
  const { [armyId]: _old, ...armies } = state.armies
  if (survivors.length > 0) armies[armyId] = { ...army, units: survivors, movementLeft: 0, hex: won ? city.hex : army.hex }
  const settlements = state.map.settlements.map(s => {
    if (s.id !== city.id) return s
    if (won) {
      const { siege: _ended, ...rest } = s
      return { ...rest, factionId: army.factionId, population: Math.floor(s.population * CAPTURE_POPULATION), garrison: [] }
    }
    return { ...s, garrison: result.defender.filter(o => o.menAfter > 0).map(o => ({ ...o.unit, men: o.menAfter })) }
  })
  const fought: GameState = { ...state, rngSeed: result.seed, armies, map: { ...state.map, settlements } }
  // An army wiped out in the assault ends any siege it was holding.
  const next = updateAllFog(survivors.length === 0 ? endSieges(fought, s => s.siege?.armyId === armyId) : fought)
  const battle = battleReport(input, result, { attacker: army.name, defender: `Garrison of ${city.name}`, place: city.name }, extraLines)
  return { ok: true, state: next, battle }
}

/** Falls back from the city, one hex at a time, each step farther from it, while movement lasts. */
export function withdraw(state: GameState, armyId: string, settlementId: string): CommandResult {
  const error = assaultCheck(state, armyId, settlementId)
  if (error) return { ok: false, state, error }
  const army = state.armies[armyId]!
  const city = state.map.settlements.find(s => s.id === settlementId)!
  let hex: Hex = army.hex
  let left = army.movementLeft
  let steps = 0
  for (;;) {
    let best: { hex: Hex; cost: number } | null = null
    for (const n of neighbors(hex)) {
      const cost = moveCost(state, hex, n)
      if (cost === null || cost > left) continue
      if (hexDistance(n, city.hex) <= hexDistance(hex, city.hex)) continue
      if (isForeignSettlement(state, n, army.factionId)) continue
      if (!best || cost < best.cost) best = { hex: n, cost }
    }
    if (!best) break
    hex = best.hex
    left -= best.cost
    steps++
  }
  if (steps === 0) return { ok: false, state, error: 'Nowhere to withdraw' }
  const moved: Army = { ...army, hex, movementLeft: left }
  const fallenBack = endSieges({ ...state, armies: { ...state.armies, [armyId]: moved } }, s => s.siege?.armyId === armyId)
  return { ok: true, state: updateFog(fallenBack, army.factionId) }
}
