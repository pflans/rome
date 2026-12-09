import type { Tier } from 'sim'

const RADIUS: Record<Tier, number> = { village: 4, town: 6, city: 8, large_city: 10, metropolis: 12 }

/** Map icon for a settlement tier: bigger with each tier, walls from town up. */
export function settlementIcon(tier: Tier): { radius: number; walls: boolean } {
  return { radius: RADIUS[tier], walls: tier !== 'village' }
}
