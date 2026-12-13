import { useEffect, useState } from 'react'
import type { Dispatch } from 'react'
import { CLASSES, COLORS, COLOR_ORDER, draftCost, draftError, IMMOVABLE_PIECES, MOVING_UNITS, PRESET_ORDER, PRESETS } from '../game/catalog'
import { coordLabel, deployZone, keyOf } from '../game/geometry'
import { shroudRadius } from '../game/fog'
import type { Action, GameState, Placement, TeamId, Unit } from '../game/types'
import { BUDGET } from '../game/types'
import { Board } from './Board'
import type { DrawnUnit, TileMark } from './Board'
import { UnitPortrait } from './icons'

function readSavedLayout(): Placement[] {
  try {
    const raw = localStorage.getItem('cipherforge-layout')
    if (!raw) return []
    const parsed = JSON.parse(raw) as Placement[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function asUnit(placement: Placement, team: TeamId, index: number): Unit {
  const stats = CLASSES[placement.classId]
  return {
    id: `draft-${team}-${index}`,
    classId: placement.classId,
    team,
    x: placement.x,
    y: placement.y,
    hp: stats.hp,
    maxHp: stats.hp,
    facing: team === 'a' ? 'N' : 'S',
    readyAt: stats.recovery,
    jam: 0,
    poison: 0,
    frozenBy: null,
    shield: 0,
    focusId: null,
    focusHp: 0,
    cloud: false,
  }
}

export function SetupScreen({
  state,
  dispatch,
  onGuide,
  onLeave,
  onReady,
}: {
  state: GameState
  dispatch: Dispatch<Action>
  onGuide: () => void
  onLeave?: () => void
  onReady?: (placements: Placement[]) => void
}) {
  const team: TeamId = state.setupStep === 'b' ? 'b' : 'a'
  const draft = state.drafts[team]
  const [held, setHeld] = useState<{ x: number; y: number } | null>(null)
  const spent = draftCost(draft)
  const problem = draftError(draft)
  const showNorth = state.mode === 'ai'
  const northDraft = showNorth ? PRESETS[state.aiPreset].units.map((placement) => ({
    classId: placement.classId,
    x: 10 - placement.x,
    y: 10 - placement.y,
  })) : state.setupStep === 'b' ? draft : []

  const mine = (state.setupStep === 'b' ? [] : state.drafts.a).map((placement, index) => ({
    unit: asUnit(placement, 'a', index),
    intel: 'self' as const,
    veiled: false,
  }))
  const theirs = northDraft.map((placement, index) => ({
    unit: asUnit(placement, 'b', index),
    intel: 'full' as const,
    veiled: false,
  }))
  const drawn = state.setupStep === 'b'
    ? draft.map((placement, index) => ({
        unit: asUnit(placement, 'b', index),
        intel: 'self' as const,
        veiled: false,
      }))
    : [...mine, ...theirs]

  const veiledIds = new Set<string>()
  for (const entry of drawn) {
    if (entry.unit.classId !== 'fog') continue
    veiledIds.add(entry.unit.id)
    for (const other of drawn) {
      if (other.unit.team !== entry.unit.team) continue
      const distance = Math.max(Math.abs(other.unit.x - entry.unit.x), Math.abs(other.unit.y - entry.unit.y))
      if (distance <= shroudRadius(entry.unit)) veiledIds.add(other.unit.id)
    }
  }

  const painted: DrawnUnit[] = drawn.map((entry) => ({ ...entry, veiled: veiledIds.has(entry.unit.id) }))

  const marks = (x: number, y: number): TileMark => {
    const zone = deployZone('a', x, y) ? 'a' : deployZone('b', x, y) ? 'b' : undefined
    let own = false
    let enemy = false
    for (const entry of drawn) {
      if (entry.unit.classId !== 'fog') continue
      const distance = Math.max(Math.abs(entry.unit.x - x), Math.abs(entry.unit.y - y))
      if (distance > shroudRadius(entry.unit)) continue
      if (entry.unit.team === 'a') own = true
      else enemy = true
    }
    const shroud = own && enemy ? 'both' : own ? 'own' : enemy ? 'enemy' : undefined
    return { zone: zone === 'a' || zone === 'b' ? zone : undefined, shroud }
  }

  if (state.setupStep === 'pass') {
    return (
      <div className="title-screen" data-testid="setup">
        <div className="plate pass-plate">
          <p className="eyebrow">Hotseat handoff</p>
          <h2>Pass the console north</h2>
          <p>The south crew is locked. The next operator should sit down before the north ranks are shown.</p>
          <button type="button" className="primary" data-testid="assume-setup" onClick={() => dispatch({ type: 'ASSUME' })}>
            Assume the north console
          </button>
        </div>
      </div>
    )
  }

  const colorTeam: TeamId = team
  const heldId = held
    ? painted.find((entry) => entry.unit.x === held.x && entry.unit.y === held.y && entry.unit.team === team)?.unit.id ?? null
    : null
  const [savedLayout, setSavedLayout] = useState<Placement[]>(readSavedLayout())
  useEffect(() => {
    const token = localStorage.getItem('cipherforge-token')
    if (!token) return
    void fetch('/api/me', { headers: { Authorization: `Bearer ${token}` } })
      .then((response) => response.json())
      .then((body: { layout?: Placement[] }) => {
        if (!Array.isArray(body.layout) || body.layout.length === 0) return
        localStorage.setItem('cipherforge-layout', JSON.stringify(body.layout))
        setSavedLayout(body.layout)
      })
      .catch(() => undefined)
  }, [])
  function saveLayout() {
    localStorage.setItem('cipherforge-layout', JSON.stringify(draft))
    const token = localStorage.getItem('cipherforge-token')
    if (!token) return
    void fetch('/api/layout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ placements: draft }),
    })
  }
  return (
    <div className="setup-screen" data-testid="setup">
      <header className="topbar">
        <div>
          <p className="eyebrow">Cipherforge</p>
          <strong>Squad Setup</strong>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="primary"
            data-testid="start-battle"
            disabled={Boolean(problem)}
            onClick={() => (onReady ? onReady(draft) : dispatch({ type: 'LOCK_SQUAD' }))}
          >
            {onReady || (state.mode === 'hotseat' && state.setupStep === 'a') ? 'Ready' : 'Start Battle'}
          </button>
          <button type="button" data-testid="open-guide" onClick={onGuide}>Guide</button>
          <button type="button" data-testid="leave-match" onClick={() => (onLeave ? onLeave() : dispatch({ type: 'TITLE' }))}>Leave Match</button>
        </div>
      </header>
      <div className="setup-grid">
        <aside className="catalog plate">
          <p className="eyebrow">Moving Units</p>
          {MOVING_UNITS.map((id) => {
            const stats = CLASSES[id]
            const selected = state.selectedClass === id
            return (
              <button
                key={id}
                type="button"
                data-testid={`catalog-${id}`}
                className={selected ? 'card on' : 'card'}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/class', id)
                  event.dataTransfer.effectAllowed = 'copy'
                }}
                onClick={() => dispatch({ type: 'SELECT_CLASS', classId: selected ? null : id })}
              >
                <UnitPortrait id={id} />
                <span>
                  <b>{stats.name}</b>
                  <small>
                    {stats.cost} pts · HP {stats.hp} · Pwr {stats.power} · Arm {stats.armor}% · Blk {stats.block}% · Mv {stats.move} · Rng {stats.minRange === stats.range ? stats.range : `${stats.minRange}–${stats.range}`} · Rec {stats.recovery}
                    <br />
                    {stats.blurb}
                  </small>
                </span>
              </button>
            )
          })}
          <p className="eyebrow">Immovable Pieces</p>
          {IMMOVABLE_PIECES.map((id) => {
            const stats = CLASSES[id]
            const selected = state.selectedClass === id
            return (
              <button
                key={id}
                type="button"
                data-testid={`catalog-${id}`}
                className={selected ? 'card on' : 'card'}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/class', id)
                  event.dataTransfer.effectAllowed = 'copy'
                }}
                onClick={() => dispatch({ type: 'SELECT_CLASS', classId: selected ? null : id })}
              >
                <UnitPortrait id={id} />
                <span>
                  <b>{stats.name}</b>
                  <small>
                    {stats.cost} pts · HP {stats.hp} · Arm {stats.armor}% · Rec {stats.recovery} · {stats.blurb}
                  </small>
                </span>
              </button>
            )
          })}
          <p className="fine">Immovable pieces never walk. They only attack, use their ability, or wait.</p>
        </aside>
        <div className="setup-board">
          <Board
            units={painted}
            activeId={heldId}
            metals={{ a: COLORS[state.colors.a].metal, b: COLORS[state.colors.b].metal }}
            marks={marks}
            floats={[]}
            flashes={[]}
            viewer="a"
            reveal
            onHover={() => undefined}
            onDropClass={(classId, x, y) => {
              dispatch({ type: 'SELECT_CLASS', classId })
              dispatch({ type: 'PLACE', x, y })
            }}
            onTile={(x, y) => {
              const occupied = draft.find((placement) => placement.x === x && placement.y === y)
              if (held) {
                if (occupied && occupied.x === held.x && occupied.y === held.y) {
                  setHeld(null)
                  return
                }
                dispatch({ type: 'MOVE_PIECE', fromX: held.x, fromY: held.y, toX: x, toY: y })
                setHeld(null)
                return
              }
              if (occupied) {
                setHeld(occupied)
                return
              }
              if (state.selectedClass) dispatch({ type: 'PLACE', x, y })
            }}
          />
          <p className="legend">
            Fog Bastion adds +20 block to adjacent allies. Click a unit to pick it up, then click an empty tile in your rows. Remove is the only way to delete one.
            {state.selectedClass ? ` Placing ${CLASSES[state.selectedClass].name}.` : ' Choose a unit, then click an empty tile in your three rows.'}
          </p>
        </div>
        <aside className="draft-panel plate">
          <p className="eyebrow">Point budget</p>
          <div className="budget" aria-label={`${spent} of ${BUDGET} points`}>
            <span style={{ width: `${Math.min(100, (spent / BUDGET) * 100)}%` }} />
            <strong>
              {spent} / {BUDGET}
            </strong>
          </div>
          <p className="fine">{draft.length} / 6 crew</p>
          <div className="preset-col">
            {PRESET_ORDER.map((id) => (
              <button key={id} type="button" data-testid={`preset-${id}`} onClick={() => dispatch({ type: 'APPLY_PRESET', preset: id })}>
                <b>{PRESETS[id].name}</b>
                <small>{PRESETS[id].pitch}</small>
              </button>
            ))}
          </div>
          {state.mode === 'ai' && (
            <>
              <p className="eyebrow">Enemy Squad</p>
              <div className="mini-presets">
                {PRESET_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={state.aiPreset === id ? 'on' : ''}
                    data-testid={`ai-preset-${id}`}
                    onClick={() => dispatch({ type: 'SET_AI_PRESET', preset: id })}
                  >
                    {PRESETS[id].name}
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="eyebrow">Team Color</p>
          <div className="swatches">
            {COLOR_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className={state.colors[colorTeam] === id ? 'on' : ''}
                style={{ background: COLORS[id].metal }}
                aria-label={COLORS[id].name}
                data-testid={`color-${colorTeam}-${id}`}
                onClick={() => dispatch({ type: 'SET_COLOR', team: colorTeam, color: id })}
              />
            ))}
          </div>
          {state.mode === 'ai' && (
            <div className="swatches">
              {COLOR_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={state.colors.b === id ? 'on' : ''}
                  style={{ background: COLORS[id].metal }}
                  aria-label={`Machine ${COLORS[id].name}`}
                  onClick={() => dispatch({ type: 'SET_COLOR', team: 'b', color: id })}
                />
              ))}
            </div>
          )}
          <p className={problem || state.note ? 'note warn' : 'note'}>{state.note || problem || 'Formation legal.'}</p>
          <div className="row-buttons">
            <button type="button" onClick={() => dispatch({ type: 'CLEAR_DRAFT' })}>Clear</button>
            <button
              type="button"
              onClick={() => {
                if (savedLayout.length > 0) dispatch({ type: 'LOAD_LAYOUT', placements: savedLayout })
              }}
            >
              My Layout
            </button>
            <button type="button" data-testid="save-layout" onClick={saveLayout}>Save My Layout</button>
            <button
              type="button"
              className="primary"
              disabled={Boolean(problem)}
              onClick={() => (onReady ? onReady(draft) : dispatch({ type: 'LOCK_SQUAD' }))}
            >
              {onReady || (state.mode === 'hotseat' && state.setupStep === 'a') ? 'Ready' : 'Start Battle'}
            </button>
          </div>
          <ul className="squad-list">
            {draft.map((placement) => (
              <li key={keyOf(placement.x, placement.y)}>
                <UnitPortrait id={placement.classId} className="portrait tiny" />
                {CLASSES[placement.classId].short} · {coordLabel(placement.x, placement.y)}
                <button type="button" data-testid={`remove-${placement.x}-${placement.y}`} onClick={() => dispatch({ type: 'REMOVE', x: placement.x, y: placement.y })}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  )
}
