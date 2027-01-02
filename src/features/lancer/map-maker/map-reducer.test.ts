import { describe, expect, test } from 'vitest'
import { cellId, parseCellId } from '@/lib/grid/cells'
import type { CellId } from '@/lib/grid/types'
import { mapObjects, zoneAreas } from './derive'
import { MAX_UNDO_STEPS } from './history'
import {
    mapReducer,
    EMPTY_STATE,
    type MapAction,
    type MapState,
} from './map-reducer'
import {
    DEFAULT_LEGEND,
    DEFAULT_MAP_COLORS,
    hasContent,
    isDefaultLegend,
    type GridSize,
    type Border,
    type Height,
    type CustomZoneType,
    type LegendType,
    type MapDoc,
    type NumberedHeight,
    type PlacedTile,
    type TileFill,
} from './map-state'
import { titleOf } from './map-text'
import type { ColorChange } from './palette'
import { customZoneKey } from './zones'

const RED: TileFill = {
    color: '#ff0000',
    height: 2,
    lastNumber: 2,
    name: 'Wall',
}
const BLUE: TileFill = { color: '#0000ff', height: 1, lastNumber: 1 }
const FIRE = { name: 'Fire', color: '#ff8800' }
const FIRE_KEY = customZoneKey(FIRE)

const TOWER: LegendType = {
    id: 'tower',
    color: '#b4acfa',
    height: 3,
    lastNumber: 3,
    footprint: 3,
}

function start(
    grid: GridSize = { kind: 'square', cols: 6, rows: 6 },
): MapState {
    return mapReducer(EMPTY_STATE, { type: 'newMap', grid })
}

function after(state: MapState, ...actions: MapAction[]): MapState {
    return actions.reduce(mapReducer, state)
}

function docOf({ doc }: MapState): MapDoc {
    if (!doc) throw new Error('Expected a map')
    return doc
}

// Just what's on the map, for comparing before and after an undo
function content(state: MapState) {
    const { grid, colors, tiles, zones } = docOf(state)
    return { grid, colors, tiles, zones }
}

/** As Draw does, which joins the drawn objects it touches */
const paint = (fill: TileFill, ...cells: CellId[]): MapAction => ({
    type: 'paintTiles',
    fill,
    cells,
    merges: 'drawn',
})
const stamp = (fill: TileFill, ...cells: CellId[]): MapAction => ({
    type: 'paintTiles',
    fill,
    cells,
    stamped: true,
})
/** What's on each tile, without which object it's part of */
const looks = ({ tiles }: Pick<MapDoc, 'tiles'>): Map<CellId, TileFill> =>
    new Map(
        [...tiles].map(([id, { object, ...fill }]) => {
            expect(object).toBeGreaterThan(0)
            return [id, { ...fill, stamped: undefined }]
        }),
    )
const zone = (
    key: 'OZ' | 'EZ' | typeof FIRE_KEY,
    ...cells: CellId[]
): MapAction => ({
    type: 'paintZone',
    zone: key,
    cells,
})
const objectSizes = (state: MapState): number[] =>
    mapObjects(docOf(state)).map(({ cells }) => cells.size)

describe('before there is a map', () => {
    test('nothing but making or loading one does anything', () => {
        expect(after(EMPTY_STATE, paint(RED, '0,0'), { type: 'undo' })).toBe(
            EMPTY_STATE,
        )
    })
})

describe('new map', () => {
    const grid: GridSize = { kind: 'hex', cols: 10, rows: 8 }

    test('the first one is empty, with the default legend', () => {
        const doc = docOf(start(grid))
        expect(doc.grid).toEqual(grid)
        expect(hasContent(doc)).toBe(false)
        expect(isDefaultLegend(doc)).toBe(true)
    })

    test('a later one keeps the legend, zone types, and stamp sizes, and clears the rest', () => {
        const before = after(
            start(),
            { type: 'addLegendType', legendType: TOWER },
            {
                type: 'addCustomZoneType',
                zoneType: { id: 'f', ...FIRE, stampSize: 3 },
            },
            { type: 'setZoneStampSize', zone: 'EZ', size: 4 },
            paint(RED, '0,0'),
            zone('EZ', '1,1'),
        )
        const made = after(before, { type: 'newMap', grid })
        const doc = docOf(made)
        expect(hasContent(doc)).toBe(false)
        expect(doc.legend).toEqual([...DEFAULT_LEGEND, TOWER])
        expect(doc.customZoneTypes).toEqual([
            { id: 'f', ...FIRE, stampSize: 3 },
        ])
        expect(doc.zoneStampSizes).toEqual({ EZ: 4 })
        expect(after(made, { type: 'undo' })).toBe(made)
    })
})

describe('hasContent', () => {
    test('is true with only objects or only zones, until they’re gone', () => {
        const painted = after(start(), paint(RED, '0,0'))
        const zoned = after(start(), zone('OZ', '0,0'))
        expect(hasContent(docOf(painted))).toBe(true)
        expect(hasContent(docOf(zoned))).toBe(true)
        const erased = after(zoned, {
            type: 'eraseZone',
            zone: 'OZ',
            cells: ['0,0'],
        })
        expect(hasContent(docOf(erased))).toBe(false)
    })
})

describe('loading a map', () => {
    test('replaces everything, legend included, and clears undo', () => {
        const file = docOf(
            after(
                start(),
                { type: 'addLegendType', legendType: TOWER },
                paint(BLUE, '2,2'),
            ),
        )
        const loaded = after(start(), paint(RED, '0,0'), {
            type: 'loadMap',
            doc: file,
        })
        expect(loaded.doc).toBe(file)
        expect(after(loaded, { type: 'undo' })).toBe(loaded)
    })
})

describe('naming a map', () => {
    test('it stays through undo, and a new map is untitled', () => {
        const undone = after(
            start(),
            paint(RED, '0,0'),
            { type: 'renameMap', name: 'Ep. 3' },
            { type: 'undo' },
        )
        expect(docOf(undone).name).toBe('Ep. 3')
        expect(docOf(undone).tiles.size).toBe(0)
        const grid = docOf(undone).grid
        expect(docOf(after(undone, { type: 'newMap', grid })).name).toBe(
            'Untitled map',
        )
    })
})

