import { planAi } from './ai'
import { blankStatus, CLASSES, COLOR_ORDER, COLORS, compareTurn, draftError, PRESETS, recoveryCost } from './catalog'
import { attackVerb, blockerKeys, breakFocus, previewAction, rollBlocked, victor } from './combat'
import { canSeeStats, otherTeam, withPosition } from './fog'
import { coordLabel, deployZone, dirToward, mirrorTile, pathTo, playable, reachable } from './geometry'
import type { AiBeat, Dir, Flash, FloatText, GameState, LogLine, Placement, TeamId, Unit } from './types'
import { BUDGET, MAX_UNITS } from './types'
import type { Action, ClassId, ColorId } from './types'

export function initialState(): GameState {
  return {
    screen: 'title',
    mode: 'ai',
    difficulty: 'casual',
    setupStep: 'a',
    colors: { a: 'amber', b: 'phosphor' },
    selectedClass: null,
    drafts: { a: [], b: [] },
    aiPreset: 'signal',
    note: '',
    south: [],
    north: [],
    units: [],
    phase: 'move',
    pendingPhase: 'move',
    activeId: null,
    cycle: 0,
    moved: false,
    acted: false,
    origin: null,
    log: [],
    logSeq: 0,
    floats: [],
    flashes: [],
    fxSeq: 0,
    seed: 1,
    winner: null,
    aiQueue: [],
    lastTeam: null,
    trees: [],
    bubbles: [],
  }
}

export function controller(state: Pick<GameState, 'mode'>, team: TeamId): 'human' | 'ai' {
  if (state.mode === 'hotseat' || state.mode === 'online') return 'human'
  return team === 'a' ? 'human' : 'ai'
}

export function viewingTeam(state: GameState): TeamId {
  if (state.mode === 'hotseat' && state.phase !== 'handoff' && state.phase !== 'over') {
    const active = state.units.find((unit) => unit.id === state.activeId)
    if (active) return active.team
  }
  return 'a'
}

export function logText(line: LogLine, viewer: TeamId): string | null {
  if (line.detailTeam === viewer && line.detailText) return line.detailText
  if (!line.publicText) return null
  return line.publicText
}

export function mirrorPlacements(list: Placement[]): Placement[] {
  return list.map((placement) => {
    const tile = mirrorTile(placement.x, placement.y)
    return { classId: placement.classId, x: tile.x, y: tile.y }
  })
}

function clonePlacements(list: Placement[]): Placement[] {
  return list.map((placement) => ({ ...placement }))
}

function sideLabel(state: GameState, team: TeamId): string {
  const name = COLORS[state.colors[team]].name
  if (state.mode === 'ai') return team === 'a' ? `${name} apparatus` : `${name} machine`
  return team === 'a' ? `${name} south` : `${name} north`
}

function unitName(unit: Unit): string {
  return CLASSES[unit.classId].name
}

function unitLabel(unit: Unit): string {
  return `${unitName(unit)} (${coordLabel(unit.x, unit.y)})`
}

function withLog(state: GameState, entry: Omit<LogLine, 'id'>): GameState {
  const id = state.logSeq + 1
  return {
    ...state,
    logSeq: id,
    log: [...state.log, { ...entry, id }].slice(-80),
  }
}

function addFloat(state: GameState, float: Omit<FloatText, 'id'>): GameState {
  const id = state.fxSeq + 1
  return {
    ...state,
    fxSeq: id,
    floats: [...state.floats, { ...float, id }].slice(-24),
  }
}

function addFlash(state: GameState, flash: Omit<Flash, 'id'>): GameState {
  const id = state.fxSeq + 1
  return {
    ...state,
    fxSeq: id,
    flashes: [...state.flashes, { ...flash, id }].slice(-30),
  }
}

function living(units: Unit[]): Unit[] {
  return units.filter((unit) => unit.hp > 0)
}

function activeUnit(state: GameState): Unit | undefined {
  return state.units.find((unit) => unit.id === state.activeId && unit.hp > 0)
}

function humanAllowed(state: GameState): boolean {
  if (state.phase === 'over' || state.phase === 'handoff') return false
  if (state.aiQueue.length > 0) return false
  const unit = activeUnit(state)
  if (!unit) return false
  return controller(state, unit.team) === 'human'
}

