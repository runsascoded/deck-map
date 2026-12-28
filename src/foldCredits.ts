import type { Map } from 'maplibre-gl'

/**
 * Fold a map's credits into their (i) button `afterMs` after the map comes into view, or as soon as someone moves or
 * clicks it. OpenStreetMap's attribution guidelines allow exactly this, as long as the (i) shows them again.
 *
 * Only MapLibre's compact control folds: one in a map at most 640 px wide, or made with `compact: true`. Until the
 * control is compact (it isn't before the style loads), a fold that's due is retried every second.
 *
 * MapLibre folds them on a drag already; this adds the timer, zooms, and clicks.
 * @returns A function that stops this; called when the map is removed, too
 */
export function foldCredits(map: Map, { afterMs = 5000 }: { afterMs?: number } = {}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const fold = () => {
    clearTimeout(timer)
    const credits = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
    if (!credits) {
      timer = setTimeout(fold, 1000)
      return
    }
    credits.classList.remove('maplibregl-compact-show')
    stop()
  }
  const seen = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting && timer === undefined) timer = setTimeout(fold, afterMs)
  })
  seen.observe(map.getContainer())
  // Moved by someone, rather than by the page
  const onMove = (e: { originalEvent?: unknown }) => { if (e.originalEvent) fold() }
  map.on('movestart', onMove)
  map.on('click', fold)
  function stop() {
    clearTimeout(timer)
    seen.disconnect()
    map.off('movestart', onMove)
    map.off('click', fold)
    map.off('remove', stop)
  }
  map.once('remove', stop)
  return stop
}