describe('painting', () => {
    test('newest wins, only on the tiles it covers', () => {
        const { tiles } = docOf(
            after(start(), paint(RED, '0,0', '1,0', '2,0'), paint(BLUE, '1,0')),
        )
        expect(tiles.get('0,0')).toMatchObject(RED)
        expect(tiles.get('1,0')).toMatchObject(BLUE)
        expect(tiles.get('2,0')).toMatchObject(RED)
    })

    test('leaves out tiles that are off the map', () => {
        const state = after(
            start(),
            paint(RED, '5,5', '6,5', '-1,1'),
            zone('OZ', '0,0', '9,9'),
        )
        expect([...docOf(state).tiles.keys()]).toEqual(['5,5'])
        expect([...(docOf(state).zones.get('OZ') ?? [])]).toEqual(['0,0'])
    })

    test('works on the half hexes', () => {
        const state = after(
            start({ kind: 'hex', cols: 4, rows: 3 }),
            paint(RED, '-1,1', '4,0'),
        )
        expect(docOf(state).tiles.size).toBe(2)
    })
})

describe('erasing', () => {
    test('everything: removes any object and every zone, only on those tiles', () => {
        const { tiles, zones } = docOf(
            after(
                start(),
                paint(RED, '0,0'),
                paint(BLUE, '1,0'),
                zone('OZ', '0,0', '5,5'),
                zone(FIRE_KEY, '0,0', '1,0'),
                {
                    type: 'eraseTiles',
                    cells: ['0,0', '1,0'],
                },
            ),
        )
        expect(tiles.size).toBe(0)
        expect([...zones]).toEqual([['OZ', new Set(['5,5'])]])
    })

    test('zones: removes only that type, and leaves objects', () => {
        const { tiles, zones } = docOf(
            after(
                start(),
                paint(RED, '0,0'),
                zone('OZ', '0,0'),
                zone('EZ', '0,0', '1,0'),
                {
                    type: 'eraseZone',
                    zone: 'EZ',
                    cells: ['0,0'],
                },
            ),
        )
        expect(tiles.size).toBe(1)
        expect(zones).toEqual(
            new Map([
                ['OZ', new Set(['0,0'])],
                ['EZ', new Set(['1,0'])],
            ]),
        )
    })

    test('a custom zone only matches the same name and color', () => {
        const recolored = customZoneKey({ ...FIRE, color: '#ff0000' })
        const state = after(start(), zone(FIRE_KEY, '0,0'))
        expect(
            after(state, {
                type: 'eraseZone',
                zone: recolored,
                cells: ['0,0'],
            }),
        ).toBe(state)
    })
})

