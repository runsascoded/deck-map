import * as react from 'react';
import { RefObject } from 'react';
import { Map } from 'maplibre-gl';

/**
 * Two-finger pitch gesture for deck.gl on mobile.
 *
 * deck.gl's built-in `multipan` recognizer (via mjolnir.js) fails on real
 * touchscreens because Pinch and Pan(pointers:2, direction:Vertical) compete
 * for the same two-finger input — pinch almost always wins.
 * See https://github.com/visgl/deck.gl/issues/4853
 *
 * This hook detects two-finger vertical drag via document-level touch events
 * and converts it to pitch changes on a controlled `viewState`. A simple
 * state machine classifies gestures after a 15px dead zone:
 *
 *   idle → pending (2 fingers down) → pitching | passthrough
 *
 * Classification as "pitch" requires both fingers moving in the same vertical
 * direction with low spread change (not pinch) and low rotation.
 *
 * Convention: drag up = increase pitch (tilt toward horizon / surface).
 *
 * The hook takes the current `viewState` and a plain `(next) => void` setter
 * — so it works both with React `useState` and with non-updater setters (e.g.
 * `use-prms`' `useUrlState`). It tracks the in-flight pitch in a gesture-local
 * accumulator, so rapid touch events never lose a delta to a stale render.
 *
 * Usage:
 * ```tsx
 * const isPitchingRef = useTouchPitch({ viewState, setViewState, maxPitch: 85 })
 *
 * <DeckGL
 *   viewState={viewState}
 *   onViewStateChange={({ viewState: vs }) => {
 *     if (isPitchingRef.current) return  // ignore deck.gl echoes during pitch
 *     setViewState(vs)
 *   }}
 *   controller={{ touchRotate: true }}
 * />
 * ```
 */
declare function useTouchPitch<V extends {
    pitch?: number;
}>({ viewState, setViewState, maxPitch, sensitivity, }: {
    /** Current controlled deck.gl viewState. */
    viewState: V;
    /** Setter for the viewState — a plain `(next) => void`, no updater needed. */
    setViewState: (next: V) => void;
    /** Upper bound for pitch in degrees (default 85). */
    maxPitch?: number;
    /** Degrees of pitch change per pixel of finger movement (default 0.3). */
    sensitivity?: number;
}): react.RefObject<boolean>;

/**
 * Theme-aware basemap presets.
 *
 * Three runsascoded map projects each hand-rolled the same Stadia Maps
 * basemap wiring (jc-taxes uses CARTO instead). These helpers centralize
 * the URL templates and MapLibre style spec so consumers stop copy-pasting
 * `alidade_smooth[_dark]` strings.
 */
type MapTheme = 'light' | 'dark';
/**
 * Stadia Maps raster tile-URL template (`{z}/{x}/{y}`), theme-aware.
 *
 * Suitable as the `data` of a deck.gl `TileLayer`. Pass `retina` for `@2x`
 * tiles and `apiKey` when not serving from an allow-listed origin.
 */
declare function stadiaTileUrl(theme: MapTheme, opts?: {
    apiKey?: string;
    retina?: boolean;
}): string;
/** Attribution string for Stadia "alidade smooth" basemaps. */
declare const STADIA_ATTRIBUTION = "\u00A9 Stadia Maps \u00A9 OpenMapTiles \u00A9 OpenStreetMap contributors";
/** Minimal MapLibre GL raster style spec — structurally a `StyleSpecification`. */
interface RasterMapStyle {
    version: 8;
    sources: Record<string, {
        type: 'raster';
        tiles: string[];
        tileSize: number;
        attribution: string;
    }>;
    layers: {
        id: string;
        type: 'raster';
        source: string;
    }[];
}
/**
 * A complete MapLibre GL style wrapping Stadia raster tiles — pass as
 * `mapStyle` to react-map-gl's `<Map>`. (Consumers on strict MapLibre
 * typings may need to cast to `StyleSpecification`.)
 */
