import { expect, test } from './demo'

test('the credits fold 5 s after the map comes into view, and the (i) shows them again', async ({ demo }) => {
  await demo.open('?blank&below')
  const credits = async () => (await demo.state()).credits
  expect(await credits()).toBe('open')
  await demo.ms(6000)
  // Out of view all along
  expect(await credits()).toBe('open')
  await demo.center()
  await demo.ms(4000)
  expect(await credits()).toBe('open')
  await demo.ms(2000)
  expect(await credits()).toBe('folded')
  await demo.page.locator('.maplibregl-ctrl-attrib-button').tap()
  await demo.ms(300)
  expect(await credits()).toBe('open')
  await demo.ms(6000)
  expect(await credits()).toBe('open')
})

test('a tap on the map folds the credits at once', async ({ demo }) => {
  await demo.open('?blank')
  const { cx, cy } = await demo.center()
  expect((await demo.state()).credits).toBe('open')
  await demo.tap(cx, cy)
  expect((await demo.state()).credits).toBe('folded')
})

test("with the (i) hidden by the page, the credits stay open, with a warning", async ({ demo }) => {
  const warnings: string[] = []
  // Not Chrome's own GL driver notes (e.g. "GPU stall due to ReadPixels", with software GL in CI)
  demo.page.on('console', m => { if (m.type() === 'warning' && !m.text().startsWith('[.WebGL-')) warnings.push(m.text()) })
  await demo.open('?blank')
  await demo.page.addStyleTag({ content: '.maplibregl-ctrl-attrib-button { display: none !important; }' })
  const { cx, cy } = await demo.center()
  await demo.tap(cx, cy)
  expect((await demo.state()).credits).toBe('open')
  expect(warnings).toEqual(["foldCredits: the credits' (i) button is hidden, so they stay open (folded, they couldn't be shown again)"])
})