describe('objects', () => {
    /** Each object's tiles */
    const objectsIn = (state: MapState): CellId[][] =>
        mapObjects(docOf(state)).map(({ cells }) => [...cells].sort())
    const begin: MapAction = { type: 'beginStep', kind: 'draw' }
    const end: MapAction = { type: 'endStep' }

    test('stamping beside one that looks the same makes another', () => {
        const state = after(start(), stamp(RED, '0,0'), stamp(RED, '1,0'))
        expect(objectsIn(state)).toEqual([['0,0'], ['1,0']])
    })

    test('drawing joins every drawn object it touches that looks the same', () => {
        const state = after(
            start(),
            paint(RED, '0,0'),
            paint(RED, '2,0'),
            paint(BLUE, '1,1'),
            paint(RED, '1,3'),
            paint(RED, '1,0'),
        )
        expect(objectsIn(state)).toEqual([
            ['0,0', '1,0', '2,0'],
            ['1,1'],
            ['1,3'],
        ])
    })

    describe('stamped ones', () => {
        const stampedIn = (state: MapState): CellId[] =>
            [...docOf(state).tiles]
                .filter(([, { stamped }]) => stamped)
                .map(([id]) => id)
                .sort()
        const stroke = (...cells: CellId[]): MapAction[] => [
            begin,
            ...cells.map((id) => paint(RED, id)),
            end,
        ]

        test('a stroke between two of them leaves three', () => {
            const state = after(
                start(),
                stamp(RED, '0,0'),
                stamp(RED, '3,0'),
                ...stroke('1,0', '2,0'),
            )
            expect(objectsIn(state).sort()).toEqual([
                ['0,0'],
                ['1,0', '2,0'],
                ['3,0'],
            ])
            expect(stampedIn(state)).toEqual(['0,0', '3,0'])
        })

        test('a stroke touching both kinds joins only the drawn one', () => {
            const state = after(
                start(),
                paint(RED, '0,0'),
                stamp(RED, '2,0'),
                ...stroke('1,0'),
            )
            expect(objectsIn(state)).toEqual([['0,0', '1,0'], ['2,0']])
            // What they became is still a drawn one
            const more = after(state, paint(RED, '0,1'))
            expect(objectsIn(more)).toEqual([['0,0', '0,1', '1,0'], ['2,0']])
        })

        test('pasting or moving a drawn one makes it stamped, until that’s undone', () => {
            const drawn = after(start(), paint(RED, '0,0'))
            const { tiles } = docOf(drawn)
            const landed = new Map([...tiles].map(([, tile]) => ['3,0', tile]))
            const there = { tiles: landed as MapDoc['tiles'], zones: new Map() }
            const pasted = after(drawn, { type: 'paste', ...there })
            expect(stampedIn(pasted)).toEqual(['3,0'])
            const part = (id: CellId) =>
                [{ layer: 'object', cells: new Set([id]) }] as const
            const moved = after(drawn, {
                type: 'move',
                parts: part('0,0'),
                landed: part('3,0'),
                ...there,
            })
            expect(stampedIn(moved)).toEqual(['3,0'])
            for (const state of [pasted, moved]) {
                const beside = after(state, paint(RED, '2,0'))
                expect(objectsIn(beside)).toContainEqual(['2,0'])
                expect(stampedIn(after(state, { type: 'undo' }))).toEqual([])
            }
        })

        test('editing one, or cutting it up, leaves it stamped', () => {
            const state = after(
                start(),
                stamp(RED, '0,0', '1,0', '2,0'),
                {
                    type: 'editTiles',
                    cells: ['0,0', '1,0', '2,0'],
                    changes: { color: BLUE.color },
                },
                { type: 'eraseTiles', cells: ['1,0'] },
            )
            expect(stampedIn(state)).toEqual(['0,0', '2,0'])
        })

        test('everything joins when told to, and is stamped if any of it was', () => {
            const all = (action: MapAction): MapAction =>
                action.type === 'paintTiles'
                    ? { ...action, merges: 'all' }
                    : action
            const both = after(start(), paint(RED, '0,0'), stamp(RED, '2,0'))
            for (const action of [paint(RED, '1,0'), stamp(RED, '1,0')]) {
                const joined = after(both, all(action))
                expect(objectSizes(joined)).toEqual([3])
                expect(stampedIn(joined)).toHaveLength(3)
            }
            const drawn = after(start(), paint(RED, '0,0'))
            expect(stampedIn(after(drawn, all(paint(RED, '1,0'))))).toEqual([])
        })
    })

    test('a stroke is one object, even when it doesn’t join others', () => {
        const state = after(
            start(),
            stamp(RED, '0,1'),
            begin,
            stamp(RED, '0,0'),
            stamp(RED, '2,0'),
            stamp(RED, '1,0', '2,0'),
            end,
            begin,
            stamp(RED, '3,0'),
            end,
        )
        expect(objectsIn(state)).toEqual([
            ['0,1'],
            ['0,0', '1,0', '2,0'],
            ['3,0'],
        ])
    })

    test('a stroke over part of one that looks the same takes those tiles', () => {
        const state = after(
            start(),
            stamp(RED, '0,0', '1,0', '2,0'),
            begin,
            stamp(RED, '1,0'),
            stamp(RED, '1,1'),
            end,
        )
        expect(objectsIn(state).sort()).toEqual([
            ['0,0'],
            ['1,0', '1,1'],
            ['2,0'],
        ])
    })

    test.each<[string, MapAction]>([
        ['erasing', { type: 'eraseTiles', cells: ['1,0'] }],
        ['deleting', { type: 'deleteTiles', cells: ['1,0'] }],
        ['stamping over', stamp(BLUE, '1,0')],
    ])('%s the middle of one leaves two', (_, action) => {
        const whole = after(start(), paint(RED, '0,0', '1,0', '2,0'))
        const cut = after(whole, action)
        const red = objectsIn(cut).filter(([id]) => id !== '1,0')
        expect(red).toEqual([['0,0'], ['2,0']])
        const numbers = ['0,0', '2,0'].map(
            (id) => docOf(cut).tiles.get(id as CellId)?.object,
        )
        expect(new Set(numbers).size).toBe(2)
        // Filling the gap again only joins them when it merges
        expect(objectSizes(after(cut, stamp(RED, '1,0')))).toHaveLength(3)
        expect(objectSizes(after(cut, paint(RED, '1,0')))).toEqual([3])

        const undone = after(cut, { type: 'undo' })
        expect(content(undone)).toEqual(content(whole))
        expect(content(after(undone, { type: 'redo' }))).toEqual(content(cut))
    })

    test('losing part of one to a smaller map leaves two', () => {
        // A U, which loses its base
        const state = after(
            start({ kind: 'square', cols: 3, rows: 2 }),
            stamp(RED, '0,0', '2,0', '0,1', '1,1', '2,1'),
            {
                type: 'resize',
                change: { top: 0, bottom: -1, left: 0, right: 0 },
            },
        )
        expect(objectsIn(state)).toEqual([['0,0'], ['2,0']])
    })

    test('undoing a merge brings both back', () => {
        const two = after(start(), paint(RED, '0,0'), paint(RED, '2,0'))
        const merged = after(two, paint(RED, '1,0'))
        expect(objectSizes(merged)).toEqual([3])
        expect(content(after(merged, { type: 'undo' }))).toEqual(content(two))
    })

    test('recoloring part of one makes it another', () => {
        const state = after(start(), stamp(RED, '0,0', '1,0', '2,0'), {
            type: 'editTiles',
            cells: ['2,0'],
            changes: { color: '#00ff00' },
        })
        expect(objectsIn(state)).toEqual([['0,0', '1,0'], ['2,0']])
    })

    test('a border is changed on its own, and undo takes it back', () => {
        const plain = after(
            start(),
            stamp(RED, '0,0', '1,0'),
            stamp(RED, '2,0'),
        )
        const edit = (border?: Border): MapAction => ({
            type: 'editTiles',
            cells: ['0,0', '1,0'],
            changes: { border },
        })
        const double: Border = { style: 'double', thickness: 'M' }
        const bordered = after(plain, edit(double))
        const bordersIn = (state: MapState) =>
            mapObjects(docOf(state)).map(({ border }) => border)
        expect(bordersIn(bordered)).toEqual([double, undefined])
        expect(objectSizes(bordered)).toEqual([2, 1])
        expect(content(after(bordered, { type: 'undo' }))).toEqual(
            content(plain),
        )
        // The same border again changes nothing
        expect(after(bordered, edit({ ...double }))).toBe(bordered)
        const color = '#FFFFFF'
        expect(bordersIn(after(bordered, edit({ ...double, color })))).toEqual([
            { ...double, color: '#ffffff' },
            undefined,
        ])
        const cleared = after(bordered, edit())
        expect(content(cleared)).toEqual(content(plain))
    })

    test('joining an object keeps that object’s border, all the way around', () => {
        const dashed: Border = { style: 'dashed', thickness: 'S' }
        const solid: Border = { style: 'solid', thickness: 'L' }
        const state = after(
            start(),
            paint({ ...RED, border: dashed }, '0,0', '1,0'),
            paint(RED, '3,0'),
            paint({ ...RED, border: solid }, '2,0'),
        )
        const objects = mapObjects(docOf(state))
        expect(objects).toHaveLength(1)
        expect(objects[0].border).toEqual(dashed)
        // On its own, it has the type's
        const alone = after(start(), paint({ ...RED, border: solid }, '2,0'))
        expect(mapObjects(docOf(alone))[0].border).toEqual(solid)
    })

    test('stamping the same thing in the same spot adds no undo step', () => {
        const once = after(start(), stamp(RED, '0,0', '1,0'))
        expect(after(once, stamp(RED, '0,0', '1,0'))).toBe(once)
    })
})

