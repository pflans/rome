import { expectedFoodCost, foodEaten, hexDistance, seasonIncome, seasonUpkeep, type GameState } from 'sim'

export function treasuryLine(state: GameState): string {
  const net = seasonIncome(state) - seasonUpkeep(state) - expectedFoodCost(state)
  const sign = net > 0 ? '+' : net < 0 ? '−' : '±'
  return `Treasury ${state.treasury.toLocaleString('en-US')} denarii (${sign}${Math.abs(net).toLocaleString('en-US')} a season)`
}

/** Warnings for the player's armies whose food lasts two seasons or less. Armies on or next to their own city refill, so they are skipped. */
export function supplyWarnings(state: GameState): string[] {
  const out: string[] = []
  for (const a of Object.values(state.armies)) {
    if (a.factionId !== state.playerFactionId) continue
    const eats = foodEaten(a)
    if (eats === 0) continue
    if (state.map.settlements.some(s => s.factionId === a.factionId && hexDistance(s.hex, a.hex) <= 1)) continue
    const n = Math.floor(a.train.food / eats)
    if (n > 2) continue
    out.push(n === 0 ? `${a.name} is starving` : `${a.name} has food for ${n} ${n === 1 ? 'season' : 'seasons'}`)
  }
  return out
}
