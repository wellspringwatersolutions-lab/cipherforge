import assert from 'node:assert/strict'
import { CLASSES, draftCost, PRESETS, recoveryCost } from '../src/game/catalog.ts'
import { approachAngle, coordLabel } from '../src/game/geometry.ts'
import { canSeeStats, intelOf, shroudRadius, tileHiddenFrom, withPosition } from '../src/game/fog.ts'
import { equation, hitPreview, nextRand, previewAction, rollBlocked } from '../src/game/combat.ts'
import { planAi } from '../src/game/ai.ts'
import { createBattle, initialState, reducer } from '../src/game/reducer.ts'
import type { Placement, Unit } from '../src/game/types.ts'

function unit(partial: Partial<Unit> & Pick<Unit, 'id' | 'classId' | 'team' | 'x' | 'y'>): Unit {
  const stats = CLASSES[partial.classId]
  return {
    hp: stats.hp,
    maxHp: stats.hp,
    facing: partial.team === 'a' ? 'N' : 'S',
    readyAt: stats.speed,
    jam: 0,
    sealedBy: null,
    deep: false,
    ...partial,
  }
}

function battle(south: Placement[], north: Placement[], seed = 1) {
  return createBattle({ ...initialState(), mode: 'ai', difficulty: 'tactical' }, south, north, seed)
}

assert.equal(recoveryCost(7, false, false), 7)
assert.equal(recoveryCost(7, true, false), 9)
assert.equal(recoveryCost(7, false, true), 11)
assert.equal(recoveryCost(7, true, true), 15)

assert.equal(approachAngle(5, 5, 5, 3, 'S'), 'front')
assert.equal(approachAngle(5, 5, 5, 3, 'N'), 'back')
assert.equal(approachAngle(5, 5, 5, 3, 'E'), 'side')
assert.equal(approachAngle(4, 6, 6, 4, 'N'), 'side')
assert.equal(coordLabel(0, 10), 'A1')
assert.equal(coordLabel(2, 1), 'C10')

const enforcer = unit({ id: 'enf', classId: 'enforcer', team: 'b', x: 5, y: 4, facing: 'S' })
const rifle = unit({ id: 'rif', classId: 'marksman', team: 'a', x: 5, y: 5 })
const front = hitPreview(rifle, rifle, enforcer, [rifle, enforcer])
assert.equal(front.angle, 'front')
assert.equal(front.block, 40)
assert.equal(front.amount, 2)
assert.equal(front.equation, '4 − 2 armor = 2')

const turned = { ...enforcer, facing: 'N' as const }
const back = hitPreview(rifle, { x: 5, y: 5 }, turned, [rifle, turned])
assert.equal(back.angle, 'back')
assert.equal(back.block, 0)
assert.equal(back.equation, '4 − 2 armor + 2 flank = 4')

const phantom = unit({ id: 'pha', classId: 'infiltrator', team: 'a', x: 5, y: 3 })
const colossus = unit({ id: 'col', classId: 'colossus', team: 'b', x: 5, y: 2, facing: 'N' })
const breach = hitPreview(phantom, phantom, colossus, [phantom, colossus])
assert.equal(breach.amount, 5)
assert.equal(breach.equation, '3 − 3 armor + 5 breach = 5')

assert.equal(equation(3, true, 0, 2, 0, 'flank', 1), '3 pierce − 2 bastion = 1')

const fog = unit({ id: 'fog', classId: 'fog', team: 'b', x: 5, y: 1 })
const medic = unit({ id: 'med', classId: 'medic', team: 'b', x: 5, y: 2 })
const hidden = [rifle, fog, medic]
assert.equal(shroudRadius(fog), 1)
assert.equal(tileHiddenFrom(hidden, 'a', 5, 2), true)
assert.equal(intelOf(hidden, 'a', medic), 'blip')
const visible = unit({ id: 'vis', classId: 'enforcer', team: 'b', x: 8, y: 8, facing: 'S' })
assert.equal(intelOf([...hidden, visible], 'a', visible), 'full')
assert.equal(intelOf(hidden, 'b', medic), 'self')
assert.equal(previewAction(hidden, rifle, rifle, { x: 5, y: 2 }), null)
const spotted = withPosition(hidden, rifle.id, { x: 5, y: 3 })
assert.equal(canSeeStats(spotted, 'a', medic), true)
const deep = { ...fog, deep: true }
assert.equal(shroudRadius(deep), 2)
assert.equal(tileHiddenFrom([rifle, deep, { ...medic, x: 7, y: 1 }], 'a', 7, 1), true)