describe('editing placed pieces', () => {
    test('a picked opacity keeps each color, and a picked color keeps each opacity', () => {
        const painted = after(
            start(),
            { type: 'paintTiles', cells: ['0,0'], fill: RED },
            {
                type: 'paintTiles',
                cells: ['2,0'],
                fill: { ...BLUE, color: '#0000ff33' },
            },
        )
        const colors = (state: MapState): unknown[] =>
            ['0,0', '2,0'].map(
                (id) =>
                    [...docOf(state).tiles].find(([tile]) => tile === id)?.[1]
                        .color,
            )
        const cells: CellId[] = ['0,0', '2,0']
        const faded = after(painted, {
            type: 'editTiles',
            cells,
            changes: { opacity: 0.5 },
        })
        expect(colors(faded)).toEqual(['#ff000080', '#0000ff80'])
        const recolored = after(painted, {
            type: 'editTiles',
            cells,
            changes: { color: '#00ff00' },
        })
        expect(colors(recolored)).toEqual(['#00ff00', '#00ff0033'])
    })

    test('the same color at another opacity is another object', () => {
        const state = after(
            start(),
            { type: 'paintTiles', cells: ['0,0', '1,0'], fill: RED },
            {
                type: 'editTiles',
                cells: ['1,0'],
                changes: { opacity: 0.5 },
            },
        )
        expect(mapObjects(docOf(state))).toHaveLength(2)
        // Looking the same again doesn't put them back together
        const back = after(state, {
            type: 'editTiles',
            cells: ['1,0'],
            changes: { opacity: 1 },
        })
        expect(mapObjects(docOf(back))).toHaveLength(2)
    })

    test('matching a neighbor doesn’t merge with it', () => {
        const state = after(
            start(),
            paint(RED, '0,0', '1,0'),
            paint(BLUE, '2,0'),
        )
        expect(objectSizes(state)).toEqual([2, 1])
        const { color } = RED
        const edited = after(
            state,
            { type: 'editTiles', cells: ['2,0'], changes: { color } },
            {
                type: 'editHeights',
                edits: [{ cells: ['2,0'], height: 2, lastNumber: 2 }],
            },
        )
        expect(objectSizes(edited)).toEqual([2, 1])
    })

    test('a height below zero only joins the same one', () => {
        const low: TileFill = { ...RED, height: -2, lastNumber: -2 }
        const state = after(
            start(),
            paint(RED, '0,0'),
            paint(low, '1,0', '2,0'),
            paint({ ...low, height: -3, lastNumber: -3 }, '3,0'),
        )
        expect(objectSizes(state)).toEqual([1, 2, 1])
    })

    test('several objects can each get their own height', () => {
        const state = after(
            start(),
            paint(RED, '0,0', '1,0'),
            paint(BLUE, '3,0'),
            {
                type: 'editHeights',
                edits: [
                    {
                        cells: ['0,0', '1,0'],
                        height: 'infinite',
                        lastNumber: 4,
                    },
                    {
                        cells: ['3,0', '3,3'],
                        height: 'half',
                        lastNumber: 'half',
                    },
                ],
            },
        )
        const heights = [...docOf(state).tiles].map(
            ([id, { height, lastNumber }]) => [id, height, lastNumber],
        )
        expect(heights).toEqual([
            ['0,0', 'infinite', 4],
            ['1,0', 'infinite', 4],
            ['3,0', 'half', 'half'],
        ])
    })

    test('a stamped piece goes by its size only while its height matches, both ways', () => {
        const height = (value: NumberedHeight): MapAction => ({
            type: 'editHeights',
            edits: [{ cells: ['0,0'], height: value, lastNumber: value }],
        })
        const title = (state: MapState): string => {
            const { grid, tiles } = docOf(state)
            const [object] = mapObjects({ grid, tiles })
            return titleOf(object)
        }
        // Stamped at height 1 with the 3-hex triangle
        const stamped = after(start(), paint({ ...BLUE, footprint: 2 }, '0,0'))
        expect(title(stamped)).toBe('Height 1')
        const raised = after(stamped, height(2))
        expect(title(raised)).toBe('Size 2')
        expect(title(after(raised, height(1)))).toBe('Height 1')
        // Drawn pieces have no footprint, and a typed name stays
        const drawn = after(start(), paint(BLUE, '0,0'), height(2))
        expect(title(drawn)).toBe('Height 2')
        const named = after(
            start(),
            paint({ ...BLUE, footprint: 2, name: 'Tower' }, '0,0'),
            height(2),
        )
        expect(title(named)).toBe('Tower')
    })

    test('an empty name removes it, and empty tiles stay empty', () => {
        const { tiles } = docOf(
            after(start(), paint(RED, '0,0'), {
                type: 'editTiles',
                cells: ['0,0', '1,0'],
                changes: { name: '' },
            }),
        )
        expect(looks({ tiles })).toEqual(
            new Map([['0,0', { color: '#ff0000', height: 2, lastNumber: 2 }]]),
        )
    })

    test('capital letters in a color make no difference', () => {
        const state = after(
            start(),
            paint(RED, '0,0'),
            paint({ ...RED, color: '#FF0000' }, '1,0'),
        )
        expect(objectSizes(state)).toEqual([2])
    })

    test('a custom zone area changes on its own', () => {
        // Two separate Fire areas. Only the first is edited
        const state = after(start(), zone(FIRE_KEY, '0,0', '1,0', '4,4'), {
            type: 'editZone',
            zone: FIRE_KEY,
            cells: ['0,0', '1,0'],
            changes: { name: 'Smoke' },
        })
        const smoke = customZoneKey({ ...FIRE, name: 'Smoke' })
        expect(docOf(state).zones).toEqual(
            new Map([
                [FIRE_KEY, new Set(['4,4'])],
                [smoke, new Set(['0,0', '1,0'])],
            ]),
        )
    })

    test('a custom zone edited to match its neighbor merges with it', () => {
        const smoke = customZoneKey({ ...FIRE, name: 'Smoke' })
        const state = after(
            start(),
            zone(FIRE_KEY, '0,0'),
            { type: 'paintZone', zone: smoke, cells: ['1,0'] },
            {
                type: 'editZone',
                zone: smoke,
                cells: ['1,0'],
                changes: { name: 'Fire' },
            },
        )
        expect(zoneAreas(docOf(state))).toEqual([
            { zone: FIRE_KEY, cells: new Set(['0,0', '1,0']) },
        ])
    })

    test('passing through another zone’s color while picking one leaves that zone alone', () => {
        const other = customZoneKey({ ...FIRE, color: '#00ff00' })
        const color = (value: string): MapAction => ({
            type: 'editZone',
            zone: FIRE_KEY,
            cells: ['0,0'],
            changes: { color: value },
            group: 'picker',
        })
        const state = after(
            start(),
            zone(FIRE_KEY, '0,0'),
            { type: 'paintZone', zone: other, cells: ['0,0', '1,0'] },
            color('#00ff00'),
            color('#0000ff'),
        )
        expect(docOf(state).zones).toEqual(
            new Map([
                [other, new Set(['0,0', '1,0'])],
                [
                    customZoneKey({ ...FIRE, color: '#0000ff' }),
                    new Set(['0,0']),
                ],
            ]),
        )
    })

    test('built-in zones can’t be edited', () => {
        const state = after(start(), zone('OZ', '0,0'))
        expect(
            after(state, {
                type: 'editZone',
                zone: 'OZ',
                cells: ['0,0'],
                changes: { name: 'Mine' },
            }),
        ).toBe(state)
    })
})

