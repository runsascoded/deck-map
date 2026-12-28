import { type CDPSession, type Page, expect, test as base } from '@playwright/test'
import type { Map } from 'maplibre-gl'

declare global {
  interface Window { map: Map }
}

export type State = {
  /** The hint's opacity, or `null` with cooperative gestures off (the map focused) */
  hint: number | null
  scrollY: number
  /** The map's center, to 5 places */
  center: [number, number]
  focused: boolean
  credits: 'open' | 'folded'
}

export type Swipe = { before: State, during: State, after: State }

/** The demo page (`demo/`), driven by real touches (CDP `Input.dispatchTouchEvent`) or a mouse */
export class Demo {
  constructor(readonly page: Page, private cdp: CDPSession) {}

  /** Loads the demo with `query`, once its map has loaded */
  async open(query: string) {
    await this.page.goto(query)
    await this.ready()
  }

  async ready() {
    await this.page.waitForFunction(() => window.map?.loaded())
  }

  ms(t: number) {
    return this.page.waitForTimeout(t)
  }

  state(): Promise<State> {
    return this.page.evaluate(() => {
      const screen = document.querySelector('.maplibregl-cooperative-gesture-screen')
      const { lng, lat } = window.map.getCenter()
      return {
        hint: screen ? +getComputedStyle(screen).opacity : null,
        scrollY: Math.round(scrollY),
        center: [+lng.toFixed(5), +lat.toFixed(5)] as [number, number],
        focused: document.getElementById('frame')!.classList.contains('focused'),
        credits: document.querySelector('.maplibregl-ctrl-attrib')!.classList.contains('maplibregl-compact-show') ? 'open' as const : 'folded' as const,
      }
    })
  }

  /** Centers the map's frame in the viewport; returns the frame's box */
  async center() {
    await this.page.evaluate(() => document.getElementById('frame')!.scrollIntoView({ block: 'center' }))
    await this.ms(300)
    const box = (await this.page.locator('#frame').boundingBox())!
    return { ...box, cx: box.x + box.width / 2, cy: box.y + box.height / 2 }
  }

  private touch(type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) {
    return this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  }

  /**
   * One finger down at (x, y), then `dx`, `dy` over 8 moves, 30 ms apart. The state before, ~80 ms after the last move
   * with the finger still down (MapLibre drops its `maplibregl-show` 100 ms after the last blocked move), and after.
   */
  async swipe(x: number, y: number, dx: number, dy: number): Promise<Swipe> {
    const before = await this.state()
    await this.touch('touchStart', x, y)
    for (let i = 1; i <= 8; i++) {
      await this.touch('touchMove', x + dx * i / 8, y + dy * i / 8)
      await this.ms(30)
    }
    await this.ms(80)
    const during = await this.state()
    await this.touch('touchEnd')
    await this.ms(500)
    return { before, during, after: await this.state() }
  }

  /** Then a pause, so that a swipe next isn't MapLibre's tap-then-drag zoom */
  async tap(x: number, y: number) {
    await this.touch('touchStart', x, y)
    await this.touch('touchEnd')
    await this.ms(700)
  }
}

export const test = base.extend<{ demo: Demo }>({
  demo: async ({ page, context }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await use(new Demo(page, await context.newCDPSession(page)))
    expect(errors).toEqual([])
  },
})

export { expect }
