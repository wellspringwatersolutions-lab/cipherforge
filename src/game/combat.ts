import { CLASSES } from './catalog'
import { approachAngle, chebyshev, crossTiles, lineTiles, manhattan } from './geometry'
import type { Tile } from './geometry'
import { canSeeStats, withPosition } from './fog'
import type { ActionPreview, Angle, HitPreview, TeamId, Unit } from './types'

export function blockChance(target: Unit, angle: Angle, units: Unit[] = []): number {
  if (angle === 'back' || target.jam > 0) return 0
  const fog = units.some(
    (unit) => unit.hp > 0 && unit.id !== target.id && unit.team === target.team && unit.classId === 'fog' && chebyshev(unit, target) <= 1,
  )
  const front = CLASSES[target.classId].block + (fog ? 20 : 0)
  if (front <= 0) return 0
  const chance = angle === 'front' ? front : front / 2
  return Math.min(80, chance)
}

export function bastionReduction(target: Unit, units: Unit[]): number {
  let amount = 0
  for (const unit of units) {
    if (unit.hp <= 0 || unit.team !== target.team || unit.id === target.id) continue
    if (unit.classId === 'bastion' && chebyshev(unit, target) <= 2) amount += 2
  }
  if (target.sealedBy) {
    const source = units.find((unit) => unit.id === target.sealedBy && unit.hp > 0 && unit.classId === 'bastion')
    if (source) amount += 2
  }
  return Math.min(6, amount)
}

export function equation(
  power: number,
  pierce: boolean,
  armor: number,
  reduct: number,
  flank: number,
  flankWord: string,
  amount: number,
): string {
  const parts = [pierce ? `${power} pierce` : `${power}`]
  if (!pierce) parts.push(`− ${armor} armor`)
  if (flank > 0) parts.push(`+ ${flank} ${flankWord}`)
  if (reduct > 0) parts.push(`− ${reduct} bastion`)
  parts.push(`= ${amount}`)
  return parts.join(' ')
}

export function hitPreview(attacker: Unit, from: Tile, target: Unit, units: Unit[]): HitPreview {
  const stats = CLASSES[attacker.classId]
  const angle = approachAngle(from.x, from.y, target.x, target.y, target.facing)
  const block = blockChance(target, angle, units)
  const reduct = bastionReduction(target, units)
  const flank = angle === 'back' ? stats.backBonus : 0
  const armor = stats.pierce ? 0 : CLASSES[target.classId].armor
  const amount = Math.max(0, stats.power - armor - reduct + flank)
  const flankWord = attacker.classId === 'infiltrator' ? 'breach' : 'flank'
  return {
    targetId: target.id,
    x: target.x,
    y: target.y,
    angle,
    block,
    amount,
    equation: equation(stats.power, stats.pierce, armor, reduct, flank, flankWord, amount),
    lethal: amount >= target.hp,
  }
}

function occupant(units: Unit[], tile: Tile): Unit | undefined {
  return units.find((unit) => unit.hp > 0 && unit.x === tile.x && unit.y === tile.y)
}

function strikePreview(units: Unit[], attacker: Unit, from: Tile, tile: Tile): ActionPreview | null {
  const stats = CLASSES[attacker.classId]
  const target = occupant(units, tile)
  if (!target || target.team === attacker.team) return null
  const distance = manhattan(from, target)
  if (distance < stats.minRange || distance > stats.range) return null
  if (!canSeeStats(units, attacker.team, target)) return null
  const hit = hitPreview(attacker, from, target, units)
  const jamLine = stats.jamOnHit ? 'On a connecting hit: Jam for 2 cycles (block 0, then 2 corrosion at each of those cycles).' : ''
  return {
    kind: 'strike',
    title: CLASSES[target.classId].name,
    lines: [
      `${hit.angle.toUpperCase()} · block ${hit.block}%`,
      hit.equation,
      hit.block > 0 ? 'A successful block negates the hit.' : 'No block on this angle.',
      jamLine,
    ].filter((line) => line.length > 0),
    hits: [hit],
    tiles: [tile],
  }
}

