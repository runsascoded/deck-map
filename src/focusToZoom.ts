/**
 * Click (or tap) a map to use it; until then, scrolling passes over it and moves the page. Works with any MapLibre map,
 * however it's rendered: raw, react-map-gl, or under deck.gl's `MapboxOverlay`.
 *
 * MapLibre's own "cooperative gestures" do the blocking: while they're on, zooming takes ⌘/ctrl + scroll or a trackpad
 * pinch, and panning by touch takes two fingers. `focusToZoom` turns them off while the map is focused.
 *
 * MapLibre shows its hint ("Tap the map to…") on every gesture it blocks, which on a phone means every page scroll that
 * starts on the map. Here it shows only when it can help (`hintPolicy`), and never again once the map has been used.
 */
import type { Map } from 'maplibre-gl'

const { abs } = Math

const CLICK = 'Click the map to zoom by scrolling'
const TAP = 'Tap the map to move it with one finger'

/** MapLibre's hint, as each kind of device shows it */
export type HintMessages = {
  /** On Windows and Linux, and on a Mac unless `mac` is given */
  desktop?: string
  mac?: string
  /** On a touch screen */
  mobile?: string
}

/** The map's constructor options `focusToZoom` relies on, with the hint's wording: spread them into `new Map({...})` */
export function focusToZoomOptions({ desktop = CLICK, mac = desktop, mobile = TAP }: HintMessages = {}) {
  return {
    cooperativeGestures: true,
    locale: {
      'CooperativeGesturesHandler.WindowsHelpText': desktop,
      'CooperativeGesturesHandler.MacHelpText': mac,
      'CooperativeGesturesHandler.MobileHelpText': mobile,
    },
  }
}

/** `focusToZoomOptions()`, with the default wording: one object, so that it can be passed as props on every render */
export const FOCUS_TO_ZOOM = focusToZoomOptions()

/**
 * A gesture the map blocked: a scroll wheel's, or a one-finger drag, `dx` and `dy` CSS px from where it started.
 * `touch` tells touches apart (each `touchstart` gets a new one).
 */
export type Blocked = { kind: 'wheel' } | { kind: 'touch', touch: number, dx: number, dy: number }

/**
 * Whether a blocked gesture is someone trying to move the map, rather than the page: a drag mostly sideways, which can't
 * be scrolling the page. One up or down, wherever it starts on the map (often near its edges, the only page left to
 * grab), is a page scroll. A scroll wheel's might be either.
 */
export const meantForMap = (g: Blocked): boolean => g.kind === 'wheel' || (abs(g.dx) > 12 && abs(g.dx) > 1.5 * abs(g.dy))

export type HintTiming = {
  /** After a hint, none for this long (default 15 s) */
  quietMs?: number
  /**
   * A scroll wheel's hint lasts as long as its turning: until the wheel has been blocked for none of this long (default
   * 400 ms). (A touch's lasts until the finger lifts.)
   */
  gapMs?: number
}

/**
 * Decides, gesture by gesture, whether MapLibre's hint shows: for a gesture `meantForMap`, then not for `quietMs`. Once
 * shown, it stays for the rest of that gesture: the same touch, even one paused or turned, or wheel turns less than
 * `gapMs` apart.
 * @returns Whether to show the hint for a blocked gesture at `now` (ms)
 */
export function hintPolicy({ quietMs = 15_000, gapMs = 400 }: HintTiming = {}): (g: Blocked, now: number) => boolean {
  /** The touch hinted for, or a wheel's hint's end */
  let hinting: { touch: number } | { until: number } | null = null
  let quietUntil = -Infinity
  return (g, now) => {
    if (hinting && ('touch' in hinting ? g.kind === 'touch' && g.touch === hinting.touch : g.kind === 'wheel' && now < hinting.until)) {
      if (g.kind === 'wheel') hinting = { until: now + gapMs }
      return true
    }
    if (now < quietUntil || !meantForMap(g)) return false
    hinting = g.kind === 'touch' ? { touch: g.touch } : { until: now + gapMs }
    quietUntil = now + quietMs
    return true
  }
}

/** `localStorage`, where a page may use it */
const stored = {
  get: (key: string) => { try { return localStorage.getItem(key) } catch { return null } },
  set: (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* private mode, a sandboxed frame */ } },
}

/**
 * Hold MapLibre's hint back, or let it show. The hint's element is made anew each time cooperative gestures are
 * enabled, so this finds it each time; it's there whenever MapLibre fires `cooperativegestureprevented`. Holding it back
 * fades it, so that one cut short doesn't blink out.
 */
