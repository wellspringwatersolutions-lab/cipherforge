import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

mkdirSync('/opt/cursor/artifacts', { recursive: true })
const url = process.env.GAME_URL ?? 'http://127.0.0.1:8787'
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', (error) => console.log('PAGE', error.message))

async function clickTile(locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('no tile box')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

async function place(classId, x, y) {
  await page.getByTestId(`catalog-${classId}`).click()
  await clickTile(page.getByTestId(`tile-${x}-${y}`))
}

const stamp = Date.now().toString().slice(-6)
await page.goto(url, { waitUntil: 'networkidle' })
await page.getByTestId('login-toggle').click()
await page.getByTestId('login-name').fill(`v3${stamp}`)
await page.getByTestId('login-password').fill('secret-pass')
await page.getByTestId('login-password').press('Enter')
await page.getByTestId('lobby').waitFor()
await page.getByTestId('play-ai').click()
await page.getByTestId('setup').waitFor()
await page.getByRole('button', { name: 'Clear', exact: true }).click()
await place('enforcer', 5, 8)
await place('marksman', 7, 8)
await place('thornsmith', 3, 8)
await place('projector', 4, 9)
await place('shade', 6, 9)
await page.getByTestId('start-battle').click()
await page.getByTestId('battle').waitFor()
await page.getByTestId('turn-strip').waitFor()
const facings = await page.locator('.iso-unit').evaluateAll((nodes) =>
  nodes.map((node) => ({
    cls: node.getAttribute('data-class'),
    team: node.className.includes('team-a') ? 'a' : 'b',
    facing: node.getAttribute('data-facing'),
  })),
)
const south = facings.filter((unit) => unit.team === 'a')
const north = facings.filter((unit) => unit.team === 'b')
if (!south.every((unit) => unit.facing === 'N')) throw new Error(`South not facing north ${JSON.stringify(south)}`)
if (!north.every((unit) => unit.facing === 'S')) throw new Error(`North not facing south ${JSON.stringify(north)}`)
await page.screenshot({ path: '/opt/cursor/artifacts/v3-start.png' })

const before = await page.locator('.iso-unit.active').getAttribute('data-facing')
const ax = await page.locator('.iso-unit.active').getAttribute('data-x')
await page.locator('[data-move="1"]').first().waitFor()
const moveId = await page.locator('[data-move="1"]').evaluateAll((nodes, x) => {
  const lateral = nodes.map((node) => node.getAttribute('data-testid') ?? '').find((id) => id.split('-')[1] !== x)
  return lateral || nodes[0].getAttribute('data-testid')
}, ax)
const move = page.getByTestId(moveId)
await clickTile(move)
await page.waitForFunction(
  (id) => {
    const unit = document.querySelector('.iso-unit.active')
    return unit && unit.getAttribute('data-testid') && !unit.getAttribute('data-walking') && unit.getAttribute('data-x') === id.split('-')[1] && unit.getAttribute('data-y') === id.split('-')[2]
  },
  moveId,
)
const after = await page.locator('.iso-unit.active').getAttribute('data-facing')
if (moveId.split('-')[1] !== ax && after === before) throw new Error(`Sprite did not turn ${before} via ${moveId}`)
await page.screenshot({ path: '/opt/cursor/artifacts/v3-turned.png' })
console.log('facing', before, '->', after, 'via', moveId)

async function ours() {
  const node = page.locator('.iso-unit.active')
  if (!(await node.count())) return null
  const team = await node.evaluate((element) => (element.className.includes('team-a') ? 'a' : 'b'))
  const cls = await node.getAttribute('data-class')
  return { team, cls }
}

async function pass() {
  if (await page.getByTestId('action-end').count()) {
    await page.getByTestId('action-end').click()
    return
  }
  const active = page.locator('.iso-unit.active')
  const x = await active.getAttribute('data-x')
  const y = await active.getAttribute('data-y')
  if (x && y) await clickTile(page.getByTestId(`tile-${x}-${y}`))
}

const shots = { preview: false, trees: false, bubble: false, freeze: false }
for (let turn = 0; turn < 40 && (!shots.preview || !shots.trees || !shots.bubble || !shots.freeze); turn += 1) {
  if (!shots.freeze && (await page.locator('.iso-unit.frozen').count())) {
    await page.screenshot({ path: '/opt/cursor/artifacts/v3-freeze.png' })
    shots.freeze = true
    console.log('freeze-seen')
  }
  const who = await ours()
  if (!who || who.team !== 'a') {
    await page.waitForTimeout(400)
    continue
  }
  if (!shots.preview && (await page.locator('[data-act="1"]').count())) {
    const act = page.locator('[data-act="1"]').first()
    const id = await act.getAttribute('data-testid')
    await clickTile(act)
    await page.locator('[data-blast="1"]').first().waitFor({ timeout: 3000 })
    await page.screenshot({ path: '/opt/cursor/artifacts/v3-preview.png' })
    await clickTile(page.getByTestId(id))
    await page.waitForTimeout(280)
    await page.screenshot({ path: '/opt/cursor/artifacts/v3-hit.png' })
    shots.preview = true
    console.log('attack', who.cls, id)
    continue
  }
  if (!shots.trees && who.cls === 'thornsmith') {
    const x = Number(await page.locator('.iso-unit.active').getAttribute('data-x'))
    const y = Number(await page.locator('.iso-unit.active').getAttribute('data-y'))
    const target = page.getByTestId(`tile-${x}-${Math.max(1, y - 4)}`)
    if (await target.count()) {
      await clickTile(target)
      await page.locator('[data-blast="1"]').first().waitFor({ timeout: 2000 }).catch(() => undefined)
      await clickTile(target)
      await page.locator('[data-testid^="tree-"]').first().waitFor({ timeout: 3000 })
      await page.screenshot({ path: '/opt/cursor/artifacts/v3-trees.png' })
      shots.trees = true
      console.log('trees')
      continue
    }
  }
  if (!shots.bubble && who.cls === 'projector') {
    const x = Number(await page.locator('.iso-unit.active').getAttribute('data-x'))
    const y = Number(await page.locator('.iso-unit.active').getAttribute('data-y'))
    if (await page.locator('[data-move="1"]').count()) {
      await clickTile(page.getByTestId(`tile-${x}-${y}`))
      await page.waitForTimeout(200)
    }
    const neighbor = page.getByTestId(`tile-${x}-${y - 1}`)
    if (await neighbor.count()) {
      await clickTile(neighbor)
      await page.locator('[data-blast="1"]').first().waitFor({ timeout: 2000 }).catch(() => undefined)
      await clickTile(neighbor)
      await page.locator('[data-testid="bubble"]').first().waitFor({ timeout: 3000 })
      await page.screenshot({ path: '/opt/cursor/artifacts/v3-bubble.png' })
      shots.bubble = true
      console.log('bubble')
      continue
    }
  }
  if (!shots.freeze && (await page.locator('.iso-unit.frozen').count())) {
    await page.screenshot({ path: '/opt/cursor/artifacts/v3-freeze.png' })
    shots.freeze = true
    console.log('freeze-seen')
    continue
  }
  if (!shots.freeze && who.cls === 'shade') {
    if (await page.locator('[data-act="1"]').count()) {
      const act = page.locator('[data-act="1"]').first()
      const id = await act.getAttribute('data-testid')
      await clickTile(act)
      await clickTile(page.getByTestId(id))
      await page.waitForTimeout(250)
      await page.screenshot({ path: '/opt/cursor/artifacts/v3-freeze.png' })
      shots.freeze = true
      console.log('freeze', id)
      continue
    }
    if (await page.locator('[data-move="1"]').count()) {
      const step = await page.locator('[data-move="1"]').evaluateAll((nodes) => {
        const ids = nodes.map((node) => node.getAttribute('data-testid') ?? '')
        return ids.sort((a, b) => Number(a.split('-')[2]) - Number(b.split('-')[2]))[0]
      })
      await clickTile(page.getByTestId(step))
      await page.waitForTimeout(900)
      console.log('shade steps', step)
      continue
    }
  }
  await pass()
  await page.waitForTimeout(250)
}

console.log(JSON.stringify(shots))
if (!shots.preview || !shots.trees || !shots.bubble || !shots.freeze) {
  await page.screenshot({ path: '/opt/cursor/artifacts/v3-debug.png' })
  throw new Error(`Missing shots ${JSON.stringify(shots)}`)
}
await browser.close()
