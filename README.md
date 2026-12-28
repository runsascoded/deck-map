# @rdub/deck-map

Shared [deck.gl] + [MapLibre] map utilities, extracted across runsascoded map projects so each stops hand-rolling the same pieces.

> **Status: proof-of-concept (`0.0.x`).** Only the lowest-risk, genuinely duplicated pieces are here so far — see [Roadmap](#roadmap).

## Why

Four sibling projects render interactive maps; three are deck.gl:

| Project | Engine | deck.gl | 3D | Choropleth layer | Basemap |
| --- | --- | --- | --- | --- | --- |
| `jc-taxes` | deck.gl + MapLibre | 9.x | yes | `GeoJsonLayer` extruded | MapLibre / CARTO vector |
| `crashes` | deck.gl + MapLibre | 8.9 | yes | `ColumnLayer` (H3 hexes) | MapLibre / Stadia raster |
| `household-vehicles` | deck.gl | 9.x | yes | `GeoJsonLayer` extruded | deck.gl `TileLayer` / Stadia |
| `ctbk` | Leaflet | — | no | `Circle` / `Polyline` | Leaflet / Stadia raster |

They're divergent enough that a single `<ChoroplethMap>` component would be a leaky abstraction — extruded-polygon vs. H3-column maps are different shapes. So this is a **toolkit of small generic pieces**, not one mega-component.

The clearest evidence it's worth extracting: `useTouchPitch` is currently **byte-identical** in `jc-taxes` and `crashes`. Likewise, njt's click-to-zoom (`focusToZoom`) was copied into hbt.

## Install

```bash
pnpm add @rdub/deck-map
```

`react` and `maplibre-gl` are optional peer dependencies: only the hooks (`useTouchPitch`, `useFocusToZoom`) need React, and `maplibre-gl` is used for types alone (the MapLibre pieces act on a `Map` you pass in).

## API

### `useTouchPitch`

Two-finger vertical-drag → pitch gesture for deck.gl on touch devices, working around [deck.gl#4853] (pinch beats two-finger-pan). Operates on a controlled `viewState`. Takes a plain `(next) => void` setter — so it works with React `useState` *and* with non-updater setters like [use-prms]' `useUrlState`.

```tsx
import { useTouchPitch } from '@rdub/deck-map'

const isPitchingRef = useTouchPitch({ viewState, setViewState, maxPitch: 85 })

<DeckGL
  viewState={viewState}
  onViewStateChange={({ viewState: vs }) => {
    if (isPitchingRef.current) return  // ignore deck.gl echoes during pitch
    setViewState(vs)
  }}
  controller={{ touchRotate: true }}
/>
```

### Basemap presets

Theme-aware (`'light' | 'dark'`) basemap config — stop copy-pasting `alidade_smooth[_dark]` URLs.

```ts
import { stadiaTileUrl, stadiaRasterStyle, cartoVectorStyleUrl } from '@rdub/deck-map'

stadiaTileUrl('dark')                       // deck.gl TileLayer `data`
stadiaRasterStyle('dark')                   // MapLibre <Map mapStyle={...}>
cartoVectorStyleUrl('light')                // CARTO vector style URL
```

### MapLibre: click to zoom, a hint that knows when to speak, credits that fold away

These are MapLibre-only, and work with any MapLibre map: raw, [react-map-gl], or under deck.gl's `MapboxOverlay`. See them in the [demo](#develop).

#### `focusToZoom`

Scrolling (or a one-finger drag on a phone) passes over the map and moves the page, until the map is clicked or tapped. Then the map takes the wheel and one finger, until a press outside it, or until the page has scrolled on 60 px. MapLibre's [cooperative gestures] do the blocking, and `focusToZoom` turns them off while the map is focused (and leaves them to `FullscreenControl` in fullscreen).

MapLibre shows its hint ("Tap the map to move it with one finger") on *every* gesture it blocks: on a phone, every page scroll that starts on the map. `focusToZoom` holds it back unless it can help:
- **Only a drag that's mostly sideways shows it** (|dx| > 12 px and |dx| > 1.5·|dy|): a page can't scroll sideways, so that's someone trying to pan. A drag up or down, wherever it starts, is a page scroll.
- **Once shown, it stays for the rest of that gesture**: until the finger lifts, or until the wheel has paused 400 ms;
- **then it's quiet for 15 s;**
- **and never again once the map has been clicked or tapped**, remembered in `localStorage`.
- A scroll wheel's hint gets the same quiet time and the same stop.

No stylesheet needed: the hint is held back by inline styles on MapLibre's `.maplibregl-cooperative-gesture-screen`.

```ts
import { Map } from 'maplibre-gl'
import { focusToZoom, focusToZoomOptions } from '@rdub/deck-map'

const map = new Map({ container, style, ...focusToZoomOptions() })
const { stop, hold } = focusToZoom(map, frame, focused => frame.classList.toggle('focused', focused))
hold(true)  // keep it focused (e.g. while a video is framed on it), until `hold(false)`
```

- `focusToZoomOptions({ desktop?, mac?, mobile? })`: `{ cooperativeGestures: true, locale }`, with the hint's wording ("Click the map to zoom by scrolling" / "Tap the map to move it with one finger" by default). `FOCUS_TO_ZOOM` is the default, as one object (for props).
- `focusToZoom(map, root, onChange, { quietMs, gapMs, releasePx, storageKey })`: `root` is the map's frame, including anything drawn over it (a press anywhere in it focuses the map). `storageKey: null` doesn't remember across visits. It stops itself when the map is removed.
- `hintPolicy({ quietMs, gapMs })` and `meantForMap(gesture)`: the hint's rules, pure.

#### `useFocusToZoom`

For react-map-gl:

```tsx
import MapGL, { type MapRef } from 'react-map-gl/maplibre'
import type { Map } from 'maplibre-gl'
import { FOCUS_TO_ZOOM, useFocusToZoom } from '@rdub/deck-map'

const frame = useRef<HTMLDivElement>(null)
const mapRef = useRef<MapRef>(null)
const [map, setMap] = useState<Map | null>(null)
const focused = useFocusToZoom(map, frame, { free: cssFullscreen, hold: framing })

<div ref={frame} className={focused ? 'focused' : undefined}>
  <MapGL ref={mapRef} {...FOCUS_TO_ZOOM} onLoad={() => setMap(mapRef.current?.getMap() ?? null)} />
</div>
```

`free`: the map takes every scroll anyway (in a CSS fullscreen, say): gestures on, without showing it focused.

It attaches once `map` is set. react-map-gl's `onLoad` comes after the style loads, so a press before then doesn't focus the map: a test's first tap or click should wait for the map to load, or retry.

#### `foldCredits`

```ts
const MAPLIBRE = '<a href="https://maplibre.org/" target="_blank">MapLibre</a>'
map.addControl(new AttributionControl({ compact: true, customAttribution: MAPLIBRE }))
foldCredits(map)  // returns `stop`; stops itself when the map is removed
```

Folds the credits into their (i) 5 s (`afterMs`) after the map comes into view, or at the first move or click by someone, as [OSMF's attribution guidelines] allow. Only MapLibre's compact control folds: a map at most 640 px wide, or `compact: true`.

Folded credits must stay reachable, so if the page hides the (i), `foldCredits` leaves them open and logs a console warning. MapLibre itself folds a compact control's credits on any drag, though, so a page that hides the (i) shouldn't make the control compact.

Any options to MapLibre's attribution control (`new AttributionControl({ … })`, or `attributionControl={{ compact: false }}` in react-map-gl) replace its defaults, so its own "MapLibre" credit is gone unless restated in `customAttribution`, as above.

#### `liveRegion`

Only part of the map takes gestures; around it, a swipe or wheel moves the page. A dimmed mask around the region (one element, with a `clip-path` hole) sits beside MapLibre's canvas, so it catches touches and wheel turns first. Pair it with `hold(true)`, so one finger moves the map inside the region:

```ts
const region = liveRegion(map, { left, top, width, height }, { background: 'rgba(0, 0, 0, .6)' })
focus.hold(true)
region.set(nextRect)  // e.g. on resize
region.stop()
```

#### Gotcha: hiding the (i)

MapLibre's compact-attribution selector (`.maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button`) outranks a page's two-class rule, so a page that hides the (i) (e.g. in a video-recording mode) has to match it.

## Roadmap

Phased, low-risk first:

- **P1** *(in progress)* — `useTouchPitch`, basemap presets, and the MapLibre defaults: `focusToZoom` (+ hint policy, `useFocusToZoom`), `foldCredits`, `liveRegion`. Adopt those in njt and hbt (from their copies), then crashes, ctbk, jc-taxes, household-vehicles. Next: camera helpers (`fitBounds`, `metersPerPixel`), a resizable-map container hook (drag-resize + `sessionStorage` height + reset), a pitch-slider widget.
- **P2** — a thin `<DeckMap>` shell: `<DeckGL>` + MapLibre basemap + controlled `viewState` + `useTouchPitch` wired in; consumers pass their own `layers`. Migrate `household-vehicles` and `jc-taxes`.
- **P3** — upgrade `crashes` from deck.gl 8.9 → 9.x, then migrate it.
- **P4** *(optional)* — `ctbk` off Leaflet onto deck.gl — a rewrite, separate call.

Camera URL-param sync is intentionally **out of scope** — [use-prms]'s `viewStateParam` already covers it; consumers should adopt that directly.

## Develop

```bash
pnpm install
pnpm build       # tsup → dist/ (ESM + CJS + d.ts)
pnpm test        # vitest
pnpm typecheck   # tsc --noEmit
pnpm demo        # the MapLibre pieces on a page, at http://localhost:4618 (`?bare`: MapLibre's own hint; `?region`: a live region; `?below`: the map below the fold)
pnpm e2e         # Playwright, in the system's Chrome; starts the demo, or uses one running
```

The e2e tests (`e2e/`, also in CI) run in real Chrome (`channel: 'chrome'`). In Playwright's bundled headless Chromium, MapLibre's touch hint shows only now and then, with or without deck-map, so a "no hint" check there passes even on code that hints. They swipe on the demo at Pixel 7 size with CDP's `Input.dispatchTouchEvent`, and read the hint's opacity ~80 ms after the last move. Up swipes scroll the page with no hint (MapLibre alone shows it), a sideways one shows it, a second within 15 s doesn't, and none does once the map has been tapped. They also check the scroll wheel on a desktop, the credits folding, and a live region.

[deck.gl]: https://deck.gl
[MapLibre]: https://maplibre.org
[deck.gl#4853]: https://github.com/visgl/deck.gl/issues/4853
[use-prms]: https://github.com/runsascoded/use-prms
[react-map-gl]: https://visgl.github.io/react-map-gl/
[cooperative gestures]: https://maplibre.org/maplibre-gl-js/docs/examples/cooperative-gestures/
[OSMF's attribution guidelines]: https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
