import { portraitUrl } from '../game/sprites'
import type { ClassId } from '../game/types'

function spriteSrc(id: ClassId): string {
  return portraitUrl(id)
}

export function UnitPortrait({ id, className }: { id: ClassId; className?: string }) {
  return <img className={className ?? 'portrait'} src={spriteSrc(id)} alt="" draggable={false} />
}