const jammed = { ...enforcer, jam: 2, facing: 'S' as const }
assert.equal(hitPreview(rifle, rifle, jammed, [rifle, jammed]).block, 0)

let blockedSeed = 0
let cleanSeed = 0
for (let seed = 1; seed < 80 && (blockedSeed === 0 || cleanSeed === 0); seed += 1) {
  const roll = rollBlocked(40, seed)
  if (roll.blocked && blockedSeed === 0) blockedSeed = seed
  if (!roll.blocked && cleanSeed === 0) cleanSeed = seed
}
assert.ok(blockedSeed > 0 && cleanSeed > 0)

let blocked = battle(
  [{ classId: 'marksman', x: 5, y: 5 }],
  [{ classId: 'enforcer', x: 5, y: 4 }],
  blockedSeed,
)
blocked = {
  ...blocked,
  units: blocked.units.map((unit) => (unit.classId === 'enforcer' ? { ...unit, facing: 'S' as const } : unit)),
}
blocked = reducer(blocked, { type: 'HOLD' })
blocked = reducer(blocked, { type: 'ACT', x: 5, y: 4 })
assert.equal(blocked.units.find((entry) => entry.classId === 'enforcer')?.hp, 14)
assert.ok(blocked.log.some((line) => line.publicText.includes('BLOCKED')))

let landed = battle(
  [{ classId: 'marksman', x: 5, y: 5 }],
  [{ classId: 'enforcer', x: 5, y: 4 }],
  cleanSeed,
)
landed = {
  ...landed,
  units: landed.units.map((unit) => (unit.classId === 'enforcer' ? { ...unit, facing: 'S' as const } : unit)),
}
landed = reducer(landed, { type: 'HOLD' })
landed = reducer(landed, { type: 'ACT', x: 5, y: 4 })
assert.equal(landed.units.find((entry) => entry.classId === 'enforcer')?.hp, 12)

let wipe = battle(
  [{ classId: 'infiltrator', x: 5, y: 3 }],
  [
    { classId: 'marksman', x: 5, y: 2 },
    { classId: 'fog', x: 0, y: 0 },
  ],
  3,
)
const victim = wipe.units.find((entry) => entry.classId === 'marksman')
assert.ok(victim)
wipe = {
  ...wipe,
  units: wipe.units.map((entry) => (entry.id === victim?.id ? { ...entry, facing: 'N' } : entry)),
}
wipe = reducer(wipe, { type: 'HOLD' })
wipe = reducer(wipe, { type: 'ACT', x: 5, y: 2 })
assert.equal(wipe.winner, 'a')
assert.ok(wipe.units.some((entry) => entry.classId === 'fog'))
assert.ok(!wipe.units.some((entry) => entry.classId === 'marksman'))

const seenRifle = unit({ id: 'seen', classId: 'enforcer', team: 'b', x: 8, y: 8, facing: 'S' })
const farRifle = unit({ id: 'far', classId: 'marksman', team: 'a', x: 5, y: 8 })
const plan = planAi([farRifle, fog, medic, seenRifle], farRifle.id, 'tactical')
assert.ok(!plan.some((beat) => beat.kind === 'act' && beat.x === medic.x && beat.y === medic.y))
const again = planAi([farRifle, fog, medic, seenRifle], farRifle.id, 'tactical')
assert.deepEqual(plan, again)

for (const preset of Object.values(PRESETS)) {
  assert.ok(draftCost(preset.units) <= 24)
  assert.ok(preset.units.some((entry) => !CLASSES[entry.classId].device))
}

const sample = nextRand(1)
assert.ok(sample.value >= 0 && sample.value < 1)
assert.notEqual(sample.seed, 1)

console.log('rules ok')
