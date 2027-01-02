import { describe, expect, test } from 'vitest'
import { cellId } from '@/lib/grid/cells'
import type { CellId } from '@/lib/grid/types'
import {
    DEFAULT_MAP_COLORS,
    gridFor,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_LEGEND_TYPES,
    MAX_MAP_NAME_LENGTH,
    MAX_PLACED_ZONES,
    newMapDoc,
    type MapDoc,
    type TileFill,
} from './map-state'
import { MAX_SHAPE_TILES, shapeFrom } from './custom-shapes'
import { editHeight, MAX_NAME_LENGTH } from './legend'
import { mapObjects } from './derive'
import { MAX_FILE_BYTES, parseMap, SAVE_VERSION, toSaved } from './saved-map'
import { BUILT_IN_ZONE_IDS, customZoneKey } from './zones'

const FIRE_KEY = customZoneKey({ name: 'Fire', color: '#ff8800' })
const EMPTY_HEX = newMapDoc({ kind: 'hex', cols: 4, rows: 3 })

const FULL: MapDoc = {
    name: 'Frontiers: Ep. 3',
    grid: { kind: 'hex', cols: 4, rows: 3 },
    colors: { background: '#f5f0e680', grid: '#d0c8b8' },
    tiles: new Map([
        [
            '0,0',
            {
                color: '#ff0000',
                height: 'half',
                lastNumber: 'half',
                name: 'Crate',
                object: 1,
            },
        ],
        [
            '-1,1',
            {
                color: '#00ff00',
                height: 'infinite',
                lastNumber: 7,
                footprint: 3,
                object: 2,
                stamped: true,
                border: { style: 'dashed', thickness: 'L', color: '#ffffff80' },
            },
        ],
        ['4,2', { color: '#00ff00', height: 10, lastNumber: 10, object: 3 }],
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
            name: 'Hab',
            border: { style: 'double', thickness: 'S' },
        },
        {
            id: 'b',
            color: '#00ff00',
            height: 'infinite',
            lastNumber: 'half',
            footprint: 5,
        },
    ],
    customZoneTypes: [
        { id: 'f', name: 'Fire', color: '#ff8800', stampSize: 3 },
    ],
    zoneStampSizes: { EZ: 4 },
}

/** The same map, from before objects said they were stamped */
const OLD_FULL: MapDoc = {
    ...FULL,
    tiles: new Map(
        [...FULL.tiles].map(([id, tile]) => [
            id,
            { ...tile, stamped: undefined },
        ]),
    ),
}

/** A map saved and loaded again, the way a file or browser storage holds it */
function reload(doc: MapDoc): MapDoc | undefined {
    return parseMap(JSON.stringify(toSaved(doc))).doc
}

function parsed(changes: Record<string, unknown>) {
    return parseMap(JSON.stringify({ ...toSaved(EMPTY_HEX), ...changes }))
}

