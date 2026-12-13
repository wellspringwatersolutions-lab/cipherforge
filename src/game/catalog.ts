import type { ClassId, ColorId, Placement, PresetId, Unit } from './types'
import { BUDGET, MAX_UNITS } from './types'

export type ClassDef = {
  id: ClassId
  name: string
  short: string
  cost: number
  hp: number
  armor: number
  move: number
  range: number
  minRange: number
  power: number
  pierce: boolean
  block: number
  speed: number
  backBonus: number
  heal: number
  device: boolean
  jamOnHit: boolean
  action: 'strike' | 'mortar' | 'heal' | 'seal' | 'deepen'
  role: string
  blurb: string
}

export const CLASSES: Record<ClassId, ClassDef> = {
  enforcer: {
    id: 'enforcer',
    name: 'Ironclad Enforcer',
    short: 'ENF',
    cost: 5,
    hp: 14,
    armor: 2,
    move: 3,
    range: 1,
    minRange: 1,
    power: 4,
    pierce: false,
    block: 40,
    speed: 9,
    backBonus: 2,
    heal: 0,
    device: false,
    jamOnHit: false,
    action: 'strike',
    role: 'Front line',
    blurb: 'Brass-plate vanguard. 40% block from the front, half that from the side. Short piston strike.',
  },
  marksman: {
    id: 'marksman',
    name: 'Rail-Rifle Marksman',
    short: 'RIF',
    cost: 4,
    hp: 8,
    armor: 0,
    move: 4,
    range: 5,
    minRange: 1,
    power: 4,
    pierce: false,
    block: 0,
    speed: 7,
    backBonus: 2,
    heal: 0,
    device: false,
    jamOnHit: false,
    action: 'strike',
    role: 'Long rifle',
    blurb: 'Copper-coil sharpshooter. Range 5, light plate, quick cycle. Two clean hits scrap a peer.',
  },
  artillerist: {
    id: 'artillerist',
    name: 'Steam-Mortar Artillerist',
    short: 'MOR',
    cost: 5,
    hp: 9,
    armor: 0,
    move: 2,
    range: 4,
    minRange: 2,
    power: 3,
    pierce: true,
    block: 0,
    speed: 12,
    backBonus: 2,
    heal: 0,
    device: false,
    jamOnHit: false,
    action: 'mortar',
    role: 'Cross blast',
    blurb: 'Canister cross that ignores plate. Minimum range 2. Slow recovery. Hits every visible unit in the cross, friend or foe.',
  },
  medic: {
    id: 'medic',
    name: 'Aether Medic',
    short: 'MED',
    cost: 4,
    hp: 8,
    armor: 0,
    move: 3,
    range: 3,
    minRange: 0,
    power: 0,
    pierce: false,
    block: 0,
    speed: 8,
    backBonus: 0,
    heal: 4,
    device: false,
    jamOnHit: false,
    action: 'heal',
    role: 'Field repair',
    blurb: 'Vacuum-tube technician. Restores 4 HP and purges Jam, self included, within 3.',
  },
  infiltrator: {
    id: 'infiltrator',
    name: 'Phantom Infiltrator',
    short: 'PHA',
    cost: 4,
    hp: 7,
    armor: 0,
    move: 5,
    range: 1,
    minRange: 1,
    power: 3,
    pierce: false,
    block: 0,
    speed: 6,
    backBonus: 5,
    heal: 0,
    device: false,
    jamOnHit: false,
    action: 'strike',
    role: 'Breach flank',
    blurb: 'Clockwork mask and a long stride. Back hits add +5 breach after armor. Fragile in front.',
  },
  cryptomancer: {
    id: 'cryptomancer',
    name: 'Cryptomancer',
    short: 'CRY',
    cost: 5,
    hp: 8,
    armor: 0,
    move: 3,
    range: 4,
    minRange: 1,
    power: 3,
    pierce: true,
    block: 0,
    speed: 8,
    backBonus: 2,
    heal: 0,
    device: false,
    jamOnHit: true,
    action: 'strike',
    role: 'Cipher lance',
    blurb: 'Armor-piercing cipher bolt. A hit plants Jam: block falls to 0, and 2 corrosion ticks for two of the target’s cycles.',
  },
  colossus: {
    id: 'colossus',
    name: 'Automaton Colossus',
    short: 'COL',
    cost: 6,
    hp: 20,
    armor: 3,
    move: 2,
    range: 1,
    minRange: 1,
    power: 7,
    pierce: false,
    block: 20,
    speed: 14,
    backBonus: 2,
    heal: 0,
    device: false,
    jamOnHit: false,
    action: 'strike',
    role: 'Heavy slam',
    blurb: 'Slow steam-and-gear frame. Huge plate, a crushing slam, 20% front block.',
  },
  tesla: {
    id: 'tesla',
    name: 'Tesla Relay',
    short: 'TES',
    cost: 3,
    hp: 7,
    armor: 1,
    move: 0,
    range: 3,
    minRange: 1,
    power: 4,
    pierce: true,
    block: 0,
    speed: 9,
    backBonus: 2,
    heal: 0,
    device: true,
    jamOnHit: false,
    action: 'strike',
    role: 'Arc turret',
    blurb: 'Immobile brass coil. Arcs lightning that ignores plate. Does not keep a crew in the fight alone.',
  },
  bastion: {
    id: 'bastion',
    name: 'Cipher Bastion',
    short: 'BAS',
    cost: 3,
    hp: 12,
    armor: 2,
    move: 0,
    range: 2,
    minRange: 0,
    power: 0,
    pierce: false,
    block: 0,
    speed: 10,
    backBonus: 0,
    heal: 0,
    device: true,
    jamOnHit: false,
    action: 'seal',
    role: 'Damage seal',
    blurb: 'Immobile cipher node. Allies within 2 tiles take 2 less damage per bastion. Seal one ally for 2 more. Cap 6.',
  },
  fog: {
    id: 'fog',
    name: 'Fog Bastion',
    short: 'FOG',
    cost: 3,
    hp: 11,
    armor: 2,
    move: 0,
    range: 2,
    minRange: 0,
    power: 0,
    pierce: false,
    block: 0,
    speed: 10,
    backBonus: 0,
    heal: 0,
    device: true,
    jamOnHit: false,
    action: 'deepen',
    role: 'Optics shroud',
    blurb: 'Immobile steam-cipher shroud. Hides identity, plate, and facing in a 3×3. Deepen expands it to 5×5 until the next cycle. Adjacent contact spots the tile.',
  },
}

