import { expect, test } from './demo'

test('a scroll wheel hints, then not for 15 s; after a click, it zooms the map', async ({ demo }) => {
  const { page } = demo
  await demo.open('?blank')
  const { cx, cy } = await demo.center()
  /**
   * A wheel turn down over the map's middle: whether the page scrolled, the zoom, and the hint 400 ms after: a held-back
   * one has faded (0.3 s), and a shown one hasn't begun to (MapLibre waits 1 s). One turn, because a wheel's hint lasts
   * while its turns come less than 400 ms apart, which a busy test machine can't promise.
   */
  async function wheel() {
    await page.mouse.move(cx, cy)
    const before = await page.evaluate(() => [scrollY, window.map.getZoom()])
    await page.mouse.wheel(0, 100)
    await demo.ms(400)
    const { hint, scrollY } = await demo.state()
    const zoom = await page.evaluate(() => window.map.getZoom())
    await demo.ms(300)
    return { scrolled: scrollY > before[0]!, hint, zoomedOut: zoom < before[1]! }
  }
  expect(await wheel()).toEqual({ scrolled: true, hint: 1, zoomedOut: false })
  await demo.center()
  expect(await wheel()).toEqual({ scrolled: true, hint: 0, zoomedOut: false })
  await demo.center()
  await page.mouse.click(cx, cy)
  await demo.ms(300)
  expect(await wheel()).toEqual({ scrolled: false, hint: null, zoomedOut: true })
})