function finishMatch(state: GameState, winner: TeamId | 'draw'): GameState {
  const text = winner === 'draw'
    ? 'Mutual burnout. Both combat crews are scrapped.'
    : `${sideLabel(state, winner)} holds the forge.`
  return withLog({ ...state, phase: 'over', winner, aiQueue: [], activeId: null }, { publicText: text })
}

function startTurn(state: GameState): GameState {
  let cursor = state
  for (let guard = 0; guard < 40; guard += 1) {
    const queue = cursor.units.filter((unit) => unit.hp > 0).sort(compareTurn)
    const next = queue[0]
    if (!next) return finishMatch(cursor, 'draw')
    let working = cursor
    if (next.classId === 'fog' && next.cloud) {
      working = {
        ...working,
        units: working.units.map((unit) => (unit.id === next.id ? { ...unit, cloud: false } : unit)),
      }
    }
    working = { ...working, bubbles: working.bubbles.filter((bubble) => bubble.ownerId !== next.id) }
    let unit = working.units.find((entry) => entry.id === next.id)
    if (!unit) return working
    if (unit.frozenBy) {
      const shade = working.units.find((entry) => entry.id === unit?.frozenBy && entry.hp > 0)
      const broken = !shade || shade.jam > 0 || shade.poison > 0 || Boolean(shade.frozenBy) || (shade.focusHp > 0 && shade.hp < shade.focusHp)
      if (broken || !shade) {
        working = { ...working, units: breakFocus(working.units, unit.frozenBy) }
      } else {
        working = {
          ...working,
          units: working.units.map((entry) => (entry.id === unit?.id ? { ...entry, readyAt: entry.readyAt + 1 } : entry)),
        }
        working = withLog(working, { publicText: `${unitLabel(unit)} is frozen and skips the turn.` })
        cursor = working
        continue
      }
    }
    unit = working.units.find((entry) => entry.id === next.id)
    if (!unit) {
      cursor = working
      continue
    }
    if (unit.poison > 0) {
      const hp = unit.hp - 8
      working = withLog(working, { publicText: `Poison eats ${unitLabel(unit)} for 8.` })
      working = addFloat(working, { x: unit.x, y: unit.y, text: '-8', kind: 'damage', scope: 'all' })
      let units = working.units.map((entry) => (entry.id === unit?.id ? { ...entry, hp, poison: entry.poison - 1 } : entry))
      if (hp <= 0) {
        units = breakFocus(units.filter((entry) => entry.hp > 0), unit.id)
        working = withLog({ ...working, units }, { publicText: `${unitName(unit)} is scrapped by poison.` })
        if (victor(units)) return finishMatch({ ...working, units }, victor(units) as 'a' | 'b' | 'draw')
        cursor = { ...working, units }
        continue
      }
      if (unit.classId === 'shade') units = breakFocus(units, unit.id)
      working = { ...working, units }
    }
    unit = working.units.find((entry) => entry.id === next.id)
    if (!unit) {
      cursor = working
      continue
    }
    const pending = CLASSES[unit.classId].move > 0 ? 'move' : 'act'
    const human = controller(working, unit.team) === 'human'
    const handoff = human && working.mode === 'hotseat' && (working.lastTeam === null || working.lastTeam !== unit.team)
    const aiQueue = !human && !handoff ? planAi(working.units, unit.id, working.difficulty, { trees: working.trees, bubbles: working.bubbles }) : []
    return {
      ...working,
      activeId: unit.id,
      phase: handoff ? 'handoff' : pending,
      pendingPhase: pending,
      moved: false,
      acted: false,
      origin: null,
      cycle: working.cycle + 1,
      aiQueue,
      lastTeam: handoff ? working.lastTeam : unit.team,
    }
  }
  return cursor
}

export function createBattle(base: GameState, south: Placement[], north: Placement[], seed: number): GameState {
  const units: Unit[] = []
  const spawn = (team: TeamId, list: Placement[]) => {
    list.forEach((placement, index) => {
      const stats = CLASSES[placement.classId]
      units.push({
        id: `${team}-${placement.classId}-${index}`,
        classId: placement.classId,
        team,
        x: placement.x,
        y: placement.y,
        hp: stats.hp,
        maxHp: stats.hp,
        facing: team === 'a' ? 'N' : 'S',
        readyAt: stats.recovery,
        ...blankStatus(),
      })
    })
  }
  spawn('a', south)
  spawn('b', north)
  const opened = withLog(
    {
      ...base,
      screen: 'battle',
      south: clonePlacements(south),
      north: clonePlacements(north),
      units,
      phase: 'move',
      pendingPhase: 'move',
      activeId: null,
      cycle: 0,
      moved: false,
      acted: false,
      origin: null,
      log: [],
      logSeq: 0,
      floats: [],
      flashes: [],
      fxSeq: 0,
      seed: seed >>> 0 || 1,
      winner: null,
      aiQueue: [],
      lastTeam: null,
      trees: [],
      bubbles: [],
      note: '',
      selectedClass: null,
    },
    { publicText: 'Signals locked. Optics live. Shrouds up.' },
  )
  return startTurn(opened)
}

