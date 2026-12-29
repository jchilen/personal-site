import { describe, expect, test } from 'vitest'
import type { Size } from '@/lib/grid/types'
import { largestTileSize } from './map-canvas'
import { gridFor } from './map-state'

// Safari's limit
const inSafari = ({ width, height }: Size): boolean =>
    width * height <= 16_777_216

describe('largestTileSize', () => {
    test.each([
        ['hex', 43, 100],
        ['hex', 44, 99],
        ['hex', 50, 87],
        ['square', 40, 100],
        ['square', 50, 81],
    ] as const)('a %s map %i tiles wide and tall gets %i px', (kind, n, px) => {
        const grid = gridFor({ kind, cols: n, rows: n })
        expect(largestTileSize(grid, inSafari)).toBe(px)
        expect(inSafari(grid.pixelSize(px))).toBe(true)
        if (px < 100) expect(inSafari(grid.pixelSize(px + 1))).toBe(false)
    })

    test('without a limit it’s always 100', () => {
        const grid = gridFor({ kind: 'hex', cols: 50, rows: 50 })
        expect(largestTileSize(grid, () => true)).toBe(100)
    })
})
