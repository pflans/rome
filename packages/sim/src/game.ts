import { offsetToAxial } from './hex'
import { moveArmy } from './movement'
import { updateAllFog } from './fog'
import { applySeasonEconomy } from './economy'
import { disband, recruit } from './recruit'
import { assault, withdraw } from './assault'
import { garrisonDefIds, tierOf } from './city'
import type { Army, Command, CommandResult, Faction, GameState, MapData, Season, Unit, UnitDef } from './types'

export const BASE_MOVEMENT = 24
const START_YEAR = -270
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']

export interface Scenario {
  playerFactionId: string
  /** Starting gold for the player faction (default 0). */
  treasury?: number
  /** Seed for the battle generator (default 1). */
  seed?: number
  factions: Faction[]
  /** `units` are unit definition ids (default none). */
  armies: Array<{ id: string; name: string; factionId: string; col: number; row: number; units?: string[] }>
}

export function createGame(map: MapData, scenario: Scenario, unitDefs: UnitDef[] = []): GameState {
  const defs: Record<string, UnitDef> = {}
  for (const d of unitDefs) defs[d.id] = d
  let nextId = 1
  const makeUnit = (defId: string): Unit => ({ id: `u${nextId++}`, defId, men: defs[defId]!.men })

  const armies: Record<string, Army> = {}
  for (const a of scenario.armies) {
    armies[a.id] = {
      id: a.id, name: a.name, factionId: a.factionId, hex: offsetToAxial(a.col, a.row),
      movementLeft: BASE_MOVEMENT, units: (a.units ?? []).map(makeUnit),
    }
  }
  const settlements = map.settlements.map(s => {
    const faction = scenario.factions.find(f => f.id === s.factionId)
    const ids = !faction || faction.id === scenario.playerFactionId ? [] : garrisonDefIds(faction.culture, tierOf(s.population), unitDefs)
    return { ...s, garrison: ids.map(makeUnit) }
  })
  const fog: GameState['fog'] = {}
  for (const f of scenario.factions) fog[f.id] = {}
  return updateAllFog({
    version: 3,
    turn: 0,
    year: START_YEAR,
    season: 'spring',
    playerFactionId: scenario.playerFactionId,
    treasury: scenario.treasury ?? 0,
    nextId,
    rngSeed: scenario.seed ?? 1,
    unitDefs: defs,
    map: { ...map, settlements },
    factions: scenario.factions,
    armies,
    fog,
  })
}

export function applyCommand(state: GameState, cmd: Command): CommandResult {
  switch (cmd.type) {
    case 'endTurn':
      return { ok: true, state: endTurn(state) }
    case 'moveArmy':
      return moveArmy(state, cmd.armyId, cmd.to)
    case 'recruit':
      return recruit(state, cmd.settlementId, cmd.unitDefId, cmd.armyId)
    case 'disband':
      return disband(state, cmd.armyId)
    case 'assault':
      return assault(state, cmd.armyId, cmd.settlementId, cmd.stance)
    case 'withdraw':
      return withdraw(state, cmd.armyId, cmd.settlementId)
  }
}

function endTurn(base: GameState): GameState {
  const state = applySeasonEconomy(base)
  const next = SEASONS[(SEASONS.indexOf(state.season) + 1) % SEASONS.length]!
  const armies: Record<string, Army> = {}
  for (const [id, a] of Object.entries(state.armies)) armies[id] = { ...a, movementLeft: BASE_MOVEMENT }
  return updateAllFog({
    ...state,
    turn: state.turn + 1,
    season: next,
    year: state.season === 'winter' ? state.year + 1 : state.year,
    armies,
  })
}
