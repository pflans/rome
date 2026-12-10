import type { Hex, HexKey } from './hex'
import type { BattleReport } from './battleReport'

export type Terrain = 'water' | 'plains' | 'forest' | 'hills' | 'marsh' | 'mountains'
export type RoadTier = 'dirt' | 'paved' | 'highway'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Tier = 'village' | 'town' | 'city' | 'large_city' | 'metropolis'
export type UnitClass = 'light_infantry' | 'heavy_infantry' | 'spear' | 'missile' | 'cavalry'
export interface AbilityCondition {
  /** Inclusive round range. */
  rounds?: [number, number]
  phase?: 'missile' | 'melee'
  enemyClass?: UnitClass[]
  terrain?: Terrain[]
  flanked?: boolean
}
export interface AbilityModifier { when: AbilityCondition; attack?: number; damageTaken?: number; moraleLoss?: number }
export interface Ability {
  id: string
  name: string
  /** Report line; "{unit}" is replaced by the unit name. */
  story: string
  modifiers: AbilityModifier[]
}
export interface UnitDef {
  id: string
  name: string
  culture: string
  men: number
  gold: number
  upkeep: number
  minTier: Tier
  class: UnitClass
  strength: number
  defense: number
  charge: number
  missile: number
  morale: number
  speed: number
  causesFear?: boolean
  abilities?: Ability[]
}
export interface Unit { id: string; defId: string; men: number }
export type FogState = 'unexplored' | 'explored' | 'visible'

export interface HexCell { terrain: Terrain; provinceId: string | null }
export interface Settlement {
  id: string
  name: string
  hex: Hex
  factionId: string
  population: number
  garrison: Unit[]
  /** Ravaged while state.turn < ravagedUntil: less tax, slower growth. Stays through a change of owner. */
  ravagedUntil?: number
  /** Foraged around while state.turn < foragedUntil: slower growth. */
  foragedUntil?: number
  /** Present while the city is besieged. */
  siege?: { armyId: string; turns: number }
  /** Food left for a siege; set the first time the city is besieged, then kept. */
  siegeFood?: number
  /** Wall defense knocked off by sieges; kept between sieges and repaired slowly. */
  wallDamage?: number
}
export interface Province { id: string; name: string; settlementId: string }
/** Consecutive hexes in `path` are adjacent. */
export interface Road { id: string; tier: RoadTier; path: Hex[] }
export interface MapData {
  cols: number
  rows: number
  cells: Record<HexKey, HexCell>
  settlements: Settlement[]
  provinces: Province[]
  roads: Road[]
}
/** What a camp follower group adds. Effects are named, never the kinds, so the rules stay setting-free. */
export interface FollowerEffect { capacity?: number; heal?: number; siegeWork?: number; battleSurvival?: number }
export interface FollowerDef { id: string; name: string; gold: number; upkeep: number; effect: FollowerEffect }
export interface SupplyRules { terrainFood: Record<Terrain, number>; followers: FollowerDef[] }
export interface Train {
  food: number
  /** Follower def ids, in hiring order. */
  followers: string[]
  /** Food bought from the treasury at the end of last season. */
  bought?: number
}
export type Scar = 'ravaged' | 'foraged'
export interface Faction { id: string; name: string; culture: string; isPlayer: boolean }
export interface Army { id: string; name: string; factionId: string; hex: Hex; movementLeft: number; units: Unit[]; train: Train }
export interface GameState {
  version: 4
  turn: number
  year: number
  season: Season
  playerFactionId: string
  /** The player faction's gold. */
  treasury: number
  /** Next number for generated unit and army ids. */
  nextId: number
  /** State of the seeded generator; every battle advances it. */
  rngSeed: number
  unitDefs: Record<string, UnitDef>
  supply: { terrainFood: Record<Terrain, number>; followers: Record<string, FollowerDef> }
  /** Food on each land hex. */
  food: Record<HexKey, number>
  /** Hexes stripped by foraging or ravaging, until they regrow to their cap. */
  scars: Record<HexKey, Scar>
  map: MapData
  factions: Faction[]
  armies: Record<string, Army>
  /** factionId → hex → fog state */
  fog: Record<string, Record<HexKey, FogState>>
}
export type Command =
  | { type: 'moveArmy'; armyId: string; to: Hex }
  | { type: 'endTurn' }
  | { type: 'recruit'; settlementId: string; unitDefId: string; armyId?: string }
  | { type: 'disband'; armyId: string }
  | { type: 'assault'; armyId: string; settlementId: string }
  | { type: 'siege'; armyId: string; settlementId: string }
  | { type: 'liftSiege'; settlementId: string }
  | { type: 'withdraw'; armyId: string; settlementId: string }
  | { type: 'forage'; armyId: string }
  | { type: 'ravage'; armyId: string }
  | { type: 'hireFollower'; settlementId: string; followerId: string; armyId?: string }
  | { type: 'dismissFollower'; armyId: string; index: number }
export type CommandResult =
  | { ok: true; state: GameState; /** Set when the command fought a battle. */ battle?: BattleReport }
  | { ok: false; state: GameState; error: string }
