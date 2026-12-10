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
  if (d.version !== 4) return { ok: false, error: `Unsupported save version ${String(d.version)}` }
  const problem = shapeProblem(d)
  if (problem) return { ok: false, error: `Save is damaged: ${problem}` }
  return { ok: true, state: data as GameState }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const SEASONS = ['spring', 'summer', 'autumn', 'winter']

/** Checks the top-level shape the game relies on; returns what is wrong, or null. */
function shapeProblem(d: Record<string, unknown>): string | null {
  if (typeof d.turn !== 'number' || typeof d.year !== 'number') return 'bad turn or year'
  if (typeof d.treasury !== 'number' || typeof d.nextId !== 'number') return 'bad treasury or id counter'
  if (typeof d.rngSeed !== 'number') return 'bad random seed'
  if (!isObject(d.food) || !isObject(d.scars)) return 'bad food map'
  if (!isObject(d.supply)) return 'bad supply rules'
  if (!isObject(d.unitDefs)) return 'bad unit definitions'
  if (typeof d.season !== 'string' || !SEASONS.includes(d.season)) return 'bad season'
  if (typeof d.playerFactionId !== 'string') return 'bad player faction'
  if (!Array.isArray(d.factions)) return 'bad factions'
  if (!isObject(d.armies)) return 'bad armies'
  if (!isObject(d.fog)) return 'bad fog'
  const m = d.map
  if (!isObject(m)) return 'bad map'
  if (!isObject(m.cells) || !Array.isArray(m.settlements) || !Array.isArray(m.provinces) || !Array.isArray(m.roads)) return 'bad map'
  return null
}
