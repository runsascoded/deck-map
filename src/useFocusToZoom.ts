import { type RefObject, useEffect, useState } from 'react'
import type { Map } from 'maplibre-gl'
import { type FocusToZoom, type FocusToZoomOptions, focusToZoom } from './focusToZoom'

export type UseFocusToZoomOptions = FocusToZoomOptions & {
  /** The map takes every scroll anyway (in a CSS fullscreen, say): no hint, no ⌘, without showing it focused */
  free?: boolean
  /** `focusToZoom`'s `hold`: keep the map focused while this is set */
  hold?: boolean
}

/**
 * `focusToZoom` for a react-map-gl map, given once loaded (e.g. from `onLoad`), and its frame. Spread `FOCUS_TO_ZOOM`
 * into the map's props.
 * @returns Whether the map is focused, to show it
 */
export function useFocusToZoom(
  map: Map | null,
  root: RefObject<HTMLElement | null>,
  { free = false, hold = false, quietMs, gapMs, releasePx, storageKey }: UseFocusToZoomOptions = {},
): boolean {
  const [focused, setFocused] = useState(false)
  const [ctl, setCtl] = useState<FocusToZoom | null>(null)
  useEffect(() => {
    const el = root.current
    if (!map || !el) return
    const f = focusToZoom(map, el, setFocused, { quietMs, gapMs, releasePx, storageKey })
    setCtl(f)
    return () => {
      f.stop()
      setCtl(null)
    }
  }, [map, root, quietMs, gapMs, releasePx, storageKey])
  useEffect(() => { ctl?.hold(hold) }, [ctl, hold])
  useEffect(() => {
    if (!map) return
    if (free || focused) map.cooperativeGestures.disable()
    else if (!document.fullscreenElement) map.cooperativeGestures.enable()
  }, [map, free, focused])
  return focused
}
