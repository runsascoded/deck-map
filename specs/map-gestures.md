# Map defaults: click-to-zoom, a gesture hint that knows when to speak, and credits that fold away

## Context

Ryan wants these as defaults in every map project. They're MapLibre pieces (not deck.gl ones), and today they're copy-pasted:

- **`focusToZoom`** lives in njt ([`www/src/lib/focusToZoom.ts`][njt-ftz]). hbt copied it at [`a2111da`][hbt-ftz] and added `useFocusToZoom` for react-map-gl. It works like this:
  - Scrolling (or a one-finger touch drag) passes over a map and moves the page, until the map is clicked or tapped.
  - MapLibre's `cooperativeGestures` do the blocking. `focusToZoom` turns them off while the map is focused.
  - It lets go on a press outside the map, or once the page has scrolled on 60 px.
- **The gesture hint.** MapLibre shows its hint ("Tap the map to move it with one finger" / "Click the map to zoom by scrolling") on *every* gesture it blocks. On a phone, that's every page scroll that starts on a map, which is most scrolls on a page where the map is nearly full width. Ryan flagged it from njt's `/replay` on his phone. njt [`29d6a91`][njt-hint] fixed it with a hint policy:
  - **Only a drag that's mostly sideways shows it**: |dx| > 12 px and |dx| > 1.5·|dy|. A page can't scroll sideways, so that's someone trying to pan. Drags up or down, wherever they start, including near the map's edges (often the only page left to grab), are page scrolls.
  - **Once shown, it stays for the rest of that gesture**: until no gesture has been blocked for 400 ms.
  - **Then it's quiet for 15 s.**
  - **Never again once the map has been clicked or tapped**, remembered in `localStorage`. Whoever did that knows how.
  - Scroll-wheel hints on desktop get the same quiet time and the same stop.
  - It's driven by MapLibre's `cooperativegestureprevented` event, which fires synchronously just before MapLibre adds `maplibregl-show` to its `.maplibregl-cooperative-gesture-screen`. The handler toggles `.hint-quiet` on `map.getContainer()`, and CSS holds the screen at opacity 0 under it.
- **Folding credits.** njt [`95e1ce1`][njt-credits] folds the attribution into its (i) button after the map has been in view 5 s, or at the first user move or click. This is in `foldCredits` in [`www/src/lib/basemap.ts`][njt-basemap].
  - OSMF's attribution guidelines allow exactly this: collapsing "automatically after five seconds" or "on map interaction such as panning, clicking, or zooming", as long as it stays reachable via an (i).
  - It needs the compact control: a container ≤640 px wide, or `attributionControl: { compact: true }`. The fold retries each second until the control is compact.

MapLibre users that could adopt this: njt, hbt, crashes, ctbk (HCCS), plus jc-taxes and household-vehicles from this README's table.

## Requirements

**Exports**, MapLibre-only, with `maplibre-gl` as an optional peer used for types alone (everything acts on a `Map` passed in):
- **`focusToZoom(map, root, onChange, options?)`** returns `{ stop, hold }`. `hold(true)` keeps the map focused (gestures on, ignoring outside presses and page scrolls) until `hold(false)`, as njt does while a video is framed on the map, so that one finger moves it on a phone. Options, with njt's values as defaults:
  - `quietMs` (15000) and `gapMs` (400);
  - `releasePx` (60);
  - `storageKey` (`'focusToZoom.used'`), or `null` to not remember across visits.
- **The constructor options** `focusToZoom` relies on: `{ cooperativeGestures: true, locale: { … } }`, as a function taking the messages (njt's wording as the default). njt exports this as `FOCUS_TO_ZOOM`, spread into `new Map({...})`.
- **`hintPolicy({ quietMs, gapMs })`** and **`meantForMap(gesture)`**: pure, exported and tested. Port njt's [`test/focusToZoom.test.ts`][njt-test].
- **`foldCredits(map, { afterMs = 5000 })`** returns `stop()`, cleaned up on the map's `remove`.
- **`useFocusToZoom`** for react-map-gl, from hbt. React is already an optional peer here.
- **Optional: a live region.** While only part of a map matters (njt frames a video on it), gestures outside that part scroll the page. njt [`d814e52`][njt-region] does it with four dimmed bands around the frame (`.video-mask`, `touch-action: pan-y`), siblings of the map's container, which catch touches and wheel turns before MapLibre does; with `hold(true)`, one finger moves the map inside the frame. A `liveRegion(map, rect)` returning `stop()` (and an update for the rect) would fit beside `hold`.

**Styles.** The `.hint-quiet` rule must reach the page. Either ship a stylesheet (`@rdub/deck-map/maplibre.css`), or skip CSS entirely: set the screen element's `opacity` / `transition` inline with `important` priority from JS. Inline is one less thing for consumers to import; your call.

**Keep:**
- **Fullscreen.** `FullscreenControl` turns cooperative gestures off on the way in and restores them on the way out. Don't re-enable them while `document.fullscreenElement` is set.
- **Capture-phase listeners.** `mousedown` goes on `document`, since the map stops some presses bubbling. `touchstart` goes on `root`, which must see the drag's start before MapLibre does.
- **`localStorage` access in `try`.** Private modes and sandboxed frames throw.

**README:**
- These pieces are MapLibre-only and work with any MapLibre map: raw, react-map-gl, or under deck.gl's `MapboxOverlay`.
- Add them to the roadmap's P1.

## Gotchas found in njt

- **MapLibre's compact-attribution selector** (`.maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button`) outranks a page's two-class rule. A page that hides the (i), e.g. in a video-recording mode, has to match that selector. `tk-movie`'s README has the details.
- **The hint fires on every `touchmove`**, so a decision can change mid-gesture. The policy's "stays for the rest of the gesture" rule is what keeps a shown hint from flickering off. Holding it back uses an opacity transition, not `display: none`, so one cut short fades out.

## Acceptance

- **Unit tests** for `meantForMap` and `hintPolicy`, as njt's.
- **A real-touch check** at Pixel 7 size (Playwright plus CDP `Input.dispatchTouchEvent`) on a demo page with a map below some text. Measure the gesture screen's computed opacity about 80 ms after the last move. njt got:
  - up swipes from the middle and from near the right edge: page scrolls, opacity 0;
  - a sideways swipe: opacity 1;
  - a second within 15 s: 0;
  - one after 15 s: 1;
  - after a tap on the map, then scrolling on: 0.
  - The same up swipe against njt's production (before `29d6a91`) gave opacity 1.
- **Folding**: the credits fold about 5 s after the map scrolls into view, or at once on a drag or click. The (i) reopens them.
- **Adoption** (each in its own repo's session):
  - njt and hbt pin a deck-map dist by SHA and delete their copies, with behavior unchanged.
  - Message njt's session (`njt`) with the SHA when a dist is out.

[njt-ftz]: https://github.com/hudcostreets/njt/blob/29d6a91/www/src/lib/focusToZoom.ts
[njt-test]: https://github.com/hudcostreets/njt/blob/29d6a91/www/test/focusToZoom.test.ts
[njt-hint]: https://github.com/hudcostreets/njt/commit/29d6a91
[njt-region]: https://github.com/hudcostreets/njt/commit/d814e52
[njt-credits]: https://github.com/hudcostreets/njt/commit/95e1ce1
[njt-basemap]: https://github.com/hudcostreets/njt/blob/29d6a91/www/src/lib/basemap.ts
[hbt-ftz]: https://github.com/hudcostreets/hudson-transit/commit/a2111da