describe('undo and redo', () => {
    const base = after(
        start({ kind: 'hex', cols: 6, rows: 6 }),
        paint(RED, '1,1', '2,1', '-1,1'),
        zone('OZ', '1,1', '2,1'),
        zone(FIRE_KEY, '3,3', '4,3'),
    )
    const none = { top: 0, right: 0, bottom: 0, left: 0 }

    const steps: [string, MapAction][] = [
        ['stamping', paint(BLUE, '2,1', '3,1')],
        ['erasing everything', { type: 'eraseTiles', cells: ['1,1'] }],
        [
            'editing an object',
            {
                type: 'editTiles',
                cells: ['1,1'],
                changes: { color: '#123456' },
            },
        ],
        [
            'changing a height',
            {
                type: 'editHeights',
                edits: [{ cells: ['1,1'], height: 5, lastNumber: 5 }],
            },
        ],
        ['deleting tiles', { type: 'deleteTiles', cells: ['1,1', '2,1'] }],
        ['stamping a zone', zone('EZ', '0,0', '1,1')],
        ['erasing a zone', { type: 'eraseZone', zone: 'OZ', cells: ['1,1'] }],
        [
            'deleting a zone',
            { type: 'deleteZone', zone: 'OZ', cells: ['1,1', '2,1'] },
        ],
        [
            'editing a custom zone',
            {
                type: 'editZone',
                zone: FIRE_KEY,
                cells: ['3,3'],
                changes: { name: 'Ice' },
            },
        ],
        [
            'changing the background',
            {
                type: 'editMapColors',
                changes: { background: { color: '#ffffff', opacity: 0.5 } },
            },
        ],
        [
            'changing the grid color',
            { type: 'editMapColors', changes: { grid: { color: '#ff0000' } } },
        ],
        [
            'growing the map',
            { type: 'resize', change: { ...none, left: 2, top: 2 } },
        ],
        [
            'shifting the map',
            { type: 'resize', change: { ...none, top: 1, shift: 'left' } },
        ],
        [
            'cutting the map',
            { type: 'resize', change: { ...none, right: -4, bottom: -3 } },
        ],
    ]

    test.each(steps)('%s', (_, action) => {
        const changed = after(base, action)
        expect(content(changed)).not.toEqual(content(base))
        const undone = after(changed, { type: 'undo' })
        expect(content(undone)).toEqual(content(base))
        const redone = after(undone, { type: 'redo' })
        expect(content(redone)).toEqual(content(changed))
        // And once more, to check that redoing left a working undo step
        expect(content(after(redone, { type: 'undo' }))).toEqual(content(base))
    })

    test('go back through several steps in order', () => {
        const actions = steps.map(([, action]) => action)
        const states = actions.reduce<MapState[]>(
            (all, action) => [...all, mapReducer(all[all.length - 1], action)],
            [base],
        )
        let state = states[states.length - 1]
        for (const expected of states.toReversed().slice(1)) {
            // Some of these actions change nothing by the time they run, and add no step
            if (state.history.past.length === expected.history.past.length)
                continue
            state = after(state, { type: 'undo' })
            expect(content(state)).toEqual(content(expected))
        }
        expect(content(state)).toEqual(content(base))
    })

    test('a new change clears what was left to redo', () => {
        const state = after(
            base,
            paint(BLUE, '0,0'),
            { type: 'undo' },
            paint(RED, '0,0'),
        )
        expect(after(state, { type: 'redo' })).toBe(state)
    })

    test('a change that does nothing adds no step', () => {
        expect(after(base, paint(RED, '1,1'))).toBe(base)
        expect(after(base, { type: 'eraseTiles', cells: ['5,5'] })).toBe(base)
        expect(after(base, { type: 'resize', change: none })).toBe(base)
    })

    describe('map colors', () => {
        const background = (
            change: ColorChange,
            group = 'background 1',
        ): MapAction => ({
            type: 'editMapColors',
            changes: { background: change },
            group,
        })

        test('everything tried in one go is one step, and the next go is another', () => {
            const tried = after(
                base,
                background({ color: '#112233' }),
                background({ color: '#445566' }),
                background({ color: '#445566', opacity: 0.5 }),
            )
            expect(docOf(tried).colors).toEqual({
                background: '#44556680',
                grid: '#5b5f66',
            })
            expect(content(after(tried, { type: 'undo' }))).toEqual(
                content(base),
            )
            const again = after(
                tried,
                background({ color: '#ffffff' }, 'background 2'),
            )
            expect(docOf(again).colors.background).toBe('#ffffff80')
            expect(content(after(again, { type: 'undo' }))).toEqual(
                content(tried),
            )
        })

        test('coming back around to the old color leaves no step', () => {
            const back = after(
                base,
                background({ color: '#112233' }),
                background({ color: '#000000' }),
            )
            expect(back.history.past).toEqual(base.history.past)
            expect(docOf(back).colors).toEqual(docOf(base).colors)
        })

        test('a new map starts in the default colors', () => {
            const { doc } = after(base, background({ color: '#ffffff' }), {
                type: 'newMap',
                grid: { kind: 'hex', cols: 3, rows: 3 },
            })
            expect(doc?.colors).toEqual(DEFAULT_MAP_COLORS)
        })
    })

    describe('edits in a row', () => {
        const height = (value: NumberedHeight, group?: string): MapAction => ({
            type: 'editHeights',
            edits: [{ cells: ['0,0'], height: value, lastNumber: value }],
            group,
        })
        const painted = after(start(), paint(BLUE, '0,0'))
        const heightOf = (state: MapState): Height | undefined =>
            docOf(state).tiles.get('0,0')?.height

        test('are one step while the group is the same', () => {
            const edited = after(painted, height(2, 'a'), height(3, 'a'))
            expect(edited.history.past).toHaveLength(2)
            const undone = after(edited, { type: 'undo' })
            expect(heightOf(undone)).toBe(1)
            expect(heightOf(after(undone, { type: 'redo' }))).toBe(3)
        })

        test('are separate steps in another group, or without one', () => {
            const other = after(painted, height(2, 'a'), height(3, 'b'))
            expect(heightOf(after(other, { type: 'undo' }))).toBe(2)
            const none = after(painted, height(2), height(3))
            expect(heightOf(after(none, { type: 'undo' }))).toBe(2)
        })

        test('start a new step after something else happens', () => {
            const state = after(
                painted,
                height(2, 'a'),
                paint(BLUE, '5,5'),
                height(3, 'a'),
            )
            expect(heightOf(after(state, { type: 'undo' }))).toBe(2)
        })

        test('leave no step if they end up where they began', () => {
            const state = after(painted, height(2, 'a'), height(1, 'a'))
            expect(content(state)).toEqual(content(painted))
            expect(state.history.past).toHaveLength(1)
        })
    })

    test('nothing to undo or redo changes nothing', () => {
        const state = start()
        expect(after(state, { type: 'undo' })).toBe(state)
        expect(after(state, { type: 'redo' })).toBe(state)
    })

    test('only the latest steps are kept', () => {
        const paints = Array.from({ length: MAX_UNDO_STEPS + 5 }, (_, i) =>
            paint(i % 2 ? BLUE : RED, '0,0'),
        )
        const full = after(start(), ...paints)
        const undone = after(
            full,
            ...paints.map((): MapAction => ({ type: 'undo' })),
        )
        expect(undone.history.future).toHaveLength(MAX_UNDO_STEPS)
        // The first 5 steps are gone, so the tile is still painted
        expect(docOf(undone).tiles.size).toBe(1)
    })
})

