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
      if (!inBounds(x, y)) continue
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
      if (!inBounds(x, y)) continue
      const key = keyOf(x, y)
      if (seen.has(key) || blocked.has(key)) continue
      seen.add(key)
      queue.push({ x, y, d: current.d + 1 })
    }
  }
  return out
}

export function deployZone(team: 'a' | 'b', x: number, y: number): boolean {
  if (!inBounds(x, y)) return false
  if (team === 'a') return x >= 6 && y >= 6 && x + y >= 12
  return x <= 4 && y <= 4 && x + y <= 8
}

export function mirrorTile(x: number, y: number): Tile {
  return { x: GRID - 1 - x, y: GRID - 1 - y }
}