function quietHint(map: Map, quiet: boolean) {
  const screen = map.getCanvasContainer().querySelector<HTMLElement>('.maplibregl-cooperative-gesture-screen')
  if (!screen) return
  const { style } = screen
  if (quiet === (style.getPropertyValue('opacity') === '0')) return
  if (!quiet) {
    style.removeProperty('opacity')
    style.removeProperty('transition')
    return
  }
  // After a hint, MapLibre fades it out from 1 s on. A transition toward the value one is already running toward carries
  // on at its own pace, so a fade to 0 starts from where it is.
  const from = getComputedStyle(screen).opacity
  if (from !== '0') {
    style.setProperty('transition', 'none', 'important')
    style.setProperty('opacity', from, 'important')
    // Applies those, ending MapLibre's fade
    void getComputedStyle(screen).opacity
  }
  style.setProperty('transition', 'opacity .3s', 'important')
  style.setProperty('opacity', '0', 'important')
}

export type FocusToZoomOptions = HintTiming & {
  /** Scroll the page this far with the map focused (so from outside it), and the map lets go (default 60 px) */
  releasePx?: number
  /**
   * Where to remember that the map has been clicked or tapped, after which the hint never shows: whoever did that knows
   * how, here and on later visits. `null` remembers only until this is stopped. (Default `'focusToZoom.used'`.)
   */
  storageKey?: string | null
}

export type FocusToZoom = {
  /** Stops listening; called when the map is removed, too */
  stop: () => void
  /**
   * `hold(true)` keeps the map focused (its gestures on, ignoring presses outside it and page scrolls) until
   * `hold(false)`, e.g. while a video is framed on it, so that one finger moves it on a phone. After `hold(false)` it
   * lets go as it would have after a press: on the next one outside, or once the page has scrolled on.
   */
  hold: (on: boolean) => void
}

/**
 * Focus `map` on a press anywhere in `root`. Let go on a press outside it, or once the page has scrolled on, so that the
 * map never catches a page scroll it was focused for earlier. The map should be made with `focusToZoomOptions()`.
 * @param root The map's frame, including anything drawn over the map, like a popup
 * @param onChange Called with whether the map is focused, to show it
 */
export function focusToZoom(
  map: Map,
  root: HTMLElement,
  onChange: (focused: boolean) => void,
  { releasePx = 60, storageKey = 'focusToZoom.used', ...timing }: FocusToZoomOptions = {},
): FocusToZoom {
  let focused = false
  let held = false
  let scrollY = 0
  let used = storageKey !== null && stored.get(storageKey) === '1'
  const set = (next: boolean) => {
    if (next) {
      scrollY = window.scrollY
      if (!used && storageKey !== null) stored.set(storageKey, '1')
      used = true
    }
    if (next === focused) return
    focused = next
    // In fullscreen, `FullscreenControl` has them off already, and restores what it found on the way out
    if (focused) map.cooperativeGestures.disable()
    else if (!document.fullscreenElement) map.cooperativeGestures.enable()
    onChange(focused)
  }
  // Touch scrolls don't send `mousedown`; taps do
  const onPress = (e: MouseEvent) => { if (!held) set(root.contains(e.target as Node)) }
  const onScroll = () => {
    if (focused && !held && !document.fullscreenElement && abs(window.scrollY - scrollY) > releasePx) set(false)
  }
  // MapLibre fires this, then shows its hint
  const hint = hintPolicy(timing)
  let touch = 0
  let start: { x: number, y: number } | null = null
  const onTouch = (e: TouchEvent) => {
    const [t] = e.touches
    touch++
    start = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null
  }
  const onBlocked = ({ gestureType, originalEvent }: { gestureType: 'wheel_zoom' | 'touch_pan', originalEvent: Event }) => {
    const t = 'touches' in originalEvent ? (originalEvent as TouchEvent).touches[0] : undefined
    const g: Blocked = gestureType === 'wheel_zoom'
      ? { kind: 'wheel' }
      : { kind: 'touch', touch, dx: t && start ? t.clientX - start.x : 0, dy: t && start ? t.clientY - start.y : 0 }
    quietHint(map, used || !hint(g, performance.now()))
  }
  map.on('cooperativegestureprevented', onBlocked)
  // Capture: the map stops some presses from bubbling, and this has to see a touch before MapLibre does
  document.addEventListener('mousedown', onPress, true)
  root.addEventListener('touchstart', onTouch, { capture: true, passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  const stop = () => {
    map.off('cooperativegestureprevented', onBlocked)
    map.off('remove', stop)
    document.removeEventListener('mousedown', onPress, true)
    root.removeEventListener('touchstart', onTouch, true)
    window.removeEventListener('scroll', onScroll)
  }
  map.once('remove', stop)
  return {
    stop,
    hold: on => {
      held = on
      if (on) set(true)
      else scrollY = window.scrollY
    },
  }
}