function lancePreview(units: Unit[], attacker: Unit, from: Tile, tile: Tile): ActionPreview | null {
  const stats = CLASSES[attacker.classId]
  const distance = manhattan(from, tile)
  if (distance < stats.minRange || distance > stats.range) return null
  const center = occupant(units, tile)
  if (!center || center.team === attacker.team || !canSeeStats(units, attacker.team, center)) return null
  const tiles = lineTiles(from, tile)
  const hits: HitPreview[] = []
  for (const spot of tiles) {
    const unit = occupant(units, spot)
    if (!unit || unit.id === attacker.id) continue
    hits.push(hitPreview(attacker, from, unit, units))
  }
  return {
    kind: 'lance',
    title: 'Cipher line',
    lines: hits.map((hit) => {
      const unit = units.find((entry) => entry.id === hit.targetId)
      const name = unit ? CLASSES[unit.classId].short : 'UNIT'
      return `${name} · ${hit.angle.toUpperCase()} · block ${hit.block}% · ${hit.equation}`
    }),
    hits,
    tiles,
  }
}

function mortarPreview(units: Unit[], attacker: Unit, from: Tile, tile: Tile): ActionPreview | null {
  const stats = CLASSES[attacker.classId]
  const distance = manhattan(from, tile)
  if (distance < stats.minRange || distance > stats.range) return null
  const center = occupant(units, tile)
  if (center && center.team !== attacker.team && !canSeeStats(units, attacker.team, center)) return null
  const tiles = crossTiles(tile.x, tile.y)
  const hits: HitPreview[] = []
  for (const spot of tiles) {
    const unit = occupant(units, spot)
    if (!unit) continue
    if (unit.team !== attacker.team && !canSeeStats(units, attacker.team, unit)) continue
    hits.push(hitPreview(attacker, from, unit, units))
  }
  const lines = hits.map((hit) => {
    const unit = units.find((entry) => entry.id === hit.targetId)
    const name = unit ? CLASSES[unit.classId].short : 'UNIT'
    const side = unit && unit.team === attacker.team ? 'ALLY' : 'ENEMY'
    return `${name} ${side} · ${hit.angle.toUpperCase()} · block ${hit.block}% · ${hit.equation}`
  })
  if (lines.length === 0) lines.push('No visible unit in the cross. Shrouded contacts are not struck.')
  return {
    kind: 'mortar',
    title: 'Canister cross',
    lines,
    hits,
    tiles,
  }
}

function healPreview(units: Unit[], attacker: Unit, from: Tile, tile: Tile): ActionPreview | null {
  const stats = CLASSES[attacker.classId]
  const target = occupant(units, tile)
  if (!target || target.team !== attacker.team) return null
  if (manhattan(from, target) > stats.range) return null
  const amount = Math.min(stats.heal, target.maxHp - target.hp)
  const lines = [`Restore ${amount} (${target.hp} → ${target.hp + amount})`]
  if (target.jam > 0) lines.push('Purge Jam.')
  if (amount === 0 && target.jam === 0) lines.push('Already at full plate and clean.')
  return {
    kind: 'heal',
    title: CLASSES[target.classId].name,
    lines,
    hits: [],
    tiles: [tile],
    healTargetId: target.id,
    healAmount: amount,
    purge: target.jam > 0,
  }
}

function sealPreview(units: Unit[], attacker: Unit, from: Tile, tile: Tile): ActionPreview | null {
  const target = occupant(units, tile)
  if (!target || target.team !== attacker.team || target.id === attacker.id) return null
  if (chebyshev(from, target) > 2) return null
  return {
    kind: 'seal',
    title: CLASSES[target.classId].name,
    lines: ['Seal: −2 more incoming damage.', 'Lasts until this bastion seals elsewhere or is scrapped.', 'Stacks with the aura, capped at 6.'],
    hits: [],
    tiles: [tile],
    sealTargetId: target.id,
  }
}

export function previewAction(units: Unit[], attacker: Unit, from: Tile, tile: Tile): ActionPreview | null {
  const placed = withPosition(units, attacker.id, from)
  const actor = placed.find((unit) => unit.id === attacker.id)
  if (!actor) return null
  const stats = CLASSES[actor.classId]
  if (stats.action === 'strike') return strikePreview(placed, actor, from, tile)
  if (stats.action === 'lance') return lancePreview(placed, actor, from, tile)
  if (stats.action === 'mortar') return mortarPreview(placed, actor, from, tile)
  if (stats.action === 'heal') return healPreview(placed, actor, from, tile)
  if (stats.action === 'seal') return sealPreview(placed, actor, from, tile)
  return null
}

export function shroudHint(): string {
  return 'Shrouded contact. Step adjacent to spot facing, plate, and HP. You cannot target it yet.'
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
  if (classId === 'tesla') return 'arcs into'
  if (classId === 'infiltrator') return 'breaches'
  if (classId === 'colossus') return 'slams'
  if (classId === 'enforcer') return 'strikes'
  return 'engages'
}
