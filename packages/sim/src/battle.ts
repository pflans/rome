import type { Terrain, Tier, Train, Unit, UnitClass, UnitDef } from './types'
import { nextRandom } from './rng'

export type Slot = 'left' | 'centre' | 'right' | 'missile' | 'reserve'
export type Phase = 'missile' | 'melee'
export const SLOTS: Slot[] = ['left', 'centre', 'right', 'missile', 'reserve']

export const MAX_ROUNDS = 12
export const KILL_SCALE = 1.25
/** Roll factor is 1 − ROLL_SPREAD/2 + ROLL_SPREAD × roll (centred on 1). */
export const ROLL_SPREAD = 0.6
export const FLANK_DAMAGE = 1.3
/** Every blow in a battle hits this much harder: armies that seek battle fight hard. */
export const ATTACK_DAMAGE = 1.15
/** Extra damage for the attacking side in round 1. */
export const ATTACK_FIRST_ROUND = 1.25
export const MORALE_PER_LOSS = 1.5
export const FLANK_MORALE = 10
export const OUTNUMBERED_MORALE = 5
export const FEAR_MORALE = 5
export const ROUT_LOSS = 0.2
export const PANIC_MORALE = 15
/** Each unit starts at morale × (1 − MORALE_SPREAD/2 + MORALE_SPREAD × roll). */
export const MORALE_SPREAD = 0.5
export const WALL_DEFENSE: Record<Tier, number> = { village: 0, town: 2, city: 3, large_city: 4, metropolis: 5 }

type Table = Partial<Record<UnitClass, Partial<Record<UnitClass, number>>>>
export const MELEE_MATCHUP: Table = {
  spear: { cavalry: 1.6 },
  cavalry: { spear: 0.5, missile: 1.8, light_infantry: 1.2 },
  heavy_infantry: { light_infantry: 1.4, missile: 1.3 },
  light_infantry: { heavy_infantry: 0.8 },
}
export const MISSILE_MATCHUP: Table = {
  missile: { heavy_infantry: 1.4, spear: 1.2, cavalry: 0.7 },
}

export function matchup(phase: Phase, a: UnitClass, d: UnitClass): number {
  return (phase === 'missile' ? MISSILE_MATCHUP : MELEE_MATCHUP)[a]?.[d] ?? 1
}

/** Light infantry joins the centre until it holds this many units; the rest is the reserve. */
export const MIN_CENTRE = 2

/**
 * Cavalry alternate left and right; heavy infantry and spears hold the centre; missiles stand behind.
 * Light infantry fills the centre up to MIN_CENTRE units, and the rest waits in reserve.
 */
export function deploy(units: Unit[], defs: Record<string, UnitDef>): Record<Slot, Unit[]> {
  const out: Record<Slot, Unit[]> = { left: [], centre: [], right: [], missile: [], reserve: [] }
  const light: Unit[] = []
  let cavalry = 0
  for (const u of units) {
    switch (defs[u.defId]!.class) {
      case 'cavalry': out[cavalry++ % 2 === 0 ? 'left' : 'right'].push(u); break
      case 'heavy_infantry': case 'spear': out.centre.push(u); break
      case 'missile': out.missile.push(u); break
      case 'light_infantry': light.push(u); break
    }
  }
  for (const u of light) (out.centre.length < MIN_CENTRE ? out.centre : out.reserve).push(u)
  return out
}

export interface AbilityContext { round: number; phase: Phase; enemyClass?: UnitClass; terrain: Terrain; flanked: boolean }

/**
 * Product of `field` over the unit's modifiers whose conditions hold. `triggered` lists, once each, the abilities
 * whose applied modifiers helped the unit (attack above 1, damage taken or morale loss below 1); drawbacks apply silently.
 */
export function abilityMultiplier(def: UnitDef, field: 'attack' | 'damageTaken' | 'moraleLoss', ctx: AbilityContext): { value: number; triggered: string[] } {
  let value = 1
  const triggered: string[] = []
  for (const ability of def.abilities ?? []) {
    for (const m of ability.modifiers) {
      const f = m[field]
      if (f === undefined) continue
      const w = m.when
      if (w.rounds && (ctx.round < w.rounds[0] || ctx.round > w.rounds[1])) continue
      if (w.phase && w.phase !== ctx.phase) continue
      if (w.enemyClass && (!ctx.enemyClass || !w.enemyClass.includes(ctx.enemyClass))) continue
      if (w.terrain && !w.terrain.includes(ctx.terrain)) continue
      if (w.flanked !== undefined && w.flanked !== ctx.flanked) continue
      value *= f
      const helps = field === 'attack' ? f > 1 : f < 1
      if (helps && !triggered.includes(ability.id)) triggered.push(ability.id)
    }
  }
  return { value, triggered }
}

