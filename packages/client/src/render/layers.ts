import { AlphaFilter, Container, Graphics, Text } from 'pixi.js'
import { hexKey, hexToPixel, neighbors, parseHexKey, tierOf, type GameState, type Hex, type MapData } from 'sim'
import { settlementIcon } from './icons'
import { visibleScars } from './scars'
import { visibleSieges } from './sieges'
import type { PathPreview } from '../preview'

export interface DrawOptions {
  hexSize: number
  selectedArmyId: string | null
  pathPreview: PathPreview | null
}

const COLORS = {
  water: 0xbcd0cf,
  land: 0xecdcb4,
  coast: 0x6b5634,
  ink: 0x6b5634,
  road: 0x7a4b25,
  settlement: 0x8b3a2b,
  label: 0x3b2a1a,
  unexplored: 0xe8dcc0,
  explored: 0x5a4630,
  path: 0x3b2a1a,
  selected: 0xfff4d0,
}
const FACTION_COLORS: Record<string, number> = {
  romans: 0xa3271d,
  carthage: 0x6b3fa0,
  greek_cities: 0x2b5c8b,
  rebels: 0x555555,
  etruscans: 0x9a6a1f,
  samnites: 0x4f6b2a,
  gauls: 0x2f7a6b,
  messapians: 0x8a4f6e,
}
const ROAD_WIDTH = { dirt: 1.5, paved: 2.5, highway: 4.5 } as const

// Corner k of a pointy-top hex sits at angle 60k - 30 degrees (y points down).
function corners(cx: number, cy: number, size: number): number[] {
  const pts: number[] = []
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 180) * (60 * k - 30)
    pts.push(cx + size * Math.cos(a), cy + size * Math.sin(a))
  }
  return pts
}
// The two corners shared with the neighbor in each direction (E, NE, NW, W, SW, SE).
const EDGE_CORNERS: [number, number][] = [[0, 1], [5, 0], [4, 5], [3, 4], [2, 3], [1, 2]]

export function mapPixelBounds(map: MapData, size: number) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const k of Object.keys(map.cells)) {
    const p = hexToPixel(parseHexKey(k), size)
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  return { minX: minX - size, minY: minY - size, maxX: maxX + size, maxY: maxY + size }
}

/** Terrain and coast never change during a game, so each container draws them once per map. */
const terrainCache = new WeakMap<Container, { map: MapData; layer: Container }>()

function terrainLayer(container: Container, map: MapData, size: number): Container {
  const cached = terrainCache.get(container)
  if (cached?.map === map) return cached.layer
  cached?.layer.destroy({ children: true })
  const layer = new Container()
  const fill = new Graphics()
  const marks = new Graphics()
  const coast = new Graphics()
  for (const [k, cell] of Object.entries(map.cells)) {
    if (cell.terrain === 'water') continue
    const h = parseHexKey(k)
    const { x, y } = hexToPixel(h, size)
    // Slightly oversized polygons hide seams between neighbors; no grid lines.
    fill.poly(corners(x, y, size + 0.6)).fill(COLORS.land)
    drawTerrainMark(marks, cell.terrain, x, y, size)
    const pts = corners(x, y, size)
    neighbors(h).forEach((n, i) => {
      if (map.cells[hexKey(n)]?.terrain !== 'water') return
      const [a, b] = EDGE_CORNERS[i]!
      coast.moveTo(pts[a * 2]!, pts[a * 2 + 1]!).lineTo(pts[b * 2]!, pts[b * 2 + 1]!)
    })
  }
  coast.stroke({ width: 1.5, color: COLORS.coast, cap: 'round' })
  marks.stroke({ width: 1, color: COLORS.ink, alpha: 0.7 })
  layer.addChild(fill, coast, marks)
  terrainCache.set(container, { map, layer })
  return layer
}

function drawTerrainMark(g: Graphics, terrain: string, x: number, y: number, size: number) {
  const s = size * 0.35
  switch (terrain) {
    case 'mountains':
      g.moveTo(x - s * 1.3, y + s * 0.6).lineTo(x - s * 0.2, y - s * 0.9).lineTo(x + s * 0.4, y)
      g.moveTo(x, y + s * 0.6).lineTo(x + s * 0.6, y - s * 0.4).lineTo(x + s * 1.2, y + s * 0.6)
      break
    case 'hills':
      g.moveTo(x - s, y + s * 0.3).lineTo(x - s * 0.3, y - s * 0.4).lineTo(x + s * 0.3, y + s * 0.3)
      break
    case 'forest':
      g.circle(x - s * 0.6, y, s * 0.35).circle(x + s * 0.4, y - s * 0.3, s * 0.35).circle(x + s * 0.2, y + s * 0.5, s * 0.35)
      break
    case 'marsh':
      g.moveTo(x - s, y - s * 0.3).lineTo(x - s * 0.1, y - s * 0.3)
      g.moveTo(x - s * 0.4, y + s * 0.3).lineTo(x + s * 0.8, y + s * 0.3)
      break
  }
}

