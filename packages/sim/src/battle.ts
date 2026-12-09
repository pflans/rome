import type { Stance, Terrain, Tier, Unit, UnitClass, UnitDef } from './types'

export type Slot = 'left' | 'centre' | 'right' | 'missile' | 'reserve'
export type Phase = 'missile' | 'melee'
export const SLOTS: Slot[] = ['left', 'centre', 'right', 'missile', 'reserve']

export const MAX_ROUNDS = 12
export const KILL_SCALE = 4
/** Roll factor is 0.85 + ROLL_SPREAD × roll. */
export const ROLL_SPREAD = 0.3
export const FLANK_DAMAGE = 1.3
export const STANCE_DAMAGE: Record<Stance, number> = { attack: 1.15, hold: 0.8 }
/** Extra damage for the attacking side in round 1 with stance attack. */
export const ATTACK_FIRST_ROUND = 1.25
export const MORALE_PER_LOSS = 1.5
export const FLANK_MORALE = 10
export const OUTNUMBERED_MORALE = 5
export const FEAR_MORALE = 5
export const ROUT_LOSS = 0.2
export const PANIC_MORALE = 15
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

/** Cavalry alternate left and right; heavy infantry and spears hold the centre; missiles stand behind; light infantry is the reserve. */
export function deploy(units: Unit[], defs: Record<string, UnitDef>): Record<Slot, Unit[]> {
  const out: Record<Slot, Unit[]> = { left: [], centre: [], right: [], missile: [], reserve: [] }
  let cavalry = 0
  for (const u of units) {
    switch (defs[u.defId]!.class) {
      case 'cavalry': out[cavalry++ % 2 === 0 ? 'left' : 'right'].push(u); break
      case 'heavy_infantry': case 'spear': out.centre.push(u); break
      case 'missile': out.missile.push(u); break
      case 'light_infantry': out.reserve.push(u); break
    }
  }
  return out
}

export interface AbilityContext { round: number; phase: Phase; enemyClass?: UnitClass; terrain: Terrain; flanked: boolean }

/** Product of `field` over the unit's modifiers whose conditions hold; `triggered` lists their abilities once each. */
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
      if (!triggered.includes(ability.id)) triggered.push(ability.id)
    }
  }
  return { value, triggered }
}

export interface Exchange {
  attacker: { def: UnitDef; men: number; flanked: boolean }
  defender: { def: UnitDef; men: number; flanked: boolean }
  phase: Phase
  round: number
  stance: Stance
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
  const raw = KILL_SCALE * (x.attacker.men / 100) * power * matchup(x.phase, a.class, d.class) * STANCE_DAMAGE[x.stance]
    * (x.round === 1 && x.attackerSide === 'attacker' && x.stance === 'attack' ? ATTACK_FIRST_ROUND : 1)
    * (x.flank ? FLANK_DAMAGE : 1) * atk.value
    * 10 / (10 + d.defense + x.wallBonus) * taken.value * (0.85 + ROLL_SPREAD * roll)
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
