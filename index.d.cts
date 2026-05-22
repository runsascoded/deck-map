import * as react from 'react';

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

export { type MapTheme, type RasterMapStyle, STADIA_ATTRIBUTION, cartoVectorStyleUrl, stadiaRasterStyle, stadiaTileUrl, useTouchPitch };