function movementEntry(before: Unit[], afterUnit: Unit): Omit<LogLine, 'id'> {
  const prior = before.find((unit) => unit.id === afterUnit.id) ?? afterUnit
  const enemy = otherTeam(afterUnit.team)
  const after = withPosition(before, afterUnit.id, afterUnit)
  const seenBefore = canSeeStats(before, enemy, prior)
  const seenAfter = canSeeStats(after, enemy, afterUnit)
  const detail = `${unitName(afterUnit)} (${coordLabel(prior.x, prior.y)}) advances to ${coordLabel(afterUnit.x, afterUnit.y)}.`
  if (seenBefore && seenAfter) return { publicText: detail }
  if (seenBefore && !seenAfter) {
    return {
      publicText: `${unitName(afterUnit)} vanishes into the shroud at ${coordLabel(afterUnit.x, afterUnit.y)}.`,
      detailTeam: afterUnit.team,
      detailText: detail,
    }
  }
  if (!seenBefore && seenAfter) {
    return {
      publicText: `${unitName(afterUnit)} steps out of the shroud at ${coordLabel(afterUnit.x, afterUnit.y)}.`,
      detailTeam: afterUnit.team,
      detailText: detail,
    }
  }
  return {
    publicText: `A shrouded contact shifts to ${coordLabel(afterUnit.x, afterUnit.y)}.`,
    detailTeam: afterUnit.team,
    detailText: detail,
  }
}

function appendSpots(state: GameState, before: Unit[], after: Unit[], team: TeamId): GameState {
  let next = state
  for (const foe of after) {
    if (foe.hp <= 0 || foe.team === team) continue
    const wasHidden = !canSeeStats(before, team, foe)
    const nowHidden = !canSeeStats(after, team, foe)
    if (wasHidden && !nowHidden) {
      next = withLog(next, {
        publicText: '',
        detailTeam: team,
        detailText: `Spotted ${unitLabel(foe)} — ${foe.hp} HP.`,
      })
      next = addFloat(next, { x: foe.x, y: foe.y, text: 'SPOT', kind: 'spot', scope: team })
    }
  }
  return next
}

function doMove(state: GameState, x: number, y: number): GameState {
  if (state.phase !== 'move') return state
  const unit = activeUnit(state)
  if (!unit) return state
  const blocked = blockerKeys(state.units, { trees: state.trees, bubbles: state.bubbles }, unit.id, CLASSES[unit.classId].float)
  const options = reachable(unit, CLASSES[unit.classId].move, blocked)
  if (!options.some((tile) => tile.x === x && tile.y === y)) return state
  const before = state.units
  const path = pathTo(unit, { x, y }, CLASSES[unit.classId].move, blocked) ?? [{ x, y }]
  const prev = path.length > 1 ? path[path.length - 2] : unit
  const last = path[path.length - 1] ?? { x, y }
  const facing = dirToward(prev ?? unit, last)
  const units = withPosition(before, unit.id, { x, y }).map((entry) => (entry.id === unit.id ? { ...entry, facing } : entry))
  const moved = units.find((entry) => entry.id === unit.id) ?? unit
  let next: GameState = { ...state, units, phase: 'act', moved: true, origin: { x: unit.x, y: unit.y } }
  next = withLog(next, movementEntry(before, moved))
  return appendSpots(next, before, units, unit.team)
}

function doHold(state: GameState): GameState {
  if (state.phase !== 'move') return state
  const unit = activeUnit(state)
  if (!unit) return state
  const seen = canSeeStats(state.units, otherTeam(unit.team), unit)
  const detail = `${unitLabel(unit)} holds position.`
  return withLog(
    { ...state, phase: 'act', moved: false },
    seen ? { publicText: detail } : { publicText: 'A shrouded contact holds position.', detailTeam: unit.team, detailText: detail },
  )
}