export const MOVING_UNITS: ClassId[] = [
  'enforcer',
  'marksman',
  'artillerist',
  'medic',
  'infiltrator',
  'cryptomancer',
  'colossus',
]

export const IMMOVABLE_PIECES: ClassId[] = ['tesla', 'bastion', 'fog']

export const CLASS_ORDER: ClassId[] = [
  'enforcer',
  'marksman',
  'artillerist',
  'medic',
  'infiltrator',
  'cryptomancer',
  'colossus',
  'tesla',
  'bastion',
  'fog',
]

export type Preset = {
  id: PresetId
  name: string
  pitch: string
  units: Placement[]
}

export const PRESETS: Record<PresetId, Preset> = {
  brass: {
    id: 'brass',
    name: 'Brass & Cipher',
    pitch: 'A vanguard, a rifle, and a back-rank shroud over the medic and both nodes.',
    units: [
      { classId: 'enforcer', x: 5, y: 8 },
      { classId: 'marksman', x: 2, y: 9 },
      { classId: 'cryptomancer', x: 6, y: 9 },
      { classId: 'medic', x: 5, y: 9 },
      { classId: 'bastion', x: 4, y: 9 },
      { classId: 'fog', x: 5, y: 10 },
    ],
  },
  blitz: {
    id: 'blitz',
    name: 'Clockwork Blitz',
    pitch: 'Two phantoms, two rifles, a vanguard, and a coil. No shroud — they close fast.',
    units: [
      { classId: 'infiltrator', x: 1, y: 8 },
      { classId: 'infiltrator', x: 9, y: 8 },
      { classId: 'marksman', x: 3, y: 9 },
      { classId: 'marksman', x: 7, y: 9 },
      { classId: 'enforcer', x: 5, y: 8 },
      { classId: 'tesla', x: 5, y: 10 },
    ],
  },
  signal: {
    id: 'signal',
    name: 'Signal & Coil',
    pitch: 'Twin cipher lances, a relay, and a fog pocket over the medic.',
    units: [
      { classId: 'fog', x: 5, y: 10 },
      { classId: 'cryptomancer', x: 5, y: 9 },
      { classId: 'medic', x: 4, y: 9 },
      { classId: 'cryptomancer', x: 8, y: 9 },
      { classId: 'marksman', x: 2, y: 8 },
      { classId: 'tesla', x: 4, y: 8 },
    ],
  },
  foundry: {
    id: 'foundry',
    name: 'Iron Foundry',
    pitch: 'A colossus, twin enforcers, a mortar, and a cipher bastion. No fog — pure plate.',
    units: [
      { classId: 'colossus', x: 5, y: 8 },
      { classId: 'enforcer', x: 3, y: 8 },
      { classId: 'enforcer', x: 7, y: 8 },
      { classId: 'artillerist', x: 5, y: 9 },
      { classId: 'bastion', x: 5, y: 10 },
    ],
  },
}

