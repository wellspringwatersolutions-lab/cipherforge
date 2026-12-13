import type { ClassId, Dir } from './types'

export type FacingView = 'ne' | 'nw' | 'se' | 'sw'

export function viewFor(dir: Dir): FacingView {
  if (dir === 'N') return 'ne'
  if (dir === 'E') return 'se'
  if (dir === 'S') return 'sw'
  return 'nw'
}

function asset(path: string): string {
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${path}`
}

export function spriteUrl(id: ClassId, dir: Dir): string {
  return asset(`assets/characters/${id}/${id}-${viewFor(dir)}.png`)
}

export function portraitUrl(id: ClassId): string {
  const file = id === 'relay' || id === 'bastion' || id === 'fog' ? 'front' : 'se'
  return asset(`assets/characters/${id}/${id}-${file}.png`)
}

export const TREE_URL = asset('assets/props/clocktree.png')
