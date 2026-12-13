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

const stamp = Date.now().toString().slice(-5)
await page.goto(url, { waitUntil: 'networkidle' })
await page.getByTestId('login-toggle').click()
await page.getByTestId('login-name').fill(`sc${stamp}`)
await page.getByTestId('login-password').fill('secret-pass')
await page.getByTestId('login-password').press('Enter')
await page.getByTestId('lobby').waitFor()
await page.getByTestId('quick-play').click()
await page.getByTestId('battle').waitFor()
await page.locator('.iso-sprite').first().waitFor()

const measure = () => page.evaluate(() => {
  const tile = document.querySelector('.iso-tile').getBoundingClientRect()
  const sprite = document.querySelector('.iso-unit.team-a .iso-sprite').getBoundingClientRect()
  const ring = document.querySelector('.iso-unit.team-a .iso-ring').getBoundingClientRect()
  const board = document.querySelector('.iso-board').getBoundingClientRect()
  return {
    tileW: Math.round(tile.width),
    tileH: Math.round(tile.height),
    spriteW: Math.round(sprite.width),
    spriteH: Math.round(sprite.height),
    ratio: Number((sprite.height / tile.height).toFixed(2)),
    ringRatio: Number((ring.width / tile.width).toFixed(2)),
    boardH: Math.round(board.height),
    vh: window.innerHeight,
    fill: Number((board.height / window.innerHeight).toFixed(2)),
  }
})

async function assertInside(label) {
  await page.waitForTimeout(150)
  const box = await page.evaluate(() => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const nodes = [...document.querySelectorAll('.iso-sprite, .iso-unit .iso-hp')]
    const bad = []
    for (const node of nodes) {
      const rect = node.getBoundingClientRect()
      if (rect.width < 2) continue
      if (rect.left < -1 || rect.top < -1 || rect.right > vw + 1 || rect.bottom > vh + 1) {
        bad.push({ t: rect.top, l: rect.left, r: rect.right, b: rect.bottom, c: node.className })
      }
    }
    const sprite = document.querySelector('.iso-sprite')?.getBoundingClientRect()
    return { vw, vh, bad: bad.slice(0, 4), spriteH: sprite ? Math.round(sprite.height) : 0, count: nodes.length }
  })
  console.log(label, JSON.stringify({ spriteH: box.spriteH, count: box.count, bad: box.bad.length }))
  if (box.bad.length) throw new Error(`${label} clipped ${JSON.stringify(box)}`)
}

const at720 = await measure()
console.log('1280x720', JSON.stringify(at720))
await assertInside('1280x720')
await page.screenshot({ path: '/opt/cursor/artifacts/scale-start.png' })
await page.setViewportSize({ width: 1366, height: 768 })
await assertInside('1366x768')
await page.setViewportSize({ width: 1920, height: 1080 })
await assertInside('1920x1080')
await page.setViewportSize({ width: 1280, height: 720 })
await page.waitForTimeout(200)

const before = await page.locator('.iso-unit.active').getAttribute('data-facing')
const ax = await page.locator('.iso-unit.active').getAttribute('data-x')
await page.locator('[data-move="1"]').first().waitFor()
const moveId = await page.locator('[data-move="1"]').evaluateAll((nodes, x) => {
  const ids = nodes.map((node) => node.getAttribute('data-testid') ?? '')
  return ids.find((id) => id.split('-')[1] !== x) || ids[0]
}, ax)
await clickTile(page.getByTestId(moveId))
await page.waitForFunction((id) => {
  const unit = document.querySelector('.iso-unit.active')
  if (!unit || unit.getAttribute('data-walking')) return false
  const parts = id.split('-')
  return unit.getAttribute('data-x') === parts[1] && unit.getAttribute('data-y') === parts[2]
}, moveId)
const after = await page.locator('.iso-unit.active').getAttribute('data-facing')
console.log('facing', before, '->', after, moveId)
if (moveId.split('-')[1] !== ax && after === before) throw new Error('sprite did not turn')
await page.screenshot({ path: '/opt/cursor/artifacts/scale-turned.png' })

let preview = false
for (let turn = 0; turn < 40 && !preview; turn += 1) {
  const active = page.locator('.iso-unit.active')
  const team = await active.evaluate((node) => (node.className.includes('team-a') ? 'a' : 'b')).catch(() => 'b')
  if (team === 'a' && (await page.locator('[data-move="1"]').count()) && !(await page.locator('[data-act="1"]').count())) {
    const step = await page.locator('[data-move="1"]').evaluateAll((nodes) => {
      const ids = nodes.map((node) => node.getAttribute('data-testid') ?? '')
      return ids.sort((a, b) => Number(a.split('-')[2]) - Number(b.split('-')[2]))[0]
    })
    await clickTile(page.getByTestId(step))
    await page.waitForTimeout(800)
    continue
  }
  if (team === 'a' && (await page.locator('[data-act="1"]').count())) {
    const act = page.locator('[data-act="1"]').first()
    const id = await act.getAttribute('data-testid')
    await clickTile(act)
    await page.locator('[data-blast="1"]').first().waitFor()
    await page.screenshot({ path: '/opt/cursor/artifacts/scale-preview.png' })
    await clickTile(page.getByTestId(id))
    await page.waitForTimeout(220)
    await page.screenshot({ path: '/opt/cursor/artifacts/scale-hit.png' })
    preview = true
    console.log('attack', id)
    break
  }
  if (team === 'a' && (await page.getByTestId('action-end').count())) await page.getByTestId('action-end').click()
  else if (team === 'a') {
    const x = await active.getAttribute('data-x')
    const y = await active.getAttribute('data-y')
    if (x && y) await clickTile(page.getByTestId(`tile-${x}-${y}`))
  }
  await page.waitForTimeout(280)
}
if (!preview) throw new Error('no attack preview')
if (at720.ratio < 1.85 || at720.ratio > 2.2) throw new Error(`sprite/tile ratio ${at720.ratio}`)
await browser.close()
