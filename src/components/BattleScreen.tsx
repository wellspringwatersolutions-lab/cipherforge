import { useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { CLASSES, COLORS, compareTurn, recoveryCost } from '../game/catalog'
import { previewAction, shroudHint } from '../game/combat'
import { intelOf, shroudRadius, tileHiddenFrom } from '../game/fog'
import { coordLabel, disk, keyOf, pathTo, reachable } from '../game/geometry'
import type { Tile } from '../game/geometry'
import { logText, viewingTeam } from '../game/reducer'
import type { Action, ClassId, Dir, GameState } from '../game/types'
import { Board } from './Board'
import type { DrawnUnit, TileMark } from './Board'
import { UnitPortrait } from './icons'

function tempoOf(speed: number) {
  return {
    wait: recoveryCost(speed, false, false),
    move: recoveryCost(speed, true, false),
    act: recoveryCost(speed, false, true),
    both: recoveryCost(speed, true, true),
  }
}

function gaitMs(id: ClassId): number {
  if (id === 'infiltrator') return 90
  if (id === 'marksman') return 110
  if (id === 'medic') return 150
  if (id === 'cryptomancer') return 160
  if (id === 'enforcer') return 210
  if (id === 'artillerist') return 260
  if (id === 'colossus') return 320
  return 180
}

function abilityName(id: ClassId): string {
  if (id === 'medic') return 'Heal'
  if (id === 'artillerist') return 'Mortar'
  if (id === 'tesla') return 'Lightning'
  if (id === 'bastion') return 'Shield'
  if (id === 'fog') return 'Fog'
  return 'Attack'
}

const ARROW_KEY: Record<string, Dir> = {
  ArrowUp: 'N',
  w: 'N',
  W: 'N',
  ArrowRight: 'E',
  d: 'E',
  D: 'E',
  ArrowDown: 'S',
  s: 'S',
  S: 'S',
  ArrowLeft: 'W',
  a: 'W',
  A: 'W',
}

export function BattleScreen({
  state,
  dispatch,
  onGuide,
  onLeave,
}: {
  state: GameState
  dispatch: Dispatch<Action>
  onGuide: () => void
  onLeave: () => void
}) {
  const viewer = viewingTeam(state)
  const reveal = state.phase === 'over'
  const active = state.units.find((unit) => unit.id === state.activeId && unit.hp > 0)
  const ours = Boolean(
    active && active.team === viewer && state.aiQueue.length === 0 && state.phase !== 'handoff' && state.phase !== 'over',
  )
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [deepHover, setDeepHover] = useState(false)
  const [orderOpen, setOrderOpen] = useState(false)
  const [facePreview, setFacePreview] = useState<Dir | null>(null)
  const [attackFx, setAttackFx] = useState<{ classId: ClassId; from: Tile; to: Tile } | null>(null)
  const [hitId, setHitId] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(60)
  const [walk, setWalk] = useState<{ id: string; path: Tile[]; step: number } | null>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const beatKey = state.aiQueue[0] ? JSON.stringify(state.aiQueue[0]) : ''
  const mobile = Boolean(active && CLASSES[active.classId].move > 0)

  useEffect(() => {
    if (state.aiQueue.length === 0) return
    const timer = window.setTimeout(() => dispatch({ type: 'AI_BEAT' }), 280)
    return () => window.clearTimeout(timer)
  }, [state.aiQueue.length, beatKey, dispatch])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!ours || state.phase !== 'face' || walk) return
      const dir = ARROW_KEY[event.key]
      if (!dir) return
      event.preventDefault()
      dispatch({ type: 'FACE', dir })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ours, state.phase, dispatch, walk])

  useEffect(() => {
    if (!walk) return
    if (walk.step >= walk.path.length) {
      const last = walk.path[walk.path.length - 1]
      setWalk(null)
      if (last) dispatch({ type: 'MOVE', x: last.x, y: last.y })
      return
    }
    const ms = active ? gaitMs(active.classId) : 160
    const timer = window.setTimeout(() => setWalk({ ...walk, step: walk.step + 1 }), ms)
    return () => window.clearTimeout(timer)
  }, [walk, active, dispatch])

  useEffect(() => {
    setSecondsLeft(60)
  }, [state.activeId, state.cycle])

  useEffect(() => {
    if (!ours || state.phase === 'over' || state.phase === 'handoff') return
    const timer = window.setInterval(() => {
      setSecondsLeft((left) => {
        if (left <= 1) {
          if (state.phase === 'face') dispatch({ type: 'FACE', dir: active?.facing ?? 'W' })
          else dispatch({ type: 'END_TURN' })
          return 60
        }
        return left - 1
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [ours, state.phase, state.activeId, state.cycle, dispatch, active?.facing])

  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight)
  }, [state.log.length])

  const playing = ours && (state.phase === 'move' || state.phase === 'act') && !walk

  const moveKeys = useMemo(() => {
    if (!playing || state.phase !== 'move' || !active || !mobile) return new Set<string>()
    const blocked = new Set(
      state.units.filter((unit) => unit.hp > 0 && unit.id !== active.id).map((unit) => keyOf(unit.x, unit.y)),
    )
    return new Set(reachable(active, CLASSES[active.classId].move, blocked).map((tile) => keyOf(tile.x, tile.y)))
  }, [playing, state.phase, state.units, active, mobile])

  const { attackKeys, abilityKeys } = useMemo(() => {
    const attack = new Set<string>()
    const ability = new Set<string>()
    if (!playing || !active || CLASSES[active.classId].action === 'deepen') return { attackKeys: attack, abilityKeys: ability }
    for (let y = 0; y < 11; y += 1) {
      for (let x = 0; x < 11; x += 1) {
        const preview = previewAction(state.units, active, active, { x, y })
        if (!preview) continue
        const key = keyOf(x, y)
        if (preview.kind === 'strike') attack.add(key)
        else ability.add(key)
      }
    }
    return { attackKeys: attack, abilityKeys: ability }
  }, [playing, state.units, active])

  const aoeKeys = useMemo(() => {
    const keys = new Set<string>()
    if (deepHover && active?.classId === 'fog') {
      for (const tile of disk(active, 2)) keys.add(keyOf(tile.x, tile.y))
    }
    if (hover && playing && active) {
      const preview = previewAction(state.units, active, active, hover)
      for (const tile of preview?.tiles ?? []) keys.add(keyOf(tile.x, tile.y))
    }
    return keys
  }, [deepHover, hover, playing, state.units, active])

  const drawn: DrawnUnit[] = state.units
    .filter((unit) => unit.hp > 0)
    .map((unit) => {
      const intel = reveal ? (unit.team === viewer ? 'self' : 'full') : intelOf(state.units, viewer, unit)
      const veiled = state.units.some(
        (fog) =>
          fog.hp > 0 &&
          fog.classId === 'fog' &&
          fog.team === unit.team &&
          Math.max(Math.abs(fog.x - unit.x), Math.abs(fog.y - unit.y)) <= shroudRadius(fog),
      )
      return { unit, intel, veiled }
    })

  const marks = (x: number, y: number): TileMark => {
    let own = false
    let enemy = false
    for (const unit of state.units) {
      if (unit.hp <= 0 || unit.classId !== 'fog') continue
      const distance = Math.max(Math.abs(unit.x - x), Math.abs(unit.y - y))
      if (distance > shroudRadius(unit)) continue
      if (unit.team === viewer) own = true
      else enemy = true
    }
    let shroud: TileMark['shroud']
    if (own || enemy) {
      const hidden = enemy && !reveal && tileHiddenFrom(state.units, viewer, x, y)
      if (hidden) shroud = own ? 'both' : 'enemy'
      else if (enemy && own) shroud = 'both'
      else if (enemy) shroud = 'spotted'
      else shroud = 'own'
    }
    const key = keyOf(x, y)
    return {
      move: moveKeys.has(key),
      act: attackKeys.has(key),
      heal: abilityKeys.has(key),
      aoe: aoeKeys.has(key),
      shroud,
    }
  }

  const preview = playing && hover && active ? previewAction(state.units, active, active, hover) : null
  const hoverUnit = hover ? state.units.find((unit) => unit.hp > 0 && unit.x === hover.x && unit.y === hover.y) : undefined
  const subject = hoverUnit ?? active
  const subjectIntel = subject ? (reveal ? 'full' : intelOf(state.units, viewer, subject)) : null
  const activeIntel = active ? (reveal ? 'full' : intelOf(state.units, viewer, active)) : null
  const activeTitle = !active ? 'Waiting' : activeIntel === 'blip' ? 'Hidden unit' : CLASSES[active.classId].name
  const tempo = active ? tempoOf(CLASSES[active.classId].speed) : null
  const ordered = state.units.filter((unit) => unit.hp > 0).sort(compareTurn)
  const lines = state.log
    .map((line) => ({ id: line.id, text: logText(line, viewer) }))
    .filter((line): line is { id: number; text: string } => Boolean(line.text))
  const visual = (() => {
    if (!walk) return undefined
    const index = Math.min(walk.step, walk.path.length - 1)
    const spot = walk.path[index]
    const prev = index === 0 ? active : walk.path[index - 1]
    if (!spot || !prev) return undefined
    const facing: Dir = spot.x > prev.x ? 'E' : spot.x < prev.x ? 'W' : spot.y > prev.y ? 'S' : 'N'
    return { [walk.id]: { x: spot.x, y: spot.y, facing } }
  })()

  function beginWalk(x: number, y: number) {
    if (!active || walk || state.phase !== 'move') return
    const blocked = new Set(state.units.filter((unit) => unit.hp > 0 && unit.id !== active.id).map((unit) => keyOf(unit.x, unit.y)))
    const path = pathTo(active, { x, y }, CLASSES[active.classId].move, blocked)
    if (!path || path.length === 0) return
    setWalk({ id: active.id, path, step: 0 })
  }

  function strike(x: number, y: number) {
    if (!active || walk) return
    const target = state.units.find((unit) => unit.hp > 0 && unit.x === x && unit.y === y)
    setAttackFx({ classId: active.classId, from: { x: active.x, y: active.y }, to: { x, y } })
    if (target) {
      window.setTimeout(() => setHitId(target.id), active.classId === 'artillerist' ? 420 : 280)
      window.setTimeout(() => setHitId(null), active.classId === 'artillerist' ? 560 : 420)
    }
    window.setTimeout(() => setAttackFx(null), 760)
    dispatch({ type: 'ACT', x, y })
  }

  const resultTitle = state.winner === 'draw'
    ? 'Draw'
    : state.winner === 'a' && state.mode === 'ai'
      ? 'You win'
      : state.winner === 'b' && state.mode === 'ai'
        ? 'You lose'
        : state.winner
          ? `${COLORS[state.colors[state.winner]].name} wins`
          : ''

  return (
    <div className={`battle-screen fullscreen${attackFx?.classId === 'artillerist' || attackFx?.classId === 'colossus' ? ' shake' : ''}`} data-testid="battle">
      <div className="battle-stage">
        <Board
          units={drawn}
          activeId={state.activeId}
          metals={{ a: COLORS[state.colors.a].metal, b: COLORS[state.colors.b].metal }}
          marks={marks}
          floats={state.floats}
          flashes={state.flashes}
          viewer={viewer}
          reveal={reveal}
          visual={visual}
          walkingId={walk?.id ?? null}
          attackClass={attackFx?.classId ?? null}
          attackFrom={attackFx?.from ?? null}
          attackTo={attackFx?.to ?? null}
          hitId={hitId}
          showArrows={ours && state.phase === 'face' && !walk}
          facePreview={facePreview}
          onArrow={(dir) => dispatch({ type: 'FACE', dir })}
          onArrowHover={setFacePreview}
          onHover={setHover}
          onTile={(x, y) => {
            if (!playing) return
            const key = keyOf(x, y)
            if (moveKeys.has(key)) beginWalk(x, y)
            else if (attackKeys.has(key) || abilityKeys.has(key)) strike(x, y)
          }}
        />
      </div>
      <header className="hud hud-left unit-info" data-testid="unit-info">
        <p className="eyebrow">Turn {state.cycle}</p>
        {subject && subjectIntel === 'blip' ? (
          <>
            <strong>Hidden unit</strong>
            <p>{shroudHint()}</p>
          </>
        ) : subject ? (
          <>
            <div className="hud-unit">
              <UnitPortrait id={subject.classId} className="portrait tiny" />
              <div>
                <strong data-testid="active-name">{CLASSES[subject.classId].name}</strong>
                <span className="iso-hp hud-hp">
                  <span style={{ width: `${(subject.hp / subject.maxHp) * 100}%` }} />
                </span>
                <small>
                  {subject.hp}/{subject.maxHp} HP
                </small>
              </div>
            </div>
            <p className="fine">
              Power {CLASSES[subject.classId].power} · Armor {CLASSES[subject.classId].armor} · Block {CLASSES[subject.classId].block}% · Move {CLASSES[subject.classId].move} · Range {CLASSES[subject.classId].range}
            </p>
            <p>{CLASSES[subject.classId].blurb}</p>
          </>
        ) : (
          <strong data-testid="active-name">{activeTitle}</strong>
        )}
        {preview && preview.lines.map((line) => <p key={line}>{line}</p>)}
        {state.aiQueue.length > 0 && <p className="thinking" data-testid="ai-thinking">Opponent is moving</p>}
      </header>
      <div className="hud hud-right">
        <div className="turn-timer" data-testid="turn-timer">
          {active && activeIntel !== 'blip' && <UnitPortrait id={active.classId} className="portrait tiny" />}
          <span>{secondsLeft}s</span>
        </div>
        <button type="button" data-testid="open-guide" onClick={onGuide}>? Guide</button>
        <button type="button" onClick={onLeave}>Leave</button>
        <button type="button" onClick={() => setOrderOpen((open) => !open)}>Turn Order</button>
        {orderOpen && (
          <ol className="order-pop">
            {ordered.map((unit) => {
              const hidden = !reveal && intelOf(state.units, viewer, unit) === 'blip'
              return (
                <li key={unit.id} className={unit.id === state.activeId ? 'now' : ''}>
                  <b>{hidden ? '???' : CLASSES[unit.classId].name}</b>
                  <span>{hidden ? 'hidden' : coordLabel(unit.x, unit.y)}</span>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      <div className="float-tip" data-testid="preview">
        <p className="quiet">{playing ? 'Blue walks. Red attacks. Gold is an ability.' : 'Click an arrow on the ground around the unit.'}</p>
      </div>
      {ours && state.phase !== 'face' && (
        <div className="dock">
          {tempo && (
            <p className="tempo" data-testid="tempo">
              Wait +{tempo.wait} · Move +{tempo.move} · Action +{tempo.act} · Both +{tempo.both}
            </p>
          )}
          <div className="row-buttons">
            {mobile && state.phase === 'move' && (
              <button type="button" className="primary" data-testid="action-move">Move</button>
            )}
            {active && CLASSES[active.classId].action === 'deepen' ? (
              <button
                type="button"
                className="primary"
                data-testid="action-attack"
                onMouseEnter={() => setDeepHover(true)}
                onMouseLeave={() => setDeepHover(false)}
                onClick={() => {
                  setAttackFx({ classId: 'fog', from: { x: active.x, y: active.y }, to: { x: active.x, y: active.y } })
                  window.setTimeout(() => setAttackFx(null), 720)
                  dispatch({ type: 'DEEPEN' })
                }}
              >
                Fog
              </button>
            ) : (
              <button type="button" className="primary" data-testid="action-attack">
                {active ? abilityName(active.classId) : 'Attack'}
              </button>
            )}
            <button type="button" data-testid="action-end" onClick={() => dispatch({ type: 'END_TURN' })}>
              End Turn
            </button>
          </div>
        </div>
      )}
      <div className="log-dock" data-testid="combat-log" ref={logRef}>
        {lines.slice(-4).map((line) => (
          <p key={line.id}>{line.text}</p>
        ))}
      </div>
      {state.phase === 'handoff' && (
        <div className="modal-back">
          <div className="modal plate">
            <h2>Pass the seat</h2>
            <p>The other player can look now.</p>
            <button type="button" className="primary" data-testid="assume-turn" onClick={() => dispatch({ type: 'ASSUME' })}>
              I am ready
            </button>
          </div>
        </div>
      )}
      {state.phase === 'over' && (
        <div className="modal-back">
          <div className="modal plate">
            <h2>{resultTitle}</h2>
            <p>{lines[lines.length - 1]?.text}</p>
            <div className="row-buttons">
              <button type="button" className="primary" data-testid="rematch" onClick={() => dispatch({ type: 'REMATCH' })}>
                Rematch
              </button>
              <button type="button" onClick={() => dispatch({ type: 'REDEPLOY' })}>Change squad</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