describe('strokes', () => {
    const begin: MapAction = { type: 'beginStep', kind: 'draw' }
    const end: MapAction = { type: 'endStep' }

    test('are one undo step, however many tiles they paint', () => {
        const before = after(start(), paint(BLUE, '1,0'))
        const drawn = after(
            before,
            begin,
            paint(RED, '0,0'),
            paint(RED, '1,0'),
            paint(RED, '2,0'),
            end,
        )
        expect(docOf(drawn).tiles.size).toBe(3)
        expect(drawn.history.past.map(({ kind }) => kind)).toEqual([
            'stamp',
            'draw',
        ])
        expect(content(after(drawn, { type: 'undo' }))).toEqual(content(before))
    })

    test('that end up changing nothing add no step', () => {
        const state = after(
            start(),
            begin,
            paint(RED, '0,0'),
            { type: 'eraseTiles', cells: ['0,0'] },
            end,
        )
        expect(state.history.past).toEqual([])
    })

    test('ignore undo until they end', () => {
        const state = after(
            start(),
            paint(BLUE, '5,5'),
            begin,
            paint(RED, '0,0'),
        )
        expect(after(state, { type: 'undo' })).toBe(state)
    })

    test('that never ended are kept when the next one starts', () => {
        const state = after(
            start(),
            begin,
            paint(RED, '0,0'),
            begin,
            paint(RED, '1,0'),
            end,
        )
        expect(state.history.past).toHaveLength(2)
    })
})

