import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { DEFAULT_LEGEND, newMapDoc, type MapDoc } from './map-state'
import { restoreMap, SAVE_VERSION, toSaved } from './saved-map'
import { customZoneKey } from './zones'

const FIRE_KEY = customZoneKey({ name: 'Fire', color: '#ff8800' })
const EMPTY_HEX = newMapDoc({ kind: 'hex', cols: 4, rows: 3 })

const FULL: MapDoc = {
    grid: { kind: 'hex', cols: 4, rows: 3 },
    tiles: new Map([
        ['0,0', { color: '#ff0000', height: 'half', name: 'Crate' }],
        ['-1,1', { color: '#00ff00', height: 'infinite' }],
        ['4,2', { color: '#00ff00', height: 10 }],
    ]),
    zones: new Map([
        ['EZ', new Set<CellId>(['0,0', '1,0'])],
        [FIRE_KEY, new Set<CellId>(['0,0'])],
    ]),
    legend: [
        {
            id: 'a',
            color: '#ff0000',
            height: 2,
            footprint: 2,
            flipped: true,
            name: 'Hab',
        },
        {
            id: 'b',
            color: '#00ff00',
            height: 'half',
            footprint: 5,
            flipped: false,
        },
    ],
    customZoneTypes: [
        { id: 'f', name: 'Fire', color: '#ff8800', stampSize: 3 },
    ],
    zoneStampSizes: { EZ: 4 },
}

// A save the way it arrives: through JSON, as a file or browser storage holds it
function saved(changes: Record<string, unknown> = {}): unknown {
    return JSON.parse(JSON.stringify({ ...toSaved(EMPTY_HEX), ...changes }))
}

describe('restoreMap', () => {
    test('a map comes back exactly as it was', () => {
        expect(restoreMap(JSON.parse(JSON.stringify(toSaved(FULL))))).toEqual(
            FULL,
        )
    })

    test.each([
        ['null', null],
        ['text', 'hello'],
        ['a number', 42],
        ['a list', [1, 2]],
        ['someone else’s JSON', { name: 'scene', width: 100 }],
        ['no version', saved({ version: undefined })],
        ['a newer version', saved({ version: SAVE_VERSION + 1 })],
        ['no grid', saved({ grid: null })],
        [
            'an unknown grid',
            saved({ grid: { kind: 'triangle', cols: 4, rows: 3 } }),
        ],
        [
            'a map that’s too big',
            saved({ grid: { kind: 'hex', cols: 51, rows: 3 } }),
        ],
        [
            'a map with no rows',
            saved({ grid: { kind: 'hex', cols: 4, rows: 0 } }),
        ],
        ['half a column', saved({ grid: { kind: 'hex', cols: 4.5, rows: 3 } })],
    ])('%s is not a map', (_, value) => {
        expect(restoreMap(value)).toBeNull()
    })

    test('broken tiles are skipped, and the rest load', () => {
        const good = { color: '#FF0000', height: 2 }
        const restored = restoreMap(
            saved({
                tiles: [
                    ['0,0', good],
                    ['9,9', good], // off the map
                    ['-1,0', good], // even rows have no half hex on the left
                    ['01,0', good],
                    [7, good],
                    ['1,0', { ...good, color: 'red' }],
                    ['2,0', { ...good, height: 11 }],
                    ['3,0', null],
                    'nonsense',
                    null,
                ],
            }),
        )
        expect(restored?.tiles).toEqual(
            new Map([['0,0', { color: '#ff0000', height: 2 }]]),
        )
    })

    test('broken zones are skipped, and the rest load', () => {
        const restored = restoreMap(
            saved({
                zones: [
                    ['EZ', ['0,0', '9,9', 5]],
                    ['XZ', ['0,0']],
                    ['toString', ['0,0']],
                    ['custom:red:Fire', ['0,0']],
                    ['DZ', ['9,9']],
                    ['OZ', 'nonsense'],
                    null,
                ],
            }),
        )
        expect(restored?.zones).toEqual(new Map([['EZ', new Set(['0,0'])]]))
    })

    test('lists that aren’t lists count as empty', () => {
        const restored = restoreMap(
            saved({
                tiles: 'x',
                zones: 4,
                customZoneTypes: null,
                zoneStampSizes: 'x',
            }),
        )
        expect(restored).toEqual(EMPTY_HEX)
    })

    test('an empty legend stays empty, but a missing one gets the defaults', () => {
        expect(restoreMap(saved({ legend: [] }))?.legend).toEqual([])
        expect(restoreMap(saved({ legend: undefined }))?.legend).toEqual(
            DEFAULT_LEGEND,
        )
    })

    test('legend types: broken ones are skipped, and broken details get defaults', () => {
        const type = {
            id: 'a',
            color: '#ff0000',
            height: 2,
            footprint: 3,
            flipped: true,
        }
        const restored = restoreMap(
            saved({
                legend: [
                    { ...type, footprint: 9, flipped: 'yes', name: 7 },
                    { ...type, height: 'tall' },
                    null,
                ],
            }),
        )
        expect(restored?.legend).toEqual([
            { ...type, footprint: 1, flipped: false },
        ])
    })

    test('types that share an ID get different ones', () => {
        const type = { id: 'a', color: '#ff0000', height: 2 }
        const zoneType = { id: 'z', name: 'Fire', color: '#ff0000' }
        const restored = restoreMap(
            saved({
                legend: [type, type, { ...type, id: undefined }],
                customZoneTypes: [zoneType, zoneType],
            }),
        )
        expect(new Set(restored?.legend.map(({ id }) => id)).size).toBe(3)
        expect(restored?.legend[0].id).toBe('a')
        expect(
            new Set(restored?.customZoneTypes.map(({ id }) => id)).size,
        ).toBe(2)
    })

    test('stamp sizes that make no sense are dropped', () => {
        const restored = restoreMap(
            saved({ zoneStampSizes: { EZ: 3, OZ: 12, XZ: 2 } }),
        )
        expect(restored?.zoneStampSizes).toEqual({ EZ: 3 })
    })
})
