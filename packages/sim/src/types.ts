import type { Hex, HexKey } from './hex'

export type Terrain = 'water' | 'plains' | 'forest' | 'hills' | 'marsh' | 'mountains'
export type RoadTier = 'dirt' | 'paved' | 'highway'
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type Tier = 'village' | 'town' | 'city' | 'large_city' | 'metropolis'
export interface UnitDef {
  id: string
  name: string
  culture: string
  men: number
  gold: number
  upkeep: number
  minTier: Tier
}
export interface Unit { id: string; defId: string; men: number }
export type FogState = 'unexplored' | 'explored' | 'visible'

export interface HexCell { terrain: Terrain; provinceId: string | null }
export interface Settlement { id: string; name: string; hex: Hex; factionId: string; population: number; garrison: Unit[] }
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
export interface Faction { id: string; name: string; culture: string; isPlayer: boolean }
export interface Army { id: string; name: string; factionId: string; hex: Hex; movementLeft: number; units: Unit[] }
export interface GameState {
  version: 2
  turn: number
  year: number
  season: Season
  playerFactionId: string
  /** The player faction's gold. */
  treasury: number
  /** Next number for generated unit and army ids. */
  nextId: number
  unitDefs: Record<string, UnitDef>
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
export type CommandResult = { ok: true; state: GameState } | { ok: false; state: GameState; error: string }