describe('legend and zone types', () => {
    const [firstDefault] = DEFAULT_LEGEND
    const { color, height, lastNumber } = firstDefault

    const SMOKE: CustomZoneType = {
        id: 's',
        name: 'Smoke',
        color: '#aabbcc1a',
        stampSize: 2,
    }
    const FIRE_TYPE: CustomZoneType = { id: 'f', ...FIRE, stampSize: 1 }
    const types = (state: MapState) => {
        const { legend, customZoneTypes, zoneStampSizes } = docOf(state)
        return { legend, customZoneTypes, zoneStampSizes }
    }
    const edit = (changes: Partial<LegendType>, group?: string): MapAction => ({
        type: 'editLegendType',
        id: firstDefault.id,
        changes,
        group,
    })

    const withTypes = after(
        start(),
        { type: 'addCustomZoneType', zoneType: FIRE_TYPE },
        paint(RED, '0,0'),
        zone(FIRE_KEY, '0,0'),
    )
    const typeSteps: [string, MapAction][] = [
        ['a type’s height', edit({ height: 4, lastNumber: 4 })],
        ['a type’s footprint', edit({ footprint: 3 })],
        ['a type’s angle', edit({ rotation: 60 })],
        ['a type’s color', edit({ color: '#112233' })],
        ['a type’s name', edit({ name: 'Hab' })],
        ['adding a type', { type: 'addLegendType', legendType: TOWER }],
        ['deleting a type', { type: 'removeLegendType', id: firstDefault.id }],
        ['loading types', { type: 'addLegendTypes', types: [TOWER] }],
        ['adding a zone', { type: 'addCustomZoneType', zoneType: SMOKE }],
        [
            'changing a zone',
            {
                type: 'editCustomZoneType',
                id: 'f',
                changes: { name: 'Ash', color: '#445566' },
            },
        ],
        ['deleting a zone', { type: 'removeCustomZoneType', id: 'f' }],
        [
            'a built-in zone’s footprint',
            { type: 'setZoneStampSize', zone: 'EZ', size: 3 },
        ],
        ['loading zones', { type: 'addCustomZoneTypes', types: [SMOKE] }],
        ['resetting', { type: 'resetLegend' }],
    ]

    test.each(typeSteps)('undo and redo cover %s', (_, action) => {
        const changed = after(withTypes, action)
        expect(types(changed)).not.toEqual(types(withTypes))
        expect(changed.history.past).toHaveLength(
            withTypes.history.past.length + 1,
        )
        const undone = after(changed, { type: 'undo' })
        expect(types(undone)).toEqual(types(withTypes))
        expect(types(after(undone, { type: 'redo' }))).toEqual(types(changed))
        // None of it touches the map
        for (const state of [changed, undone]) {
            expect(content(state)).toEqual(content(withTypes))
        }
    })

    test('undo goes back through type and map changes in order', () => {
        const actions = typeSteps.flatMap(([, action], i) => [
            action,
            paint(BLUE, `${i},5`),
        ])
        const states = actions.reduce<MapState[]>(
            (all, action) => [...all, mapReducer(all[all.length - 1], action)],
            [withTypes],
        )
        let state = states[states.length - 1]
        for (const expected of states.toReversed().slice(1)) {
            // Some change nothing by the time they run, like editing a deleted type, and add no step
            if (state.history.past.length === expected.history.past.length)
                continue
            state = after(state, { type: 'undo' })
            expect(docOf(state)).toEqual(docOf(expected))
        }
        expect(docOf(state)).toEqual(docOf(withTypes))
    })

    test('changes with the same group are one step', () => {
        const tried = after(
            withTypes,
            edit({ color: '#111111' }, 'run 1'),
            edit({ color: '#222222' }, 'run 1'),
            edit({ color: '#333333' }, 'run 2'),
        )
        const once = after(tried, { type: 'undo' })
        expect(docOf(once).legend[0].color).toBe('#222222')
        expect(types(after(once, { type: 'undo' }))).toEqual(types(withTypes))
    })

    test('a change that does nothing adds no step', () => {
        expect(after(withTypes, edit({ color: firstDefault.color }))).toBe(
            withTypes,
        )
        const fresh = start()
        expect(after(fresh, { type: 'resetLegend' })).toBe(fresh)
        expect(after(fresh, { type: 'addLegendTypes', types: [] })).toBe(fresh)
    })

    test('a built-in zone’s footprint set to what it already is adds no step', () => {
        const set = (size: 1 | 3): MapAction => ({
            type: 'setZoneStampSize',
            zone: 'EZ',
            size,
        })
        // One tile until it's changed
        expect(after(withTypes, set(1))).toBe(withTypes)
        const wide = after(withTypes, set(3))
        expect(after(wide, set(3))).toBe(wide)
    })

    test('editing or deleting a type leaves placed pieces alone', () => {
        const state = after(
            start(),
            {
                type: 'addCustomZoneType',
                zoneType: { id: 'f', ...FIRE, stampSize: 1 },
            },
            paint({ color, height, lastNumber }, '0,0'),
            zone(FIRE_KEY, '0,0'),
        )
        const edited = after(
            state,
            {
                type: 'editLegendType',
                id: firstDefault.id,
                changes: { color: '#ffffff' },
            },
            { type: 'editCustomZoneType', id: 'f', changes: { name: 'Smoke' } },
        )
        const removed = after(
            edited,
            { type: 'removeLegendType', id: firstDefault.id },
            { type: 'removeCustomZoneType', id: 'f' },
        )
        expect(docOf(edited).customZoneTypes[0].name).toBe('Smoke')
        expect(docOf(removed).customZoneTypes).toEqual([])
        expect(docOf(removed).legend).toHaveLength(DEFAULT_LEGEND.length - 1)
        expect(content(edited)).toEqual(content(state))
        expect(content(removed)).toEqual(content(state))
    })

    test('adding a zone type that already exists does nothing', () => {
        const state = after(start(), {
            type: 'addCustomZoneType',
            zoneType: { id: 'f', ...FIRE, stampSize: 1 },
        })
        expect(
            after(state, {
                type: 'addCustomZoneType',
                zoneType: { id: 'g', ...FIRE, stampSize: 2 },
            }),
        ).toBe(state)
    })

    test('resetting brings back the defaults and leaves the map alone', () => {
        const state = after(
            start(),
            { type: 'removeLegendType', id: firstDefault.id },
            {
                type: 'addCustomZoneType',
                zoneType: { id: 'f', ...FIRE, stampSize: 1 },
            },
            paint(RED, '0,0'),
            zone(FIRE_KEY, '1,1'),
        )
        expect(isDefaultLegend(docOf(state))).toBe(false)
        const reset = after(state, { type: 'resetLegend' })
        expect(isDefaultLegend(docOf(reset))).toBe(true)
        expect(content(reset)).toEqual(content(state))
    })

    test.each<[string, MapAction]>([
        [
            'an edited type',
            {
                type: 'editLegendType',
                id: firstDefault.id,
                changes: { footprint: 2 },
            },
        ],
        [
            'a named type',
            {
                type: 'editLegendType',
                id: firstDefault.id,
                changes: { name: 'Hab' },
            },
        ],
        ['a new type', { type: 'addLegendType', legendType: TOWER }],
        [
            'a custom zone',
            {
                type: 'addCustomZoneType',
                zoneType: { id: 'f', ...FIRE, stampSize: 1 },
            },
        ],
    ])('%s means there is something to reset', (_, action) => {
        expect(isDefaultLegend(docOf(after(start(), action)))).toBe(false)
    })
})

