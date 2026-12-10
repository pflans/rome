import { hexKey } from './hex'
import { armyMovement, MAX_FOLLOWERS, trainCapacity } from './supply'
import type { Army, CommandResult, GameState } from './types'

function armyAt(state: GameState, settlementId: string, armyId?: string): Army | undefined {
  const city = state.map.settlements.find(s => s.id === settlementId)!
  const here = (a: Army) => a.factionId === state.playerFactionId && hexKey(a.hex) === hexKey(city.hex)
  if (armyId !== undefined) {
    const a = state.armies[armyId]
    return a && here(a) ? a : undefined
  }
  return Object.values(state.armies).find(here)
}

/** Why this follower group can't be hired here now, or null if it can. */
export function hireCheck(state: GameState, settlementId: string, followerId: string, armyId?: string): string | null {
  const city = state.map.settlements.find(s => s.id === settlementId)
  if (!city) return 'No such city'
  if (city.factionId !== state.playerFactionId) return 'Not your city'
  const def = state.supply.followers[followerId]
  if (!def) return 'No such follower'
  const army = armyAt(state, settlementId, armyId)
  if (!army) return 'No army here'
  if (army.train.followers.length >= MAX_FOLLOWERS) return 'Too many followers'
  if (state.treasury < def.gold) return 'Not enough gold'
  return null
}

export function hireFollower(state: GameState, settlementId: string, followerId: string, armyId?: string): CommandResult {
  const error = hireCheck(state, settlementId, followerId, armyId)
  if (error) return { ok: false, state, error }
  const army = armyAt(state, settlementId, armyId)!
  const grown: Army = { ...army, train: { ...army.train, followers: [...army.train.followers, followerId] } }
  const hired: Army = { ...grown, movementLeft: Math.min(grown.movementLeft, armyMovement(grown)) }
  return { ok: true, state: { ...state, treasury: state.treasury - state.supply.followers[followerId]!.gold, armies: { ...state.armies, [army.id]: hired } } }
}

export function dismissFollower(state: GameState, armyId: string, index: number): CommandResult {
  const army = state.armies[armyId]
  if (!army) return { ok: false, state, error: 'No such army' }
  if (!Number.isInteger(index) || index < 0 || index >= army.train.followers.length) return { ok: false, state, error: 'No such follower' }
  const followers = army.train.followers.filter((_, i) => i !== index)
  const smaller: Army = { ...army, train: { ...army.train, followers } }
  const food = Math.min(army.train.food, trainCapacity(state, smaller))
  return { ok: true, state: { ...state, armies: { ...state.armies, [armyId]: { ...smaller, train: { food, followers } } } } }
}
