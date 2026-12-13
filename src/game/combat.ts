import { CLASSES } from './catalog'
import { approachAngle, chebyshev, crossTiles, losClear, manhattan, straightLine, twoByTwo } from './geometry'
import type { Tile } from './geometry'
import { canSeeStats, withPosition } from './fog'
import type { ActionPreview, Angle, Field, HitPreview, TeamId, Unit } from './types'

const EMPTY_FIELD: Field = { trees: [], bubbles: [] }

export function blockChance(target: Unit, angle: Angle, units: Unit[] = [], blockable = true): number {
  if (!blockable || angle === 'back' || target.jam > 0) return 0
  const fog = units.some(
    (unit) => unit.hp > 0 && unit.id !== target.id && unit.team === target.team && unit.classId === 'fog' && chebyshev(unit, target) <= 1,
  )
  const front = CLASSES[target.classId].block + (fog ? 20 : 0)
  if (front <= 0) return 0
  const chance = angle === 'front' ? front : front / 2
  return Math.min(95, Math.round(chance))
}

export function mitigated(power: number, armor: number, ignoreArmor: boolean): number {
  const scaled = Math.max(0, Math.round(power))
  if (ignoreArmor) return scaled
  return Math.max(0, Math.round((scaled * (100 - armor)) / 100))
}

export function equation(power: number, armor: number, amount: number, ignoreArmor: boolean): string {
  if (ignoreArmor) return `${power} ignores armor = ${amount}`
  return `${power} − ${armor}% armor = ${amount}`
}

function occupant(units: Unit[], tile: Tile): Unit | undefined {
  return units.find((unit) => unit.hp > 0 && unit.x === tile.x && unit.y === tile.y)
}

function steamed(unit: Unit, units: Unit[]): boolean {
  return units.some(
    (fog) => fog.hp > 0 && fog.classId === 'fog' && fog.cloud && fog.team !== unit.team && chebyshev(fog, unit) <= 2,
  )
}

export function attackRange(unit: Unit, units: Unit[]): { min: number; max: number } {
  const stats = CLASSES[unit.classId]
  const max = steamed(unit, units) ? Math.max(0, stats.range - 1) : stats.range
  return { min: stats.minRange, max }
}

function warded(target: Tile, attacker: Tile, field: Field): boolean {
  return field.bubbles.some(
    (bubble) =>
      bubble.tiles.some((tile) => tile.x === target.x && tile.y === target.y) &&
      !bubble.tiles.some((tile) => tile.x === attacker.x && tile.y === attacker.y),
  )
}

function sightBlocked(units: Unit[], field: Field, ignoreId: string): Set<string> {
  const blocked = new Set<string>()
  for (const unit of units) {
    if (unit.hp > 0 && unit.id !== ignoreId) blocked.add(`${unit.x},${unit.y}`)
  }
  for (const tree of field.trees) {
    if (tree.hp > 0) blocked.add(`${tree.x},${tree.y}`)
  }
  return blocked
}

export function blockerKeys(units: Unit[], field: Field, ignoreId: string, floating: boolean): Set<string> {
  const blocked = new Set<string>()
  for (const unit of units) {
    if (unit.hp > 0 && unit.id !== ignoreId) blocked.add(`${unit.x},${unit.y}`)
  }
  if (!floating) {
    for (const tree of field.trees) {
      if (tree.hp > 0) blocked.add(`${tree.x},${tree.y}`)
    }
  }
  return blocked
}

function pushHit(
  hits: HitPreview[],
  _attacker: Unit,
  from: Tile,
  target: Unit,
  units: Unit[],
  power: number,
  unblockable: boolean,
  ignoreArmor: boolean,
  backRate: number,
): void {
  if (warded(target, from, { trees: [], bubbles: [] })) return
  const angle = approachAngle(from.x, from.y, target.x, target.y, target.facing)
  const bonus = angle === 'back' ? power * backRate : 0
  const amount = mitigated(power + bonus, CLASSES[target.classId].armor, ignoreArmor)
  const block = blockChance(target, angle, units, !unblockable)
  hits.push({
    targetId: target.id,
    x: target.x,
    y: target.y,
    angle,
    block,
    amount,
    equation: equation(Math.round(power + bonus), CLASSES[target.classId].armor, amount, ignoreArmor),
    lethal: amount >= target.hp + target.shield,
  })
}

function hitsOnTiles(
  tiles: Tile[],
  attacker: Unit,
  from: Tile,
  units: Unit[],
  field: Field,
  power: number,
  unblockable: boolean,
  ignoreArmor: boolean,
  includeAllies: boolean,
): HitPreview[] {
  const hits: HitPreview[] = []
  for (const tile of tiles) {
    if (warded(tile, from, field)) continue
    const unit = occupant(units, tile)
    if (unit && unit.id !== attacker.id && (includeAllies || unit.team !== attacker.team)) {
      pushHit(hits, attacker, from, unit, units, power, unblockable, ignoreArmor, 0)
    }
    const tree = field.trees.find((entry) => entry.hp > 0 && entry.x === tile.x && entry.y === tile.y)
    if (tree) {
      hits.push({
        targetId: `tree:${tree.id}`,
        x: tree.x,
        y: tree.y,
        angle: 'front',
        block: 0,
        amount: power,
        equation: `${power} thorns = ${power}`,
        lethal: power >= tree.hp,
      })
    }
  }
  return hits
}