function doRewind(state: GameState): GameState {
  if (state.phase !== 'act' || !state.moved || !state.origin || state.acted) return state
  const unit = activeUnit(state)
  if (!unit) return state
  const origin = state.origin
  const seen = canSeeStats(state.units, otherTeam(unit.team), unit)
  const detail = `${unitName(unit)} rewinds the step.`
  return withLog(
    {
      ...state,
      units: withPosition(state.units, unit.id, origin),
      phase: 'move',
      moved: false,
      origin: null,
    },
    seen ? { publicText: detail } : { publicText: 'A shrouded contact rewinds.', detailTeam: unit.team, detailText: detail },
  )
}

function doSkip(state: GameState): GameState {
  if (state.phase !== 'act') return state
  const unit = activeUnit(state)
  if (!unit) return state
  const seen = canSeeStats(state.units, otherTeam(unit.team), unit)
  const detail = `${unitLabel(unit)} holds fire.`
  return withLog(
    { ...state, phase: 'face', acted: false },
    seen ? { publicText: detail } : { publicText: 'A shrouded contact holds fire.', detailTeam: unit.team, detailText: detail },
  )
}

function afterAction(state: GameState, attackerId: string): GameState {
  const winner = victor(state.units)
  if (winner) return finishMatch(state, winner)
  const attacker = state.units.find((unit) => unit.id === attackerId && unit.hp > 0)
  if (!attacker) return startTurn({ ...state, aiQueue: [] })
  return { ...state, phase: 'face', acted: true }
}

function doAct(state: GameState, x: number, y: number): GameState {
  if (state.phase !== 'act' && state.phase !== 'move') return state
  if (state.acted) return state
  const unit = activeUnit(state)
  if (!unit) return state
  const preview = previewAction(state.units, unit, unit, { x, y }, { trees: state.trees, bubbles: state.bubbles })
  if (!preview) return state
  const faced = {
    ...state,
    units: state.units.map((entry) => (entry.id === unit.id ? { ...entry, facing: dirToward(unit, { x, y }) } : entry)),
  }
  const attacker = faced.units.find((entry) => entry.id === unit.id) ?? unit
  if (preview.kind === 'heal') return applyHeal(faced, attacker, preview)
  if (preview.kind === 'shield') return applyShield(faced, attacker, preview)
  if (preview.kind === 'frost') return applyFrost(faced, attacker, preview)
  if (preview.kind === 'bubble') return applyBubble(faced, attacker, preview)
  if (preview.kind === 'cloud') return ventCloud(faced, attacker)
  if (preview.kind === 'poison') return applyPoison(faced, attacker, preview)
  return applyHits(faced, attacker, preview)
}

function stepAway(from: { x: number; y: number }, target: Unit, units: Unit[], trees: GameState['trees']): { x: number; y: number } | null {
  const dir = dirToward(from, target)
  const next = { x: target.x + (dir === 'E' ? 1 : dir === 'W' ? -1 : 0), y: target.y + (dir === 'S' ? 1 : dir === 'N' ? -1 : 0) }
  if (!playable(next.x, next.y)) return null
  if (units.some((unit) => unit.hp > 0 && unit.x === next.x && unit.y === next.y)) return null
  if (trees.some((tree) => tree.hp > 0 && tree.x === next.x && tree.y === next.y)) return null
  return next
}

