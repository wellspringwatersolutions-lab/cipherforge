import type { TeamId, Unit } from './types'
import { disk } from './geometry'
import type { Tile } from './geometry'

export function shroudRadius(unit: Unit): number {
  if (unit.classId !== 'fog' || unit.hp <= 0) return 0
  return unit.deep ? 2 : 1
}

export function shroudTilesFor(unit: Unit, radius = shroudRadius(unit)): Tile[] {
  if (radius <= 0) return []
  return disk(unit, radius)
}

export function tileHiddenFrom(_units: Unit[], _viewer: TeamId, _x: number, _y: number): boolean {
  return false
}

export function intelOf(units: Unit[], viewer: TeamId, unit: Unit): 'self' | 'full' | 'blip' {
  if (unit.team === viewer) return 'self'
  if (tileHiddenFrom(units, viewer, unit.x, unit.y)) return 'blip'
  return 'full'
}

export function canSeeStats(units: Unit[], viewer: TeamId, unit: Unit): boolean {
  return intelOf(units, viewer, unit) !== 'blip'
}

export function otherTeam(team: TeamId): TeamId {
  return team === 'a' ? 'b' : 'a'
}

export function withPosition(units: Unit[], id: string, at: Tile): Unit[] {
  return units.map((unit) => (unit.id === id ? { ...unit, x: at.x, y: at.y } : unit))
}