export interface Exchange {
  attacker: { def: UnitDef; men: number; flanked: boolean }
  defender: { def: UnitDef; men: number; flanked: boolean }
  phase: Phase
  round: number
  attackerSide: 'attacker' | 'defender'
  /** This blow lands from the side. */
  flank: boolean
  terrain: Terrain
  /** Wall defense for the unit being hit (0 unless it is the garrison). */
  wallBonus: number
}

/** Men the attacker kills in one exchange. `roll` is in [0, 1). */
export function exchangeKills(x: Exchange, roll: number): { kills: number; triggered: string[] } {
  const a = x.attacker.def
  const d = x.defender.def
  const base = { round: x.round, phase: x.phase, terrain: x.terrain }
  const atk = abilityMultiplier(a, 'attack', { ...base, enemyClass: d.class, flanked: x.attacker.flanked })
  const taken = abilityMultiplier(d, 'damageTaken', { ...base, enemyClass: a.class, flanked: x.defender.flanked })
  const power = x.phase === 'missile' ? a.missile : a.strength + (x.round === 1 ? a.charge : 0)
  const raw = KILL_SCALE * (x.attacker.men / 100) * power * matchup(x.phase, a.class, d.class) * ATTACK_DAMAGE
    * (x.round === 1 && x.attackerSide === 'attacker' ? ATTACK_FIRST_ROUND : 1)
    * (x.flank ? FLANK_DAMAGE : 1) * atk.value
    * 10 / (10 + d.defense + x.wallBonus) * taken.value * (1 - ROLL_SPREAD / 2 + ROLL_SPREAD * roll)
  const triggered = [...atk.triggered, ...taken.triggered.filter(t => !atk.triggered.includes(t))]
  return { kills: Math.min(x.defender.men, Math.round(raw)), triggered }
}

export function moraleLoss(lost: number, startMen: number, ctx: { flanked: boolean; outnumbered: boolean; enemyFear: boolean; abilityMul: number }): number {
  const fromLosses = (lost * 100 / startMen) * MORALE_PER_LOSS
  return (fromLosses + (ctx.flanked ? FLANK_MORALE : 0) + (ctx.outnumbered ? OUTNUMBERED_MORALE : 0) + (ctx.enemyFear ? FEAR_MORALE : 0)) * ctx.abilityMul
}

const PANIC: Record<Slot, Slot[]> = {
  left: ['left', 'centre'], centre: ['left', 'centre', 'right', 'missile'], right: ['right', 'centre'],
  missile: ['centre', 'missile'], reserve: ['reserve'],
}
/** Slots whose units lose morale when a unit in `slot` routs. */
export function panicNeighbours(slot: Slot): Slot[] {
  return PANIC[slot]
}

export interface BattleInput {
  attacker: Unit[]
  defender: Unit[]
  unitDefs: Record<string, UnitDef>
  terrain: Terrain
  /** Wall defense added to every defender unit. */
  wallBonus: number
  seed: number
  /** Each side's baggage train. A placeholder: auto-resolve ignores it; a later battle system can use it. */
  trains?: { attacker?: Train; defender?: Train }
  /** Multiplies every defender unit's starting morale (a starving garrison fights at less). Default 1. */
  defenderMorale?: number
}
export interface UnitOutcome {
  /** The unit as it entered the battle. */
  unit: Unit
  /** Men left after the aftermath (routed units come back at half strength, dead units at 0). */
  menAfter: number
  routed: boolean
}
type SideName = 'attacker' | 'defender'
export type BattleEvent = { round: number; side: SideName; unitId: string } & (
  | { kind: 'flank'; slot: Slot; target: Slot }
  | { kind: 'rout' }
  | { kind: 'ability'; abilityId: string }
)
export interface BattleResult {
  winner: SideName
  endedBy: 'rout' | 'time' | 'empty'
  rounds: number
  attacker: UnitOutcome[]
  defender: UnitOutcome[]
  events: BattleEvent[]
  /** `${defId}:${abilityId}` → number of exchanges in which it applied. */
  abilityTriggers: Record<string, number>
  /** Generator state after the battle. */
  seed: number
}

