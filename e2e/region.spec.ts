import { expect, test } from './demo'

test('`liveRegion` + `hold(true)`: one finger moves the map inside the region; outside it, the page scrolls', async ({ demo }) => {
  await demo.open('?blank&region')
  const r = await demo.center()
  expect((await demo.state()).focused).toBe(true)
  let s = await demo.swipe(r.cx - 40, r.cy, 80, 4)
  expect(s.during.center[0]).toBeLessThan(s.before.center[0])
  s = await demo.swipe(r.cx, r.cy + 40, 0, -80)
  expect([s.during.center[1] < s.before.center[1], s.during.scrollY]).toEqual([true, s.before.scrollY])
  await demo.center()
  // On the mask, above the region
  s = await demo.swipe(r.cx, r.y + 20, 0, -100)
  expect([s.during.scrollY > s.before.scrollY, s.during.center, s.after.focused]).toEqual([true, s.before.center, true])
  await demo.page.evaluate(() => scrollBy(0, 300))
  expect((await demo.state()).focused).toBe(true)
})
