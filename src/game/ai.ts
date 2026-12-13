import { CLASSES, fragileClass, recoveryCost } from './catalog'
import { blockerKeys, previewAction } from './combat'
import { canSeeStats, shroudRadius, withPosition } from './fog'
import { chebyshev, dirToward, manhattan, reachable } from './geometry'
import type { Tile } from './geometry'
import type { ActionPreview, AiBeat, Difficulty, Field, Unit } from './types'

const EMPTY: Field = { trees: [], bubbles: [] }

function blockers(units: Unit[], ignoreId: string, field: Field, floating: boolean): Set<string> {
  return blockerKeys(units, field, ignoreId, floating)
}

function listTargets(actor: Unit, units: Unit[]): Tile[] {
  const stats = CLASSES[actor.classId]
  if (stats.action === 'cloud') return [{ x: actor.x, y: actor.y }]
  if (stats.action === 'cross' || stats.action === 'poison' || stats.action === 'shove') {
    const tiles: Tile[] = []
    for (let y = 0; y < 11; y += 1) {
      for (let x = 0; x < 11; x += 1) {
        const distance = manhattan(actor, { x, y })
        if (distance >= stats.minRange && distance <= stats.range) tiles.push({ x, y })
      }
    }
    return tiles
  }
  if (stats.action === 'shield') {
    return units
      .filter((unit) => unit.hp > 0 && unit.team === actor.team && unit.id !== actor.id && manhattan(actor, unit) <= stats.range)
      .map((unit) => ({ x: unit.x, y: unit.y }))
  }
  if (stats.action === 'heal') {
    return units
      .filter((unit) => unit.hp > 0 && unit.team === actor.team && manhattan(actor, unit) <= stats.range)
      .map((unit) => ({ x: unit.x, y: unit.y }))
  }
  return units
    .filter((unit) => {
      if (unit.hp <= 0 || unit.team === actor.team) return false
      if (!canSeeStats(units, actor.team, unit)) return false
      const distance = manhattan(actor, unit)
      return distance >= stats.minRange && distance <= stats.range
    })
    .map((unit) => ({ x: unit.x, y: unit.y }))
}

function scorePreview(preview: ActionPreview, attacker: Unit, units: Unit[], difficulty: Difficulty): number {
  if (preview.kind === 'heal') {
    const target = units.find((unit) => unit.id === preview.healTargetId)
    let score = (preview.healAmount ?? 0) * (difficulty === 'tactical' ? 1.25 : 1)
    if (preview.purge) score += 4
    if (difficulty === 'tactical' && target && target.hp <= target.maxHp / 2) score += 2
    return score
  }
  if (preview.kind === 'shield') return difficulty === 'tactical' ? 5 : 3
  if (preview.kind === 'frost') return difficulty === 'tactical' ? 9 : 6
  if (preview.kind === 'bubble') return 3
  if (preview.kind === 'poison') return difficulty === 'tactical' ? 7 : 4
  if (preview.kind === 'cloud') return 2
  let score = 0
  let enemies = 0
  for (const hit of preview.hits) {
    const target = units.find((unit) => unit.id === hit.targetId)
    if (!target) continue
    const friendly = target.team === attacker.team
    const expected = difficulty === 'tactical' ? hit.amount * (1 - hit.block / 100) : hit.amount
    if (friendly) {
      score -= expected * (difficulty === 'tactical' ? 3 : 2) + 2
      if (target.id === attacker.id) score -= 14
      continue
    }
    enemies += 1
    score += expected
    if (hit.lethal) score += difficulty === 'tactical' ? 10 * (1 - hit.block / 100) : 6
    if (difficulty === 'tactical' && target.hp < target.maxHp) score += 2.5
    if (difficulty === 'tactical' && hit.angle === 'back') score += attacker.classId === 'infiltrator' ? 3 : 1
    if (difficulty === 'tactical' && attacker.classId === 'cryptomancer' && CLASSES[target.classId].block >= 20) {
      score += 4
    }
    if (difficulty === 'tactical' && target.classId === 'fog') score += 3
    if (difficulty === 'tactical' && target.classId === 'bastion') score += 1.5
  }
  if (difficulty === 'tactical' && (preview.kind === 'cross' || preview.kind === 'line') && enemies >= 2) score += (enemies - 1) * 2
  return score
}

function deepenScore(unit: Unit, units: Unit[], difficulty: Difficulty): number {
  let gain = 0
  for (const ally of units) {
    if (ally.hp <= 0 || ally.team !== unit.team || ally.id === unit.id) continue
    const distance = chebyshev(unit, ally)
    if (distance <= 1 || distance > 2) continue
    gain += fragileClass(ally.classId) ? 3 : 1.1
  }
  if (difficulty === 'casual') return gain >= 3 ? gain : 0
  return gain
}

