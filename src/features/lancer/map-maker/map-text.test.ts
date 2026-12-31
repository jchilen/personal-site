import { describe, expect, test } from 'vitest'
import type { CellId, FootprintSize } from '@/lib/grid/types'
import { DEFAULT_LEGEND, type Height } from './map-state'
import {
    describeTile,
    footprintLabel,
    justThisTile,
    thingInText,
    tileCount,
    autoName,
    selectionInText,
    selectionTitle,
    titleInText,
    titleOf,
    zoneTitle,
    exportSizeLabel,
    heightLabel,
    heightRangeLabel,
    mapSizeLabel,
} from './map-text'
import { pick, type Selected, type Thing } from './selection'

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
            heightLabel('negativeHalf'),
            heightLabel(-99),
        ]).toEqual(['½', '10', '∞', '−½', '−99'])
    })
})

describe('describeTile', () => {
    const cells = new Set<CellId>(['12,7'])
    const cell = { col: 12, row: 7 }

    test('gives the coordinates first, then what is there', () => {
        const object = { cells, color: '#eab308', height: 2 as const }
        expect(describeTile(cell, [], [])).toBe('13, 8, empty')
        expect(describeTile(cell, [object], [])).toBe('13, 8, height 2')
        expect(describeTile(cell, [{ ...object, footprint: 2 }], [])).toBe(
            '13, 8, size 2',
        )
        expect(
            describeTile(
                cell,
                [{ ...object, name: 'Hab block' }],
                [
                    { zone: 'EZ', cells },
                    { zone: 'DZ', cells: new Set(['0,0']) },
                ],
            ),
        ).toBe('13, 8, Hab block, height 2, EZ')
    })
})

describe('names for what’s on the map', () => {
    const cells = new Set<CellId>(['1,1'])

    test('objects go by name, or by height without one', () => {
        const unnamed = { color: '#eab308', height: 'half' as const }
        expect(titleOf(unnamed)).toBe('Height ½')
        expect(titleInText(unnamed)).toBe('height ½')
        expect(titleOf({ ...unnamed, height: 2 })).toBe('Height 2')
        expect(titleOf({ ...unnamed, name: 'Rubble' })).toBe('Rubble')
    })

    test('types are a size only when the footprint matches the height', () => {
        const name = (height: Height, footprint: FootprintSize): string =>
            autoName({ height, footprint })
        expect([name('half', 1), name(1, 1), name(2, 2), name(5, 5)]).toEqual([
            'Size ½',
            'Size 1',
            'Size 2',
            'Size 5',
        ])
        expect([name('half', 2), name(2, 1), name(1, 2), name(6, 5)]).toEqual([
            'Height ½',
            'Height 2',
            'Height 1',
            'Height 6',
        ])
        expect(name('infinite', 1)).toBe('Height ∞')
        expect([name('negativeHalf', 1), name(-1, 1), name(-2, 2)]).toEqual([
            'Height −½',
            'Height −1',
            'Height −2',
        ])
    })

    test('different heights read as a range, lowest first', () => {
        expect(heightRangeLabel([3])).toBe('3')
        expect(heightRangeLabel([3, 3])).toBe('3')
        expect(heightRangeLabel([10, 2, 3])).toBe('2–10')
        expect(heightRangeLabel(['infinite', 2])).toBe('2–∞')
        expect(heightRangeLabel([1, 'half'])).toBe('½–1')
        expect(heightRangeLabel([3, 'negativeHalf', -2])).toBe('−2 to 3')
        expect(heightRangeLabel([-1, 'negativeHalf', -2])).toBe('−2 to −½')
        expect(heightRangeLabel(['infinite', -2])).toBe('−2 to ∞')
        expect(heightRangeLabel([-2, -2])).toBe('−2')
    })

    test('the default legend is the four sizes', () => {
        expect(DEFAULT_LEGEND.map(titleOf)).toEqual([
            'Size ½',
            'Size 1',
            'Size 2',
            'Size 3',
        ])
        expect(titleInText(DEFAULT_LEGEND[2])).toBe('size 2')
        expect(titleInText({ ...DEFAULT_LEGEND[2], name: 'Hab' })).toBe('Hab')
    })

    test('selections are counted by kind, or by tile', () => {
        const more = new Set<CellId>(['1,1', '2,1'])
        const object: Thing = {
            layer: 'object',
            object: { cells: more, color: '#e66e6a', height: 2 },
            cells: more,
        }
        const zone: Thing = { layer: 'zone', zone: 'EZ', cells }
        const says = (...selected: Selected[]): string =>
            selectionInText(selected)
        expect(says(pick(object))).toBe('height 2')
        expect(says(pick(object, cells))).toBe('1 tile of height 2')
        expect(says(pick(object), pick(object))).toBe('2 objects')
        expect(says(pick(object), pick(object), pick(zone))).toBe(
            '2 objects and 1 zone',
        )
        expect(says(pick(object, cells), pick(zone))).toBe('2 tiles')
    })

    test('the brush bar gives a selection’s name on its own', () => {
        const both = new Set<CellId>(['1,1', '2,1'])
        const object: Thing = {
            layer: 'object',
            object: { cells: both, color: '#e66e6a', height: 2 },
            cells: both,
        }
        const zone: Thing = { layer: 'zone', zone: 'EZ', cells }
        expect(selectionTitle([pick(object)])).toBe('Height 2')
        expect(selectionTitle([pick(zone)])).toBe('Extraction Zone')
        expect(selectionTitle([pick(object, cells)])).toBe('1 tile of height 2')
        expect(selectionTitle([pick(object), pick(object)])).toBe('2 objects')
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
