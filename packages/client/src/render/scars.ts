import { parseHexKey, type GameState, type Hex, type Scar } from 'sim'

/** Scarred hexes the player has explored or can see, in map order. */
export function visibleScars(state: GameState): { hex: Hex; scar: Scar }[] {
  const fog = state.fog[state.playerFactionId] ?? {}
  return Object.entries(state.scars)
    .filter(([k]) => (fog[k] ?? 'unexplored') !== 'unexplored')
    .map(([k, scar]) => ({ hex: parseHexKey(k), scar }))
}
