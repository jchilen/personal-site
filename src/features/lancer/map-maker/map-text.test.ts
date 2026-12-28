import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import {
    describeTile,
    footprintLabel,
    justThisTile,
    objectInText,
    objectTitle,
    thingInText,
    tileCount,
    zoneTitle,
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

describe('names for what’s on the map', () => {
    const cells = new Set<CellId>(['1,1'])

    test('objects go by name, or by height without one', () => {
        const unnamed = { color: '#eab308', height: 'half' as const }
        expect(objectTitle(unnamed)).toBe('Height ½')
        expect(objectInText(unnamed)).toBe('height ½')
        expect(objectTitle({ ...unnamed, name: 'Rubble' })).toBe('Rubble')
    })

    test('zones start with what’s on the chip', () => {
        expect(zoneTitle('EZ')).toBe('EZ, Extraction Zone')
        expect(zoneTitle('softCover')).toBe('Soft Cover')
        expect(zoneTitle('custom:#ff8800:Fire')).toBe('Fire')
        expect(thingInText({ layer: 'zone', zone: 'EZ', cells })).toBe('EZ')
    })

    test('the menu names one tile by what the first row for it says', () => {
        const object = { cells, color: '#e66e6a', height: 2 } as const
        expect(justThisTile({ layer: 'object', object, cells })).toBe(
            'just this tile of Height 2',
        )
        expect(justThisTile({ layer: 'zone', zone: 'EZ', cells })).toBe(
            'just this tile of EZ',
        )
    })

    test('counts read naturally', () => {
        expect([tileCount(1), tileCount(5)]).toEqual(['1 tile', '5 tiles'])
        expect(footprintLabel('hex', 1)).toBe('1 hex')
        expect(footprintLabel('hex', 2)).toBe('3 hexes')
        expect(footprintLabel('square', 1)).toBe('1 square')
        expect(footprintLabel('square', 3)).toBe('9 squares')
    })
})
