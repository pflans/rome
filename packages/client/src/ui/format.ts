import { seasonIncome, seasonUpkeep, type GameState } from 'sim'

export function treasuryLine(state: GameState): string {
  const net = seasonIncome(state) - seasonUpkeep(state)
  const sign = net > 0 ? '+' : net < 0 ? '−' : '±'
  return `Treasury ${state.treasury.toLocaleString('en-US')} denarii (${sign}${Math.abs(net).toLocaleString('en-US')} a season)`
}
