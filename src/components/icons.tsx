import type { ClassId } from '../game/types'

function spriteSrc(id: ClassId): string {
  return `/sprites/${id}.png`
}

export function UnitPortrait({ id, className }: { id: ClassId; className?: string }) {
  return <img className={className ?? 'portrait'} src={spriteSrc(id)} alt="" draggable={false} />
}
