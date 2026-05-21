/**
 * Theme-aware basemap presets.
 *
 * Three runsascoded map projects each hand-rolled the same Stadia Maps
 * basemap wiring (jc-taxes uses CARTO instead). These helpers centralize
 * the URL templates and MapLibre style spec so consumers stop copy-pasting
 * `alidade_smooth[_dark]` strings.
 */

export type MapTheme = 'light' | 'dark'

/** Stadia "alidade smooth" tile slug for a theme. */
function stadiaSlug(theme: MapTheme): string {
  return theme === 'dark' ? 'alidade_smooth_dark' : 'alidade_smooth'
}

/**
 * Stadia Maps raster tile-URL template (`{z}/{x}/{y}`), theme-aware.
 *
 * Suitable as the `data` of a deck.gl `TileLayer`. Pass `retina` for `@2x`
 * tiles and `apiKey` when not serving from an allow-listed origin.
 */
export function stadiaTileUrl(
  theme: MapTheme,
  opts: { apiKey?: string; retina?: boolean } = {},
): string {
  const at = opts.retina ? '@2x' : ''
  const key = opts.apiKey ? `?api_key=${opts.apiKey}` : ''
  return `https://tiles.stadiamaps.com/tiles/${stadiaSlug(theme)}/{z}/{x}/{y}${at}.png${key}`
}

/** Attribution string for Stadia "alidade smooth" basemaps. */
export const STADIA_ATTRIBUTION =
  '© Stadia Maps © OpenMapTiles © OpenStreetMap contributors'

/** Minimal MapLibre GL raster style spec — structurally a `StyleSpecification`. */
export interface RasterMapStyle {
  version: 8
  sources: Record<
    string,
    { type: 'raster'; tiles: string[]; tileSize: number; attribution: string }
  >
  layers: { id: string; type: 'raster'; source: string }[]
}

/**
 * A complete MapLibre GL style wrapping Stadia raster tiles — pass as
 * `mapStyle` to react-map-gl's `<Map>`. (Consumers on strict MapLibre
 * typings may need to cast to `StyleSpecification`.)
 */
export function stadiaRasterStyle(
  theme: MapTheme,
  opts: { apiKey?: string; retina?: boolean } = {},
): RasterMapStyle {
  return {
    version: 8,
    sources: {
      stadia: {
        type: 'raster',
        tiles: [stadiaTileUrl(theme, opts)],
        tileSize: 256,
        attribution: STADIA_ATTRIBUTION,
      },
    },
    layers: [{ id: 'stadia', type: 'raster', source: 'stadia' }],
  }
}

/** CARTO vector basemap style URL (Positron / Dark Matter), theme-aware. */
export function cartoVectorStyleUrl(theme: MapTheme): string {
  const slug = theme === 'dark' ? 'dark-matter' : 'positron'
  return `https://basemaps.cartocdn.com/gl/${slug}-gl-style/style.json`
}