function applyHits(state: GameState, attacker: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  let next = state
  const hits = [...preview.hits].sort((a, b) => (a.targetId < b.targetId ? -1 : 1))
  for (const hit of hits) {
    if (hit.targetId.startsWith('tree:')) {
      const id = hit.targetId.slice(5)
      next = {
        ...next,
        trees: next.trees.map((tree) => (tree.id === id ? { ...tree, hp: tree.hp - hit.amount } : tree)).filter((tree) => tree.hp > 0),
      }
      next = addFloat(next, { x: hit.x, y: hit.y, text: `-${hit.amount}`, kind: 'damage', scope: 'all' })
      next = withLog(next, { publicText: `A thorn tree takes ${hit.amount}.` })
      continue
    }
    const target = next.units.find((unit) => unit.id === hit.targetId && unit.hp > 0)
    if (!target) continue
    const rolled = rollBlocked(hit.block, next.seed)
    next = { ...next, seed: rolled.seed }
    if (rolled.blocked) {
      next = withLog(next, { publicText: `${unitLabel(target)} — ${hit.angle.toUpperCase()}, block ${hit.block}% — BLOCKED.` })
      next = addFloat(next, { x: target.x, y: target.y, text: 'BLOCKED!', kind: 'blocked', scope: 'all' })
      next = addFlash(next, { x: target.x, y: target.y, kind: 'block', scope: 'all' })
      continue
    }
    const absorbed = Math.min(target.shield, hit.amount)
    const dealt = hit.amount - absorbed
    const hp = target.hp - dealt
    const jam = CLASSES[attacker.classId].jamOnHit ? 1 : target.jam
    const readyAt = CLASSES[attacker.classId].jamOnHit ? target.readyAt + 1 : target.readyAt
    let units = next.units.map((unit) => (unit.id === target.id ? { ...unit, hp, jam, readyAt, shield: unit.shield - absorbed } : unit))
    if (target.classId === 'shade' && (dealt > 0 || jam > target.jam)) units = breakFocus(units, target.id)
    const landing = preview.knockback ? stepAway(attacker, target, units, next.trees) : null
    if (landing && hp > 0) units = units.map((unit) => (unit.id === target.id ? { ...unit, x: landing.x, y: landing.y } : unit))
    next = { ...next, units }
    const jamText = CLASSES[attacker.classId].jamOnHit ? ' Jam +1 wait.' : ''
    next = withLog(next, {
      publicText: `${unitLabel(attacker)} ${attackVerb(attacker.classId)} ${unitName(target)} (${coordLabel(target.x, target.y)}) — ${hit.angle.toUpperCase()}, block ${hit.block}% — ${hit.equation}.${jamText}`,
    })
    next = addFloat(next, {
      x: landing?.x ?? target.x,
      y: landing?.y ?? target.y,
      text: hit.angle === 'back' ? `-${dealt} FLANK!` : `-${dealt}`,
      kind: 'damage',
      scope: 'all',
    })
    next = addFlash(next, { x: target.x, y: target.y, kind: attacker.classId === 'artillerist' || attacker.classId === 'thornsmith' ? 'mortar' : attacker.classId === 'relay' ? 'arc' : attacker.classId === 'cryptomancer' ? 'cipher' : 'kinetic', scope: 'all' })
    if (hp <= 0) {
      units = breakFocus(units.filter((unit) => unit.hp > 0), target.id)
      next = { ...next, units }
      next = withLog(next, { publicText: `${unitName(target)} is scrapped.` })
    }
  }
  if (preview.grow?.length) {
    const grown = [...next.trees]
    for (const tile of preview.grow) {
      const busy = next.units.some((unit) => unit.hp > 0 && unit.x === tile.x && unit.y === tile.y) || grown.some((tree) => tree.hp > 0 && tree.x === tile.x && tree.y === tile.y)
      if (busy) continue
      grown.push({ id: `tree-${next.fxSeq}-${tile.x}-${tile.y}`, x: tile.x, y: tile.y, hp: 20 })
    }
    const beforeTrees = next.trees.length
    next = { ...next, trees: grown }
    if (grown.length > beforeTrees) next = withLog(next, { publicText: 'Thorn trees claw up through the empty squares.' })
  }
  next = { ...next, units: living(next.units), acted: true }
  return afterAction(next, attacker.id)
}

function applyHeal(state: GameState, medic: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const target = state.units.find((unit) => unit.id === preview.healTargetId && unit.hp > 0)
  if (!target) return state
  const amount = preview.healAmount ?? 0
  const purged = target.jam > 0 || target.poison > 0 || Boolean(target.frozenBy)
  const hp = target.hp + amount
  let units = state.units.map((unit) => (unit.id === target.id ? { ...unit, hp, jam: 0, poison: 0, frozenBy: null } : unit))
  if (target.frozenBy) units = breakFocus(units, target.frozenBy)
  let next: GameState = { ...state, units, acted: true }
  const purgeText = purged ? ' and cleanses poison, freeze, and jam' : ''
  next = withLog(next, {
    publicText: `${unitLabel(medic)} restores ${unitName(target)} for ${amount} (${target.hp} → ${hp})${purgeText}.`,
  })
  next = addFloat(next, {
    x: target.x,
    y: target.y,
    text: amount > 0 ? `+${amount} HP` : 'PURGE',
    kind: 'heal',
    scope: 'all',
  })
  next = addFlash(next, { x: target.x, y: target.y, kind: 'heal', scope: 'all' })
  return afterAction(next, medic.id)
}