function dashedLine(g: Graphics, pts: { x: number; y: number }[], dash: number, gap: number) {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
    for (let d = 0; d < len; d += dash + gap) {
      const e = Math.min(d + dash, len)
      g.moveTo(a.x + ux * d, a.y + uy * d).lineTo(a.x + ux * e, a.y + uy * e)
    }
  }
}

/** Clears `container` and draws the whole map for `state`. */
export function drawMap(container: Container, state: GameState, opts: DrawOptions): void {
  const { hexSize: size } = opts
  const px = (h: Hex) => hexToPixel(h, size)

  // Destroy the per-draw children; the cached terrain layer is only detached.
  const terrain = terrainLayer(container, state.map, size)
  for (const child of container.removeChildren()) if (child !== terrain) child.destroy({ children: true })
  container.addChild(terrain)

  const roads = new Graphics()
  for (const road of state.map.roads) {
    const pts = road.path.map(px)
    if (road.tier === 'dirt') dashedLine(roads, pts, 5, 4)
    else {
      roads.moveTo(pts[0]!.x, pts[0]!.y)
      for (const p of pts.slice(1)) roads.lineTo(p.x, p.y)
    }
    roads.stroke({ width: ROAD_WIDTH[road.tier], color: COLORS.road, cap: 'round', join: 'round' })
  }
  container.addChild(roads)

  // Scars sit under towns and armies so they never hide them.
  const scars = new Graphics()
  for (const { hex, scar } of visibleScars(state)) {
    const { x, y } = px(hex)
    if (scar === 'ravaged') drawSmoke(scars, x, y, size)
    else drawBareTree(scars, x, y, size)
  }
  container.addChild(scars)

  const towns = new Graphics()
  container.addChild(towns)
  for (const s of state.map.settlements) {
    const { x, y } = px(s.hex)
    const { radius: r, walls } = settlementIcon(tierOf(s.population))
    if (walls) towns.circle(x, y, r + 3).stroke({ width: 2, color: COLORS.label })
    towns.circle(x, y, r).fill(FACTION_COLORS[s.factionId] ?? COLORS.settlement).stroke({ width: 1, color: COLORS.label })
    const label = new Text({
      text: s.name,
      style: { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 13, fill: COLORS.label, fontStyle: 'italic' },
      resolution: 3,
    })
    label.anchor.set(0.5, 0)
    label.position.set(x, y + r + (walls ? 5 : 2))
    container.addChild(label)
  }
  // Besieged cities: a dashed ring of siege lines with four tents, stronger as the city's food runs out.
  const sieges = new Graphics()
  for (const { hex, intensity } of visibleSieges(state)) {
    const { x, y } = px(hex)
    const city = state.map.settlements.find(s => hexKey(s.hex) === hexKey(hex))!
    drawSiegeLines(sieges, x, y, settlementIcon(tierOf(city.population)).radius + 8, 0.5 + 0.5 * intensity)
  }
  container.addChild(sieges)


  const fog = state.fog[state.playerFactionId] ?? {}
  const fogFill = new Graphics()
  const fogDim = new Graphics()
  const hatch = new Graphics()
  for (const k of Object.keys(state.map.cells)) {
    const f = fog[k] ?? 'unexplored'
    if (f === 'visible') continue
    const { x, y } = px(parseHexKey(k))
    if (f === 'unexplored') {
      fogFill.poly(corners(x, y, size + 0.6)).fill(COLORS.unexplored)
      hatch.moveTo(x - size * 0.5, y + size * 0.3).lineTo(x + size * 0.5, y - size * 0.3)
    } else {
      fogDim.poly(corners(x, y, size + 0.6)).fill(COLORS.explored)
    }
  }
  hatch.stroke({ width: 1, color: COLORS.ink, alpha: 0.12 })
  // Fade the dim layer as one image so overlapping hex edges don't blend twice into visible seams.
  fogDim.filters = [new AlphaFilter({ alpha: 0.4 })]
  container.addChild(fogDim, fogFill, hatch)

  const army = opts.selectedArmyId ? state.armies[opts.selectedArmyId] : undefined
  if (army && opts.pathPreview && opts.pathPreview.path.length > 0) {
    const { path: hexes, reachable, cost } = opts.pathPreview
    const pts = [army.hex, ...hexes].map(px)
    const g = new Graphics()
    // Solid for the part reachable this turn, dashed for the rest.
    if (reachable > 0) {
      g.moveTo(pts[0]!.x, pts[0]!.y)
      for (const p of pts.slice(1, reachable + 1)) g.lineTo(p.x, p.y)
      g.stroke({ width: 3, color: COLORS.path, alpha: 0.85, cap: 'round', join: 'round' })
    }
    if (reachable < hexes.length) {
      dashedLine(g, pts.slice(reachable), 6, 5)
      g.stroke({ width: 2, color: COLORS.path, alpha: 0.6, cap: 'round' })
    }
    const end = pts[pts.length - 1]!
    g.circle(end.x, end.y, 4).fill(COLORS.path)
    const label = new Text({
      text: String(cost),
      style: { fontFamily: 'Georgia, serif', fontSize: 12, fontWeight: 'bold', fill: COLORS.label, stroke: { color: COLORS.land, width: 3 } },
      resolution: 3,
    })
    label.anchor.set(0, 1)
    label.position.set(end.x + 6, end.y - 4)
    container.addChild(g, label)
  }

  const armies = new Graphics()
  for (const a of Object.values(state.armies)) {
    if (fog[hexKey(a.hex)] !== 'visible') continue
    const { x, y } = px(a.hex)
    if (a.id === opts.selectedArmyId) armies.circle(x, y, size * 0.75).fill({ color: COLORS.selected, alpha: 0.7 })
    const color = FACTION_COLORS[a.factionId] ?? 0x333333
    // Banner: pole with a swallow-tailed flag.
    armies.moveTo(x - 6, y + 10).lineTo(x - 6, y - 14).stroke({ width: 2, color: COLORS.label })
    armies.poly([x - 5, y - 14, x + 9, y - 14, x + 6, y - 9, x + 9, y - 4, x - 5, y - 4]).fill(color).stroke({ width: 1, color: COLORS.label })
  }
  container.addChild(armies)
}

