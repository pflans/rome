import { hexKey, hexesInRange, type HexKey } from './hex'
import type { FogState, GameState } from './types'

export const ARMY_SIGHT = 3
export const SETTLEMENT_SIGHT = 2

export function visibleHexes(state: GameState, factionId: string): Set<HexKey> {
  const out = new Set<HexKey>()
  const reveal = (center: { q: number; r: number }, radius: number) => {
    for (const h of hexesInRange(center, radius)) {
      const k = hexKey(h)
      if (state.map.cells[k]) out.add(k)
    }
  }
  for (const a of Object.values(state.armies)) if (a.factionId === factionId) reveal(a.hex, ARMY_SIGHT)
  for (const s of state.map.settlements) if (s.factionId === factionId) reveal(s.hex, SETTLEMENT_SIGHT)
  return out
}

/** Visible now → 'visible'; visible before but not now → 'explored'; never seen → 'unexplored'. */
export function updateFog(state: GameState, factionId: string): GameState {
  const visible = visibleHexes(state, factionId)
  const prev = state.fog[factionId] ?? {}
  const next: Record<HexKey, FogState> = {}
  for (const k of Object.keys(state.map.cells)) {
    const was = prev[k] ?? 'unexplored'
    next[k] = visible.has(k) ? 'visible' : was === 'visible' ? 'explored' : was
  }
  return { ...state, fog: { ...state.fog, [factionId]: next } }
}

export function updateAllFog(state: GameState): GameState {
  return state.factions.reduce((s, f) => updateFog(s, f.id), state)
}
