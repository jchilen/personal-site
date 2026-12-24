import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import {
    describeTile,
    exportSizeLabel,
    heightLabel,
    mapSizeLabel,
} from './map-text'

describe('map text', () => {
    test('names the size and kind of a map', () => {
        expect(mapSizeLabel({ kind: 'hex', cols: 30, rows: 30 })).toBe(
            '30 × 30 hex map',
        )
        expect(mapSizeLabel({ kind: 'square', cols: 20, rows: 15 })).toBe(
            '20 × 15 square map',
        )
    })

    test('gives the export size with commas', () => {
        expect(exportSizeLabel({ kind: 'hex', cols: 30, rows: 30 })).toBe(
            '3,050 × 2,627 px',
        )
        expect(exportSizeLabel({ kind: 'square', cols: 20, rows: 5 })).toBe(
            '2,000 × 500 px',
        )
    })

    test('writes heights as they appear on the map', () => {
        expect([
            heightLabel('half'),
            heightLabel(10),
            heightLabel('infinite'),
        ]).toEqual(['½', '10', '∞'])
    })
})

describe('describeTile', () => {
    const cells = new Set<CellId>(['12,7'])
    const cell = { col: 12, row: 7 }

    test('gives the coordinates first, then what is there', () => {
        const object = { cells, color: '#eab308', height: 2 as const }
        expect(describeTile(cell, [], [])).toBe('12, 7, empty')
        expect(describeTile(cell, [object], [])).toBe('12, 7, height 2')
        expect(
            describeTile(
                cell,
                [{ ...object, name: 'Hab block' }],
                [
                    { zone: 'EZ', cells },
                    { zone: 'DZ', cells: new Set(['0,0']) },
                ],
            ),
        ).toBe('12, 7, Hab block, height 2, EZ')
    })
})
