import { hexKey, siegeFoodStock, type GameState, type Hex } from 'sim'

/** Besieged cities the player has explored or can see. Intensity rises from 0 to 1 as the city's food runs out. */
export function visibleSieges(state: GameState): { hex: Hex; intensity: number }[] {
  const fog = state.fog[state.playerFactionId] ?? {}
  const out: { hex: Hex; intensity: number }[] = []
  for (const city of state.map.settlements) {
    if (!city.siege || (fog[hexKey(city.hex)] ?? 'unexplored') === 'unexplored') continue
    const food = city.siegeFood ?? 0
    const stock = siegeFoodStock(state, city)
    const intensity = food <= 0 || stock <= 0 ? 1 : Math.min(1, Math.max(0, 1 - food / stock))
    out.push({ hex: city.hex, intensity })
  }
  return out
}