function applyShield(state: GameState, bastion: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const target = state.units.find((unit) => unit.id === preview.shieldTargetId && unit.hp > 0)
  if (!target) return state
  let next: GameState = {
    ...state,
    units: state.units.map((unit) => (unit.id === target.id ? { ...unit, shield: 20 } : unit)),
    acted: true,
  }
  next = withLog(next, { publicText: `${unitLabel(bastion)} wraps ${unitLabel(target)} in a shield that absorbs 20.` })
  next = addFloat(next, { x: target.x, y: target.y, text: 'SHIELD 20', kind: 'seal', scope: 'all' })
  next = addFlash(next, { x: target.x, y: target.y, kind: 'cipher', scope: 'all' })
  return afterAction(next, bastion.id)
}

function applyFrost(state: GameState, shade: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const target = state.units.find((unit) => unit.id === preview.frostTargetId && unit.hp > 0)
  if (!target) return state
  let units = breakFocus(state.units, shade.id)
  units = units.map((unit) => {
    if (unit.id === shade.id) return { ...unit, focusId: target.id, focusHp: shade.hp }
    if (unit.id === target.id) return { ...unit, frozenBy: shade.id }
    return unit
  })
  let next: GameState = { ...state, units, acted: true }
  next = withLog(next, { publicText: `${unitLabel(shade)} locks ${unitLabel(target)} in frost.` })
  next = addFloat(next, { x: target.x, y: target.y, text: 'FROZEN', kind: 'seal', scope: 'all' })
  next = addFlash(next, { x: target.x, y: target.y, kind: 'arc', scope: 'all' })
  return afterAction(next, shade.id)
}

function applyBubble(state: GameState, projector: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const tiles = preview.bubbleTiles ?? preview.tiles
  let next: GameState = {
    ...state,
    bubbles: [...state.bubbles.filter((bubble) => bubble.ownerId !== projector.id), { ownerId: projector.id, tiles }],
    acted: true,
  }
  next = withLog(next, { publicText: `${unitLabel(projector)} projects a bulwark bubble.` })
  for (const tile of tiles) next = addFlash(next, { x: tile.x, y: tile.y, kind: 'cipher', scope: 'all' })
  return afterAction(next, projector.id)
}

function applyPoison(state: GameState, censer: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const turns = preview.poisonTurns ?? 3
  let next: GameState = {
    ...state,
    units: state.units.map((unit) => {
      if (unit.hp <= 0 || unit.id === censer.id) return unit
      if (!preview.tiles.some((tile) => tile.x === unit.x && tile.y === unit.y)) return unit
      return { ...unit, poison: turns }
    }),
    acted: true,
  }
  next = withLog(next, { publicText: `${unitLabel(censer)} vents venom across ${preview.tiles.length} squares.` })
  for (const tile of preview.tiles) {
    next = addFloat(next, { x: tile.x, y: tile.y, text: 'POISON', kind: 'jam', scope: 'all' })
    next = addFlash(next, { x: tile.x, y: tile.y, kind: 'steam', scope: 'all' })
  }
  const shades = next.units.filter((unit) => unit.classId === 'shade' && unit.poison > 0)
  for (const shade of shades) next = { ...next, units: breakFocus(next.units, shade.id) }
  return afterAction(next, censer.id)
}

function ventCloud(state: GameState, unit: Unit): GameState {
  let next: GameState = {
    ...state,
    units: state.units.map((entry) => (entry.id === unit.id ? { ...entry, cloud: true } : entry)),
    acted: true,
  }
  next = withLog(next, { publicText: `${unitLabel(unit)} vents a steam cloud. Enemies inside lose 1 range.` })
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      next = addFlash(next, { x: unit.x + dx, y: unit.y + dy, kind: 'steam', scope: 'all' })
    }
  }
  return { ...next, phase: 'face' }
}

function doDeepen(state: GameState): GameState {
  if (state.phase !== 'act' && state.phase !== 'move') return state
  const unit = activeUnit(state)
  if (!unit || unit.classId !== 'fog') return state
  return ventCloud(state, unit)
}

