import type { DragEvent } from 'react'
import { CLASSES } from '../game/catalog'
import { isoOrigin, playable, tileFromPoint } from '../game/geometry'
import { spriteUrl, TREE_URL } from '../game/sprites'
import type { Bubble, ClassId, Dir, Flash, FloatText, Intel, TeamId, Tree, Unit } from '../game/types'
import { GRID } from '../game/types'

export type TileMark = {
  move?: boolean
  act?: boolean
  heal?: boolean
  blast?: boolean
  aoe?: boolean
  shroud?: 'own' | 'enemy' | 'both' | 'spotted'
  zone?: 'a' | 'b'
}

export type DrawnUnit = {
  unit: Unit
  intel: Intel
  veiled: boolean
  dying?: boolean
}

type BoardProps = {
  units: DrawnUnit[]
  activeId: string | null
  metals: Record<TeamId, string>
  marks: (x: number, y: number) => TileMark
  floats: FloatText[]
  flashes: Flash[]
  viewer: TeamId
  reveal: boolean
  onTile: (x: number, y: number) => void
  onHover: (tile: { x: number; y: number } | null) => void
  onDropClass?: (classId: ClassId, x: number, y: number) => void
  visual?: Record<string, { x: number; y: number; facing?: Dir }>
  walkingId?: string | null
  attackClass?: ClassId | null
  attackFrom?: { x: number; y: number } | null
  attackTo?: { x: number; y: number } | null
  hitId?: string | null
  facePreview?: Dir | null
  trees?: Tree[]
  bubbles?: Bubble[]
  ghosts?: { x: number; y: number; text: string }[]
  allowPick?: () => boolean
}

const TW = 58
const TH = 29
const PAD_TOP = 8

function showFx(scope: 'all' | TeamId, viewer: TeamId, reveal: boolean): boolean {
  return reveal || scope === 'all' || scope === viewer
}

function origin(x: number, y: number): { left: number; top: number } {
  return isoOrigin(x, y)
}

function pointerTile(event: { currentTarget: EventTarget & Element; clientX: number; clientY: number }) {
  const node = event.currentTarget as HTMLElement
  const rect = node.getBoundingClientRect()
  const scaleX = rect.width / node.offsetWidth
  const scaleY = rect.height / node.offsetHeight
  return tileFromPoint((event.clientX - rect.left) / scaleX, (event.clientY - rect.top) / scaleY)
}

