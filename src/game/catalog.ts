import type { ClassId, ColorId, Placement, PresetId, Unit } from './types'
import { BUDGET, MAX_UNITS } from './types'
import { deployZone } from './geometry'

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
  splash: number
  strikes: number
  block: number
  recovery: number
  backRate: number
  heal: number
  device: boolean
  float: boolean
  unblockable: boolean
  ignoreArmor: boolean
  knockback: number
  needsLos: boolean
  jamOnHit: boolean
  poisonTurns: number
  poisonDamage: number
  action: 'strike' | 'line' | 'cross' | 'mason' | 'poison' | 'frost' | 'heal' | 'shield' | 'arc' | 'cloud' | 'shove'
  role: string
  blurb: string
  accent: string
}

export const CLASSES: Record<ClassId, ClassDef> = {
  enforcer: {
    id: 'enforcer', name: 'Ironclad Enforcer', short: 'ENF', cost: 5,
    hp: 50, armor: 25, move: 3, range: 1, minRange: 1, power: 20, splash: 0, strikes: 1,
    block: 80, recovery: 1, backRate: 0, heal: 0, device: false, float: false,
    unblockable: false, ignoreArmor: false, knockback: 1, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'strike', accent: '#FF8A00',
    role: 'Physical melee',
    blurb: 'Shield bash. 20 physical damage and knockback 1. Block 80% from the front.',
  },
  marksman: {
    id: 'marksman', name: 'Rail-Rifle Marksman', short: 'RIF', cost: 4,
    hp: 30, armor: 5, move: 4, range: 5, minRange: 2, power: 18, splash: 0, strikes: 1,
    block: 40, recovery: 2, backRate: 0, heal: 0, device: false, float: false,
    unblockable: false, ignoreArmor: false, knockback: 0, needsLos: true, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'strike', accent: '#19E3FF',
    role: 'Physical rifle',
    blurb: '18 physical damage at range 2–5. Needs a clear line of sight. Block 40%.',
  },
  artillerist: {
    id: 'artillerist', name: 'Steam-Mortar Artillerist', short: 'MOR', cost: 5,
    hp: 32, armor: 10, move: 2, range: 4, minRange: 2, power: 16, splash: 0, strikes: 1,
    block: 20, recovery: 3, backRate: 0, heal: 0, device: false, float: false,
    unblockable: true, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'cross', accent: '#E5322D',
    role: 'Unblockable cross',
    blurb: '5-square cross for 16 at range 2–4. Friendly fire. Unblockable.',
  },
  medic: {
    id: 'medic', name: 'Aether Medic', short: 'MED', cost: 4,
    hp: 28, armor: 0, move: 3, range: 3, minRange: 0, power: 0, splash: 0, strikes: 1,
    block: 0, recovery: 4, backRate: 0, heal: 20, device: false, float: false,
    unblockable: true, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'heal', accent: '#9BFF3B',
    role: 'Field repair',
    blurb: 'Restores 20 HP and cleanses poison, freeze, and jam. Cannot attack.',
  },
  infiltrator: {
    id: 'infiltrator', name: 'Phantom Infiltrator', short: 'PHA', cost: 4,
    hp: 34, armor: 0, move: 5, range: 1, minRange: 1, power: 12, splash: 0, strikes: 2,
    block: 70, recovery: 1, backRate: 0.5, heal: 0, device: false, float: false,
    unblockable: false, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'strike', accent: '#FF2BD6',
    role: 'Twin blades',
    blurb: 'Two physical hits of 12. +50% damage from behind. Block 70%.',
  },
  cryptomancer: {
    id: 'cryptomancer', name: 'Cryptomancer', short: 'CRY', cost: 5,
    hp: 28, armor: 0, move: 3, range: 4, minRange: 1, power: 18, splash: 0, strikes: 1,
    block: 15, recovery: 3, backRate: 0, heal: 0, device: false, float: false,
    unblockable: true, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: true,
    poisonTurns: 0, poisonDamage: 0, action: 'line', accent: '#FFD60A',
    role: 'Cipher line',
    blurb: '4-square line for 18. Jam adds +1 wait. Unblockable.',
  },
  colossus: {
    id: 'colossus', name: 'Automaton Colossus', short: 'COL', cost: 6,
    hp: 60, armor: 30, move: 2, range: 1, minRange: 1, power: 24, splash: 12, strikes: 1,
    block: 30, recovery: 2, backRate: 0, heal: 0, device: false, float: false,
    unblockable: false, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'strike', accent: '#14B8A6',
    role: 'Slam',
    blurb: '24 physical to the target and 12 to units adjacent to the target. Block 30%.',
  },
  mason: {
    id: 'mason', name: 'Ironstone Mason', short: 'MSN', cost: 5,
    hp: 55, armor: 35, move: 2, range: 3, minRange: 1, power: 22, splash: 16, strikes: 1,
    block: 50, recovery: 2, backRate: 0, heal: 0, device: false, float: false,
    unblockable: false, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'mason', accent: '#5B6470',
    role: 'Hammer or boulder',
    blurb: 'Hammer 22 at range 1, or a boulder for 16 at range 2–3. Both physical. Block 50%.',
  },
  thornsmith: {
    id: 'thornsmith', name: 'Thornsmith', short: 'THN', cost: 5,
    hp: 30, armor: 10, move: 3, range: 6, minRange: 1, power: 14, splash: 0, strikes: 1,
    block: 25, recovery: 3, backRate: 0, heal: 0, device: false, float: false,
    unblockable: true, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'cross', accent: '#6B8E23',
    role: 'Thorn cross',
    blurb: 'Aim any square within 6. 5-square cross for 14 unblockable. Empty squares grow thorn trees (20 HP) that block movement and sight.',
  },
  projector: {
    id: 'projector', name: 'Bulwark Projector', short: 'PRJ', cost: 4,
    hp: 42, armor: 25, move: 3, range: 1, minRange: 1, power: 10, splash: 0, strikes: 1,
    block: 50, recovery: 3, backRate: 0, heal: 0, device: false, float: false,
    unblockable: false, ignoreArmor: false, knockback: 1, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'shove', accent: '#FF7A9C',
    role: 'Shove and bubble',
    blurb: 'Shove an adjacent enemy for 10 physical and knockback 1, or project a 2×2 bubble on adjacent squares until your next turn. Attacks from outside cannot hit units inside.',
  },
  shade: {
    id: 'shade', name: 'Glycerine Shade', short: 'SHD', cost: 4,
    hp: 26, armor: 0, move: 4, range: 3, minRange: 1, power: 0, splash: 0, strikes: 1,
    block: 0, recovery: 3, backRate: 0, heal: 0, device: false, float: true,
    unblockable: true, ignoreArmor: true, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'frost', accent: '#BFE8FF',
    role: 'Frost Lock',
    blurb: 'Freezes one enemy within 3. No damage, unblockable. They skip turns while you keep focus. Breaks if you take damage, are jammed, poisoned, frozen, or die. Floats over trees.',
  },
  censer: {
    id: 'censer', name: 'Venom Censer', short: 'VEN', cost: 4,
    hp: 24, armor: 0, move: 4, range: 3, minRange: 1, power: 8, splash: 0, strikes: 1,
    block: 30, recovery: 2, backRate: 0, heal: 0, device: false, float: true,
    unblockable: true, ignoreArmor: true, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 3, poisonDamage: 8, action: 'poison', accent: '#7CFF00',
    role: 'Venom cloud',
    blurb: '2×2 poison: 8 damage per turn for 3 turns. Unblockable. Floats over trees.',
  },
  relay: {
    id: 'relay', name: 'Tesla Relay', short: 'REL', cost: 3,
    hp: 30, armor: 20, move: 0, range: 3, minRange: 1, power: 14, splash: 0, strikes: 1,
    block: 0, recovery: 2, backRate: 0, heal: 0, device: true, float: false,
    unblockable: true, ignoreArmor: true, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'arc', accent: '#7C5CFF',
    role: 'Lightning ward',
    blurb: 'Stationary. 14 lightning that ignores armor. Unblockable. Range 3.',
  },
  bastion: {
    id: 'bastion', name: 'Cipher Bastion', short: 'BAS', cost: 3,
    hp: 40, armor: 30, move: 0, range: 3, minRange: 1, power: 0, splash: 0, strikes: 1,
    block: 0, recovery: 3, backRate: 0, heal: 0, device: true, float: false,
    unblockable: true, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'shield', accent: '#2F6BFF',
    role: 'Shield node',
    blurb: 'Stationary. Gives an ally within 3 a shield that absorbs 20.',
  },
  fog: {
    id: 'fog', name: 'Fog Bastion', short: 'FOG', cost: 3,
    hp: 36, armor: 20, move: 0, range: 0, minRange: 0, power: 0, splash: 0, strikes: 1,
    block: 0, recovery: 4, backRate: 0, heal: 0, device: true, float: false,
    unblockable: true, ignoreArmor: false, knockback: 0, needsLos: false, jamOnHit: false,
    poisonTurns: 0, poisonDamage: 0, action: 'cloud', accent: '#E8EAF0',
    role: 'Steam cloud',
    blurb: 'Stationary. Adjacent allies gain +20 block. Steam Cloud covers the 5×5 around it; enemies inside get −1 range until your next turn.',
  },
}

