import { useEffect, useMemo, useRef, useState } from 'react'
import type { Dispatch } from 'react'
import { CLASSES, COLORS, compareTurn } from '../game/catalog'
import { playSound, isMuted, loadMute, setMuted } from '../game/audio'
import { spriteUrl } from '../game/sprites'
import { blockerKeys, previewAction } from '../game/combat'
import { intelOf, shroudRadius, tileHiddenFrom } from '../game/fog'
import { contentFrame, dirToward, disk, keyOf, pathTo, reachable } from '../game/geometry'
import type { Tile } from '../game/geometry'
import { logText, viewingTeam } from '../game/reducer'
import type { Action, ClassId, Dir, GameState, TeamId, Unit } from '../game/types'
import { Board } from './Board'
import type { DrawnUnit, TileMark } from './Board'
import { UnitPortrait } from './icons'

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
  seat,
  youName = 'You',
  foeName = 'Machine',
  youRecord = { wins: 0, losses: 0 },
  onChat,
  chat = [],
  onRecord,
}: {
  state: GameState
  dispatch: Dispatch<Action>
  onGuide: () => void
  onLeave: () => void
  seat?: TeamId
  youName?: string
  foeName?: string
  youRecord?: { wins: number; losses: number }
  onChat?: (text: string) => void
  chat?: { name: string; text: string }[]
  onRecord?: (user: { name: string; wins: number; losses: number; guest: boolean }) => void
}) {
  const viewer = seat ?? viewingTeam(state)
  const reveal = state.phase === 'over'
  const active = state.units.find((unit) => unit.id === state.activeId && unit.hp > 0)
  const ours = Boolean(
    active && active.team === (seat ?? viewer) && state.aiQueue.length === 0 && state.phase !== 'handoff' && state.phase !== 'over',
  )
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null)
  const [deepHover] = useState(false)
  const [attackFx, setAttackFx] = useState<{ classId: ClassId; from: Tile; to: Tile } | null>(null)
  const [hitId, setHitId] = useState<string | null>(null)
  const [locked, setLocked] = useState<Tile | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(60)
  const [walk, setWalk] = useState<{ id: string; path: Tile[]; step: number } | null>(null)
  const [fitScale, setFitScale] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const stageRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef(1)
  const [cardOpen, setCardOpen] = useState(true)
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null)
  const dragging = useRef(false)
  const [chatDraft, setChatDraft] = useState('')
  const [muted, setMute] = useState(false)
  const [dying, setDying] = useState<Unit[]>([])
  const scored = useRef(false)
  const seenUnits = useRef<Unit[]>([])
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
      if (event.key === ' ' && active) {
        event.preventDefault()
        dispatch({ type: 'FACE', dir: active.facing })
        return
      }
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
    setLocked(null)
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
  }, [state.log.length, chat.length])

  useEffect(() => {
    loadMute()
    setMute(isMuted())
  }, [])

  useEffect(() => {
    const gone = seenUnits.current.filter((unit) => unit.hp > 0 && !state.units.some((next) => next.id === unit.id && next.hp > 0))
    if (gone.length > 0) {
      setDying((list) => [...list, ...gone])
      playSound('death')
      window.setTimeout(() => {
        setDying((list) => list.filter((unit) => !gone.some((entry) => entry.id === unit.id)))
      }, 700)
    }
    const last = state.floats[state.floats.length - 1]
    if (last?.kind === 'blocked') playSound('block')
    if (last?.kind === 'heal') playSound('heal')
    if (last?.text === 'FROZEN') playSound('freeze')
    if (last?.text === 'POISON') playSound('poison')
    seenUnits.current = state.units
  }, [state.units, state.floats])

  useEffect(() => {
    const frame = contentFrame()
    const fit = () => {
      const margin = 16
      const next = Math.min((window.innerWidth - margin * 2) / frame.width, (window.innerHeight - margin * 2) / frame.height)
      setFitScale(next)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useEffect(() => {
    const node = stageRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const next = Math.min(2, Math.max(1, zoomRef.current * (event.deltaY < 0 ? 1.08 : 0.92)))
      zoomRef.current = next
      setZoom(next)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    if (seat || scored.current || state.phase !== 'over' || !state.winner || state.winner === 'draw') return
    const token = localStorage.getItem('cipherforge-token')
    if (!token) return
    scored.current = true
    void fetch('/api/result', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ won: state.winner === 'a' }),
    })
      .then((response) => response.json())
      .then((body: { user?: { name: string; wins: number; losses: number; guest: boolean } }) => {
        if (body.user) onRecord?.(body.user)
      })
      .catch(() => undefined)
  }, [seat, state.phase, state.winner, onRecord])

  const playing = ours && (state.phase === 'move' || state.phase === 'act') && !walk

  const moveKeys = useMemo(() => {
    if (!playing || state.phase !== 'move' || !active || !mobile) return new Set<string>()
    const blocked = blockerKeys(state.units, { trees: state.trees, bubbles: state.bubbles }, active.id, CLASSES[active.classId].float)
    return new Set(reachable(active, CLASSES[active.classId].move, blocked).map((tile) => keyOf(tile.x, tile.y)))
  }, [playing, state.phase, state.units, state.trees, state.bubbles, active, mobile])

  const { attackKeys, abilityKeys } = useMemo(() => {
    const attack = new Set<string>()
    const ability = new Set<string>()
    if (!playing || !active) return { attackKeys: attack, abilityKeys: ability }
    const field = { trees: state.trees, bubbles: state.bubbles }
    const red = new Set(['strike', 'line', 'cross', 'splash', 'boulder', 'arc', 'poison', 'frost'])
    for (let y = 0; y < 11; y += 1) {
      for (let x = 0; x < 11; x += 1) {
        const preview = previewAction(state.units, active, active, { x, y }, field)
        if (!preview) continue
        const key = keyOf(x, y)
        if (red.has(preview.kind)) attack.add(key)
        else ability.add(key)
      }
    }
    return { attackKeys: attack, abilityKeys: ability }
  }, [playing, state.units, state.trees, state.bubbles, active])

  const aoeKeys = useMemo(() => {
    const keys = new Set<string>()
    if (deepHover && active?.classId === 'fog') {
      for (const tile of disk(active, 2)) keys.add(keyOf(tile.x, tile.y))
    }
    if (hover && playing && active) {
      const preview = previewAction(state.units, active, active, hover, { trees: state.trees, bubbles: state.bubbles })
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
    const aim = locked && active ? previewAction(state.units, active, active, locked, { trees: state.trees, bubbles: state.bubbles }) : null
    const blast = Boolean(aim?.tiles.some((tile) => tile.x === x && tile.y === y))
    return {
      move: moveKeys.has(key),
      act: attackKeys.has(key) && !blast,
      heal: abilityKeys.has(key),
      blast,
      aoe: aoeKeys.has(key),
      shroud,
    }
  }

  const aimTile = locked ?? hover
  const preview = playing && aimTile && active ? previewAction(state.units, active, active, aimTile, { trees: state.trees, bubbles: state.bubbles }) : null
  const hoverUnit = hover ? state.units.find((unit) => unit.hp > 0 && unit.x === hover.x && unit.y === hover.y) : undefined
  const subject = hoverUnit ?? active
  const activeTitle = active ? CLASSES[active.classId].name : 'Waiting'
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
    const blocked = blockerKeys(state.units, { trees: state.trees, bubbles: state.bubbles }, active.id, CLASSES[active.classId].float)
    const path = pathTo(active, { x, y }, CLASSES[active.classId].move, blocked)
    playSound('move')
    if (!path || path.length === 0) return
    setWalk({ id: active.id, path, step: 0 })
  }

  function strike(x: number, y: number) {
    if (!active || walk) return
    const target = state.units.find((unit) => unit.hp > 0 && unit.x === x && unit.y === y)
    setLocked(null)
    playSound(active.classId)
    setAttackFx({ classId: active.classId, from: { x: active.x, y: active.y }, to: { x, y } })
    if (target) {
      window.setTimeout(() => setHitId(target.id), active.classId === 'artillerist' ? 420 : 280)
      window.setTimeout(() => setHitId(null), active.classId === 'artillerist' ? 560 : 420)
    }
    window.setTimeout(() => setAttackFx(null), 760)
    dispatch({ type: 'ACT', x, y })
  }

  const frame = contentFrame()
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
    <div className={`battle-screen fullscreen${attackFx && ['artillerist', 'colossus', 'mason', 'thornsmith', 'enforcer'].includes(attackFx.classId) ? ' shake' : ''}`} data-testid="battle">
      {attackFx && ['artillerist', 'colossus', 'mason', 'thornsmith', 'enforcer'].includes(attackFx.classId) && (
        <div className="screen-flash" key={`${attackFx.classId}-${attackFx.to.x}-${attackFx.to.y}`} />
      )}
      <div
        ref={stageRef}
        className="battle-stage"
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y, moved: false }
        }}
        onPointerMove={(event) => {
          if (!drag.current) return
          const dx = event.clientX - drag.current.x
          const dy = event.clientY - drag.current.y
          if (Math.hypot(dx, dy) > 6) {
            drag.current.moved = true
            dragging.current = true
            setPan({ x: drag.current.px + dx, y: drag.current.py + dy })
          }
        }}
        onPointerUp={() => {
          drag.current = null
          window.setTimeout(() => {
            dragging.current = false
          }, 0)
        }}
      >
        <div
          className="board-fit"
          style={{
            transformOrigin: `${frame.cx}px ${frame.cy}px`,
            transform: `translate(${pan.x}px, ${pan.y}px) translate(${frame.shiftX}px, ${frame.shiftY}px) scale(${fitScale * zoom})`,
          }}
        >
        <Board
          units={[...drawn, ...dying.map((unit) => ({ unit, intel: 'full' as const, veiled: false, dying: true }))]}
          activeId={state.activeId}
          metals={{ a: '#3d5bff', b: '#e10600' }}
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
          trees={state.trees}
          bubbles={state.bubbles}
          ghosts={locked && preview ? preview.hits.map((hit) => ({ x: hit.x, y: hit.y, text: `-${hit.amount}` })) : []}
          onHover={setHover}
          allowPick={() => !dragging.current}
          onTile={(x, y) => {
            if (walk) return
            if (ours && state.phase === 'face' && active) {
              if (active.x === x && active.y === y) {
                dispatch({ type: 'FACE', dir: active.facing })
                return
              }
              if (Math.max(Math.abs(active.x - x), Math.abs(active.y - y)) === 1) {
                dispatch({ type: 'FACE', dir: dirToward(active, { x, y }) })
                return
              }
            }
            if (!playing) return
            if (state.phase === 'move' && active && active.x === x && active.y === y) {
              dispatch({ type: 'HOLD' })
              return
            }
            const key = keyOf(x, y)
            if (moveKeys.has(key)) {
              setLocked(null)
              beginWalk(x, y)
              return
            }
            if (attackKeys.has(key) || abilityKeys.has(key)) {
              if (locked && locked.x === x && locked.y === y) strike(x, y)
              else setLocked({ x, y })
              return
            }
            setLocked(null)
          }}
        />
        </div>
      </div>
      <div className={`player-badge badge-a${active?.team === 'a' ? ' live' : ''}`} data-testid="player-a">
        <span className="avatar">{(seat === 'b' ? foeName : youName).slice(0, 1)}</span>
        <div>
          <strong>{seat === 'b' ? foeName : youName}</strong>
          <small>{(seat === 'b' ? { wins: 0, losses: 0 } : youRecord).wins}W / {(seat === 'b' ? { wins: 0, losses: 0 } : youRecord).losses}L</small>
        </div>
        {active?.team === 'a' && <em data-testid="turn-timer">{secondsLeft}s</em>}
      </div>
      <div className={`player-badge badge-b${active?.team === 'b' ? ' live' : ''}`} data-testid="player-b">
        <span className="avatar">{(seat === 'b' ? youName : foeName).slice(0, 1)}</span>
        <div>
          <strong>{seat === 'b' ? youName : foeName}</strong>
          <small>{(seat === 'b' ? youRecord : { wins: 0, losses: 0 }).wins}W / {(seat === 'b' ? youRecord : { wins: 0, losses: 0 }).losses}L</small>
        </div>
        {active?.team === 'b' && <em data-testid="turn-timer">{secondsLeft}s</em>}
      </div>
      <ol className="turn-strip" data-testid="turn-strip">
        {ordered.slice(0, 8).map((unit) => (
          <li key={unit.id} className={unit.id === state.activeId ? 'now' : ''} data-class={unit.classId}>
            <img src={spriteUrl(unit.classId, unit.facing)} alt="" />
          </li>
        ))}
      </ol>
      <aside className={`unit-card${cardOpen ? '' : ' collapsed'}`} data-testid="unit-info">
        <button type="button" className="card-toggle" onClick={() => setCardOpen((open) => !open)}>{cardOpen ? 'Hide' : 'Unit'}</button>
        {cardOpen && subject ? (
          <>
            <UnitPortrait id={subject.classId} className="portrait" />
            <div>
              <strong data-testid="active-name">{CLASSES[subject.classId].name}</strong>
              <p className="fine">{CLASSES[subject.classId].role}</p>
              <span className="owner">{subject.team === 'a' ? (seat === 'b' ? foeName : youName) : (seat === 'b' ? youName : foeName)}</span>
              <p className="hp-read">{subject.hp} / {subject.maxHp}</p>
              <span className="iso-hp hud-hp"><span style={{ width: `${(subject.hp / subject.maxHp) * 100}%` }} /></span>
              <p className="stat-line">
                HP {subject.hp}/{subject.maxHp} · Power {CLASSES[subject.classId].power} · Armor {CLASSES[subject.classId].armor}% · Block {CLASSES[subject.classId].block}% · Move {CLASSES[subject.classId].move} · Range {CLASSES[subject.classId].minRange === CLASSES[subject.classId].range ? CLASSES[subject.classId].range : `${CLASSES[subject.classId].minRange}–${CLASSES[subject.classId].range}`} · Recovery {CLASSES[subject.classId].recovery}
              </p>
              <p>{CLASSES[subject.classId].blurb}</p>
            </div>
          </>
        ) : (
          <strong data-testid="active-name">{activeTitle}</strong>
        )}
        {preview && (
          <div data-testid="preview">
            {preview.lines.map((line) => <p key={line}>{line}</p>)}
          </div>
        )}
        {state.aiQueue.length > 0 && <p className="thinking" data-testid="ai-thinking">Opponent is moving</p>}
      </aside>
      <div className="chatbox" data-testid="combat-log" ref={logRef}>
        {(chat.length > 0 ? chat.map((line, index) => ({ id: index, text: `${line.name}: ${line.text}` })) : lines.slice(-4)).map((line) => (
          <p key={line.id}>{line.text}</p>
        ))}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!chatDraft.trim()) return
            onChat?.(chatDraft.trim())
            setChatDraft('')
          }}
        >
          <input data-testid="battle-chat" value={chatDraft} placeholder="Chat" onChange={(event) => setChatDraft(event.target.value)} />
        </form>
      </div>
      <div className="corner-controls">
        {ours && state.phase !== 'face' && (
          <button type="button" data-testid="action-end" onClick={() => dispatch({ type: 'END_TURN' })}>End Turn</button>
        )}
        <button
          type="button"
          data-testid="fit-board"
          onClick={() => {
            zoomRef.current = 1
            setZoom(1)
            setPan({ x: 0, y: 0 })
          }}
        >
          Fit
        </button>
        <button type="button" data-testid="mute" onClick={() => { const next = !muted; setMute(next); setMuted(next) }}>{muted ? 'Sound' : 'Mute'}</button>
        <button type="button" data-testid="open-guide" onClick={onGuide}>Guide</button>
        <button type="button" data-testid="leave-match" onClick={onLeave}>Leave</button>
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