declare function stadiaRasterStyle(theme: MapTheme, opts?: {
    apiKey?: string;
    retina?: boolean;
}): RasterMapStyle;
/** CARTO vector basemap style URL (Positron / Dark Matter), theme-aware. */
declare function cartoVectorStyleUrl(theme: MapTheme): string;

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

/** MapLibre's hint, as each kind of device shows it */
type HintMessages = {
    /** On Windows and Linux, and on a Mac unless `mac` is given */
    desktop?: string;
    mac?: string;
    /** On a touch screen */
    mobile?: string;
};
/** The map's constructor options `focusToZoom` relies on, with the hint's wording: spread them into `new Map({...})` */
declare function focusToZoomOptions({ desktop, mac, mobile }?: HintMessages): {
    cooperativeGestures: boolean;
    locale: {
        'CooperativeGesturesHandler.WindowsHelpText': string;
        'CooperativeGesturesHandler.MacHelpText': string;
        'CooperativeGesturesHandler.MobileHelpText': string;
    };
};
/** `focusToZoomOptions()`, with the default wording: one object, so that it can be passed as props on every render */
declare const FOCUS_TO_ZOOM: {
    cooperativeGestures: boolean;
    locale: {
        'CooperativeGesturesHandler.WindowsHelpText': string;
        'CooperativeGesturesHandler.MacHelpText': string;
        'CooperativeGesturesHandler.MobileHelpText': string;
    };
};
/**
 * A gesture the map blocked: a scroll wheel's, or a one-finger drag, `dx` and `dy` CSS px from where it started.
 * `touch` tells touches apart (each `touchstart` gets a new one).
 */
type Blocked = {
    kind: 'wheel';
} | {
    kind: 'touch';
    touch: number;
    dx: number;
    dy: number;
};
/**
 * Whether a blocked gesture is someone trying to move the map, rather than the page: a drag mostly sideways, which can't
 * be scrolling the page. One up or down, wherever it starts on the map (often near its edges, the only page left to
 * grab), is a page scroll. A scroll wheel's might be either.
 */
declare const meantForMap: (g: Blocked) => boolean;
type HintTiming = {
    /** After a hint, none for this long (default 15 s) */
    quietMs?: number;
    /**
     * A scroll wheel's hint lasts as long as its turning: until the wheel has been blocked for none of this long (default
     * 400 ms). (A touch's lasts until the finger lifts.)
     */
    gapMs?: number;
};
/**
 * Decides, gesture by gesture, whether MapLibre's hint shows: for a gesture `meantForMap`, then not for `quietMs`. Once
 * shown, it stays for the rest of that gesture: the same touch, even one paused or turned, or wheel turns less than
 * `gapMs` apart.
 * @returns Whether to show the hint for a blocked gesture at `now` (ms)
 */
declare function hintPolicy({ quietMs, gapMs }?: HintTiming): (g: Blocked, now: number) => boolean;
type FocusToZoomOptions = HintTiming & {
    /** Scroll the page this far with the map focused (so from outside it), and the map lets go (default 60 px) */
    releasePx?: number;
    /**
     * Where to remember that the map has been clicked or tapped, after which the hint never shows: whoever did that knows
     * how, here and on later visits. `null` remembers only until this is stopped. (Default `'focusToZoom.used'`.)
     */
    storageKey?: string | null;
};
type FocusToZoom = {
    /** Stops listening; called when the map is removed, too */
    stop: () => void;
    /**
     * `hold(true)` keeps the map focused (its gestures on, ignoring presses outside it and page scrolls) until
     * `hold(false)`, e.g. while a video is framed on it, so that one finger moves it on a phone. After `hold(false)` it
     * lets go as it would have after a press: on the next one outside, or once the page has scrolled on.
     */
    hold: (on: boolean) => void;
};
/**
 * Focus `map` on a press anywhere in `root`. Let go on a press outside it, or once the page has scrolled on, so that the
 * map never catches a page scroll it was focused for earlier. The map should be made with `focusToZoomOptions()`.
 * @param root The map's frame, including anything drawn over the map, like a popup
 * @param onChange Called with whether the map is focused, to show it
 */
