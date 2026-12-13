import { planAi } from './ai'
import { CLASSES, COLOR_ORDER, COLORS, compareTurn, draftError, PRESETS, recoveryCost } from './catalog'
import { attackVerb, previewAction, rollBlocked, victor } from './combat'
import { canSeeStats, otherTeam, shroudTilesFor, withPosition } from './fog'
import { coordLabel, deployZone, mirrorTile, reachable } from './geometry'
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

function stripSeals(units: Unit[]): Unit[] {
  const live = new Set(units.filter((unit) => unit.hp > 0 && unit.classId === 'bastion').map((unit) => unit.id))
  return units.map((unit) => (unit.sealedBy && !live.has(unit.sealedBy) ? { ...unit, sealedBy: null } : unit))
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
    if (next.classId === 'fog' && next.deep) {
      working = {
        ...working,
        units: working.units.map((unit) => (unit.id === next.id ? { ...unit, deep: false } : unit)),
      }
      working = withLog(working, { publicText: `${unitName(next)} shroud contracts to radius 1.` })
    }
    let unit = working.units.find((entry) => entry.id === next.id)
    if (!unit) return working
    if (unit.jam > 0) {
      const hp = unit.hp - 2
      const seen = canSeeStats(working.units, otherTeam(unit.team), unit)
      const text = `Jam corrodes ${unitLabel(unit)} for 2.`
      working = withLog(working, seen ? { publicText: text } : { publicText: '', detailTeam: unit.team, detailText: text })
      working = addFloat(working, {
        x: unit.x,
        y: unit.y,
        text: '2',
        kind: 'jam',
        scope: seen ? 'all' : unit.team,
      })
      working = {
        ...working,
        units: stripSeals(working.units.map((entry) => (entry.id === unit?.id ? { ...entry, hp } : entry)).filter((entry) => entry.hp > 0)),
      }
      const winner = victor(working.units)
      if (hp <= 0) {
        const scrap = `${unitName(unit)} is scrapped by corrosion.`
        working = withLog(working, seen ? { publicText: scrap } : { publicText: '', detailTeam: unit.team, detailText: scrap })
      }
      if (winner) return finishMatch(working, winner)
      if (hp <= 0) {
        cursor = working
        continue
      }
    }
    unit = working.units.find((entry) => entry.id === next.id)
    if (!unit) {
      cursor = working
      continue
    }
    const pending = CLASSES[unit.classId].move > 0 ? 'move' : 'act'
    const human = controller(working, unit.team) === 'human'
    const handoff = human && working.mode === 'hotseat' && (working.lastTeam === null || working.lastTeam !== unit.team)
    const aiQueue = !human && !handoff ? planAi(working.units, unit.id, working.difficulty) : []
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
        readyAt: stats.speed,
        jam: 0,
        sealedBy: null,
        deep: false,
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
  const blocked = new Set(state.units.filter((entry) => entry.hp > 0 && entry.id !== unit.id).map((entry) => `${entry.x},${entry.y}`))
  const options = reachable(unit, CLASSES[unit.classId].move, blocked)
  if (!options.some((tile) => tile.x === x && tile.y === y)) return state
  const before = state.units
  const units = withPosition(before, unit.id, { x, y })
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
  const preview = previewAction(state.units, unit, unit, { x, y })
  if (!preview) return state
  if (preview.kind === 'heal') return applyHeal(state, unit, preview)
  if (preview.kind === 'seal') return applySeal(state, unit, preview)
  return applyHits(state, unit, preview)
}

