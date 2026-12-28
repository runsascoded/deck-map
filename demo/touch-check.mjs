// Real touches on the demo page at Pixel 7 size (CDP `Input.dispatchTouchEvent`), checking when MapLibre's gesture hint
// shows, when the credits fold, and a live region: `node demo/touch-check.mjs [base URL]`, with `pnpm demo` running.
// Uses the system's Chrome, so needs no Playwright browser download. Exits 1 if any check fails.
import { chromium, devices } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:4618/'
const browser = await chromium.launch({ channel: 'chrome' })
const failures = []
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  console.log(`${ok ? '✓' : '✗'} ${name}: ${JSON.stringify(actual)}${ok ? '' : ` (expected ${JSON.stringify(expected)})`}`)
  if (!ok) failures.push(name)
}

/** A phone-sized page at `query`, once its map has loaded; `ctx` keeps `localStorage` across `page.reload()`s */
async function open(query, ctx) {
  ctx ??= await browser.newContext({ ...devices['Pixel 7'] })
  const page = await ctx.newPage()
  page.on('pageerror', e => console.error('pageerror', e.message))
  await page.goto(new URL(query, base).href)
  await page.waitForFunction(() => window.map?.loaded())
  const cdp = await ctx.newCDPSession(page)
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  const ms = t => page.waitForTimeout(t)
  const state = () => page.evaluate(() => {
    const screen = document.querySelector('.maplibregl-cooperative-gesture-screen')
    const { lng, lat } = window.map.getCenter()
    return {
      /** The hint's opacity, or `null` with cooperative gestures off */
      hint: screen ? +getComputedStyle(screen).opacity : null,
      scrollY: Math.round(scrollY),
      center: [+lng.toFixed(5), +lat.toFixed(5)],
      focused: document.getElementById('frame').classList.contains('focused'),
      credits: document.querySelector('.maplibregl-ctrl-attrib').classList.contains('maplibregl-compact-show') ? 'open' : 'folded',
    }
  })
  /** The map's frame, centered in the viewport */
  async function center() {
    await page.evaluate(() => document.getElementById('frame').scrollIntoView({ block: 'center' }))
    await ms(300)
    return page.locator('#frame').boundingBox()
  }
  /**
   * One finger down at (x, y), then `dx`, `dy` over 8 moves. Returns the state before, and ~80 ms after the last move,
   * with the finger still down (MapLibre drops its `maplibregl-show` 100 ms after the last blocked move).
   */
  async function swipe(x, y, dx, dy) {
    const before = await state()
    await touch('touchStart', x, y)
    for (let i = 1; i <= 8; i++) {
      await touch('touchMove', x + dx * i / 8, y + dy * i / 8)
      await ms(16)
    }
    await ms(80)
    const during = await state()
    await touch('touchEnd')
    await ms(500)
    return { before, during, after: await state() }
  }
  /** Then a pause, so that a swipe next isn't MapLibre's tap-then-drag zoom */
  async function tap(x, y) {
    await touch('touchStart', x, y)
    await touch('touchEnd')
    await ms(700)
  }
  return { ctx, page, ms, state, center, swipe, tap }
}

const middle = r => [r.x + r.width / 2, r.y + r.height / 2]

console.log('MapLibre alone (`?bare`): the hint shows on any blocked drag')
{
  const { ctx, center, swipe } = await open('?blank&bare')
  const [x, y] = middle(await center())
  const { before, during } = await swipe(x, y + 80, 0, -160)
  check('up swipe: the page scrolls', during.scrollY > before.scrollY, true)
  check('up swipe: hint', during.hint, 1)
  await ctx.close()
}

console.log('`focusToZoom`: the hint shows only for a sideways drag, at most every 15 s, and never once the map is used')
{
  const { ctx, page, ms, state, center, swipe, tap } = await open('?blank')
  let r = await center()
  let [x, y] = middle(r)
  let s = await swipe(x, y + 80, 0, -160)
  check('up swipe from the middle: the page scrolls', s.during.scrollY > s.before.scrollY, true)
  check('up swipe from the middle: hint', s.during.hint, 0)
  r = await center()
  s = await swipe(r.x + r.width - 15, r.y + r.height / 2 + 80, 0, -160)
  check('up swipe near the right edge: the page scrolls', s.during.scrollY > s.before.scrollY, true)
  check('up swipe near the right edge: hint', s.during.hint, 0)
  r = await center();
  [x, y] = middle(r)
  const shown = Date.now()
  s = await swipe(x - 70, y, 140, 6)
  check('sideways swipe: the map stays', s.during.center, s.before.center)
  check('sideways swipe: hint', s.during.hint, 1)
  s = await swipe(x - 70, y, 140, 6)
  check('a second sideways swipe, within 15 s: hint', s.during.hint, 0)
  await ms(shown + 15_500 - Date.now())
  s = await swipe(x - 70, y, 140, 6)
  check('a sideways swipe after 15 s: hint', s.during.hint, 1)

  await tap(x, y)
  check('a tap: focused', (await state()).focused, true)
  s = await swipe(x - 70, y, 140, 6)
  check('focused: a sideways swipe moves the map', s.during.center[0] < s.before.center[0], true)
  check('focused: no hint (cooperative gestures off)', s.during.hint, null)
  await page.evaluate(() => scrollBy(0, 200))
  await ms(300)
  check('the page scrolls on: let go', (await state()).focused, false)
  r = await center();
  [x, y] = middle(r)
  await ms(15_500)
  s = await swipe(x - 70, y, 140, 6)
  check('after a tap, then scrolling on: sideways swipe hint', s.during.hint, 0)
  check('after a tap, then scrolling on: the map stays', s.during.center, s.before.center)

  await page.reload()
  await page.waitForFunction(() => window.map?.loaded())
  r = await center();
  [x, y] = middle(r)
  s = await swipe(x - 70, y, 140, 6)
  check('reloaded (`localStorage`): sideways swipe hint', s.during.hint, 0)
  await ctx.close()
}

