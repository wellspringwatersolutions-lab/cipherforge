import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

mkdirSync('/opt/cursor/artifacts', { recursive: true })

async function clickTile(page, locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('Tile has no box')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}
const url = process.env.GAME_URL ?? 'http://127.0.0.1:8787'
const browser = await chromium.launch({ headless: true })
const errors = []

function watch(page) {
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !/favicon|404/.test(message.text())) errors.push(message.text())
  })
}

async function register(page, name) {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByTestId('login-toggle').click()
  await page.getByTestId('login-name').fill(name)
  await page.getByTestId('login-password').fill('secret-pass')
  await page.getByTestId('login-password').press('Enter')
  await page.getByTestId('lobby').waitFor()
}

async function assertStartVisible(page, width, height) {
  await page.setViewportSize({ width, height })
  await page.getByTestId('play-ai').click()
  const start = page.getByTestId('start-battle')
  await start.waitFor()
  const box = await start.boundingBox()
  if (!box || box.y + box.height > height || box.y < 0) {
    throw new Error(`Start Battle is outside ${width}x${height}: ${JSON.stringify(box)}`)
  }
  return box
}

const stamp = Date.now().toString().slice(-6)
const contextA = await browser.newContext({ viewport: { width: 1280, height: 720 } })
const page = await contextA.newPage()
watch(page)
await register(page, `ada${stamp}`)
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('lobby').waitFor()
await page.screenshot({ path: '/opt/cursor/artifacts/lobby.png' })

const box720 = await assertStartVisible(page, 1280, 720)
await page.screenshot({ path: '/opt/cursor/artifacts/setup.png' })
await page.getByTestId('leave-match').click()
await page.getByTestId('lobby').waitFor()

const box800 = await assertStartVisible(page, 1280, 800)
await page.getByTestId('leave-match').click()
await page.getByTestId('lobby').waitFor()
await assertStartVisible(page, 1440, 900)
await page.getByTestId('leave-match').click()
await page.getByTestId('lobby').waitFor()
await assertStartVisible(page, 1024, 768)
await page.getByTestId('leave-match').click()
await page.getByTestId('lobby').waitFor()

await page.setViewportSize({ width: 1280, height: 720 })
await page.getByTestId('quick-play').click()
await page.getByTestId('battle').waitFor()
if (await page.locator('.iso-file, .iso-rank').count()) throw new Error('Coordinate labels are still on the board')
const tileCount = await page.locator('.iso-tile').count()
if (tileCount !== 105) throw new Error(`Expected 105 playable tiles, saw ${tileCount}`)
const color = await page.locator('.iso-tile').first().evaluate((node) => getComputedStyle(node).backgroundColor)
if (color !== 'rgb(224, 200, 160)' && color !== 'rgb(213, 186, 142)') throw new Error(`Tile color ${color}`)
const board = await page.locator('.iso-board').boundingBox()
if (!board || board.width < 1100 || board.height < 560) throw new Error(`Board is not fullscreen: ${JSON.stringify(board)}`)

await page.locator('[data-move="1"]').first().waitFor()
const moveId = await page.evaluate(() => {
  const enemies = [...document.querySelectorAll('.iso-unit.team-b')].map((node) => ({
    x: Number(node.getAttribute('data-x')),
    y: Number(node.getAttribute('data-y')),
  }))
  const tiles = [...document.querySelectorAll('[data-move="1"]')].map((node) => {
    const [, x, y] = (node.getAttribute('data-testid') ?? '').split('-').map(Number)
    return { x, y, id: node.getAttribute('data-testid') }
  })
  const hit = tiles.find((tile) => enemies.some((enemy) => Math.abs(enemy.x - tile.x) + Math.abs(enemy.y - tile.y) <= 5))
  return hit?.id ?? ''
})
if (!moveId) throw new Error('No move tile reaches an enemy')
const move = page.getByTestId(moveId)
const [, mx, my] = moveId.split('-')
await clickTile(page, move)
await page.waitForFunction(
  ({ x, y }) => {
    const unit = document.querySelector('.iso-unit.active')
    return unit && unit.getAttribute('data-x') === x && unit.getAttribute('data-y') === y && !unit.getAttribute('data-walking')
  },
  { x: mx, y: my },
  { timeout: 8000 },
)

const act = page.locator('[data-act="1"]').first()
await act.waitFor({ timeout: 4000 })
const actId = await act.getAttribute('data-testid')
await clickTile(page, act)
await page.locator('[data-blast="1"]').first().waitFor()
const blast = await page.locator('[data-blast="1"]').count()
if (blast < 1) throw new Error('Damage area did not highlight')
await page.screenshot({ path: '/opt/cursor/artifacts/battle.png' })
const before = await page.getByTestId('combat-log').innerText()
await clickTile(page, page.getByTestId(actId))
await page.waitForFunction((previous) => {
  const log = document.querySelector('[data-testid="combat-log"]')?.textContent ?? ''
  return log !== previous && /BLOCKED|FLANK|scrap|−|%/.test(log)
}, before, { timeout: 4000 })
await page.screenshot({ path: '/opt/cursor/artifacts/combat-hit.png' })
await page.getByTestId('leave-match').click()
await page.getByTestId('lobby').waitFor()

const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const foe = await contextB.newPage()
watch(foe)
await register(foe, `bea${stamp}`)
await page.getByTestId('join-code').click()
await page.getByTestId('join-error').waitFor()
await page.getByTestId('create-match').click()
await page.getByTestId('waiting-opponent').waitFor()
const code = (await page.getByTestId('room-code').innerText()).replace('Room ', '').trim()
await foe.getByTestId('room-code-input').fill(code)
await foe.getByTestId('join-code').click()
await foe.getByTestId('opponent-name').waitFor()
await page.getByTestId('opponent-name').waitFor()
await page.getByTestId('start-battle').click()
await foe.getByTestId('preset-brass').click()
await foe.getByTestId('start-battle').click()
await page.locator('.iso-unit.active').waitFor()
await foe.locator('.iso-unit.active').waitFor()
const active = await page.locator('.iso-unit.active').getAttribute('data-testid')
const startPos = await foe.getByTestId(active).evaluate((node) => `${node.getAttribute('data-x')},${node.getAttribute('data-y')}`)
const step = page.locator('[data-move="1"]').first()
await step.waitFor()
await clickTile(page, step)
await foe.waitForFunction(
  ({ id, start }) => {
    const node = document.querySelector(`[data-testid="${id}"]`)
    return node && `${node.getAttribute('data-x')},${node.getAttribute('data-y')}` !== start
  },
  { id: active, start: startPos },
  { timeout: 8000 },
)

if (errors.length) throw new Error(errors.join('\n'))
console.log(JSON.stringify({
  ok: true,
  start720: box720,
  start800: box800,
  tiles: tileCount,
  tileColor: color,
  board,
  blast,
  room: code,
}, null, 2))
await browser.close()