export const MOVING_UNITS: ClassId[] = [
  'enforcer', 'marksman', 'artillerist', 'medic', 'infiltrator', 'cryptomancer',
  'colossus', 'mason', 'thornsmith', 'projector', 'shade', 'censer',
]

export const IMMOVABLE_PIECES: ClassId[] = ['relay', 'bastion', 'fog']

export const CLASS_ORDER: ClassId[] = [...MOVING_UNITS, ...IMMOVABLE_PIECES]

export type Preset = { id: PresetId; name: string; pitch: string; units: Placement[] }

export const PRESETS: Record<PresetId, Preset> = {
  brass: {
    id: 'brass',
    name: 'Brass & Cipher',
    pitch: 'A vanguard, a rifle, a cipher line, and a back-rank shroud over the medic.',
    units: [
      { classId: 'marksman', x: 0, y: 8 },
      { classId: 'enforcer', x: 3, y: 8 },
      { classId: 'cryptomancer', x: 6, y: 8 },
      { classId: 'medic', x: 9, y: 8 },
      { classId: 'bastion', x: 2, y: 10 },
      { classId: 'fog', x: 5, y: 10 },
    ],
  },
  blitz: {
    id: 'blitz',
    name: 'Clockwork Blitz',
    pitch: 'Two phantoms, two rifles, a vanguard, and a relay.',
    units: [
      { classId: 'infiltrator', x: 0, y: 8 },
      { classId: 'infiltrator', x: 3, y: 8 },
      { classId: 'marksman', x: 6, y: 8 },
      { classId: 'marksman', x: 9, y: 8 },
      { classId: 'enforcer', x: 2, y: 10 },
      { classId: 'relay', x: 5, y: 10 },
    ],
  },
  signal: {
    id: 'signal',
    name: 'Signal & Coil',
    pitch: 'A shade, twin cipher lances, a relay, and a fog pocket over the medic.',
    units: [
      { classId: 'shade', x: 0, y: 8 },
      { classId: 'cryptomancer', x: 3, y: 8 },
      { classId: 'cryptomancer', x: 6, y: 8 },
      { classId: 'medic', x: 9, y: 8 },
      { classId: 'relay', x: 2, y: 10 },
      { classId: 'fog', x: 5, y: 10 },
    ],
  },
  foundry: {
    id: 'foundry',
    name: 'Iron Foundry',
    pitch: 'A mason, a colossus, a vanguard, a mortar, and a cipher bastion.',
    units: [
      { classId: 'mason', x: 0, y: 8 },
      { classId: 'colossus', x: 4, y: 8 },
      { classId: 'enforcer', x: 8, y: 8 },
      { classId: 'artillerist', x: 3, y: 10 },
      { classId: 'bastion', x: 7, y: 10 },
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

export function draftCost(list: Placement[]): number {
  return list.reduce((sum, placement) => sum + CLASSES[placement.classId].cost, 0)
}

export function draftError(list: Placement[]): string | null {
  if (list.length === 0) return 'Deploy at least one combat unit.'
  if (!list.some((placement) => !CLASSES[placement.classId].device)) return 'Relays and bastions cannot hold the field alone.'
  if (list.length > MAX_UNITS) return 'Six units is the crew limit.'
  if (draftCost(list) > BUDGET) return 'Over the point budget.'
  const seen = new Set<string>()
  for (const placement of list) {
    const key = `${placement.x},${placement.y}`
    if (seen.has(key)) return 'Two units share a tile.'
    seen.add(key)
  }
  return null
}

export function compareTurn(a: Unit, b: Unit): number {
  if (a.readyAt !== b.readyAt) return a.readyAt - b.readyAt
  const speedDelta = CLASSES[a.classId].recovery - CLASSES[b.classId].recovery
  if (speedDelta !== 0) return speedDelta
  if (a.team !== b.team) return a.team < b.team ? -1 : 1
  if (a.id < b.id) return -1
  if (a.id > b.id) return 1
  return 0
}

export function recoveryCost(recovery: number, _moved: boolean, _acted: boolean): number {
  return recovery
}

export function fragileClass(id: ClassId): boolean {
  return id === 'marksman' || id === 'medic' || id === 'cryptomancer' || id === 'shade' || id === 'censer' || id === 'thornsmith'
}

export function blankStatus() {
  return { jam: 0, poison: 0, frozenBy: null, shield: 0, focusId: null, focusHp: 0, cloud: false }
}

function assertCatalog(): void {
  for (const preset of Object.values(PRESETS)) {
    const cost = draftCost(preset.units)
    if (cost > BUDGET) throw new Error(`${preset.id} costs ${cost}`)
    if (preset.units.length > MAX_UNITS) throw new Error(`${preset.id} has too many units`)
    if (draftError(preset.units)) throw new Error(`${preset.id}: ${draftError(preset.units)}`)
    for (const unit of preset.units) {
      if (!deployZone('a', unit.x, unit.y)) throw new Error(`${preset.id} unit out of the home rows`)
    }
    const columns = preset.units.map((unit) => unit.x + unit.y)
    if (new Set(columns).size !== columns.length) throw new Error(`${preset.id} stacks a column`)
    const files = preset.units.map((unit) => unit.x)
    if (new Set(files).size !== files.length) throw new Error(`${preset.id} stacks a file`)
  }
  for (const stats of Object.values(CLASSES)) {
    if (/golem/i.test(stats.name) || /golem/i.test(stats.id)) throw new Error(`golem name: ${stats.id}`)
  }
}

assertCatalog()
