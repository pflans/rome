import { createGame, parseMap, type GameState, type Scenario, type SupplyRules, type UnitDef } from 'sim'
import terrain from '../../../data/map/italy/terrain.txt?raw'
import settlements from '../../../data/map/italy/settlements.json'
import roads from '../../../data/map/italy/roads.json'
import units from '../../../data/units/units.json'
import scenario from '../../../data/scenarios/rome-270bc.json'
import supply from '../../../data/supply/supply.json'

export function createInitialGame(): GameState {
  return createGame(parseMap(terrain, settlements, roads), scenario as Scenario, units as UnitDef[], supply as SupplyRules)
}
