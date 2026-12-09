import { resolveBattle, type BattleInput } from './battle'
import type { Unit, UnitDef } from './types'

/** "hastati:2,velites" → units t1..tN with full men. */
export function parseArmy(spec: string, defs: Record<string, UnitDef>): Unit[] {
  const out: Unit[] = []
  for (const part of spec.split(',').map(p => p.trim()).filter(Boolean)) {
    const [id, count] = part.split(':') as [string, string | undefined]
    const def = defs[id]
    if (!def) throw new Error(`Unknown unit: ${id}`)
    for (let i = 0; i < Number(count ?? 1); i++) out.push({ id: `t${out.length + 1}`, defId: id, men: def.men })
  }
  return out
}

export interface SeriesStats {
  runs: number
  attackerWins: number
  avgRounds: number
  /** Average % of men lost, per unit definition id. */
  lossPct: { attacker: Record<string, number>; defender: Record<string, number> }
  /** `${defId}:${abilityId}` → battles in which it triggered at least once. */
  abilityBattles: Record<string, number>
}

export function runBattleSeries(input: Omit<BattleInput, 'seed'>, runs: number, baseSeed: number): SeriesStats {
  let attackerWins = 0
  let rounds = 0
  const sums = { attacker: {} as Record<string, number>, defender: {} as Record<string, number> }
  const abilityBattles: Record<string, number> = {}
  for (let i = 0; i < runs; i++) {
    const r = resolveBattle({ ...input, seed: baseSeed + i })
    if (r.winner === 'attacker') attackerWins++
    rounds += r.rounds
    for (const side of ['attacker', 'defender'] as const) {
      const before: Record<string, number> = {}
      const after: Record<string, number> = {}
      for (const o of r[side]) {
        before[o.unit.defId] = (before[o.unit.defId] ?? 0) + o.unit.men
        after[o.unit.defId] = (after[o.unit.defId] ?? 0) + o.menAfter
      }
      for (const id of Object.keys(before)) sums[side][id] = (sums[side][id] ?? 0) + (before[id]! - after[id]!) / before[id]! * 100
    }
    for (const key of Object.keys(r.abilityTriggers)) abilityBattles[key] = (abilityBattles[key] ?? 0) + 1
  }
  const avg = (r: Record<string, number>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v / runs]))
  return {
    runs, attackerWins, avgRounds: runs ? rounds / runs : 0,
    lossPct: { attacker: avg(sums.attacker), defender: avg(sums.defender) }, abilityBattles,
  }
}

export function formatStats(s: SeriesStats, defs: Record<string, UnitDef>): string {
  const name = (id: string) => defs[id]?.name ?? id
  const losses = (r: Record<string, number>) => Object.entries(r).map(([id, v]) => `${name(id)} ${v.toFixed(1)}%`).join(', ')
  const abilities = Object.entries(s.abilityBattles).map(([key, n]) => {
    const [defId, abilityId] = key.split(':') as [string, string]
    const ability = defs[defId]?.abilities?.find(a => a.id === abilityId)?.name ?? abilityId
    return `${ability} (${name(defId)}) in ${n} battles`
  })
  const pct = s.runs ? (s.attackerWins / s.runs * 100).toFixed(1) : '0.0'
  return [
    `Attacker wins ${s.attackerWins} of ${s.runs} (${pct}%), average ${s.avgRounds.toFixed(1)} rounds`,
    `Attacker losses: ${losses(s.lossPct.attacker)}`,
    `Defender losses: ${losses(s.lossPct.defender)}`,
    `Abilities: ${abilities.length ? abilities.join(', ') : 'none'}`,
  ].join('\n')
}
