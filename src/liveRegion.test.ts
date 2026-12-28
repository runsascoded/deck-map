import { describe, expect, it } from 'vitest'
import { outside } from './liveRegion'

describe('outside', () => {
  it('rings the region: a far outer square, and the region as a hole (even-odd)', () => {
    expect(outside({ left: 40, top: 100, width: 300, height: 200 }))
      .toBe('path(evenodd, "M-100000 -100000H100000V100000H-100000Z M40 100h300v200h-300Z")')
  })
})