describe('parseMap', () => {
    test('a map comes back exactly as it was', () => {
        expect(reload(FULL)).toEqual(FULL)
        expect(reload(EMPTY_HEX)).toEqual(EMPTY_HEX)
    })

    test('a map with every type deleted keeps its empty legend', () => {
        expect(reload({ ...FULL, legend: [] })?.legend).toEqual([])
    })

    test('a newer version gets its own message, whatever else is in it', () => {
        for (const version of [SAVE_VERSION + 1, 999])
            expect(parsed({ version, grid: 'new' })).toEqual({
                problem: 'newerVersion',
            })
    })

    test('fields it doesn’t know are left behind', () => {
        const { doc } = parsed({
            extra: 'x',
            grid: { ...EMPTY_HEX.grid, extra: 'x' },
            tiles: [
                [
                    '0,0',
                    {
                        color: '#ff0000',
                        height: 2,
                        lastNumber: 2,
                        object: 1,
                        extra: 'x',
                    },
                ],
            ],
            zoneStampSizes: { EZ: 3, XZ: 2 },
        })
        expect(doc).toBeDefined()
        expect(doc?.zoneStampSizes).toEqual({ EZ: 3 })
        expect(JSON.stringify(doc && toSaved(doc))).not.toContain('extra')
    })

    test('names are trimmed and their accents joined, and colors are lowercase', () => {
        const { doc } = parsed({
            name: '  Cafe\u0301 ',
            tiles: [
                [
                    '0,0',
                    { color: '#FF00AA', height: 2, lastNumber: 2, object: 1 },
                ],
            ],
        })
        expect(doc?.name).toBe('Café')
        expect(doc?.tiles.get('0,0')?.color).toBe('#ff00aa')
    })

    test('∞ still goes back to its number after a reload', () => {
        const restored = reload(FULL)
        const piece = restored?.tiles.get('-1,1')
        const type = restored?.legend[1]
        if (!piece || !type) throw new Error('Expected both')
        expect(piece.height).toBe('infinite')
        expect(editHeight(piece, { by: -1 }).height).toBe(7)
        expect(editHeight(type, { by: -1 }).height).toBe('half')
    })

    test('the largest map the page can make fits in a file, with room to spare', () => {
        // Characters that take the most space in a file
        const name = (i: number): string =>
            `${'火'.repeat(MAX_NAME_LENGTH - 4)}${1000 + i}`
        const color = (i: number): string =>
            `#${i.toString(16).padStart(6, '0')}`
        const id = (i: number): string =>
            crypto.randomUUID().slice(0, -4) + (1000 + i)
        const grid = { kind: 'hex', cols: 50, rows: 50 } as const
        const cells = new Set<CellId>(gridFor(grid).cells.map(cellId))
        const fill = (i: number): TileFill => ({
            color: color(i),
            height: 'infinite',
            lastNumber: 'half',
            name: name(i),
            footprint: 5,
            border: { style: 'double', thickness: 'M', color: `${color(i)}80` },
        })
        const customs = Array.from(
            { length: MAX_PLACED_ZONES - BUILT_IN_ZONE_IDS.length },
            (_, i) => customZoneKey({ name: name(i), color: color(i) }),
        )
        const largest: MapDoc = {
            name: '火'.repeat(MAX_MAP_NAME_LENGTH),
            grid,
            colors: { background: color(0), grid: color(1) },
            tiles: new Map(
                [...cells].map((cell, i) => [
                    cell,
                    { ...fill(i), object: i + 1 },
                ]),
            ),
            zones: new Map(
                [...BUILT_IN_ZONE_IDS, ...customs].map((zone) => [zone, cells]),
            ),
            legend: Array.from({ length: MAX_LEGEND_TYPES }, (_, i) => ({
                ...fill(i),
                id: id(i),
                footprint: 'custom',
                shape: shapeFrom(
                    'hex',
                    gridFor({ kind: 'hex', cols: 9, rows: 10 })
                        .cells.slice(0, MAX_SHAPE_TILES)
                        .map(cellId),
                    { col: 12, row: 12 },
                ),
            })),
            customZoneTypes: Array.from(
                { length: MAX_CUSTOM_ZONE_TYPES },
                (_, i) => ({
                    id: id(i),
                    name: name(i),
                    color: color(i),
                    stampSize: 5,
                }),
            ),
            zoneStampSizes: Object.fromEntries(
                BUILT_IN_ZONE_IDS.map((zone) => [zone, 5]),
            ),
        }
        expect(reload(largest)).toEqual(largest)
        const { size } = new Blob([JSON.stringify(toSaved(largest))])
        expect(size).toBeGreaterThan(1_000_000)
        expect(size).toBeLessThan(MAX_FILE_BYTES * 0.7)
    })

    describe('from version 1', () => {
        const old = (changes: Record<string, unknown>) =>
            parseMap(
                JSON.stringify({
                    version: 1,
                    grid: { kind: 'hex', cols: 4, rows: 3 },
                    tiles: [],
                    zones: [],
                    legend: [],
                    customZoneTypes: [],
                    zoneStampSizes: {},
                    ...changes,
                }),
            ).doc
        const RED = { color: '#ff0000' }

        test('∞ goes back to 1, and other heights to themselves', () => {
            const type = { id: 'a', ...RED, footprint: 2 }
            const restored = old({
                tiles: [
                    ['0,0', { ...RED, height: 'infinite' }],
                    ['1,0', { ...RED, height: 6, name: 'Wall' }],
                ],
                legend: [{ ...type, height: 'infinite' }],
            })
            expect(restored?.tiles).toEqual(
                new Map([
                    [
                        '0,0',
                        {
                            ...RED,
                            height: 'infinite',
                            lastNumber: 1,
                            object: 1,
                        },
                    ],
                    [
                        '1,0',
                        {
                            ...RED,
                            height: 6,
                            lastNumber: 6,
                            name: 'Wall',
                            object: 2,
                        },
                    ],
                ]),
            )
            expect(restored?.legend).toEqual([
                { ...type, height: 'infinite', lastNumber: 1 },
            ])
            expect(restored?.name).toBe('Untitled map')
        })

        test('a piece saved as "Size 2" gets that footprint instead of the name', () => {
            const restored = old({
                tiles: [
                    ['0,0', { ...RED, height: 2, name: 'Size 2' }],
                    ['1,0', { ...RED, height: 'half', name: 'Size ½' }],
                    ['2,0', { ...RED, height: 3, name: 'Height 3' }],
                ],
            })
            expect(restored?.tiles.get('0,0')).toEqual({
                ...RED,
                height: 2,
                lastNumber: 2,
                footprint: 2,
                object: 1,
            })
            expect(restored?.tiles.get('1,0')?.footprint).toBe(1)
            expect(restored?.tiles.get('2,0')?.name).toBe('Height 3')
        })

        test('anything broken still rejects the whole map', () => {
            for (const tiles of [['x'], [null], [[1]], [['0,0', null]], 'x'])
                expect(old({ tiles })).toBeUndefined()
            expect(old({ legend: undefined })).toBeUndefined()
        })
    })

    // The page used to call object types the legend, and files still do. Written out, so that a
    // changed name in the code can't change it here too
    test('a file from before the legend was called Objects still loads, and saves the same way', () => {
        const file = {
            version: 3,
            name: 'Old map',
            grid: { kind: 'hex', cols: 4, rows: 3 },
            tiles: [
                [
                    '0,0',
                    {
                        color: '#ff0000',
                        height: 2,
                        lastNumber: 2,
                        name: 'Hab',
                        footprint: 2,
                    },
                ],
            ],
            zones: [['EZ', ['1,1']]],
            legend: [
                {
                    id: 'a',
                    color: '#ff0000',
                    height: 2,
                    lastNumber: 2,
                    name: 'Hab',
                    footprint: 2,
                },
            ],
            customZoneTypes: [],
            zoneStampSizes: { EZ: 2 },
        }
        const { doc } = parseMap(JSON.stringify(file))
        if (!doc) throw new Error('Expected a map')
        expect(doc.legend).toEqual(file.legend)
        expect(doc.tiles.get('0,0')?.name).toBe('Hab')
        expect(JSON.parse(JSON.stringify(toSaved(doc)))).toEqual({
            ...file,
            version: 8,
            tiles: file.tiles.map(([id, tile]) => [
                id,
                { ...Object(tile), object: 1 },
            ]),
            colors: { background: '#000000', grid: '#5b5f66' },
        })
    })

    test('heights below zero come back, and 0 or anything past −99 is refused', () => {
        const withHeight = (height: unknown) =>
            parsed({
                tiles: [
                    [
                        '0,0',
                        {
                            color: '#ff0000',
                            height,
                            lastNumber: height,
                            object: 1,
                        },
                    ],
                ],
            }).doc?.tiles.get('0,0')?.height
        for (const height of [-99, -2, -1, 'negativeHalf', 'half', 1, 99])
            expect(withHeight(height)).toBe(height)
        for (const height of [-100, -1.5, -0.5, 0, 100, '-2', '−2'])
            expect(withHeight(height)).toBeUndefined()
        // JSON can hold a negative zero
        const zero = JSON.stringify(toSaved(FULL)).replace(
            /"height":\d+,"lastNumber":\d+/,
            '"height":-0,"lastNumber":-0',
        )
        expect(parseMap(zero).problem).toBe('notAMap')
    })

    test.each([
        [2, 'Untitled map'],
        [4, FULL.name],
    ])(
        'version %i keeps everything, with solid objects and faint zones',
        (version, name) => {
            const { doc } = parseMap(
                JSON.stringify({
                    ...toSaved(FULL),
                    version,
                    name: version === 2 ? undefined : name,
                }),
            )
            const faintKey = customZoneKey({ name: 'Fire', color: '#ff88001a' })
            expect(doc).toEqual({
                ...OLD_FULL,
                name,
                colors: DEFAULT_MAP_COLORS,
                zones: new Map(
                    [...FULL.zones].map(([zone, cells]) => [
                        zone === FIRE_KEY ? faintKey : zone,
                        cells,
                    ]),
                ),
                customZoneTypes: FULL.customZoneTypes.map((type) => ({
                    ...type,
                    color: `${type.color}1a`,
                })),
            })
            expect(FULL.zones.has(FIRE_KEY)).toBe(true)
        },
    )

    test('a map without a name is untitled', () => {
        const text = JSON.stringify({ ...toSaved(FULL), name: ' ' })
        expect(parseMap(text).doc?.name).toBe('Untitled map')
    })

    test('a file from before maps had colors gets the usual ones', () => {
        const { colors, ...rest } = toSaved(FULL)
        expect(colors).not.toEqual(DEFAULT_MAP_COLORS)
        for (const old of [rest, { ...rest, colors }]) {
            const { doc } = parseMap(JSON.stringify({ ...old, version: 5 }))
            expect(doc).toEqual({ ...OLD_FULL, colors: DEFAULT_MAP_COLORS })
        }
        // One that says it has them has to
        expect(parseMap(JSON.stringify(rest)).problem).toBe('notAMap')
    })

    test.each([5, 6])(
        'version %i with a flipped type loads, and saves without it',
        (version) => {
            const saved = toSaved({ ...FULL, colors: DEFAULT_MAP_COLORS })
            const legend = saved.legend.map((type, i) => ({
                ...type,
                flipped: i === 0,
            }))
            const text = JSON.stringify({ ...saved, version, legend })
            const { doc } = parseMap(text)
            if (!doc) throw new Error('Expected a map')
            expect(doc).toEqual({ ...OLD_FULL, colors: DEFAULT_MAP_COLORS })
            expect(JSON.stringify(toSaved(doc))).not.toContain('flipped')
        },
    )

    describe('objects', () => {
        const LOOK = { color: '#ff0000', height: 2, lastNumber: 2 }
        const square = (changes: Record<string, unknown>) =>
            parsed({ grid: { kind: 'square', cols: 5, rows: 5 }, ...changes })
        const sizes = (doc: MapDoc | undefined): number[] =>
            doc ? mapObjects(doc).map(({ cells }) => cells.size) : []

        test('two that touch and look the same stay two', () => {
            const tiles = [
                ['0,0', { ...LOOK, object: 1 }],
                ['1,0', { ...LOOK, object: 2 }],
                ['2,0', { ...LOOK, object: 2 }],
            ]
            const { doc } = square({ tiles })
            if (!doc) throw new Error('Expected a map')
            expect(sizes(doc)).toEqual([1, 2])
            expect(reload(doc)).toEqual(doc)
        })

        test.each([1, 2, 3, 4, 5, 6, 7])(
            'in version %i, touching tiles that look the same are one',
            (version) => {
                const ids = ['0,0', '1,0', '1,1', '3,0', '4,0', '4,4']
                const look = (id: string) =>
                    id === '4,0' ? { ...LOOK, height: 3, lastNumber: 3 } : LOOK
                const { doc } = square({
                    version,
                    // Stamped is only from version 8 on
                    tiles: ids.map((id) => [
                        id,
                        { ...look(id), stamped: true },
                    ]),
                })
                if (!doc) throw new Error('Expected a map')
                expect(mapObjects(doc).map(({ cells }) => [...cells])).toEqual([
                    ['0,0', '1,0', '1,1'],
                    ['3,0'],
                    ['4,0'],
                    ['4,4'],
                ])
                expect(reload(doc)).toEqual(doc)
                // They all count as drawn
                for (const tile of doc.tiles.values())
                    expect(tile).not.toHaveProperty('stamped')
            },
        )

        test('numbers start from 1 again in the file', () => {
            const doc: MapDoc = {
                ...EMPTY_HEX,
                tiles: new Map([
                    ['0,0', { ...LOOK, object: 9000 }],
                    ['1,0', { ...LOOK, object: 9000 }],
                    ['2,0', { ...LOOK, object: 12 }],
                ]),
            }
            const numbers = [...(reload(doc)?.tiles.values() ?? [])].map(
                ({ object }) => object,
            )
            expect(numbers).toEqual([1, 1, 2])
        })
    })

    test('opacity comes back exactly, for objects and zones', () => {
        const hazy = customZoneKey({ name: 'Smoke', color: '#88888880' })
        const map: MapDoc = {
            ...FULL,
            tiles: new Map([
                [
                    '0,0',
                    { color: '#ff000080', height: 2, lastNumber: 2, object: 1 },
                ],
                [
                    '1,0',
                    { color: '#ff000000', height: 2, lastNumber: 2, object: 2 },
                ],
            ]),
            zones: new Map([[hazy, new Set<CellId>(['0,0'])]]),
        }
        expect(parseMap(JSON.stringify(toSaved(map))).doc).toEqual(map)
    })
})