function applyHits(state: GameState, attacker: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  let next = state
  if (preview.kind === 'mortar') {
    const center = preview.tiles[0]
    if (center) {
      next = withLog(next, { publicText: `${unitLabel(attacker)} shells a cross at ${coordLabel(center.x, center.y)}.` })
    }
  }
  const hits = [...preview.hits].sort((a, b) => (a.targetId < b.targetId ? -1 : 1))
  for (const hit of hits) {
    const target = next.units.find((unit) => unit.id === hit.targetId && unit.hp > 0)
    if (!target) continue
    const rolled = rollBlocked(hit.block, next.seed)
    next = { ...next, seed: rolled.seed }
    const flashKind = attacker.classId === 'artillerist'
      ? 'mortar'
      : attacker.classId === 'tesla'
        ? 'arc'
        : attacker.classId === 'cryptomancer'
          ? 'cipher'
          : 'kinetic'
    if (rolled.blocked) {
      next = withLog(next, {
        publicText: `${unitLabel(target)} — ${hit.angle.toUpperCase()}, block ${hit.block}% — BLOCKED.`,
      })
      next = addFloat(next, { x: target.x, y: target.y, text: 'BLOCKED!', kind: 'blocked', scope: 'all' })
      next = addFlash(next, { x: target.x, y: target.y, kind: 'block', scope: 'all' })
      continue
    }
    const hp = target.hp - hit.amount
    const jam = CLASSES[attacker.classId].jamOnHit ? 2 : target.jam
    next = {
      ...next,
      units: next.units.map((unit) => (unit.id === target.id ? { ...unit, hp, jam } : unit)),
    }
    const jamText = CLASSES[attacker.classId].jamOnHit ? ' Jam planted.' : ''
    const lead = preview.kind === 'mortar'
      ? `${unitLabel(target)} — `
      : `${unitLabel(attacker)} ${attackVerb(attacker.classId)} ${unitName(target)} (${coordLabel(target.x, target.y)}) — `
    next = withLog(next, {
      publicText: `${lead}${hit.angle.toUpperCase()}, block ${hit.block}% — ${hit.equation}.${jamText}`,
    })
    next = addFloat(next, {
      x: target.x,
      y: target.y,
      text: hit.angle === 'back' ? `-${hit.amount} FLANK!` : `-${hit.amount} (${100 - hit.block}%)`,
      kind: 'damage',
      scope: 'all',
    })
    next = addFlash(next, { x: target.x, y: target.y, kind: flashKind, scope: 'all' })
    if (hp <= 0) {
      next = { ...next, units: next.units.filter((unit) => unit.hp > 0) }
      next = withLog(next, { publicText: `${unitName(target)} is scrapped.` })
    }
  }
  next = { ...next, units: stripSeals(next.units.filter((unit) => unit.hp > 0)), acted: true }
  return afterAction(next, attacker.id)
}

function applyHeal(state: GameState, medic: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const target = state.units.find((unit) => unit.id === preview.healTargetId && unit.hp > 0)
  if (!target) return state
  const amount = preview.healAmount ?? 0
  const purged = target.jam > 0
  const hp = target.hp + amount
  let next: GameState = {
    ...state,
    units: state.units.map((unit) => (unit.id === target.id ? { ...unit, hp, jam: 0 } : unit)),
    acted: true,
  }
  const purgeText = purged ? ' and purges Jam' : ''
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

function applySeal(state: GameState, bastion: Unit, preview: NonNullable<ReturnType<typeof previewAction>>): GameState {
  const target = state.units.find((unit) => unit.id === preview.sealTargetId && unit.hp > 0)
  if (!target) return state
  let next: GameState = {
    ...state,
    units: state.units.map((unit) => {
      if (unit.sealedBy === bastion.id) return { ...unit, sealedBy: null }
      if (unit.id === target.id) return { ...unit, sealedBy: bastion.id }
      return unit
    }),
    acted: true,
  }
  next = withLog(next, { publicText: `${unitLabel(bastion)} seals ${unitLabel(target)} (−2 more incoming).` })
  next = addFloat(next, { x: target.x, y: target.y, text: 'SEAL', kind: 'seal', scope: 'all' })
  next = addFlash(next, { x: target.x, y: target.y, kind: 'cipher', scope: 'all' })
  return afterAction(next, bastion.id)
}

function doDeepen(state: GameState): GameState {
  if (state.phase !== 'act') return state
  const unit = activeUnit(state)
  if (!unit || unit.classId !== 'fog') return state
  let next: GameState = {
    ...state,
    units: state.units.map((entry) => (entry.id === unit.id ? { ...entry, deep: true } : entry)),
    acted: true,
  }
  next = withLog(next, { publicText: `${unitLabel(unit)} deepens the shroud to radius 2.` })
  const deepened = next.units.find((entry) => entry.id === unit.id)
  if (deepened) {
    for (const tile of shroudTilesFor(deepened, 2)) {
      next = addFlash(next, { x: tile.x, y: tile.y, kind: 'steam', scope: 'all' })
    }
  }
  return { ...next, phase: 'face' }
}

function doFace(state: GameState, dir: Dir): GameState {
  if (state.phase !== 'face') return state
  const unit = activeUnit(state)
  if (!unit) return state
  const stats = CLASSES[unit.classId]
  const cost = recoveryCost(stats.speed, state.moved, state.acted)
  const readyAt = unit.readyAt + cost
  const jam = unit.jam > 0 ? unit.jam - 1 : 0
  const units = state.units.map((entry) => (entry.id === unit.id ? { ...entry, facing: dir, readyAt, jam } : entry))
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
