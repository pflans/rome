import type { GameState } from 'sim'

/** What happened to the player's sieges during the turn that turned `before` into `after`. */
export function turnNews(before: GameState, after: GameState): string[] {
  const news: string[] = []
  const mine = (armyId: string) => before.armies[armyId]?.factionId === before.playerFactionId
  for (const was of before.map.settlements) {
    if (!was.siege || !mine(was.siege.armyId)) continue
    const now = after.map.settlements.find(s => s.id === was.id)
    if (!now) continue
    if (now.factionId === after.playerFactionId && was.factionId !== after.playerFactionId) news.push(`${now.name} surrendered.`)
    else if (!now.siege) news.push(`The siege of ${now.name} was lifted.`)
    else if ((was.siegeFood ?? 1) > 0 && (now.siegeFood ?? 1) <= 0) news.push(`${now.name} is starving.`)
  }
  return news
}
