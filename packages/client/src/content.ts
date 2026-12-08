import { createGame, parseMap, type GameState, type Scenario } from 'sim'
import terrain from '../../../data/map/italy/terrain.txt?raw'
import settlements from '../../../data/map/italy/settlements.json'
import roads from '../../../data/map/italy/roads.json'
import scenario from '../../../data/scenarios/rome-270bc.json'

export function createInitialGame(): GameState {
  return createGame(parseMap(terrain, settlements, roads), scenario as Scenario)
}
