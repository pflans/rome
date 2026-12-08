import { offsetToAxial } from './hex'
import { moveArmy } from './movement'
import { updateAllFog } from './fog'
import type { Army, Command, CommandResult, Faction, GameState, MapData, Season } from './types'

export const BASE_MOVEMENT = 24
const START_YEAR = -270
const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter']

export interface Scenario {
  playerFactionId: string
  factions: Faction[]
  armies: Array<{ id: string; name: string; factionId: string; col: number; row: number }>
}

export function createGame(map: MapData, scenario: Scenario): GameState {
  const armies: Record<string, Army> = {}
  for (const a of scenario.armies) {
    armies[a.id] = { id: a.id, name: a.name, factionId: a.factionId, hex: offsetToAxial(a.col, a.row), movementLeft: BASE_MOVEMENT }
  }
  const fog: GameState['fog'] = {}
  for (const f of scenario.factions) fog[f.id] = {}
  return updateAllFog({
    version: 1,
    turn: 0,
    year: START_YEAR,
    season: 'spring',
    playerFactionId: scenario.playerFactionId,
    map,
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
  }
}

function endTurn(state: GameState): GameState {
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
