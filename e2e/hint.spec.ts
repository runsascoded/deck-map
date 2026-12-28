import { expect, test } from './demo'

/** Whether the page scrolled during a swipe, and the hint's opacity ~80 ms after its last move */
const seen = ({ before, during }: { before: { scrollY: number }, during: { scrollY: number, hint: number | null } }) =>
  ({ scrolled: during.scrollY > before.scrollY, hint: during.hint })

test("MapLibre alone (`?bare`) hints on an up swipe: what `focusToZoom` holds back", async ({ demo }) => {
  await demo.open('?blank&bare')
  const { cx, cy } = await demo.center()
  expect(seen(await demo.swipe(cx, cy + 80, 0, -160))).toEqual({ scrolled: true, hint: 1 })
})

test('up swipes scroll the page, with no hint, from the middle or near an edge', async ({ demo }) => {
  await demo.open('?blank')
  let { cx, cy } = await demo.center()
  expect(seen(await demo.swipe(cx, cy + 80, 0, -160))).toEqual({ scrolled: true, hint: 0 })
  const r = await demo.center()
  expect(seen(await demo.swipe(r.x + r.width - 15, r.cy + 80, 0, -160))).toEqual({ scrolled: true, hint: 0 })
})

test('a sideways swipe hints, then none does for 15 s', async ({ demo }) => {
  await demo.open('?blank')
  const { cx, cy } = await demo.center()
  const first = await demo.swipe(cx - 70, cy, 140, 6)
  // It showed before this, so it's quiet until at most 15 s after
  const shown = Date.now()
  expect([first.during.hint, first.during.center]).toEqual([1, first.before.center])
  // Cut short: the first's fade-out (MapLibre waits 1 s to start it) gives way to a quick one
  expect((await demo.swipe(cx - 70, cy, 140, 6)).during.hint).toBe(0)
  await demo.ms(shown + 15_200 - Date.now())
  expect((await demo.swipe(cx - 70, cy, 140, 6)).during.hint).toBe(1)
})

test('a tap focuses the map, for one finger; scrolling on lets go; then no hint, here or after a reload', async ({ demo }) => {
  await demo.open('?blank')
  let { cx, cy } = await demo.center()
  await demo.tap(cx, cy)
  expect((await demo.state()).focused).toBe(true)
  const pan = await demo.swipe(cx - 70, cy, 140, 6)
  expect([pan.during.center[0] < pan.before.center[0], pan.during.hint]).toEqual([true, null])
  await demo.page.evaluate(() => scrollBy(0, 200))
  await demo.ms(300)
  expect((await demo.state()).focused).toBe(false);
  ({ cx, cy } = await demo.center())
  // No hint has shown on this page, so none is held back for quiet time: only for the tap
  let s = await demo.swipe(cx - 70, cy, 140, 6)
  expect([s.during.hint, s.during.center]).toEqual([0, s.before.center])
  await demo.page.reload()
  await demo.ready();
  ({ cx, cy } = await demo.center())
  s = await demo.swipe(cx - 70, cy, 140, 6)
  expect(s.during.hint).toBe(0)
})