console.log('A scroll wheel, on a desktop: the hint, then quiet for 15 s; a click, and the wheel zooms the map')
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await ctx.newPage()
  page.on('pageerror', e => console.error('pageerror', e.message))
  await page.goto(new URL('?blank', base).href)
  await page.waitForFunction(() => window.map?.loaded())
  const recenter = async () => {
    await page.evaluate(() => document.getElementById('frame').scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(300)
  }
  await recenter()
  const [x, y] = middle(await page.locator('#frame').boundingBox())
  const state = () => page.evaluate(() => {
    const screen = document.querySelector('.maplibregl-cooperative-gesture-screen')
    return { hint: screen ? +getComputedStyle(screen).opacity : null, scrollY: Math.round(scrollY), zoom: +window.map.getZoom().toFixed(2) }
  })
  /** A few wheel turns down over (x, y); the state ~80 ms after the last */
  async function wheel() {
    await page.mouse.move(x, y)
    const before = await state()
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 60)
      await page.waitForTimeout(30)
    }
    await page.waitForTimeout(80)
    const during = await state()
    await page.waitForTimeout(600)
    return { before, during }
  }
  let s = await wheel()
  check('wheel: the page scrolls', s.during.scrollY > s.before.scrollY, true)
  check('wheel: hint', s.during.hint, 1)
  await recenter()
  s = await wheel()
  check('wheel again, within 15 s: hint', s.during.hint, 0)
  await recenter()
  await page.mouse.click(x, y)
  await page.waitForTimeout(300)
  s = await wheel()
  check('clicked: the wheel zooms the map', s.during.zoom < s.before.zoom, true)
  check('clicked: the page stays', s.during.scrollY, s.before.scrollY)
  await ctx.close()
}

console.log('`foldCredits`: 5 s after the map comes into view, or at once on a tap; the (i) shows them again')
{
  const { ctx, page, ms, state, center } = await open('?blank#end')
  check('out of view: open', (await state()).credits, 'open')
  await ms(6000)
  check('out of view, 6 s on: still open', (await state()).credits, 'open')
  await center()
  await ms(4000)
  check('in view, 4 s on: open', (await state()).credits, 'open')
  await ms(2000)
  check('in view, 6 s on: folded', (await state()).credits, 'folded')
  await page.locator('.maplibregl-ctrl-attrib-button').tap()
  await ms(300)
  check('(i): open', (await state()).credits, 'open')
  await ms(6000)
  check('(i), 6 s on: still open', (await state()).credits, 'open')
  await ctx.close()
}
{
  const { ctx, state, center, tap } = await open('?blank')
  const [x, y] = middle(await center())
  check('a fresh page: open', (await state()).credits, 'open')
  await tap(x, y)
  check('a tap: folded', (await state()).credits, 'folded')
  await ctx.close()
}

console.log('`liveRegion` + `hold(true)`: one finger moves the map inside the region; outside, the page scrolls')
{
  const { ctx, page, state, center, swipe } = await open('?blank&region')
  const r = await center()
  const [x, y] = middle(r)
  check('held: focused', (await state()).focused, true)
  let s = await swipe(x - 40, y, 80, 4)
  check('a sideways swipe inside: the map moves', s.during.center[0] < s.before.center[0], true)
  s = await swipe(x, y + 40, 0, -80)
  check('an up swipe inside: the map moves', s.during.center[1] < s.before.center[1], true)
  check('an up swipe inside: the page stays', s.during.scrollY, s.before.scrollY)
  await center()
  s = await swipe(x, r.y + 20, 0, -100)
  check('an up swipe on the top band: the page scrolls', s.during.scrollY > s.before.scrollY, true)
  check('an up swipe on the top band: the map stays', s.during.center, s.before.center)
  check('an up swipe on the top band: still focused', s.after.focused, true)
  await page.evaluate(() => scrollBy(0, 300))
  check('scrolling on: still focused', (await state()).focused, true)
  await ctx.close()
}

await browser.close()
if (failures.length) {
  console.error(`${failures.length} failed: ${failures.join('; ')}`)
  process.exit(1)
}
console.log('All passed')
