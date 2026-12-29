import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { DEFAULT_LEGEND, newMapDoc, type MapDoc } from './map-state'
import { editHeight } from './legend'
import { restoreMap, SAVE_VERSION, toSaved } from './saved-map'
import { customZoneKey } from './zones'

const FIRE_KEY = customZoneKey({ name: 'Fire', color: '#ff8800' })
const EMPTY_HEX = newMapDoc({ kind: 'hex', cols: 4, rows: 3 })

const FULL: MapDoc = {
    name: 'Frontiers: Ep. 3',
    grid: { kind: 'hex', cols: 4, rows: 3 },
    tiles: new Map([
        [
            '0,0',
            {
                color: '#ff0000',
                height: 'half',
                lastNumber: 'half',
                name: 'Crate',
            },
        ],
        [
            '-1,1',
            {
                color: '#00ff00',
                height: 'infinite',
                lastNumber: 7,
                footprint: 3,
            },
        ],
        ['4,2', { color: '#00ff00', height: 10, lastNumber: 10 }],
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
            lastNumber: 2,
            footprint: 2,
            flipped: true,
            name: 'Hab',
        },
        {
            id: 'b',
            color: '#00ff00',
            height: 'infinite',
            lastNumber: 'half',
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
                    ['2,0', { ...good, height: 100 }],
                    ['3,0', null],
                    'nonsense',
                    null,
                ],
            }),
        )
        expect(restored?.tiles).toEqual(
            new Map([['0,0', { color: '#ff0000', height: 2, lastNumber: 2 }]]),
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
            lastNumber: 2,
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

    test('∞ still goes back to its number after a reload', () => {
        const restored = restoreMap(JSON.parse(JSON.stringify(toSaved(FULL))))
        const piece = restored?.tiles.get('-1,1')
        const type = restored?.legend[1]
        if (!piece || !type) throw new Error('Expected both')
        expect(piece.height).toBe('infinite')
        expect(editHeight(piece, { by: -1 }).height).toBe(7)
        expect(editHeight(type, { by: -1 }).height).toBe('half')
    })

    test('a broken number to go back to becomes 1, or the height itself', () => {
        const numbers = [0, 100, 'infinite', undefined]
        const legend = [
            ...numbers.map((lastNumber) => ({
                height: 'infinite',
                lastNumber,
            })),
            { height: 4, lastNumber: 9 },
        ].map((type) => ({ color: '#ff0000', ...type }))
        expect(
            restoreMap(saved({ legend }))?.legend.map(
                ({ lastNumber }) => lastNumber,
            ),
        ).toEqual([1, 1, 1, 1, 4])
    })

    describe('from version 1', () => {
        const old = (changes: Record<string, unknown>): unknown => ({
            version: 1,
            grid: { kind: 'hex', cols: 4, rows: 3 },
            tiles: [],
            zones: [],
            customZoneTypes: [],
            zoneStampSizes: {},
            ...changes,
        })
        const RED = { color: '#ff0000' }

        test('∞ goes back to 1, and other heights to themselves', () => {
            const restored = restoreMap(
                old({
                    tiles: [
                        ['0,0', { ...RED, height: 'infinite' }],
                        ['1,0', { ...RED, height: 6, name: 'Wall' }],
                    ],
                    legend: [
                        {
                            id: 'a',
                            ...RED,
                            height: 'infinite',
                            footprint: 2,
                            flipped: true,
                        },
                    ],
                }),
            )
            expect(restored?.tiles).toEqual(
                new Map([
                    ['0,0', { ...RED, height: 'infinite', lastNumber: 1 }],
                    ['1,0', { ...RED, height: 6, lastNumber: 6, name: 'Wall' }],
                ]),
            )
            expect(restored?.legend).toEqual([
                {
                    id: 'a',
                    ...RED,
                    height: 'infinite',
                    lastNumber: 1,
                    footprint: 2,
                    flipped: true,
                },
            ])
        })

        test('a piece saved as "Size 2" gets that footprint instead of the name', () => {
            const restored = restoreMap(
                old({
                    tiles: [
                        ['0,0', { ...RED, height: 2, name: 'Size 2' }],
                        ['1,0', { ...RED, height: 'half', name: 'Size ½' }],
                        ['2,0', { ...RED, height: 3, name: 'Height 3' }],
                    ],
                }),
            )
            expect(restored?.tiles.get('0,0')).toEqual({
                ...RED,
                height: 2,
                lastNumber: 2,
                footprint: 2,
            })
            expect(restored?.tiles.get('1,0')?.footprint).toBe(1)
            expect(restored?.tiles.get('2,0')?.name).toBe('Height 3')
        })

        test('a missing legend still gets the default one', () => {
            expect(restoreMap(old({}))?.legend).toEqual(DEFAULT_LEGEND)
        })

        test('broken lists are skipped like any others', () => {
            const restored = restoreMap(old({ tiles: ['x', null, [1]] }))
            expect(restored?.tiles.size).toBe(0)
        })
    })

    describe('the name', () => {
        const older = (version: number): unknown =>
            saved({ version, name: undefined })

        test.each([1, 2])('a map from version %i has none', (version) => {
            expect(restoreMap(older(version))?.name).toBe('')
        })

        test('version 2 keeps everything else', () => {
            const { name, ...rest } = toSaved(FULL)
            const restored = restoreMap(
                JSON.parse(JSON.stringify({ ...rest, version: 2 })),
            )
            expect(name).not.toBe('')
            expect(restored).toEqual({ ...FULL, name: '' })
        })

        test('one that isn’t text is dropped, and a long one is cut', () => {
            expect(restoreMap(saved({ name: 7 }))?.name).toBe('')
            expect(restoreMap(saved({ name: 'a'.repeat(99) }))?.name).toBe(
                'a'.repeat(40),
            )
        })
    })

    test('½ can have any footprint', () => {
        const type = { id: 'a', color: '#ff0000', height: 'half', footprint: 3 }
        const [restored] = restoreMap(saved({ legend: [type] }))?.legend ?? []
        expect(restored).toMatchObject({ height: 'half', footprint: 3 })
    })

    test('heights go up to 99, in whole numbers', () => {
        const heights = [1, 99, 0, 100, 2.5, -1, '2', null]
        const legend = heights.map((height, i) => ({
            id: `${i}`,
            color: '#ff0000',
            height,
        }))
        expect(
            restoreMap(saved({ legend }))?.legend.map(({ height }) => height),
        ).toEqual([1, 99])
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
