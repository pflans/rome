import { hexKey, neighbors, offsetToAxial, type HexKey } from '../hex'
import type { HexCell, MapData, Province, Road, RoadTier, Settlement, Terrain } from '../types'

const TERRAIN_CHARS: Record<string, Terrain> = {
  '~': 'water', '.': 'plains', f: 'forest', h: 'hills', s: 'marsh', m: 'mountains',
}

interface SettlementJson { id: string; name: string; col: number; row: number; factionId: string; population: number }
interface RoadJson { id: string; tier: RoadTier; path: [number, number][] }

export function parseMap(terrainTxt: string, settlementsJson: unknown, roadsJson: unknown): MapData {
  const lines = terrainTxt.split('\n').map(l => l.trimEnd()).filter(l => l.length > 0)
  const rows = lines.length
  const cols = lines[0]?.length ?? 0
  const cells: Record<HexKey, HexCell> = {}
  lines.forEach((line, row) => {
    if (line.length !== cols) throw new Error(`terrain row ${row} has ${line.length} columns, expected ${cols}`)
    ;[...line].forEach((ch, col) => {
      const terrain = TERRAIN_CHARS[ch]
      if (!terrain) throw new Error(`unknown terrain '${ch}' at column ${col}, row ${row}`)
      cells[hexKey(offsetToAxial(col, row))] = { terrain, provinceId: null }
    })
  })

  const settlements: Settlement[] = (settlementsJson as SettlementJson[]).map(s => ({
    id: s.id, name: s.name, hex: offsetToAxial(s.col, s.row), factionId: s.factionId, population: s.population, garrison: [],
  }))
  const roads: Road[] = (roadsJson as RoadJson[]).map(r => ({
    id: r.id, tier: r.tier, path: r.path.map(([col, row]) => offsetToAxial(col, row)),
  }))
  const provinces: Province[] = settlements.map(s => ({ id: s.id, name: s.name, settlementId: s.id }))

  assignProvinces(cells, settlements)
  return { cols, rows, cells, settlements, provinces, roads }
}

/** Multi-source BFS over land: each land hex joins the nearest settlement; ties go to the one listed first. */
function assignProvinces(cells: Record<HexKey, HexCell>, settlements: Settlement[]): void {
  const queue: HexKey[] = []
  for (const s of settlements) {
    const k = hexKey(s.hex)
    const cell = cells[k]
    if (!cell || cell.terrain === 'water' || cell.provinceId !== null) continue
    cell.provinceId = s.id
    queue.push(k)
  }
  for (let i = 0; i < queue.length; i++) {
    const k = queue[i]!
    const owner = cells[k]!.provinceId
    const [q, r] = k.split(',').map(Number)
    for (const n of neighbors({ q: q!, r: r! })) {
      const nk = hexKey(n)
      const cell = cells[nk]
      if (!cell || cell.terrain === 'water' || cell.provinceId !== null) continue
      cell.provinceId = owner
      queue.push(nk)
    }
  }
}
