import { describe, expect, test } from 'vitest'
import { exportSizeLabel, heightLabel, mapSizeLabel } from './map-text'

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
