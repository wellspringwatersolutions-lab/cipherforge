import type { Angle, Dir } from './types'
import { GRID } from './types'

export type Tile = { x: number; y: number }

export const FILES = 'ABCDEFGHIJK'

const ORTHO: Tile[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
]

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < GRID && y < GRID
}

export function playable(x: number, y: number): boolean {
  if (!inBounds(x, y)) return false
  const high = GRID - 3
  const corner = (x < 2 && y < 2) || (x > high && y < 2) || (x < 2 && y > high) || (x > high && y > high)
  return !corner
}

export function keyOf(x: number, y: number): string {
  return `${x},${y}`
}

export function manhattan(a: Tile, b: Tile): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function chebyshev(a: Tile, b: Tile): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
}

export function coordLabel(x: number, y: number): string {
  return `${FILES[x] ?? '?'}${GRID - y}`
}

export function rankOf(y: number): number {
  return GRID - y
}

export function opposite(dir: Dir): Dir {
  if (dir === 'N') return 'S'
  if (dir === 'S') return 'N'
  if (dir === 'E') return 'W'
  return 'E'
}

export function approachAngle(ax: number, ay: number, tx: number, ty: number, facing: Dir): Angle {
  const dx = tx - ax
  const dy = ty - ay
  if (dx === 0 && dy === 0) return 'front'
  if (Math.abs(dx) === Math.abs(dy)) return 'side'
  const incoming: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'W' : 'E') : dy > 0 ? 'N' : 'S'
  if (facing === incoming) return 'front'
  if (facing === opposite(incoming)) return 'back'
  return 'side'
}

export function dirToward(from: Tile, to: Tile): Dir {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'E' : 'W'
  return dy >= 0 ? 'S' : 'N'
}

export function straightLine(from: Tile, toward: Tile, length: number): Tile[] | null {
  const dx = Math.sign(toward.x - from.x)
  const dy = Math.sign(toward.y - from.y)
  if ((dx !== 0 && dy !== 0) || (dx === 0 && dy === 0)) return null
  const tiles: Tile[] = []
  for (let step = 1; step <= length; step += 1) {
    const tile = { x: from.x + dx * step, y: from.y + dy * step }
    if (!playable(tile.x, tile.y)) break
    tiles.push(tile)
  }
  return tiles.length > 0 ? tiles : null
}

export function losClear(from: Tile, to: Tile, blocked: Set<string>): boolean {
  let x0 = from.x
  let y0 = from.y
  const dx = Math.abs(to.x - x0)
  const dy = Math.abs(to.y - y0)
  const sx = x0 < to.x ? 1 : -1
  const sy = y0 < to.y ? 1 : -1
  let err = dx - dy
  while (x0 !== to.x || y0 !== to.y) {
    const doubled = 2 * err
    if (doubled > -dy) {
      err -= dy
      x0 += sx
    }
    if (doubled < dx) {
      err += dx
      y0 += sy
    }
    if (x0 === to.x && y0 === to.y) return true
    if (blocked.has(`${x0},${y0}`)) return false
  }
  return true
}

export function twoByTwo(anchor: Tile): Tile[] {
  let x = anchor.x
  let y = anchor.y
  if (x + 1 > 10 || !playable(x + 1, y)) x = Math.max(0, x - 1)
  if (y + 1 > 10 || !playable(x, y + 1)) y = Math.max(0, y - 1)
  const tiles: Tile[] = []
  for (let dy = 0; dy < 2; dy += 1) {
    for (let dx = 0; dx < 2; dx += 1) {
      if (playable(x + dx, y + dy)) tiles.push({ x: x + dx, y: y + dy })
    }
  }
  return tiles
}

export function lineTiles(from: Tile, to: Tile): Tile[] {
  const dx = Math.sign(to.x - from.x)
  const dy = Math.sign(to.y - from.y)
  const spots: Tile[] = [to]
  const beyond = { x: to.x + dx, y: to.y + dy }
  if (playable(beyond.x, beyond.y)) spots.push(beyond)
  const before = { x: to.x - dx, y: to.y - dy }
  if ((before.x !== from.x || before.y !== from.y) && playable(before.x, before.y)) spots.unshift(before)
  return spots
}

export function crossTiles(x: number, y: number): Tile[] {
  return [
    { x, y },
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ].filter((tile) => inBounds(tile.x, tile.y))
}

export function disk(origin: Tile, radius: number): Tile[] {
  const tiles: Tile[] = []
  for (let y = origin.y - radius; y <= origin.y + radius; y += 1) {
    for (let x = origin.x - radius; x <= origin.x + radius; x += 1) {
      if (inBounds(x, y)) tiles.push({ x, y })
    }
  }
  return tiles
}

