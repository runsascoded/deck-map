import { AttributionControl, Map, NavigationControl, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { focusToZoom, focusToZoomOptions, foldCredits, type LiveRegion, liveRegion, type Rect } from '../src'

const params = new URLSearchParams(location.search)
/** No tiles: a plain background, for checks that shouldn't need the network */
const blank = params.has('blank')
/** MapLibre's cooperative gestures alone, hinting on every blocked gesture: what `focusToZoom` improves on */
const bare = params.has('bare')
/** The map starts below the fold, to see the credits wait until it's in view */
const below = params.has('below')

const BLANK: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#dfe6e9' } }],
}

const frame = document.getElementById('frame')!
if (below) frame.insertAdjacentHTML('beforebegin', '<div class="spacer"></div>')
// Options replace MapLibre's defaults, its own credit included
const MAPLIBRE = '<a href="https://maplibre.org/" target="_blank">MapLibre</a>'
const map = new Map({
  container: 'map',
  style: blank ? BLANK : 'https://tiles.openfreemap.org/styles/positron',
  center: [-74.05, 40.73],
  zoom: 12,
  dragRotate: false,
  attributionControl: false,
  ...bare ? { cooperativeGestures: true } : focusToZoomOptions(),
})
map.addControl(new AttributionControl({ compact: true, customAttribution: [MAPLIBRE, 'Demo for @rdub/deck-map'] }))
map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
Object.assign(window, { map })

if (!bare) {
  const focus = focusToZoom(map, frame, focused => frame.classList.toggle('focused', focused))
  foldCredits(map)

  // A region in the middle of the map; around it, swipes scroll the page
  const button = document.getElementById('region') as HTMLButtonElement
  let region: LiveRegion | null = null
  const rect = (): Rect => {
    const { width, height } = map.getContainer().getBoundingClientRect()
    const w = width * .7
    const h = height * .6
    return { left: (width - w) / 2, top: (height - h) / 2, width: w, height: h }
  }
  new ResizeObserver(() => region?.set(rect())).observe(map.getContainer())
  const frameRegion = (on: boolean) => {
    region?.stop()
    region = on ? liveRegion(map, rect()) : null
    focus.hold(on)
    button.textContent = on ? 'Unframe' : 'Frame a region'
  }
  button.addEventListener('click', () => frameRegion(!region))
  if (params.has('region')) frameRegion(true)
}