function inDistance(from: Tile, tile: Tile, min: number, max: number): boolean {
  const distance = manhattan(from, tile)
  return distance >= min && distance <= max
}

export function previewAction(
  units: Unit[],
  attacker: Unit,
  from: Tile,
  tile: Tile,
  field: Field = EMPTY_FIELD,
): ActionPreview | null {
  const placed = withPosition(units, attacker.id, from)
  const actor = placed.find((unit) => unit.id === attacker.id)
  if (!actor) return null
  const stats = CLASSES[actor.classId]
  const span = attackRange(actor, placed)
  if (stats.action === 'cloud') {
    if (tile.x !== from.x || tile.y !== from.y) return null
    const tiles = crossTiles(from.x, from.y).concat(
      [-2, -1, 0, 1, 2].flatMap((dy) => [-2, -1, 0, 1, 2].map((dx) => ({ x: from.x + dx, y: from.y + dy }))),
    )
    const unique = tiles.filter((spot, index, list) => list.findIndex((entry) => entry.x === spot.x && entry.y === spot.y) === index)
    return { kind: 'cloud', title: 'Steam Cloud', lines: ['Enemies in this 5×5 lose 1 range until your next turn.'], hits: [], tiles: unique.filter((spot) => spot.x >= 0 && spot.y >= 0 && spot.x < 11 && spot.y < 11) }
  }
  if (stats.action === 'heal') {
    const target = occupant(placed, tile)
    if (!target || target.team !== actor.team || !inDistance(from, target, 0, span.max)) return null
    const amount = Math.min(stats.heal, target.maxHp - target.hp)
    const lines = [`Restore ${amount} (${target.hp} → ${target.hp + amount})`, 'Cleanses poison, freeze, and jam.']
    return { kind: 'heal', title: CLASSES[target.classId].name, lines, hits: [], tiles: [tile], healTargetId: target.id, healAmount: amount, purge: true }
  }
  if (stats.action === 'shield') {
    const target = occupant(placed, tile)
    if (!target || target.team !== actor.team || target.id === actor.id || !inDistance(from, target, 1, span.max)) return null
    return {
      kind: 'shield',
      title: CLASSES[target.classId].name,
      lines: ['Shield absorbs the next 20 damage.'],
      hits: [],
      tiles: [tile],
      shieldTargetId: target.id,
      shieldAmount: 20,
    }
  }
  if (stats.action === 'frost') {
    const target = occupant(placed, tile)
    if (!target || target.team === actor.team || !inDistance(from, target, span.min, span.max)) return null
    if (!canSeeStats(placed, actor.team, target)) return null
    return {
      kind: 'frost',
      title: 'Frost Lock',
      lines: [`Freeze ${CLASSES[target.classId].name}. No damage. They skip turns while you keep focus.`],
      hits: [],
      tiles: [tile],
      frostTargetId: target.id,
    }
  }
  if (stats.action === 'shove') {
    const target = occupant(placed, tile)
    if (target && target.team !== actor.team && manhattan(from, target) === 1 && !warded(target, from, field)) {
      const hits: HitPreview[] = []
      pushHit(hits, actor, from, target, placed, stats.power, false, false, 0)
      return { kind: 'strike', title: 'Shove', lines: hits.map((hit) => `${hit.angle.toUpperCase()} · block ${hit.block}% · ${hit.equation}`), hits, tiles: [tile], knockback: 1 }
    }
    if (chebyshev(from, tile) !== 1 || (tile.x === from.x && tile.y === from.y)) return null
    const bubbleTiles = twoByTwo(tile).filter((spot) => chebyshev(from, spot) <= 2 && !(spot.x === from.x && spot.y === from.y))
    if (bubbleTiles.length < 3) return null
    return { kind: 'bubble', title: 'Bulwark bubble', lines: ['2×2 bubble until your next turn. Outside attacks cannot hit inside.'], hits: [], tiles: bubbleTiles, bubbleTiles }
  }
  if (!inDistance(from, tile, span.min, span.max)) return null
  if (stats.action === 'line') {
    const line = straightLine(from, tile, stats.range)
    if (!line || !line.some((spot) => spot.x === tile.x && spot.y === tile.y)) return null
    const hits = hitsOnTiles(line, actor, from, placed, field, stats.power, true, false, false)
    return {
      kind: 'line',
      title: 'Cipher line',
      lines: hits.length ? hits.map((hit) => `${hit.equation} · Jam +1 wait`) : ['Empty line. Jam finds no one.'],
      hits,
      tiles: line,
    }
  }
  if (stats.action === 'cross') {
    const tiles = crossTiles(tile.x, tile.y)
    const hits = hitsOnTiles(tiles, actor, from, placed, field, stats.power, true, false, true)
    const grow = actor.classId === 'thornsmith'
      ? tiles.filter((spot) => !occupant(placed, spot) && !field.trees.some((tree) => tree.hp > 0 && tree.x === spot.x && tree.y === spot.y))
      : []
    return {
      kind: 'cross',
      title: actor.classId === 'thornsmith' ? 'Thorn cross' : 'Mortar cross',
      lines: hits.length ? hits.map((hit) => `${hit.angle.toUpperCase()} · unblockable · ${hit.equation}`) : ['No one stands in the cross.'],
      hits,
      tiles,
      grow,
    }
  }
  if (stats.action === 'poison') {
    const tiles = twoByTwo(tile).filter((spot) => manhattan(from, spot) <= span.max + 1)
    if (!tiles.some((spot) => spot.x === tile.x && spot.y === tile.y)) return null
    return {
      kind: 'poison',
      title: 'Venom',
      lines: ['8 poison damage per turn for 3 turns. Unblockable.'],
      hits: [],
      tiles,
      poisonTurns: 3,
      poisonDamage: 8,
    }
  }
  if (stats.needsLos && !losClear(from, tile, sightBlocked(placed, field, actor.id))) return null
  const target = occupant(placed, tile)
  if (!target || target.team === actor.team) return null
  if (warded(target, from, field)) return null
  if (!canSeeStats(placed, actor.team, target)) return null
  const power = stats.action === 'mason' && manhattan(from, target) > 1 ? stats.splash : stats.power
  const hits: HitPreview[] = []
  for (let strike = 0; strike < stats.strikes; strike += 1) {
    pushHit(hits, actor, from, target, placed, power, stats.unblockable, stats.ignoreArmor, stats.backRate)
  }
  if (stats.splash > 0 && stats.action === 'strike') {
    for (const other of placed) {
      if (other.hp <= 0 || other.id === target.id || other.id === actor.id) continue
      if (chebyshev(other, target) > 1) continue
      if (warded(other, from, field)) continue
      pushHit(hits, actor, from, other, placed, stats.splash, stats.unblockable, stats.ignoreArmor, 0)
    }
  }
  const kind = stats.action === 'arc' ? 'arc' : stats.action === 'mason' && manhattan(from, target) > 1 ? 'boulder' : 'strike'
  return {
    kind,
    title: CLASSES[target.classId].name,
    lines: hits.map((hit) => `${hit.angle.toUpperCase()} · block ${hit.block}% · ${hit.equation}`),
    hits,
    tiles: stats.splash > 0 && stats.action === 'strike'
      ? [{ x: target.x, y: target.y }, ...placed.filter((unit) => unit.hp > 0 && unit.id !== actor.id && chebyshev(unit, target) <= 1).map((unit) => ({ x: unit.x, y: unit.y }))]
      : [tile],
    knockback: stats.knockback,
  }
}