declare function focusToZoom(map: Map, root: HTMLElement, onChange: (focused: boolean) => void, { releasePx, storageKey, ...timing }?: FocusToZoomOptions): FocusToZoom;

type UseFocusToZoomOptions = FocusToZoomOptions & {
    /** The map takes every scroll anyway (in a CSS fullscreen, say): no hint, no ⌘, without showing it focused */
    free?: boolean;
    /** `focusToZoom`'s `hold`: keep the map focused while this is set */
    hold?: boolean;
};
/**
 * `focusToZoom` for a react-map-gl map, given once loaded (e.g. from `onLoad`), and its frame. Spread `FOCUS_TO_ZOOM`
 * into the map's props.
 * @returns Whether the map is focused, to show it
 */
declare function useFocusToZoom(map: Map | null, root: RefObject<HTMLElement | null>, { free, hold, quietMs, gapMs, releasePx, storageKey }?: UseFocusToZoomOptions): boolean;

/**
 * Fold a map's credits into their (i) button `afterMs` after the map comes into view, or as soon as someone moves or
 * clicks it. OpenStreetMap's attribution guidelines allow exactly this, as long as the (i) shows them again.
 *
 * Only MapLibre's compact control folds: one in a map at most 640 px wide, or made with `compact: true`. Until the
 * control is compact (it isn't before the style loads), a fold that's due is retried every second.
 *
 * If the page hides the (i) button, they stay open, with a console warning. (MapLibre itself folds a compact control's
 * credits on a drag, though: a page that hides the (i) shouldn't make the control compact.)
 *
 * MapLibre folds them on a drag already; this adds the timer, zooms, and clicks.
 * @returns A function that stops this; called when the map is removed, too
 */
declare function foldCredits(map: Map, { afterMs }?: {
    afterMs?: number;
}): () => void;

/** A box in CSS px, from the map's top left */
type Rect = {
    left: number;
    top: number;
    width: number;
    height: number;
};
/**
 * A `clip-path` for everywhere but `rect`: a ring around it, as one shape. (Four boxes around it would show seams where
 * they meet, between device pixels.)
 */
declare function outside({ left, top, width, height }: Rect): string;
type LiveRegionOptions = {
    /** The mask's class, to style it (default `'map-live-region-mask'`) */
    className?: string;
    /** The mask's color, dimming the map outside `rect` (default `'rgba(0, 0, 0, .6)'`); `'transparent'` doesn't */
    background?: string;
};
type LiveRegion = {
    /** Moves the region, e.g. when the map resizes */
    set: (rect: Rect) => void;
    /** Removes the mask; called when the map is removed, too */
    stop: () => void;
};
/**
 * Only `rect` of `map` takes gestures; around it, a swipe or a scroll wheel moves the page, as over any page. A mask
 * around it sits beside MapLibre's canvas, so it sees a touch or a wheel turn instead of the map, and dims what's under
 * it; the map's controls stay over it. (A `clip-path` limits where an element is hit, as well as where it's drawn.)
 *
 * Pair it with `focusToZoom`'s `hold(true)`, so that one finger moves the map inside `rect`.
 */
declare function liveRegion(map: Map, rect: Rect, { className, background }?: LiveRegionOptions): LiveRegion;

export { type Blocked, FOCUS_TO_ZOOM, type FocusToZoom, type FocusToZoomOptions, type HintMessages, type HintTiming, type LiveRegion, type LiveRegionOptions, type MapTheme, type RasterMapStyle, type Rect, STADIA_ATTRIBUTION, type UseFocusToZoomOptions, cartoVectorStyleUrl, focusToZoom, focusToZoomOptions, foldCredits, hintPolicy, liveRegion, meantForMap, outside, stadiaRasterStyle, stadiaTileUrl, useFocusToZoom, useTouchPitch };