function doFace(state: GameState, dir: Dir): GameState {
  if (state.phase !== 'face') return state
  const unit = activeUnit(state)
  if (!unit) return state
  const stats = CLASSES[unit.classId]
  const cost = recoveryCost(stats.recovery, state.moved, state.acted)
  const readyAt = unit.readyAt + cost
  const units = state.units.map((entry) => (entry.id === unit.id ? { ...entry, facing: dir, readyAt, jam: 0 } : entry))
  const updated = units.find((entry) => entry.id === unit.id) ?? unit
  const seen = canSeeStats(units, otherTeam(unit.team), updated)
  const detail = `${unitLabel(updated)} locks facing. Recovery +${cost} (due ${readyAt}).`
  const logged = withLog(
    { ...state, units },
    seen
      ? { publicText: detail }
      : { publicText: 'A shrouded contact finishes its cycle.', detailTeam: unit.team, detailText: detail },
  )
  const winner = victor(logged.units)
  if (winner) return finishMatch(logged, winner)
  return startTurn(logged)
}

function playBeat(state: GameState, beat: AiBeat): GameState {
  if (beat.kind === 'move') return doMove(state, beat.x, beat.y)
  if (beat.kind === 'hold') return doHold(state)
  if (beat.kind === 'act') return doAct(state, beat.x, beat.y)
  if (beat.kind === 'deepen') return doDeepen(state)
  if (beat.kind === 'skip') return doSkip(state)
  return doFace(state, beat.dir)
}

function setupTeam(state: GameState): TeamId {
  return state.setupStep === 'b' ? 'b' : 'a'
}

function claimColor(colors: GameState['colors'], team: TeamId, color: ColorId): GameState['colors'] {
  const other: TeamId = team === 'a' ? 'b' : 'a'
  const next = { ...colors, [team]: color }
  if (next[other] !== color) return next
  const fallback = COLOR_ORDER.find((entry) => entry !== color) ?? 'phosphor'
  return { ...next, [other]: fallback }
}

