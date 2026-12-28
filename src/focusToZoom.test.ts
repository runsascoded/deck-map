import { describe, expect, it } from 'vitest'
import { type Blocked, focusToZoomOptions, hintPolicy, meantForMap } from './focusToZoom'

const drag = (dx: number, dy: number): Blocked => ({ kind: 'touch', dx, dy })

describe('meantForMap', () => {
  it('takes a sideways drag as meant for the map, and one up or down as a page scroll', () => {
    expect([drag(40, 5), drag(-40, 20), drag(5, 60), drag(30, 25), drag(8, 0), { kind: 'wheel' as const }].map(meantForMap))
      .toEqual([true, true, false, false, false, true])
  })
})

describe('hintPolicy', () => {
  it('hints for a whole gesture, then not for 15 s', () => {
    const hint = hintPolicy()
    // A page scroll: no hint, and no quiet time after it
    expect([hint(drag(2, 30), 0), hint(drag(4, 80), 50)]).toEqual([false, false])
    // A sideways drag: the hint, as long as it goes on, even as it turns
    expect([hint(drag(6, 2), 1000), hint(drag(30, 4), 1050), hint(drag(40, 90), 1300), hint(drag(40, 150), 1600)]).toEqual([false, true, true, true])
    // Then quiet, until 15 s after it showed
    expect([hint(drag(50, 0), 3000), hint({ kind: 'wheel' }, 16_000), hint(drag(50, 0), 16_100)]).toEqual([false, false, true])
  })

  it('takes its timing as options', () => {
    const hint = hintPolicy({ quietMs: 1000, gapMs: 100 })
    // Shown, kept through a pause shorter than `gapMs`, then dropped after a longer one
    expect([hint(drag(50, 0), 0), hint(drag(0, 90), 90), hint(drag(0, 90), 300)]).toEqual([true, true, false])
    // Quiet until 1 s after it showed
    expect([hint(drag(50, 0), 999), hint(drag(50, 0), 1000)]).toEqual([false, true])
  })
})

describe('focusToZoomOptions', () => {
  it("turns on cooperative gestures, with njt's wording by default", () => {
    expect(focusToZoomOptions()).toEqual({
      cooperativeGestures: true,
      locale: {
        'CooperativeGesturesHandler.WindowsHelpText': 'Click the map to zoom by scrolling',
        'CooperativeGesturesHandler.MacHelpText': 'Click the map to zoom by scrolling',
        'CooperativeGesturesHandler.MobileHelpText': 'Tap the map to move it with one finger',
      },
    })
  })

  it('uses `desktop` on a Mac too, unless `mac` is given', () => {
    expect(focusToZoomOptions({ desktop: 'Click first', mobile: 'Tap first' }).locale).toEqual({
      'CooperativeGesturesHandler.WindowsHelpText': 'Click first',
      'CooperativeGesturesHandler.MacHelpText': 'Click first',
      'CooperativeGesturesHandler.MobileHelpText': 'Tap first',
    })
    expect(focusToZoomOptions({ desktop: 'Click first', mac: '⌘-scroll, or click first' }).locale).toEqual({
      'CooperativeGesturesHandler.WindowsHelpText': 'Click first',
      'CooperativeGesturesHandler.MacHelpText': '⌘-scroll, or click first',
      'CooperativeGesturesHandler.MobileHelpText': 'Tap the map to move it with one finger',
    })
  })
})
