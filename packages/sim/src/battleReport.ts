import type { BattleInput, BattleResult, Slot, UnitOutcome } from './battle'

export interface BattleReport {
  title: string
  winner: 'attacker' | 'defender'
  rounds: number
  /** Story lines; the last one says how the battle ended. */
  lines: string[]
  /** Attacker first, then defender. */
  sides: { name: string; units: { name: string; before: number; after: number; routed: boolean }[] }[]
  abilities: { name: string; unitName: string; count: number }[]
}

const MAX_EVENT_LINES = 5
const SLOT_WORD: Record<Slot, string> = { left: 'left', centre: 'centre', right: 'right', missile: 'archers', reserve: 'reserve' }

export function battleReport(
  input: BattleInput, result: BattleResult, names: { attacker: string; defender: string; place: string },
  /** Lines placed just before the ending, e.g. about surgeons or the baggage train. */
  extraLines: string[] = [],
): BattleReport {
  const defs = input.unitDefs
  const units = new Map([...input.attacker, ...input.defender].map(u => [u.id, u]))
  const unitName = (id: string) => defs[units.get(id)?.defId ?? '']?.name ?? id

  const eventLines = result.events.map(e => {
    const name = unitName(e.unitId)
    switch (e.kind) {
      case 'flank': return `${name} broke through on the ${SLOT_WORD[e.slot]} and turned on the ${SLOT_WORD[e.target]}.`
      case 'rout': return `${name} broke and fled.`
      case 'ability': {
        const ability = defs[units.get(e.unitId)!.defId]?.abilities?.find(a => a.id === e.abilityId)
        return (ability?.story ?? `${name} used ${e.abilityId}.`).replaceAll('{unit}', name)
      }
    }
  })
  const { attacker, place } = names
  const ending =
    result.endedBy === 'empty' ? `${place} opened its gates.`
    : result.winner === 'attacker' ? `${attacker} took ${place}.`
    : result.endedBy === 'time' ? `${place} held out.`
    : `${attacker} was driven back from ${place}.`

  const side = (name: string, outcomes: UnitOutcome[]) => ({
    name,
    units: outcomes.map(o => ({ name: defs[o.unit.defId]?.name ?? o.unit.defId, before: o.unit.men, after: o.menAfter, routed: o.routed })),
  })
  const abilities = Object.entries(result.abilityTriggers)
    .map(([key, count]) => {
      const [defId, abilityId] = key.split(':') as [string, string]
      const def = defs[defId]
      return { name: def?.abilities?.find(a => a.id === abilityId)?.name ?? abilityId, unitName: def?.name ?? defId, count }
    })
    .sort((x, y) => y.count - x.count)

  return {
    title: `${result.winner === 'attacker' ? 'Victory' : 'Defeat'} at ${place}`,
    winner: result.winner,
    rounds: result.rounds,
    lines: [...eventLines.slice(0, Math.max(0, MAX_EVENT_LINES - extraLines.length)), ...extraLines, ending],
    sides: [side(names.attacker, result.attacker), side(names.defender, result.defender)],
    abilities,
  }
}