function positionScore(unit: Unit, units: Unit[], difficulty: Difficulty): number {
  const stats = CLASSES[unit.classId]
  const foes = units.filter((entry) => entry.hp > 0 && entry.team !== unit.team)
  const seen = foes.filter((foe) => canSeeStats(units, unit.team, foe))
  const blips = foes.filter((foe) => !canSeeStats(units, unit.team, foe))
  let score = 0
  if (stats.action === 'strike' && stats.range <= 1 && !stats.device) {
    const pool = seen.length > 0 ? seen : foes
    if (pool.length > 0) {
      const nearest = Math.min(...pool.map((foe) => manhattan(unit, foe)))
      score += (8 - nearest) * 0.35
    }
  }
  if (stats.range >= 3 && stats.action === 'strike') {
    const crowded = foes.some((foe) => {
      const foeStats = CLASSES[foe.classId]
      return !foeStats.device && foeStats.range <= 1 && manhattan(unit, foe) <= foeStats.move
    })
    if (crowded) score -= difficulty === 'tactical' ? 2.5 : 1
    if (seen.some((foe) => {
      const distance = manhattan(unit, foe)
      return distance >= stats.minRange && distance <= stats.range
    })) score += 0.45
  }
  if (difficulty === 'tactical' && fragileClass(unit.classId)) {
    const veiled = units.some(
      (entry) => entry.hp > 0 && entry.team === unit.team && entry.classId === 'fog' && chebyshev(entry, unit) <= shroudRadius(entry),
    )
    if (veiled) score += 1.7
  }
  const spotting = blips.filter((blip) => chebyshev(unit, blip) <= 1).length
  score += spotting * (difficulty === 'tactical' ? 2.4 : 0.7)
  if (difficulty === 'tactical' && (unit.classId === 'enforcer' || unit.classId === 'colossus')) {
    for (const ally of units) {
      if (ally.hp <= 0 || ally.team !== unit.team || ally.id === unit.id || !fragileClass(ally.classId)) continue
      const pressed = seen.some((foe) => manhattan(foe, ally) <= 4)
      if (pressed && chebyshev(unit, ally) === 1) score += 1.5
    }
  }
  return score
}

function chooseFacing(unit: Unit, units: Unit[], difficulty: Difficulty): 'N' | 'E' | 'S' | 'W' {
  const foes = units.filter((entry) => entry.hp > 0 && entry.team !== unit.team && canSeeStats(units, unit.team, entry))
  if (foes.length === 0) return unit.team === 'a' ? 'N' : 'S'
  const ranked = [...foes].sort((a, b) => {
    if (difficulty === 'tactical') {
      const power = CLASSES[b.classId].power - CLASSES[a.classId].power
      if (power !== 0) return power
    }
    const distance = manhattan(unit, a) - manhattan(unit, b)
    if (distance !== 0) return distance
    return a.id < b.id ? -1 : 1
  })
  const threat = ranked[0]
  if (!threat) return unit.facing
  return dirToward(unit, threat)
}

type Candidate = { score: number; recovery: number; key: string; beats: AiBeat[] }

function better(next: Candidate, current: Candidate | null): boolean {
  if (!current) return true
  if (next.score > current.score + 1e-9) return true
  if (Math.abs(next.score - current.score) > 1e-9) return false
  if (next.recovery !== current.recovery) return next.recovery < current.recovery
  return next.key < current.key
}

export function planAi(units: Unit[], activeId: string, difficulty: Difficulty, field: Field = EMPTY): AiBeat[] {
  const unit = units.find((entry) => entry.id === activeId && entry.hp > 0)
  if (!unit) return [{ kind: 'skip' }, { kind: 'face', dir: 'N' }]
  const stats = CLASSES[unit.classId]
  const stay = { x: unit.x, y: unit.y }
  const destinations = stats.move > 0 ? [stay, ...reachable(stay, stats.move, blockers(units, unit.id, field, stats.float))] : [stay]
  let best: Candidate | null = null

  for (const dest of destinations) {
    const moved = dest.x !== unit.x || dest.y !== unit.y
    const placed = withPosition(units, unit.id, dest)
    const actor = placed.find((entry) => entry.id === unit.id)
    if (!actor) continue
    const options: { kind: 'act' | 'skip' | 'deepen'; preview: ActionPreview | null; x?: number; y?: number }[] = []
    if (stats.action === 'cloud') {
      options.push({ kind: 'deepen', preview: null })
      options.push({ kind: 'skip', preview: null })
    } else {
      options.push({ kind: 'skip', preview: null })
      for (const target of listTargets(actor, placed)) {
        const preview = previewAction(placed, actor, dest, target, field)
        if (preview) options.push({ kind: 'act', preview, x: target.x, y: target.y })
      }
    }

    for (const option of options) {
      const acted = option.kind !== 'skip'
      let score = positionScore(actor, placed, difficulty)
      if (option.kind === 'deepen') score += deepenScore(actor, placed, difficulty)
      else if (option.preview) score += scorePreview(option.preview, actor, placed, difficulty)
      else score += 0.05
      const recovery = recoveryCost(stats.recovery, moved, acted)
      const beats: AiBeat[] = []
      if (stats.move > 0) {
        beats.push(moved ? { kind: 'move', x: dest.x, y: dest.y } : { kind: 'hold' })
      }
      if (option.kind === 'deepen') beats.push({ kind: 'deepen' })
      else if (option.kind === 'act' && option.x !== undefined && option.y !== undefined) {
        beats.push({ kind: 'act', x: option.x, y: option.y })
      } else beats.push({ kind: 'skip' })
      beats.push({ kind: 'face', dir: chooseFacing(actor, placed, difficulty) })
      const key = `${dest.x},${dest.y},${option.kind},${option.x ?? -1},${option.y ?? -1}`
      const candidate = { score, recovery, key, beats }
      if (better(candidate, best)) best = candidate
    }
  }

  return best?.beats ?? [{ kind: 'skip' }, { kind: 'face', dir: unit.facing }]
}
