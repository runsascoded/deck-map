import { describe, it, expect } from 'vitest'
import {
  stadiaTileUrl,
  stadiaRasterStyle,
  cartoVectorStyleUrl,
  STADIA_ATTRIBUTION,
} from './basemap'

describe('stadiaTileUrl', () => {
  it('dark, plain', () => {
    expect(stadiaTileUrl('dark')).toBe(
      'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png',
    )
  })
  it('light, plain', () => {
    expect(stadiaTileUrl('light')).toBe(
      'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png',
    )
  })
  it('retina + api key', () => {
    expect(stadiaTileUrl('light', { retina: true, apiKey: 'abc123' })).toBe(
      'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}@2x.png?api_key=abc123',
    )
  })
})

describe('stadiaRasterStyle', () => {
  it('dark style spec', () => {
    expect(stadiaRasterStyle('dark')).toEqual({
      version: 8,
      sources: {
        stadia: {
          type: 'raster',
          tiles: ['https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: STADIA_ATTRIBUTION,
        },
      },
      layers: [{ id: 'stadia', type: 'raster', source: 'stadia' }],
    })
  })
})

describe('cartoVectorStyleUrl', () => {
  it('light → positron, dark → dark-matter', () => {
    expect([cartoVectorStyleUrl('light'), cartoVectorStyleUrl('dark')]).toEqual([
      'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
      'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    ])
  })
})
