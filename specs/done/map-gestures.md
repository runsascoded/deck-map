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

## Implementation (deck-map `0.0.3` to `0.0.5`)

**Status:** done here; adoption in njt and hbt is up to their sessions.

Modules in `src/`, all exported from the package root:
- **`focusToZoom.ts`**: `focusToZoom(map, root, onChange, { quietMs, gapMs, releasePx, storageKey })` returns `{ stop, hold }`, plus `hintPolicy`, `meantForMap`, `focusToZoomOptions({ desktop, mac = desktop, mobile })` and `FOCUS_TO_ZOOM` (the default options as a single object, so react-map-gl gets the same props every render). It stops itself on the map's `remove`, as `foldCredits` does.
- **`useFocusToZoom.ts`**: `useFocusToZoom(map, root, { free, hold, ...timing })` returns `focused`. `free` is hbt's flag (gestures on in a CSS fullscreen, with no focus shown), and `hold` maps to `focusToZoom`'s `hold`.
- **`foldCredits.ts`**: `foldCredits(map, { afterMs })` returns `stop`.
- **`liveRegion.ts`**: `liveRegion(map, rect, { className, background })` returns `{ set, stop }`, and the pure `outside(rect)` gives its `clip-path`.

**Decisions and changes:**
- **Styles are inline; there's no stylesheet.** On each `cooperativegestureprevented`, `focusToZoom` finds `.maplibregl-cooperative-gesture-screen`, which MapLibre rebuilds on every `enable()`. It sets `opacity: 0` and `transition: opacity .3s`, both `!important`, to hold the hint back, and removes them to let it show.
- **Bug fixed, which njt's `.hint-quiet` rule has too: a hint lingered over the next page scroll.**
  - After a hint, MapLibre fades its screen out with `transition: opacity 1s ease 1s`.
  - A new transition toward the value a running one is already heading for (0) leaves the running one alone, so the 0.3 s quiet fade never started. A gesture within about 2 s of a hint therefore still showed it, at full opacity for up to 1 s.
  - Going quiet now reads the current opacity, pins it with `transition: none` and flushes styles, then fades to 0 from there.
  - The touch check caught it: a second sideways swipe 0.5 s after the first read opacity 0.97.
- **Bug fixed in `foldCredits`: a stale timer.** In njt, a click before the control went compact started a retry timer beside the 5 s one. The untracked 5 s timer then fired after `stop()` and kept retrying, folding the credits again whenever the (i) reopened them. Now every `fold()` clears the pending timer first, and it ends once the control is compact (`.maplibregl-compact`), folded or not.
- **`foldCredits` won't fold credits whose (i) is hidden (`0.0.5`).** hbt raised this: its `App.scss` hides `.maplibregl-ctrl-attrib-button`, so folded credits could never be shown again, against OSM's terms.
  - Once the control is compact, `foldCredits` checks the button with `checkVisibility` (falling back to computed `display`). If the button is hidden, it leaves the credits open and logs a console warning.
  - MapLibre still folds a compact control's credits on a drag itself, so the README says a page that hides the (i) shouldn't use a compact control.
- **`liveRegion` uses one element, not four bands.** The demo showed light seams where the bands met, because semi-transparent boxes at fractional positions don't always snap to the same device pixel. Now one mask (`inset: 0`, `touch-action: pan-y`) has an even-odd `clip-path: path(...)` hole. Clip paths limit hit-testing as well as painting, so touches and wheel turns inside the hole reach the map.
  - The mask is a child of the map's container and a sibling of `.maplibregl-canvas-container`, where MapLibre listens, at `z-index: 1`: over the canvas, under the controls.
- **A touch's hint lasts until the finger lifts (`0.0.4`), not until 400 ms pass with nothing blocked.**
  - The e2e tests found this under parallel load: CDP's touch moves reached the page up to 530 ms apart, so the gap rule ended the hint partway through one drag.
  - A real finger pausing mid-drag hit the same thing: its next move hid the hint, then nothing showed for 15 s.
  - Each `touchstart` gets a new id (`Blocked`'s `touch`), and `hintPolicy` keeps showing for that id. A scroll wheel has no such boundary, so it keeps the 400 ms gap (`gapMs`).
  - A new touch, even right after, counts as a new gesture.
- **The e2e tests need no Playwright browser.** Like njt's `tmp/swipe-check.mjs`, they run in the system's Chrome (`channel: 'chrome'`), including on GitHub's Ubuntu runners, with `--enable-unsafe-swiftshader` for WebGL without a GPU.

**Demo and e2e tests:**
- `pnpm demo` (port 4618) serves `demo/`: text, a map in a frame, more text.
  - `?bare` gives MapLibre's cooperative gestures alone, `?region` a live region with `hold(true)`, and `?below` the map below the fold.
  - `?blank` gives a background-only style that needs no network.
- `pnpm e2e` runs Playwright (`e2e/`, `playwright.config.ts`) with `phone` (Pixel 7) and `desktop` projects. `webServer` starts the demo, or reuses one already running.
- CI runs it as its own job, and `build-dist` waits for it.
- All pass. The hint's opacity is read about 80 ms after a swipe's last move, and 400 ms after a single wheel turn:
  - **MapLibre alone (`?bare`):** an up swipe scrolls the page with opacity 1. This is the control.
  - **`focusToZoom`:**
    - up swipes from the middle and near the right edge scroll the page: 0;
    - a sideways swipe: 1, and the map stays;
    - a second within 15 s: 0;
    - one after 15 s: 1;
    - after a tap, the map is focused and one finger pans it, with no hint screen;
    - after a 200 px page scroll it lets go, and a sideways swipe gives 0; after a reload (`localStorage`), 0 again.
  - **Desktop wheel:** the first gives 1 and the page scrolls; a second within 15 s gives 0; after a click, the wheel zooms the map and the page stays.
  - **`foldCredits`:**
    - while the map is out of view (`?below`), the credits stay open after 6 s;
    - 4 s after it comes into view they're open, and by 6 s they're folded;
    - the (i) reopens them, and they stay open 6 s later;
    - on a fresh page, a tap folds them at once.
  - **`liveRegion` + `hold(true)`:**
    - sideways and up swipes inside the region move the map, and the page stays;
    - an up swipe on the mask scrolls the page, and the map stays;
    - it stays focused through page scrolls.
- **Timing in the tests:**
  - Swipes are 8 moves 30 ms apart, so a held-back hint's 0.3 s fade has finished by the reading.
  - The 15 s wait runs from the end of the first swipe.
  - Wheel checks use one turn, since a busy machine can't keep turns 400 ms apart.
  - `?below` (rather than a `#end` anchor) keeps the map out of view from the start. With the anchor, the IntersectionObserver's first callback could run before the scroll.

[njt-ftz]: https://github.com/hudcostreets/njt/blob/29d6a91/www/src/lib/focusToZoom.ts
[njt-test]: https://github.com/hudcostreets/njt/blob/29d6a91/www/test/focusToZoom.test.ts
[njt-hint]: https://github.com/hudcostreets/njt/commit/29d6a91
[njt-region]: https://github.com/hudcostreets/njt/commit/d814e52
[njt-credits]: https://github.com/hudcostreets/njt/commit/95e1ce1
[njt-basemap]: https://github.com/hudcostreets/njt/blob/29d6a91/www/src/lib/basemap.ts
[hbt-ftz]: https://github.com/hudcostreets/hudson-transit/commit/a2111da
