// Pointy-top axial hex math (Red Blob Games formulas).

export type Hex = { q: number; r: number }
export type HexKey = string

// Adding 0 turns -0 into 0 so keys and equality stay clean.
const hex = (q: number, r: number): Hex => ({ q: q + 0, r: r + 0 })

export function hexKey(h: Hex): HexKey {
  return `${h.q},${h.r}`
}

export function parseHexKey(k: HexKey): Hex {
  const [q, r] = k.split(',').map(Number)
  return hex(q!, r!)
}

const DIRECTIONS: Hex[] = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
]

export function neighbors(h: Hex): Hex[] {
  return DIRECTIONS.map(d => hex(h.q + d.q, h.r + d.r))
}

export function hexDistance(a: Hex, b: Hex): number {
  const dq = a.q - b.q
  const dr = a.r - b.r
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2
}

export function hexesInRange(center: Hex, radius: number): Hex[] {
  const out: Hex[] = []
  for (let dq = -radius; dq <= radius; dq++) {
    const lo = Math.max(-radius, -dq - radius)
    const hi = Math.min(radius, -dq + radius)
    for (let dr = lo; dr <= hi; dr++) out.push(hex(center.q + dq, center.r + dr))
  }
  return out
}

export function offsetToAxial(col: number, row: number): Hex {
  return hex(col - (row - (row & 1)) / 2, row)
}

export function hexToPixel(h: Hex, size: number): { x: number; y: number } {
  return {
    x: size * Math.sqrt(3) * (h.q + h.r / 2),
    y: size * 1.5 * h.r,
  }
}

export function pixelToHex(x: number, y: number, size: number): Hex {
  const fq = ((Math.sqrt(3) / 3) * x - y / 3) / size
  const fr = ((2 / 3) * y) / size
  return cubeRound(fq, fr)
}

function cubeRound(fq: number, fr: number): Hex {
  const fs = -fq - fr
  let q = Math.round(fq)
  let r = Math.round(fr)
  const s = Math.round(fs)
  const dq = Math.abs(q - fq)
  const dr = Math.abs(r - fr)
  const ds = Math.abs(s - fs)
  if (dq > dr && dq > ds) q = -r - s
  else if (dr > ds) r = -q - s
  return hex(q, r)
}