describe('resizing', () => {
    const none = { top: 0, right: 0, bottom: 0, left: 0 }
    const hexes = after(
        start({ kind: 'hex', cols: 4, rows: 4 }),
        // An up triangle, and the half hexes on both sides
        paint(RED, '1,0', '0,1', '1,1'),
        paint(BLUE, '4,0', '-1,1'),
        zone('OZ', '1,0', '0,1'),
    )

    test('one row on top, shifted right: shapes move whole, and the right half hex falls off', () => {
        const { grid, tiles, zones } = docOf(
            after(hexes, {
                type: 'resize',
                change: { ...none, top: 1, shift: 'right' },
            }),
        )
        expect(grid).toEqual({ kind: 'hex', cols: 4, rows: 5 })
        // The left half hex becomes the full hex (0, 2)
        expect(looks({ tiles })).toEqual(
            new Map([
                ['1,1', RED],
                ['1,2', RED],
                ['2,2', RED],
                ['0,2', BLUE],
            ]),
        )
        expect(zones.get('OZ')).toEqual(new Set(['1,1', '1,2']))
    })

    test('one row on top, shifted left: the left half hex falls off', () => {
        const { tiles } = docOf(
            after(hexes, {
                type: 'resize',
                change: { ...none, top: 1, shift: 'left' },
            }),
        )
        expect(looks({ tiles })).toEqual(
            new Map([
                ['0,1', RED],
                ['0,2', RED],
                ['1,2', RED],
                ['3,1', BLUE],
            ]),
        )
    })

    test('cutting through an object splits it', () => {
        // A U shape. Without its bottom row, the two legs are separate
        const state = after(
            start(),
            paint(RED, '0,0', '0,1', '0,2', '1,2', '2,2', '2,1', '2,0'),
        )
        expect(objectSizes(state)).toEqual([7])
        const cut = after(state, {
            type: 'resize',
            change: { ...none, bottom: -4 },
        })
        expect(objectSizes(cut)).toEqual([2, 2])
    })

    test('undo gives back the same size object, even if the size never changed', () => {
        // The page clears the ruler and refits the map whenever this changes
        const before = docOf(hexes)
        const resized = after(hexes, {
            type: 'resize',
            change: { ...none, top: 2, bottom: -2 },
        })
        expect(docOf(resized).grid).toEqual(before.grid)
        expect(docOf(resized).grid).not.toBe(before.grid)
        const undone = after(resized, { type: 'undo' })
        expect(docOf(undone).grid).toBe(before.grid)
        expect(docOf(undone).tiles).toEqual(before.tiles)
    })

    test('a zone with no tiles left is gone', () => {
        const state = after(start(), zone('EZ', '5,5'), {
            type: 'resize',
            change: { ...none, right: -1 },
        })
        expect(docOf(state).zones.size).toBe(0)
    })

    test('does nothing past the size limits, or without the shift it needs', () => {
        expect(
            after(hexes, { type: 'resize', change: { ...none, right: 47 } }),
        ).toBe(hexes)
        expect(
            after(hexes, { type: 'resize', change: { ...none, bottom: -4 } }),
        ).toBe(hexes)
        expect(
            after(hexes, { type: 'resize', change: { ...none, top: 1 } }),
        ).toBe(hexes)
        const largest = after(hexes, {
            type: 'resize',
            change: { ...none, right: 46 },
        })
        expect(docOf(largest).grid.cols).toBe(50)
    })
})

describe('a stamp with its number on one of its tiles', () => {
    const WALL: TileFill = { color: '#137ece', height: 2, lastNumber: 2 }
    const placed = after(start(), {
        type: 'paintTiles',
        fill: WALL,
        cells: ['0,0', '1,0', '2,0'],
        stamped: true,
        anchor: '2,0',
    })
    const anchors = (state: MapState): (CellId | undefined)[] =>
        mapObjects(docOf(state)).map(({ anchor }) => anchor)

    test('keeps it there when it’s edited, and when undo brings it back', () => {
        expect(anchors(placed)).toEqual(['2,0'])
        const edited = after(
            placed,
            { type: 'editTiles', cells: ['0,0'], changes: { name: 'Wall' } },
            {
                type: 'editTiles',
                cells: ['0,0', '1,0', '2,0'],
                changes: { color: '#ff0000' },
            },
            {
                type: 'editHeights',
                edits: [
                    { cells: ['0,0', '1,0', '2,0'], height: 5, lastNumber: 5 },
                ],
            },
        )
        expect(anchors(edited)).toEqual(['2,0'])
        const back = after(edited, { type: 'deleteTiles', cells: ['2,0'] })
        expect(anchors(back)).toEqual([undefined])
        expect(anchors(after(back, { type: 'undo' }))).toEqual(['2,0'])
    })

    test('takes it along when it’s copied or moved', () => {
        const { tiles } = docOf(placed)
        const copy = new Map<CellId, PlacedTile>()
        for (const [id, tile] of tiles) {
            const { col, row } = parseCellId(id)
            copy.set(cellId({ col, row: row + 3 }), tile)
        }
        const pasted = after(placed, {
            type: 'paste',
            tiles: copy,
            zones: new Map(),
        })
        expect(anchors(pasted)).toEqual(['2,0', '2,3'])
    })

    test('goes back to the best tile once two are merged', () => {
        const both = after(placed, {
            type: 'paintTiles',
            fill: WALL,
            cells: ['0,1', '1,1'],
            stamped: true,
            anchor: '0,1',
            merges: 'all',
        })
        expect(anchors(both)).toEqual([undefined])
    })
})