/** Ravaged land: a dark ember with three grey puffs of growing size rising and drifting right. */
function drawSmoke(g: Graphics, x: number, y: number, size: number): void {
  const s = size / 24
  g.ellipse(x, y + 6 * s, 4 * s, 2 * s).fill({ color: 0x3a2418, alpha: 0.9 })
  g.circle(x + 1 * s, y + 1 * s, 2.5 * s).fill({ color: 0x6e6a64, alpha: 0.75 })
  g.circle(x + 3 * s, y - 4 * s, 3.5 * s).fill({ color: 0x86817a, alpha: 0.6 })
  g.circle(x + 6 * s, y - 10 * s, 4.5 * s).fill({ color: 0x9e9a93, alpha: 0.45 })
}

/** Foraged land: a fruit tree with bare branches and no fruit. */
function drawBareTree(g: Graphics, x: number, y: number, size: number): void {
  const s = size / 24
  const trunk = 0x6b4a2b
  g.moveTo(x, y + 8 * s).lineTo(x, y - 2 * s).stroke({ width: 2 * s, color: trunk, cap: 'round' })
  g.moveTo(x, y + 1 * s).lineTo(x - 5 * s, y - 5 * s).stroke({ width: 1.3 * s, color: trunk, cap: 'round' })
  g.moveTo(x, y - 1 * s).lineTo(x + 5 * s, y - 6 * s).stroke({ width: 1.3 * s, color: trunk, cap: 'round' })
  g.moveTo(x, y - 2 * s).lineTo(x - 1 * s, y - 8 * s).stroke({ width: 1.1 * s, color: trunk, cap: 'round' })
  g.moveTo(x - 3 * s, y - 3 * s).lineTo(x - 5 * s, y - 2 * s).stroke({ width: 0.9 * s, color: trunk, cap: 'round' })
  g.moveTo(x + 3 * s, y - 4 * s).lineTo(x + 6 * s, y - 3 * s).stroke({ width: 0.9 * s, color: trunk, cap: 'round' })
}

const SIEGE_COLOR = 0x7a1f14

function drawSiegeLines(g: Graphics, x: number, y: number, radius: number, alpha: number): void {
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2
    pts.push({ x: x + radius * Math.cos(a), y: y + radius * Math.sin(a) })
  }
  dashedLine(g, pts, 4, 3)
  g.stroke({ width: 2, color: SIEGE_COLOR, alpha })
  for (const deg of [45, 135, 225, 315]) {
    const a = (deg * Math.PI) / 180
    const tx = x + radius * Math.cos(a)
    const ty = y + radius * Math.sin(a)
    g.poly([tx - 4, ty + 3, tx + 4, ty + 3, tx, ty - 4]).fill({ color: 0xe8dcc0, alpha }).stroke({ width: 1, color: SIEGE_COLOR, alpha })
  }
}