export const PRESET_ORDER: PresetId[] = ['brass', 'blitz', 'signal', 'foundry']

export const COLORS: Record<ColorId, { name: string; metal: string; glow: string }> = {
  amber: { name: 'Brass Amber', metal: '#e2a23a', glow: '#ffc14d' },
  phosphor: { name: 'Phosphor Green', metal: '#3dff9a', glow: '#b6ffd4' },
  copper: { name: 'Hot Copper', metal: '#e07a3d', glow: '#ffc2a1' },
  cobalt: { name: 'Cobalt Arc', metal: '#5eb0ff', glow: '#c5e4ff' },
  violet: { name: 'Vacuum Violet', metal: '#c084fc', glow: '#ead4ff' },
  crimson: { name: 'Valve Crimson', metal: '#ff5d6c', glow: '#ffc1c6' },
}

export const COLOR_ORDER: ColorId[] = ['amber', 'phosphor', 'copper', 'cobalt', 'violet', 'crimson']

export const DIR_NAME: Record<'N' | 'E' | 'S' | 'W', string> = {
  N: 'North',
  E: 'East',
  S: 'South',
  W: 'West',
}

export function draftCost(list: Placement[]): number {
  return list.reduce((sum, p) => sum + CLASSES[p.classId].cost, 0)
}

export function draftError(list: Placement[]): string | null {
  if (list.length === 0) return 'Deploy at least one combat unit.'
  if (!list.some((p) => !CLASSES[p.classId].device)) {
    return 'Relays and bastions cannot hold the field alone.'
  }
  if (list.length > MAX_UNITS) return 'Six units is the crew limit.'
  if (draftCost(list) > BUDGET) return 'Over the point budget.'
  const seen = new Set<string>()
  for (const p of list) {
    const key = `${p.x},${p.y}`
    if (seen.has(key)) return 'Two units share a tile.'
    seen.add(key)
  }
  return null
}

export function compareTurn(a: Unit, b: Unit): number {
  if (a.readyAt !== b.readyAt) return a.readyAt - b.readyAt
  const speedDelta = CLASSES[a.classId].speed - CLASSES[b.classId].speed
  if (speedDelta !== 0) return speedDelta
  if (a.team !== b.team) return a.team < b.team ? -1 : 1
  if (a.id < b.id) return -1
  if (a.id > b.id) return 1
  return 0
}

export function recoveryCost(speed: number, moved: boolean, acted: boolean): number {
  if (!moved && !acted) return speed
  if (moved && !acted) return speed + 2
  if (!moved && acted) return speed + 4
  return speed + 8
}

export function fragileClass(id: ClassId): boolean {
  return id === 'marksman' || id === 'medic' || id === 'cryptomancer' || id === 'artillerist' || id === 'infiltrator'
}

function assertCatalog(): void {
  for (const preset of Object.values(PRESETS)) {
    const cost = draftCost(preset.units)
    if (cost > BUDGET) throw new Error(`${preset.id} costs ${cost}`)
    if (preset.units.length > MAX_UNITS) throw new Error(`${preset.id} has too many units`)
    if (draftError(preset.units)) throw new Error(`${preset.id}: ${draftError(preset.units)}`)
    for (const unit of preset.units) {
      if (unit.x < 0 || unit.x > 10 || unit.y < 8 || unit.y > 10) {
        throw new Error(`${preset.id} unit out of south ranks`)
      }
    }
  }
}

assertCatalog()
