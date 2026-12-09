// Battle tester: runs many seeded battles and prints win rates, losses and abilities.
// Usage: pnpm --filter sim battle --attacker hastati:2,velites --defender gallic_warband:2
//        [--runs 500] [--seed 1] [--stance attack|hold] [--terrain plains] [--walls town]
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { formatStats, parseArmy, runBattleSeries } from '../src/battleStats'
import { WALL_DEFENSE } from '../src/battle'
import type { Stance, Terrain, Tier, UnitDef } from '../src/types'

const USAGE = 'Usage: battle --attacker <id:n,...> --defender <id:n,...> [--runs 500] [--seed 1] [--stance attack|hold] [--terrain plains] [--walls <tier>]'
const TERRAINS = ['plains', 'forest', 'hills', 'marsh', 'mountains']

function fail(message: string): never {
  console.error(message)
  console.error(USAGE)
  process.exit(1)
}

const flags: Record<string, string> = {}
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i += 2) {
  const key = argv[i]!
  const value = argv[i + 1]
  if (!key.startsWith('--') || value === undefined) fail(`Bad argument: ${key}`)
  flags[key.slice(2)] = value
}
const known = ['attacker', 'defender', 'runs', 'seed', 'stance', 'terrain', 'walls']
for (const k of Object.keys(flags)) if (!known.includes(k)) fail(`Unknown flag: --${k}`)
if (!flags.attacker || !flags.defender) fail('Both --attacker and --defender are required')

const file = fileURLToPath(new URL('../../../data/units/units.json', import.meta.url))
const defs: Record<string, UnitDef> = Object.fromEntries((JSON.parse(readFileSync(file, 'utf8')) as UnitDef[]).map(u => [u.id, u]))
const runs = Number(flags.runs ?? 500)
const seed = Number(flags.seed ?? 1)
const stance = (flags.stance ?? 'attack') as Stance
const terrain = (flags.terrain ?? 'plains') as Terrain
if (!Number.isInteger(runs) || runs <= 0) fail('--runs must be a positive whole number')
if (!Number.isFinite(seed)) fail('--seed must be a number')
if (stance !== 'attack' && stance !== 'hold') fail('--stance must be attack or hold')
if (!TERRAINS.includes(terrain)) fail(`--terrain must be one of ${TERRAINS.join(', ')}`)
if (flags.walls !== undefined && !(flags.walls in WALL_DEFENSE)) fail(`--walls must be one of ${Object.keys(WALL_DEFENSE).join(', ')}`)
const wallBonus = flags.walls === undefined ? 0 : WALL_DEFENSE[flags.walls as Tier]

let attacker, defender
try {
  attacker = parseArmy(flags.attacker, defs)
  defender = parseArmy(flags.defender, defs)
} catch (e) {
  fail((e as Error).message)
}
console.log(formatStats(runBattleSeries({ attacker, defender, unitDefs: defs, stance, terrain, wallBonus }, runs, seed), defs))
