import assert from 'node:assert/strict'
import { CLASSES, draftCost, PRESETS, recoveryCost } from '../src/game/catalog.ts'
import { crossTiles, straightLine } from '../src/game/geometry.ts'
import { blockChance, mitigated, previewAction } from '../src/game/combat.ts'
import { createBattle, initialState, reducer } from '../src/game/reducer.ts'
import type { Placement, Unit } from '../src/game/types.ts'

function unit(partial: Partial<Unit> & Pick<Unit, 'id' | 'classId' | 'team' | 'x' | 'y'>): Unit {
  const stats = CLASSES[partial.classId]
  return {
    hp: stats.hp,
    maxHp: stats.hp,
    facing: partial.team === 'a' ? 'N' : 'S',
    readyAt: stats.recovery,
    jam: 0,
    poison: 0,
    frozenBy: null,
    shield: 0,
    focusId: null,
    focusHp: 0,
    cloud: false,
    ...partial,
  }
}

assert.equal(CLASSES.enforcer.hp, 50)
assert.equal(CLASSES.enforcer.power, 20)
assert.equal(CLASSES.enforcer.armor, 25)
assert.equal(CLASSES.enforcer.block, 80)
assert.equal(CLASSES.enforcer.move, 3)
assert.equal(CLASSES.enforcer.range, 1)
assert.equal(CLASSES.enforcer.recovery, 1)
assert.equal(recoveryCost(CLASSES.medic.recovery, true, true), 4)
assert.equal(mitigated(20, 25, false), 15)
assert.equal(mitigated(18, 5, false), 17)
assert.equal(mitigated(14, 40, true), 14)

const enforcer = unit({ id: 'enf', classId: 'enforcer', team: 'b', x: 5, y: 4, facing: 'S' })
const rifle = unit({ id: 'rif', classId: 'marksman', team: 'a', x: 5, y: 8 })
assert.equal(blockChance(enforcer, 'front', [enforcer], true), 80)
assert.equal(blockChance(enforcer, 'side', [enforcer], true), 40)
assert.equal(blockChance(enforcer, 'back', [enforcer], true), 0)
assert.equal(blockChance(enforcer, 'front', [enforcer], false), 0)

const mortar = unit({ id: 'mor', classId: 'artillerist', team: 'a', x: 4, y: 8 })
const foe = unit({ id: 'foe', classId: 'enforcer', team: 'b', x: 4, y: 5, facing: 'S' })
const cross = previewAction([mortar, foe], mortar, mortar, { x: 4, y: 5 })
assert.equal(cross?.kind, 'cross')
assert.equal(cross?.tiles.length, 5)
assert.equal(cross?.hits[0]?.block, 0)

const line = straightLine({ x: 2, y: 8 }, { x: 2, y: 6 }, 4)
assert.equal(line?.length, 4)

const thorn = unit({ id: 'th', classId: 'thornsmith', team: 'a', x: 4, y: 8 })
const thorns = previewAction([thorn], thorn, thorn, { x: 4, y: 3 })
assert.equal(thorns?.kind, 'cross')
assert.ok((thorns?.grow?.length ?? 0) >= 4)
assert.deepEqual(crossTiles(1, 1).length, 5)

const shade = unit({ id: 'sh', classId: 'shade', team: 'a', x: 4, y: 8 })
const frozen = unit({ id: 'fr', classId: 'enforcer', team: 'b', x: 4, y: 6, facing: 'S' })
const frost = previewAction([shade, frozen], shade, shade, { x: 4, y: 6 })
assert.equal(frost?.kind, 'frost')
assert.equal(frost?.hits.length, 0)

for (const preset of Object.values(PRESETS)) {
  assert.ok(draftCost(preset.units) <= 24)
  assert.ok(preset.units.some((entry) => !CLASSES[entry.classId].device))
}
for (const stats of Object.values(CLASSES)) {
  assert.equal(/golem/i.test(stats.name), false)
}

const battle = createBattle(
  { ...initialState(), mode: 'ai', difficulty: 'tactical' },
  [{ classId: 'enforcer', x: 5, y: 8 }] as Placement[],
  [{ classId: 'enforcer', x: 5, y: 2 }] as Placement[],
  1,
)
assert.equal(battle.units[0]?.facing, 'N')
assert.equal(battle.units[1]?.facing, 'S')
const moved = reducer(battle, { type: 'MOVE', x: 5, y: 6 })
assert.equal(moved.units.find((entry) => entry.team === 'a')?.facing, 'N')

console.log('rules ok')