function tryPlace(draft: Placement[], classId: ClassId, x: number, y: number, team: TeamId): { next: Placement[]; note: string } {
  if (!deployZone(team, x, y)) return { next: draft, note: 'Outside your deployment ranks.' }
  const index = draft.findIndex((placement) => placement.x === x && placement.y === y)
  if (index >= 0) {
    return { next: draft, note: 'That rank is occupied. Lift the unit from the crew list.' }
  }
  const without = draft
  if (without.length >= MAX_UNITS) return { next: draft, note: 'Six units is the crew limit.' }
  const cost = without.reduce((sum, placement) => sum + CLASSES[placement.classId].cost, 0) + CLASSES[classId].cost
  if (cost > BUDGET) {
    const left = BUDGET - without.reduce((sum, placement) => sum + CLASSES[placement.classId].cost, 0)
    return { next: draft, note: `That rig costs ${CLASSES[classId].cost}. ${left} points left.` }
  }
  return { next: [...without, { classId, x, y }], note: '' }
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'SET_MODE':
      return {
        ...initialState(),
        screen: 'setup',
        mode: action.mode,
        difficulty: action.difficulty,
        drafts: { a: clonePlacements(PRESETS.brass.units), b: [] },
        aiPreset: 'signal',
      }
    case 'SET_DIFFICULTY':
      return { ...state, difficulty: action.difficulty }
    case 'SET_COLOR':
      return { ...state, colors: claimColor(state.colors, action.team, action.color) }
    case 'SELECT_CLASS':
      return { ...state, selectedClass: action.classId, note: '' }
    case 'APPLY_PRESET': {
      const team = setupTeam(state)
      const source = PRESETS[action.preset].units
      const placed = team === 'a' ? clonePlacements(source) : mirrorPlacements(source)
      return {
        ...state,
        drafts: { ...state.drafts, [team]: placed },
        selectedClass: null,
        note: '',
      }
    }
    case 'SET_AI_PRESET':
      return { ...state, aiPreset: action.preset }
    case 'PLACE': {
      if (state.screen !== 'setup' || state.setupStep === 'pass' || !state.selectedClass) return state
      const team = setupTeam(state)
      const placed = tryPlace(state.drafts[team], state.selectedClass, action.x, action.y, team)
      return { ...state, drafts: { ...state.drafts, [team]: placed.next }, note: placed.note }
    }
    case 'REMOVE': {
      if (state.screen !== 'setup' || state.setupStep === 'pass') return state
      const team = setupTeam(state)
      return {
        ...state,
        drafts: {
          ...state.drafts,
          [team]: state.drafts[team].filter((placement) => placement.x !== action.x || placement.y !== action.y),
        },
        note: '',
      }
    }
    case 'MOVE_PIECE': {
      if (state.screen !== 'setup' || state.setupStep === 'pass') return state
      const team = setupTeam(state)
      const draft = state.drafts[team]
      const piece = draft.find((placement) => placement.x === action.fromX && placement.y === action.fromY)
      if (!piece) return state
      if (!deployZone(team, action.toX, action.toY)) return { ...state, note: 'Stay inside your starting rows.' }
      if (draft.some((placement) => placement.x === action.toX && placement.y === action.toY)) {
        return { ...state, note: 'That tile already has a unit.' }
      }
      return {
        ...state,
        note: '',
        drafts: {
          ...state.drafts,
          [team]: draft.map((placement) =>
            placement.x === action.fromX && placement.y === action.fromY
              ? { ...placement, x: action.toX, y: action.toY }
              : placement,
          ),
        },
      }
    }
    case 'CLEAR_DRAFT': {
      const team = setupTeam(state)
      return { ...state, drafts: { ...state.drafts, [team]: [] }, note: '', selectedClass: null }
    }
    case 'LOAD_LAYOUT': {
      if (state.screen !== 'setup' || state.setupStep === 'pass') return state
      const team = setupTeam(state)
      const placements = action.placements.filter((placement) => deployZone(team, placement.x, placement.y)).slice(0, MAX_UNITS)
      return { ...state, drafts: { ...state.drafts, [team]: placements }, note: '', selectedClass: null }
    }
    case 'LOCK_SQUAD': {
      if (state.screen !== 'setup' || state.setupStep === 'pass') return state
      const team = setupTeam(state)
      const problem = draftError(state.drafts[team])
      if (problem) return { ...state, note: problem }
      if (state.mode === 'hotseat' && state.setupStep === 'a') {
        return { ...state, setupStep: 'pass', selectedClass: null, note: '' }
      }
      const south = state.drafts.a
      const north = state.mode === 'ai' ? mirrorPlacements(PRESETS[state.aiPreset].units) : state.drafts.b
      const northProblem = draftError(north)
      if (northProblem) return { ...state, note: northProblem }
      return createBattle(state, south, north, Date.now() >>> 0 || 1)
    }
    case 'ASSUME':
      if (state.setupStep === 'pass' && state.screen === 'setup') {
        return { ...state, setupStep: 'b', note: '' }
      }
      if (state.phase === 'handoff') {
        const unit = activeUnit(state)
        if (!unit) return state
        return { ...state, phase: state.pendingPhase, lastTeam: unit.team }
      }
      return state
    case 'HOLD':
      if (!humanAllowed(state)) return state
      return doHold(state)
    case 'MOVE':
      if (!humanAllowed(state)) return state
      return doMove(state, action.x, action.y)
    case 'REWIND':
      if (!humanAllowed(state)) return state
      return doRewind(state)
    case 'SKIP':
      if (!humanAllowed(state)) return state
      return doSkip(state)
    case 'END_TURN':
      if (!humanAllowed(state)) return state
      if (state.phase === 'move') return doSkip(doHold(state))
      if (state.phase === 'act') return doSkip(state)
      return state
    case 'ACT':
      if (!humanAllowed(state)) return state
      return doAct(state, action.x, action.y)
    case 'DEEPEN':
      if (!humanAllowed(state)) return state
      return doDeepen(state)
    case 'FACE':
      if (!humanAllowed(state)) return state
      return doFace(state, action.dir)
    case 'AI_BEAT': {
      if (state.phase === 'over' || state.phase === 'handoff' || state.aiQueue.length === 0) return state
      const [beat, ...rest] = state.aiQueue
      if (!beat) return state
      return playBeat({ ...state, aiQueue: rest }, beat)
    }
    case 'REMATCH':
      if (state.south.length === 0 || state.north.length === 0) return state
      return createBattle(state, state.south, state.north, (state.seed + 997) >>> 0 || 1)
    case 'REDEPLOY':
      return {
        ...state,
        screen: 'setup',
        setupStep: 'a',
        note: '',
        selectedClass: null,
        units: [],
        aiQueue: [],
        winner: null,
        log: [],
        floats: [],
        flashes: [],
        phase: 'move',
        activeId: null,
      }
    case 'TITLE':
      return initialState()
    default:
      return state
  }
}