interface Fighter {
  unit: Unit
  def: UnitDef
  side: SideName
  slot: Slot
  men: number
  morale: number
  state: 'fighting' | 'routed' | 'dead'
  lost: number
  flanked: boolean
}

const TARGETS: Record<Exclude<Slot, 'reserve'>, Slot[]> = {
  left: ['left', 'centre', 'right', 'missile', 'reserve'],
  right: ['right', 'centre', 'left', 'missile', 'reserve'],
  centre: ['centre', 'left', 'right', 'missile', 'reserve'],
  missile: ['centre', 'left', 'right', 'reserve', 'missile'],
}
const other = (s: SideName): SideName => (s === 'attacker' ? 'defender' : 'attacker')

export function resolveBattle(input: BattleInput): BattleResult {
  const { unitDefs, terrain } = input
  let seed = input.seed
  const roll = () => {
    const r = nextRandom(seed)
    seed = r.seed
    return r.value
  }
  const events: BattleEvent[] = []
  const abilityTriggers: Record<string, number> = {}
  if (input.defender.length === 0) {
    const whole = input.attacker.map(unit => ({ unit, menAfter: unit.men, routed: false }))
    return { winner: 'attacker', endedBy: 'empty', rounds: 0, attacker: whole, defender: [], events, abilityTriggers, seed }
  }
  const all: Record<SideName, Fighter[]> = { attacker: [], defender: [] }
  const lines: Record<SideName, Record<Slot, Fighter[]>> = {
    attacker: { left: [], centre: [], right: [], missile: [], reserve: [] },
    defender: { left: [], centre: [], right: [], missile: [], reserve: [] },
  }
  for (const side of ['attacker', 'defender'] as const) {
    const placed = deploy(input[side], unitDefs)
    for (const slot of SLOTS) {
      for (const unit of placed[slot]) {
        const def = unitDefs[unit.defId]!
        const morale = def.morale * (1 - MORALE_SPREAD / 2 + MORALE_SPREAD * roll()) * (side === 'defender' ? input.defenderMorale ?? 1 : 1)
        const f: Fighter = { unit, def, side, slot, men: unit.men, morale, state: 'fighting', lost: 0, flanked: false }
        lines[side][slot].push(f)
      }
    }
    for (const unit of input[side]) all[side].push(SLOTS.flatMap(s => lines[side][s]).find(f => f.unit === unit)!)
  }
  const evented = new Set<string>()
  const trigger = (f: Fighter, ids: string[], round: number) => {
    for (const id of ids) {
      const key = `${f.def.id}:${id}`
      abilityTriggers[key] = (abilityTriggers[key] ?? 0) + 1
      if (!evented.has(`${f.unit.id}:${id}`)) {
        evented.add(`${f.unit.id}:${id}`)
        events.push({ round, side: f.side, unitId: f.unit.id, kind: 'ability', abilityId: id })
      }
    }
  }
  const fighting = (side: SideName, slot: Slot) => lines[side][slot].filter(f => f.state === 'fighting')
  const sideFighting = (side: SideName) => all[side].filter(f => f.state === 'fighting')
  const outcomes = (side: SideName): UnitOutcome[] => all[side].map(f => ({
    unit: f.unit, routed: f.state === 'routed', menAfter: f.state === 'routed' ? Math.floor(f.men / 2) : Math.max(0, f.men),
  }))
  const finish = (winner: SideName, endedBy: BattleResult['endedBy'], rounds: number): BattleResult =>
    ({ winner, endedBy, rounds, attacker: outcomes('attacker'), defender: outcomes('defender'), events, abilityTriggers, seed })


  const flanked = new Set<string>()
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    // a. Reserve fill.
    for (const side of ['attacker', 'defender'] as const) {
      for (const slot of ['centre', 'left', 'right'] as const) {
        if (fighting(side, slot).length > 0) continue
        if (slot !== 'centre' && fighting(other(side), slot).length === 0) continue
        const r = fighting(side, 'reserve')[0]
        if (!r) continue
        lines[side].reserve = lines[side].reserve.filter(f => f !== r)
        r.slot = slot
        lines[side][slot].push(r)
      }
    }
    // b. Targets.
    const plans: { f: Fighter; target: Fighter; flank: boolean; phase: Phase }[] = []
    for (const f of [...all.attacker, ...all.defender]) { f.flanked = false; f.lost = 0 }
    for (const side of ['attacker', 'defender'] as const) {
      const enemy = other(side)
      for (const slot of ['left', 'centre', 'right', 'missile'] as const) {
        const strikers = fighting(side, slot)
        if (strikers.length === 0) continue
        const tslot = TARGETS[slot].find(t => fighting(enemy, t).length > 0)
        if (!tslot) continue
        const targets = fighting(enemy, tslot)
        const flank = slot !== 'missile' && tslot !== slot
        if (flank && !flanked.has(`${side}:${slot}`)) {
          flanked.add(`${side}:${slot}`)
          events.push({ round, side, unitId: strikers[0]!.unit.id, kind: 'flank', slot, target: tslot })
        }
        strikers.forEach((f, i) => {
          const target = targets[i % targets.length]!
          if (flank) target.flanked = true
          plans.push({ f, target, flank, phase: slot === 'missile' ? 'missile' : 'melee' })
        })
      }
    }
    // c, d. Missile phase, then melee phase; kills land after each phase.
    for (const phase of ['missile', 'melee'] as const) {
      const hits = new Map<Fighter, number>()
      for (const p of plans) {
        if (p.phase !== phase) continue
        if (phase === 'missile' && p.f.def.missile <= 0) continue
        const { f, target } = p
        const ctx = { round, phase, terrain }
        const r = exchangeKills({
          attacker: { def: f.def, men: Math.max(0, f.men), flanked: f.flanked },
          defender: { def: target.def, men: Math.max(0, target.men), flanked: target.flanked },
          phase, round, attackerSide: f.side, flank: p.flank, terrain,
          wallBonus: target.side === 'defender' ? input.wallBonus : 0,
        }, roll())
        trigger(f, abilityMultiplier(f.def, 'attack', { ...ctx, enemyClass: target.def.class, flanked: f.flanked }).triggered, round)
        trigger(target, abilityMultiplier(target.def, 'damageTaken', { ...ctx, enemyClass: f.def.class, flanked: target.flanked }).triggered, round)
        hits.set(target, (hits.get(target) ?? 0) + r.kills)
      }
      for (const [t, k] of hits) {
        const dealt = Math.min(k, Math.max(0, t.men))
        t.men -= dealt
        t.lost += dealt
      }
    }
    // e. Morale.
    for (const side of ['attacker', 'defender'] as const) {
      const own = sideFighting(side).reduce((s, f) => s + Math.max(0, f.men), 0)
      const theirs = sideFighting(other(side))
      const enemyMen = theirs.reduce((s, f) => s + Math.max(0, f.men), 0)
      const enemyFear = theirs.some(f => f.def.causesFear)
      for (const f of sideFighting(side)) {
        const mul = abilityMultiplier(f.def, 'moraleLoss', { round, phase: 'melee', terrain, flanked: f.flanked })
        trigger(f, mul.triggered, round)
        f.morale -= moraleLoss(f.lost, f.unit.men, { flanked: f.flanked, outnumbered: own < 0.5 * enemyMen, enemyFear, abilityMul: mul.value })
      }
    }
    // f. Rout, with panic spreading until nothing changes.
    let changed = true
    while (changed) {
      changed = false
      for (const side of ['attacker', 'defender'] as const) {
        for (const f of sideFighting(side)) {
          if (f.men <= 0) {
            f.state = 'dead'
            changed = true
          } else if (f.morale <= 0) {
            f.state = 'routed'
            const faster = sideFighting(other(side)).some(e => e.def.speed > f.def.speed)
            f.men -= Math.floor(f.men * ROUT_LOSS * (faster ? 2 : 1))
            events.push({ round, side, unitId: f.unit.id, kind: 'rout' })
            for (const n of panicNeighbours(f.slot)) for (const o of fighting(side, n)) o.morale -= PANIC_MORALE
            changed = true
          }
        }
      }
    }
    // g. End.
    const aAlive = sideFighting('attacker').length > 0
    const dAlive = sideFighting('defender').length > 0
    if (!aAlive || !dAlive) return finish(aAlive ? 'attacker' : 'defender', 'rout', round)
  }
  return finish('defender', 'time', MAX_ROUNDS)
}
