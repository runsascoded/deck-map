import type { Map } from 'maplibre-gl'

/** A box in CSS px, from the map's top left */
export type Rect = { left: number, top: number, width: number, height: number }

/**
 * A `clip-path` for everywhere but `rect`: a ring around it, as one shape. (Four boxes around it would show seams where
 * they meet, between device pixels.)
 */
export function outside({ left, top, width, height }: Rect): string {
  const far = 100_000
  return `path(evenodd, "M${-far} ${-far}H${far}V${far}H${-far}Z M${left} ${top}h${width}v${height}h${-width}Z")`
}

export type LiveRegionOptions = {
  /** The mask's class, to style it (default `'map-live-region-mask'`) */
  className?: string
  /** The mask's color, dimming the map outside `rect` (default `'rgba(0, 0, 0, .6)'`); `'transparent'` doesn't */
  background?: string
}

export type LiveRegion = {
  /** Moves the region, e.g. when the map resizes */
  set: (rect: Rect) => void
  /** Removes the mask; called when the map is removed, too */
  stop: () => void
}

/**
 * Only `rect` of `map` takes gestures; around it, a swipe or a scroll wheel moves the page, as over any page. A mask
 * around it sits beside MapLibre's canvas, so it sees a touch or a wheel turn instead of the map, and dims what's under
 * it; the map's controls stay over it. (A `clip-path` limits where an element is hit, as well as where it's drawn.)
 *
 * Pair it with `focusToZoom`'s `hold(true)`, so that one finger moves the map inside `rect`.
 */
export function liveRegion(
  map: Map,
  rect: Rect,
  { className = 'map-live-region-mask', background = 'rgba(0, 0, 0, .6)' }: LiveRegionOptions = {},
): LiveRegion {
  const mask = document.createElement('div')
  mask.className = className
  // Above the canvas, below the controls (MapLibre's are at 2)
  Object.assign(mask.style, { position: 'absolute', inset: '0', zIndex: '1', touchAction: 'pan-y', background })
  map.getContainer().appendChild(mask)
  const set = (rect: Rect) => { mask.style.clipPath = outside(rect) }
  set(rect)
  const stop = () => {
    mask.remove()
    map.off('remove', stop)
  }
  map.once('remove', stop)
  return { set, stop }
}
