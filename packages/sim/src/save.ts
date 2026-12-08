import type { GameState } from './types'

export function serialize(state: GameState): string {
  return JSON.stringify(state)
}

export function deserialize(text: string): { ok: true; state: GameState } | { ok: false; error: string } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'Save is not valid JSON' }
  }
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'Save is not a game' }
  const d = data as Record<string, unknown>
  if (d.version !== 1) return { ok: false, error: `Unsupported save version ${String(d.version)}` }
  for (const field of ['map', 'armies', 'season']) {
    if (!(field in d)) return { ok: false, error: `Save is missing '${field}'` }
  }
  return { ok: true, state: data as GameState }
}
