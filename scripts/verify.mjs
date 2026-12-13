import { chromium } from 'playwright'

const url = process.env.GAME_URL ?? 'http://127.0.0.1:8787'
const browser = await chromium.launch({ headless: true })
const errors = []

function watch(page) {
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
}

async function register(page, name) {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByTestId('login-toggle').click()
  await page.getByTestId('login-name').fill(name)
  await page.getByTestId('login-password').fill('secret-pass')
  await page.getByTestId('login-submit').click()
  await page.getByTestId('lobby').waitFor()
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
watch(page)
const other = await browser.newPage({ viewport: { width: 1280, height: 800 } })
watch(other)

const stamp = Date.now().toString().slice(-6)
await register(page, `ada${stamp}`)
await register(other, `bea${stamp}`)
await page.getByTestId('open-guide').click()
await page.getByTestId('guide-page').waitFor()
const guide = await page.getByTestId('guide-page').innerText()
if (!/Ironclad Enforcer/.test(guide) || !/block/i.test(guide) || !/immovable/i.test(guide)) {
  throw new Error(`Guide missing roster or rules:\n${guide.slice(0, 400)}`)
}
await page.screenshot({ path: '/opt/cursor/artifacts/guide.png' })
await page.getByRole('button', { name: 'Back' }).click()
await page.getByTestId('lobby').waitFor()
await page.screenshot({ path: '/opt/cursor/artifacts/lobby.png' })

await page.getByTestId('create-match').click()
await page.getByTestId('match-room').waitFor()
await other.getByTestId('join-match').waitFor({ timeout: 8000 })
await other.getByTestId('join-match').click()
await other.getByTestId('match-room').waitFor()
const code = await page.getByTestId('room-code').innerText()
if (!/Room /.test(code)) throw new Error(`Missing room code: ${code}`)

await page.getByRole('button', { name: 'Back to lobby' }).click()
await page.getByTestId('play-ai').click()
await page.getByTestId('setup').waitFor()
const before = await page.locator('[data-unit="1"]').count()
const first = await page.locator('[data-unit="1"]').first().getAttribute('data-testid')
if (!first) throw new Error('No unit to click')
await page.getByTestId(first).click({ force: true })
await page.getByTestId(first).click({ force: true })
if ((await page.locator('[data-unit="1"]').count()) !== before) throw new Error('Clicking a unit removed it')
await page.getByTestId('start-battle').click()
await page.getByTestId('battle').waitFor()
const battleBox = await page.getByTestId('battle').boundingBox()
if (!battleBox || battleBox.width < 1200 || battleBox.height < 700) {
  throw new Error(`Battle is not full screen: ${JSON.stringify(battleBox)}`)
}
const boardBox = await page.locator('.iso-board').boundingBox()
if (!boardBox || boardBox.width < 800) throw new Error(`Board is too small: ${JSON.stringify(boardBox)}`)
await page.locator('[data-move="1"]').first().waitFor()
await page.getByTestId('unit-info').waitFor()
await page.getByTestId('turn-timer').waitFor()
const info = await page.getByTestId('unit-info').innerText()
if (!/HP|Power|Armor/.test(info)) throw new Error(`Unit info panel is incomplete:\n${info}`)
await page.screenshot({ path: '/opt/cursor/artifacts/battle.png' })
const walker = page.locator('.iso-unit.active')
const startX = await walker.getAttribute('data-x')
const startY = await walker.getAttribute('data-y')
await page.locator('[data-move="1"]').first().click({ force: true })
await page.waitForFunction(() => document.querySelector('.iso-unit.active')?.getAttribute('data-walking') === '1')
await page.waitForFunction(
  (origin) => {
    const el = document.querySelector('.iso-unit.active')
    return Boolean(el && (el.getAttribute('data-x') !== origin.x || el.getAttribute('data-y') !== origin.y))
  },
  { x: startX, y: startY },
)
await page.getByTestId('combat-log').getByText(/advances to/).waitFor({ timeout: 8000 })
await page.locator('[data-act="1"]').first().click({ force: true })
await page.locator('[data-attack]').waitFor({ timeout: 2000 })
await page.waitForTimeout(180)
await page.screenshot({ path: '/opt/cursor/artifacts/battle-attack.png' })
await page.getByTestId('combat-log').getByText(/block|FLANK|HP/i).waitFor()
await page.locator('[data-testid^="arrow-"]').first().waitFor()
const body = await page.locator('body').innerText()
if (/Face North|Face East|Face South|Face West/.test(body)) throw new Error('Compass facing buttons are still visible')
if (errors.length > 0) throw new Error(errors.join('\n'))
console.log('browser ok')
await browser.close()