export function shroudHint(): string {
  return 'Steam hangs here. Enemies inside lose a point of range.'
}

export function victor(units: Unit[]): TeamId | 'draw' | null {
  const combat = (team: TeamId) => units.some((unit) => unit.hp > 0 && unit.team === team && !CLASSES[unit.classId].device)
  const south = combat('a')
  const north = combat('b')
  if (south && north) return null
  if (!south && !north) return 'draw'
  return south ? 'a' : 'b'
}

export function nextRand(seed: number): { value: number; seed: number } {
  let state = (seed + 0x6d2b79f5) | 0
  let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
  const value = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  return { value, seed: state >>> 0 }
}

export function rollBlocked(block: number, seed: number): { blocked: boolean; seed: number } {
  if (block <= 0) return { blocked: false, seed }
  const roll = nextRand(seed)
  return { blocked: roll.value * 100 < block, seed: roll.seed }
}

export function attackVerb(classId: Unit['classId']): string {
  if (classId === 'marksman') return 'fires on'
  if (classId === 'cryptomancer') return 'lances'
  if (classId === 'relay') return 'arcs into'
  if (classId === 'infiltrator') return 'breaches'
  if (classId === 'colossus') return 'slams'
  if (classId === 'enforcer') return 'strikes'
  if (classId === 'thornsmith') return 'scourges'
  if (classId === 'mason') return 'hammers'
  if (classId === 'artillerist') return 'shells'
  if (classId === 'censer') return 'censers'
  if (classId === 'shade') return 'freezes'
  return 'engages'
}

export function breakFocus(units: Unit[], shadeId: string): Unit[] {
  return units.map((unit) => {
    if (unit.id === shadeId) return { ...unit, focusId: null, focusHp: 0 }
    if (unit.frozenBy === shadeId) return { ...unit, frozenBy: null }
    return unit
  })
}