export function pathTo(origin: Tile, goal: Tile, move: number, blocked: Set<string>): Tile[] | null {
  if (origin.x === goal.x && origin.y === goal.y) return []
  const start = keyOf(origin.x, origin.y)
  const parent = new Map<string, string | null>([[start, null]])
  const queue: { x: number; y: number; d: number }[] = [{ x: origin.x, y: origin.y, d: 0 }]
  let found = false
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) break
    if (current.x === goal.x && current.y === goal.y) {
      found = true
      break
    }
    if (current.d === move) continue
    for (const step of ORTHO) {
      const x = current.x + step.x
      const y = current.y + step.y
      if (!playable(x, y)) continue
      const key = keyOf(x, y)
      if (parent.has(key) || blocked.has(key)) continue
      parent.set(key, keyOf(current.x, current.y))
      queue.push({ x, y, d: current.d + 1 })
    }
  }
  if (!found && !(goal.x === origin.x && goal.y === origin.y)) {
    if (!parent.has(keyOf(goal.x, goal.y))) return null
  }
  const path: Tile[] = []
  let cursor: string | null | undefined = keyOf(goal.x, goal.y)
  if (!parent.has(cursor)) return null
  while (cursor && cursor !== start) {
    const [x, y] = cursor.split(',').map(Number)
    path.push({ x: x ?? 0, y: y ?? 0 })
    cursor = parent.get(cursor) ?? null
  }
  path.reverse()
  return path
}

export function reachable(origin: Tile, move: number, blocked: Set<string>): Tile[] {
  const start = keyOf(origin.x, origin.y)
  const seen = new Set<string>([start])
  const queue: { x: number; y: number; d: number }[] = [{ x: origin.x, y: origin.y, d: 0 }]
  const out: Tile[] = []
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) break
    if (current.d > 0) out.push({ x: current.x, y: current.y })
    if (current.d === move) continue
    for (const step of ORTHO) {
      const x = current.x + step.x
      const y = current.y + step.y
      if (!playable(x, y)) continue
      const key = keyOf(x, y)
      if (seen.has(key) || blocked.has(key)) continue
      seen.add(key)
      queue.push({ x, y, d: current.d + 1 })
    }
  }
  return out
}

export const ISO_W = 58
export const ISO_H = 29
export const ISO_PAD = 8

export function contentFrame(): { width: number; height: number; cx: number; cy: number; shiftX: number; shiftY: number } {
  let minL = Infinity
  let minT = Infinity
  let maxR = -Infinity
  let maxB = -Infinity
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (!playable(x, y)) continue
      const origin = isoOrigin(x, y)
      minL = Math.min(minL, origin.left)
      minT = Math.min(minT, origin.top)
      maxR = Math.max(maxR, origin.left + ISO_W)
      maxB = Math.max(maxB, origin.top + ISO_H)
    }
  }
  const left = minL - 8
  const top = minT - 54
  const right = maxR + 8
  const bottom = maxB + 8
  const cx = (left + right) / 2
  const cy = (top + bottom) / 2
  const boardW = GRID * ISO_W
  const boardH = ISO_PAD + GRID * ISO_H + 8
  return { width: right - left, height: bottom - top, cx, cy, shiftX: boardW / 2 - cx, shiftY: boardH / 2 - cy }
}

export function isoOrigin(x: number, y: number): { left: number; top: number } {
  return {
    left: (x - y) * (ISO_W / 2) + (GRID - 1) * (ISO_W / 2),
    top: (x + y) * (ISO_H / 2) + ISO_PAD,
  }
}

export function tileFromPoint(px: number, py: number): Tile | null {
  const hw = ISO_W / 2
  const hh = ISO_H / 2
  const u = px / hw - GRID
  const v = (py - ISO_PAD - hh) / hh
  const x = Math.round((u + v) / 2)
  const y = Math.round((v - u) / 2)
  if (!playable(x, y)) return null
  const center = isoOrigin(x, y)
  const cx = center.left + hw
  const cy = center.top + hh
  if (Math.abs(px - cx) / hw + Math.abs(py - cy) / hh > 1.08) return null
  return { x, y }
}

export function deployZone(team: 'a' | 'b', x: number, y: number): boolean {
  if (!playable(x, y)) return false
  return team === 'a' ? y >= GRID - 3 : y <= 2
}

export function mirrorTile(x: number, y: number): Tile {
  return { x: GRID - 1 - x, y: GRID - 1 - y }
}