export function Board({
  units,
  activeId,
  metals,
  marks,
  floats,
  flashes,
  viewer,
  reveal,
  onTile,
  onHover,
  onDropClass,
  visual,
  walkingId,
  attackClass,
  attackFrom,
  attackTo,
  hitId,
  facePreview,
  trees = [],
  bubbles = [],
  ghosts = [],
  allowPick,
}: BoardProps) {
  const tiles = []
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) if (playable(x, y)) tiles.push({ x, y })
  }
  tiles.sort((a, b) => a.x + a.y - (b.x + b.y) || a.y - b.y)
  const drawn = [...units].filter((entry) => entry.unit.hp > 0 || entry.dying).sort((a, b) => a.unit.x + a.unit.y - (b.unit.x + b.unit.y))

  return (
    <div
      className="iso-board"
      data-testid="board"
      style={{ width: GRID * TW, height: PAD_TOP + GRID * TH + 8 }}
      onMouseLeave={() => onHover(null)}
      onPointerMove={(event) => {
        const tile = pointerTile(event)
        onHover(tile)
      }}
      onPointerUp={(event) => {
        if (allowPick && !allowPick()) return
        if ((event.target as HTMLElement).closest('.iso-arrow, button')) return
        const tile = pointerTile(event)
        if (tile) onTile(tile.x, tile.y)
      }}
      onDragOver={(event: DragEvent<HTMLDivElement>) => {
        if (onDropClass) event.preventDefault()
      }}
      onDrop={(event: DragEvent<HTMLDivElement>) => {
        if (!onDropClass) return
        event.preventDefault()
        const classId = event.dataTransfer.getData('text/class')
        const tile = pointerTile(event)
        if (classId && tile) onDropClass(classId as ClassId, tile.x, tile.y)
      }}
    >
      {tiles.map(({ x, y }) => {
        const mark = marks(x, y)
        const pos = origin(x, y)
        const occupant = drawn.find((entry) => entry.unit.x === x && entry.unit.y === y)
        const className = [
          'iso-tile',
          mark.zone === 'a' ? 'zone-a' : '',
          mark.zone === 'b' ? 'zone-b' : '',
          mark.move ? 'mark-move' : '',
          mark.act ? 'mark-act' : '',
          mark.heal ? 'mark-heal' : '',
          mark.blast ? 'mark-blast' : '',
          mark.aoe ? 'mark-aoe' : '',
          mark.shroud === 'own' ? 'shroud-own' : '',
          mark.shroud === 'enemy' ? 'shroud-enemy' : '',
          mark.shroud === 'both' ? 'shroud-both' : '',
          mark.shroud === 'spotted' ? 'shroud-spotted' : '',
        ]
          .filter(Boolean)
          .join(' ')
        return (
          <div
            key={`t-${x}-${y}`}
            role="button"
            tabIndex={0}
            className={className}
            data-testid={`tile-${x}-${y}`}
            data-move={mark.move ? '1' : undefined}
            data-act={mark.act ? '1' : undefined}
            data-blast={mark.blast ? '1' : undefined}
            data-shroud={mark.shroud}
            style={{ left: pos.left, top: pos.top, zIndex: x + y }}
          >
            {occupant && occupant.intel !== 'blip' && (
              <i className={`iso-chev ${occupant.unit.id === activeId && facePreview ? facePreview : occupant.unit.facing}`} />
            )}
            {flashes
              .filter((flash) => flash.x === x && flash.y === y && showFx(flash.scope, viewer, reveal))
              .map((flash) => (
                <span key={flash.id} className={`flash ${flash.kind}`} />
              ))}
            {floats
              .filter((float) => float.x === x && float.y === y && showFx(float.scope, viewer, reveal))
              .map((float) => (
                <span key={float.id} className={`floater ${float.kind}`}>
                  {float.text}
                </span>
              ))}
          </div>
        )
      })}
      {drawn.map(({ unit, intel, veiled, dying }) => {
        const spot = visual?.[unit.id] ?? { x: unit.x, y: unit.y }
        const facing = spot.facing ?? (unit.id === activeId && facePreview ? facePreview : unit.facing)
        const pos = origin(spot.x, spot.y)
        const ratio = Math.max(0, Math.min(1, unit.hp / unit.maxHp))
        const bar = ratio > 0.55 ? '#9dff72' : ratio > 0.3 ? '#ffc14d' : '#ff5a4a'
        const blip = intel === 'blip'
        return (
          <div
            key={unit.id}
            className={`iso-unit team-${unit.team}${unit.id === activeId ? ' active' : ''}${blip ? ' blip' : ''}${veiled ? ' veiled' : ''}${dying ? ' dying' : ''}${unit.frozenBy ? ' frozen' : ''}${marks(spot.x, spot.y).blast ? ' targeted' : ''}${unit.classId === 'colossus' ? ' colossus' : ''}${walkingId === unit.id ? ` walking gait-${unit.classId}` : ''}${hitId === unit.id ? ' recoiling' : ''}${attackClass && attackFrom && unit.id === activeId && (unit.classId === 'enforcer' || unit.classId === 'infiltrator' || unit.classId === 'colossus' || unit.classId === 'mason') ? ' lunging' : ''}`}
            data-unit="1"
            data-testid={`unit-${unit.id}`}
            data-intel={blip ? 'blip' : 'known'}
            data-class={blip ? undefined : unit.classId}
            data-veiled={veiled ? '1' : '0'}
            data-x={spot.x}
            data-y={spot.y}
            data-facing={facing}
            data-walking={walkingId === unit.id ? '1' : undefined}
            style={{
              left: pos.left + TW / 2,
              top: pos.top + TH / 2,
              zIndex: spot.x + spot.y + 20,
              color: metals[unit.team],
              ['--accent' as string]: CLASSES[unit.classId].accent,
            }}
          >
            <span className="iso-shadow" />
            <span className="iso-ring" />
            {blip ? (
              <span className="iso-blip" aria-hidden="true">?</span>
            ) : (
              <img className="iso-sprite" src={spriteUrl(unit.classId, facing)} alt="" draggable={false} width={256} height={320} />
            )}
            {!blip && !dying && (
              <span className="iso-hp" aria-hidden="true">
                <span style={{ width: `${ratio * 100}%`, background: bar }} />
              </span>
            )}
            {!blip && unit.jam > 0 && <em className="jam-pip">JAM</em>}
          </div>
        )
      })}
      {trees.filter((tree) => tree.hp > 0).map((tree) => {
        const pos = origin(tree.x, tree.y)
        return (
          <img
            key={tree.id}
            className="thorn-tree"
            data-testid={`tree-${tree.x}-${tree.y}`}
            src={TREE_URL}
            alt=""
            style={{ left: pos.left + TW / 2, top: pos.top + TH / 2, zIndex: tree.x + tree.y + 12 }}
          />
        )
      })}
      {bubbles.flatMap((bubble) => bubble.tiles.map((tile) => {
        const pos = origin(tile.x, tile.y)
        return <span key={`${bubble.ownerId}-${tile.x}-${tile.y}`} className="bubble-tile" data-testid="bubble" style={{ left: pos.left, top: pos.top }} />
      }))}
      {ghosts.map((ghost, index) => {
        const pos = origin(ghost.x, ghost.y)
        return <span key={`ghost-${index}`} className="floater damage preview-num" style={{ left: pos.left + TW / 2, top: pos.top }}>{ghost.text}</span>
      })}
      {attackClass && attackTo && (
        <span
          className={`impact impact-${attackClass}`}
          data-testid="impact"
          style={{
            left: origin(attackTo.x, attackTo.y).left + TW / 2,
            top: origin(attackTo.x, attackTo.y).top + TH / 2,
          }}
        />
      )}
      {attackClass && attackFrom && attackTo && (
        <span
          className={`projectile proj-${attackClass}`}
          data-testid="projectile"
          data-attack={attackClass}
          style={{
            left: origin(attackClass === 'enforcer' || attackClass === 'infiltrator' || attackClass === 'colossus' ? attackTo.x : attackFrom.x, attackClass === 'enforcer' || attackClass === 'infiltrator' || attackClass === 'colossus' ? attackTo.y : attackFrom.y).left + TW / 2,
            top: origin(attackClass === 'enforcer' || attackClass === 'infiltrator' || attackClass === 'colossus' ? attackTo.x : attackFrom.x, attackClass === 'enforcer' || attackClass === 'infiltrator' || attackClass === 'colossus' ? attackTo.y : attackFrom.y).top + TH / 2,
            ['--dx' as string]: `${origin(attackTo.x, attackTo.y).left - origin(attackFrom.x, attackFrom.y).left}px`,
            ['--dy' as string]: `${origin(attackTo.x, attackTo.y).top - origin(attackFrom.x, attackFrom.y).top}px`,
          }}
        />
      )}
    </div>
  )
}
