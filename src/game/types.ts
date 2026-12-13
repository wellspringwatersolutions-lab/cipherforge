export const GRID = 11
export const BUDGET = 24
export const MAX_UNITS = 6

export type Dir = 'N' | 'E' | 'S' | 'W'
export type TeamId = 'a' | 'b'
export type Angle = 'front' | 'side' | 'back'
export type Mode = 'ai' | 'hotseat' | 'online'
export type Difficulty = 'casual' | 'tactical'
export type Phase = 'move' | 'act' | 'face' | 'handoff' | 'over'
export type Screen = 'title' | 'setup' | 'battle'

export type ColorId = 'amber' | 'phosphor' | 'copper' | 'cobalt' | 'violet' | 'crimson'

export type ClassId =
  | 'enforcer'
  | 'marksman'
  | 'artillerist'
  | 'medic'
  | 'infiltrator'
  | 'cryptomancer'
  | 'colossus'
  | 'mason'
  | 'thornsmith'
  | 'projector'
  | 'shade'
  | 'censer'
  | 'relay'
  | 'bastion'
  | 'fog'

export type PresetId = 'brass' | 'blitz' | 'signal' | 'foundry'

export type ActionKind =
  | 'strike'
  | 'line'
  | 'cross'
  | 'splash'
  | 'boulder'
  | 'poison'
  | 'frost'
  | 'heal'
  | 'shield'
  | 'arc'
  | 'cloud'
  | 'bubble'
  | 'deepen'

export type Placement = {
  classId: ClassId
  x: number
  y: number
}

export type Unit = {
  id: string
  classId: ClassId
  team: TeamId
  x: number
  y: number
  hp: number
  maxHp: number
  facing: Dir
  readyAt: number
  jam: number
  poison: number
  frozenBy: string | null
  shield: number
  focusId: string | null
  focusHp: number
  cloud: boolean
}

export type Tree = { id: string; x: number; y: number; hp: number }
export type Bubble = { ownerId: string; tiles: { x: number; y: number }[] }

export type Field = {
  trees: Tree[]
  bubbles: Bubble[]
}

export type Intel = 'self' | 'full' | 'blip'

export type LogLine = {
  id: number
  publicText: string
  detailTeam?: TeamId
  detailText?: string
}

export type FloatKind = 'damage' | 'blocked' | 'heal' | 'jam' | 'seal' | 'spot'

export type FloatText = {
  id: number
  x: number
  y: number
  text: string
  kind: FloatKind
  scope: 'all' | TeamId
}

export type FlashKind = 'mortar' | 'arc' | 'cipher' | 'heal' | 'kinetic' | 'block' | 'steam'

export type Flash = {
  id: number
  x: number
  y: number
  kind: FlashKind
  scope: 'all' | TeamId
}

export type AiBeat =
  | { kind: 'move'; x: number; y: number }
  | { kind: 'hold' }
  | { kind: 'act'; x: number; y: number }
  | { kind: 'deepen' }
  | { kind: 'skip' }
  | { kind: 'face'; dir: Dir }

export type HitPreview = {
  targetId: string
  x: number
  y: number
  angle: Angle
  block: number
  amount: number
  equation: string
  lethal: boolean
}

export type ActionPreview = {
  kind: Exclude<ActionKind, 'deepen'>
  title: string
  lines: string[]
  hits: HitPreview[]
  tiles: { x: number; y: number }[]
  healTargetId?: string
  healAmount?: number
  purge?: boolean
  shieldTargetId?: string
  shieldAmount?: number
  frostTargetId?: string
  poisonTurns?: number
  poisonDamage?: number
  knockback?: number
  grow?: { x: number; y: number }[]
  bubbleTiles?: { x: number; y: number }[]
}

export type GameState = {
  screen: Screen
  mode: Mode
  difficulty: Difficulty
  setupStep: 'a' | 'pass' | 'b'
  colors: Record<TeamId, ColorId>
  selectedClass: ClassId | null
  drafts: Record<TeamId, Placement[]>
  aiPreset: PresetId
  note: string
  south: Placement[]
  north: Placement[]
  units: Unit[]
  phase: Phase
  pendingPhase: 'move' | 'act'
  activeId: string | null
  cycle: number
  moved: boolean
  acted: boolean
  origin: { x: number; y: number } | null
  log: LogLine[]
  logSeq: number
  floats: FloatText[]
  flashes: Flash[]
  fxSeq: number
  seed: number
  winner: TeamId | 'draw' | null
  aiQueue: AiBeat[]
  lastTeam: TeamId | null
  trees: Tree[]
  bubbles: Bubble[]
}

export type Action =
  | { type: 'SET_MODE'; mode: Mode; difficulty: Difficulty }
  | { type: 'SET_DIFFICULTY'; difficulty: Difficulty }
  | { type: 'SET_COLOR'; team: TeamId; color: ColorId }
  | { type: 'SELECT_CLASS'; classId: ClassId | null }
  | { type: 'APPLY_PRESET'; preset: PresetId }
  | { type: 'SET_AI_PRESET'; preset: PresetId }
  | { type: 'PLACE'; x: number; y: number }
  | { type: 'REMOVE'; x: number; y: number }
  | { type: 'MOVE_PIECE'; fromX: number; fromY: number; toX: number; toY: number }
  | { type: 'CLEAR_DRAFT' }
  | { type: 'LOAD_LAYOUT'; placements: Placement[] }
  | { type: 'LOCK_SQUAD' }
  | { type: 'ASSUME' }
  | { type: 'HOLD' }
  | { type: 'MOVE'; x: number; y: number }
  | { type: 'REWIND' }
  | { type: 'SKIP' }
  | { type: 'END_TURN' }
  | { type: 'ACT'; x: number; y: number }
  | { type: 'DEEPEN' }
  | { type: 'FACE'; dir: Dir }
  | { type: 'AI_BEAT' }
  | { type: 'REMATCH' }
  | { type: 'REDEPLOY' }
  | { type: 'TITLE' }
