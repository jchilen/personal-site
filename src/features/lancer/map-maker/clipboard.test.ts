import { describe, expect, test } from 'vitest'
import { parseCellId } from '@/lib/grid/cells'
import type { Cell, CellId } from '@/lib/grid/types'
import {
    copySelected,
    copyShape,
    landCopy,
    zonesWithoutRoom,
    type MapCopy,
} from './clipboard'
import { mapObjects, zoneAreas } from './derive'
import { EMPTY_STATE, mapReducer, type MapState } from './map-reducer'
import {
    gridFor,
    MAX_PLACED_ZONES,
    newMapDoc,
    type GridKind,
    type MapDoc,
    type TileFill,
} from './map-state'
import { numberByLook, type Merges } from './objects'
import { pick, thingsAt, type Selected } from './selection'
import { customZoneKey, type ZoneKey } from './zones'

const HAB: TileFill = {
    color: '#e66e6a',
    height: 2,
    lastNumber: 2,
    name: 'Hab',
    footprint: 2,
}
const WALL: TileFill = { color: '#137ece', height: 'infinite', lastNumber: 4 }
const HAB_TILES: CellId[] = ['2,2', '1,3', '2,3']

function mapWith(
    tiles: readonly (readonly [CellId, TileFill])[],
    zones: readonly (readonly [ZoneKey, readonly CellId[]])[] = [],
    kind: GridKind = 'hex',
): MapDoc {
    const map = newMapDoc({ kind, cols: 10, rows: 10 })
    return {
        ...map,
        tiles: numberByLook(map.grid, new Map(tiles)),
        zones: new Map(zones.map(([zone, cells]) => [zone, new Set(cells)])),
    }
}

/** Selects the thing at each tile, objects first, as a click does */
function select(map: MapDoc, ...ids: CellId[]): Selected[] {
    const things = { objects: mapObjects(map), areas: zoneAreas(map) }
    return ids.map((id) => pick(thingsAt(things, id, false)[0]))
}

function copyOf(map: MapDoc, ...ids: CellId[]): MapCopy {
    const copy = copySelected(map, select(map, ...ids))
    if (!copy) throw new Error('Nothing was copied')
    return copy
}

const sorted = (ids: Iterable<CellId>): CellId[] => [...ids].sort()
const at = (col: number, row: number): Cell => ({ col, row })

describe('copying', () => {
    test('takes whole objects and zones, with all they hold', () => {
        const map = mapWith(
            [
                ...HAB_TILES.map((id) => [id, HAB] as const),
                ['7,7', WALL],
                ['9,9', HAB],
            ],
            [
                ['EZ', ['5,5', '6,5']],
                ['DZ', ['0,0']],
            ],
        )
        const copy = copyOf(map, '2,2', '7,7', '5,5')
        expect(copy.title).toBe('2 objects and 1 zone')
        expect(sorted(copy.tiles.keys())).toEqual(sorted([...HAB_TILES, '7,7']))
        expect(copy.tiles.get('2,2')).toMatchObject(HAB)
        expect(copy.tiles.get('7,7')).toMatchObject(WALL)
        expect([...copy.zones]).toEqual([['EZ', new Set(['5,5', '6,5'])]])
    })

    test('takes only the tiles that are selected', () => {
        const map = mapWith(HAB_TILES.map((id) => [id, HAB]))
        const [whole] = select(map, '2,2')
        const copy = copySelected(map, [pick(whole.thing, new Set(['1,3']))])
        expect(copy?.title).toBe('1 tile of Hab')
        expect(sorted(copy?.tiles.keys() ?? [])).toEqual(['1,3'])
    })

    test('does nothing with nothing selected', () => {
        expect(copySelected(mapWith([['1,1', HAB]]), [])).toBeNull()
    })

    test('is held by the tile nearest the average, even an empty one', () => {
        const apart = mapWith(
            [
                ['1,1', HAB],
                ['5,1', WALL],
            ],
            [],
            'square',
        )
        expect(copyOf(apart, '1,1', '5,1').anchor).toEqual(at(3, 1))
        // Weighted by tiles, not by objects
        const lopsided = mapWith(
            [
                ['0,0', HAB],
                ['1,0', HAB],
                ['2,0', HAB],
                ['9,0', WALL],
            ],
            [],
            'square',
        )
        expect(copyOf(lopsided, '0,0', '9,0').anchor).toEqual(at(3, 0))
    })

    test('counts a tile once when an object and a zone share it', () => {
        const map = mapWith(
            [['1,1', HAB]],
            [['EZ', ['1,1', '2,1', '3,1', '4,1', '5,1']]],
            'square',
        )
        const things = { objects: mapObjects(map), areas: zoneAreas(map) }
        const both = thingsAt(things, '1,1', false).map((thing) => pick(thing))
        expect(copySelected(map, both)?.anchor).toEqual(at(3, 1))
    })
})

describe('landing', () => {
    const map = mapWith(HAB_TILES.map((id) => [id, HAB]))
    const copy = copyOf(map, '2,2')
    const landed = (to: Cell) =>
        sorted(landCopy(mapWith([]), copy, to).tiles.keys())

    // One hex on top of two, sharing a corner. On odd rows the two below are a column further right
    const triangle = ({ col, row }: Cell): CellId[] =>
        row % 2 === 0
            ? [`${col},${row}`, `${col - 1},${row + 1}`, `${col},${row + 1}`]
            : [`${col},${row}`, `${col},${row + 1}`, `${col + 1},${row + 1}`]

    test('hexes keep their shape after an even or odd number of rows', () => {
        expect(HAB_TILES).toEqual(triangle(at(2, 2)))
        // Held by its bottom left or right hex, so find where the top one goes from there
        const top = (to: Cell): Cell => {
            const cells = landed(to)
            const [first] = cells.toSorted(
                (a, b) => Number(a.split(',')[1]) - Number(b.split(',')[1]),
            )
            const [col, row] = first.split(',').map(Number)
            return at(col, row)
        }
        for (const row of [2, 3, 4, 5, 6, 7]) {
            const to = at(5, row)
            expect(landed(to)).toHaveLength(3)
            expect(landed(to)).toEqual(sorted(triangle(top(to))))
        }
    })

    test('squares move by a plain offset', () => {
        const squares = mapWith(
            [
                ['1,1', HAB],
                ['2,1', HAB],
                ['1,2', HAB],
            ],
            [],
            'square',
        )
        const copy = copyOf(squares, '1,1')
        expect(copy.anchor).toEqual(at(1, 1))
        const { tiles } = landCopy(mapWith([], [], 'square'), copy, at(4, 6))
        expect(sorted(tiles.keys())).toEqual(['4,6', '4,7', '5,6'])
    })

    test('drops the tiles that would be off the map, and says which', () => {
        const row = mapWith(
            ['2,0', '3,0', '4,0'].map((id) => [id as CellId, WALL]),
            [['EZ', ['4,1']]],
            'square',
        )
        const copy = copyOf(row, '2,0', '4,1')
        expect(copy.anchor).toEqual(at(3, 0))
        const { tiles, zones, dropped } = landCopy(row, copy, at(9, 9))
        expect(sorted(tiles.keys())).toEqual(['8,9', '9,9'])
        expect(zones.size).toBe(0)
        expect(sorted(dropped)).toEqual(['4,0', '4,1'])
    })

    test('warns when it would take tiles from an object it doesn’t join', () => {
        const target = mapWith([['5,5', WALL]])
        const single = copyOf(mapWith([['1,1', HAB]]), '1,1')
        expect(landCopy(target, single, at(5, 5)).replaced).not.toEqual([])
        expect(landCopy(target, single, at(6, 5)).replaced).toEqual([])
        const wall = copyOf(target, '5,5')
        expect(landCopy(target, wall, at(5, 5)).replaced).toEqual([])
        const longer = mapWith([
            ['5,5', WALL],
            ['6,5', WALL],
        ])
        expect(landCopy(longer, wall, at(5, 5)).replaced).not.toEqual([])
        expect(landCopy(longer, wall, at(5, 5), 'all').replaced).toEqual([])
    })

    test('leaves out the zones the map has no room for, and places the rest', () => {
        const custom = Array.from({ length: MAX_PLACED_ZONES - 1 }, (_, i) =>
            customZoneKey({ name: `Zone ${i}`, color: '#ff8800' }),
        )
        const almostFull = mapWith(
            [],
            custom.map((zone) => [zone, ['0,0']]),
        )
        const source = mapWith(
            [['1,1', HAB]],
            [
                [custom[0], ['2,1']],
                ['EZ', ['3,1']],
                ['DZ', ['4,1']],
            ],
        )
        const copy = copyOf(source, '1,1', '2,1', '3,1', '4,1')
        expect(zonesWithoutRoom(almostFull, copy.zones.keys())).toEqual(['DZ'])
        const { tiles, zones } = landCopy(almostFull, copy, at(5, 5))
        expect(tiles.size).toBe(1)
        expect([...zones.keys()]).toEqual([custom[0], 'EZ'])
    })
})

test('the ghost’s own map has room for all of it, in the same shape', () => {
    const map = mapWith([
        ['0,0', HAB],
        ['-1,9', WALL],
        ['10,8', WALL],
    ])
    const copy = copyOf(map, '0,0', '-1,9', '10,8')
    const { content, grid, anchor, place } = copyShape(copy)
    expect(content.tiles.size).toBe(3)
    for (const id of content.tiles.keys()) {
        // Two are cut in half at the edge of their own map, but none here
        expect(grid.has(parseCellId(id))).toBe(true)
        expect(grid.isHalf(parseCellId(id))).toBe(false)
    }
    const from = gridFor(map.grid)
    const start = from.center(copy.anchor)
    const middle = grid.center(anchor)
    for (const id of copy.tiles.keys()) {
        const before = from.center(parseCellId(id))
        const after = grid.center(parseCellId(place(id)))
        expect(after.x - middle.x).toBe(before.x - start.x)
        expect(after.y - middle.y).toBe(before.y - start.y)
    }
})

describe('placing', () => {
    function placed(
        map: MapDoc,
        copy: MapCopy,
        to: Cell,
        merges: Merges = 'none',
    ): MapState {
        const { tiles, zones } = landCopy(map, copy, to)
        return mapReducer(
            { ...EMPTY_STATE, doc: map },
            { type: 'paste', tiles, zones, merges },
        )
    }

    test('replaces only the tiles it covers, stays its own object, and is one step', () => {
        const map = mapWith(
            [
                ['1,1', HAB],
                ['5,5', WALL],
                ['6,5', WALL],
                ['4,5', { ...HAB, name: undefined }],
            ],
            [['EZ', ['1,1']]],
        )
        const things = { objects: mapObjects(map), areas: zoneAreas(map) }
        const copy = copySelected(
            map,
            thingsAt(things, '1,1', false).map((thing) => pick(thing)),
        )
        if (!copy) throw new Error('Nothing was copied')
        const after = placed(map, copy, at(5, 5))
        if (!after.doc) throw new Error('No map')
        expect(after.doc.tiles.get('5,5')).toMatchObject(HAB)
        expect(after.doc.tiles.get('6,5')).toMatchObject(WALL)
        expect(after.doc.zones.get('EZ')).toEqual(new Set(['1,1', '5,5']))
        const placedAt = (doc: MapDoc | null): CellId[] =>
            sorted(
                mapObjects(doc ?? map).find(({ cells }) => cells.has('5,5'))
                    ?.cells ?? [],
            )
        expect(placedAt(after.doc)).toEqual(['5,5'])
        expect(placedAt(placed(map, copy, at(5, 5), 'all').doc)).toEqual([
            '4,5',
            '5,5',
        ])

        expect(after.history.past.map(({ kind }) => kind)).toEqual(['paste'])
        const undone = mapReducer(after, { type: 'undo' })
        expect(undone.doc?.tiles).toEqual(map.tiles)
        expect(undone.doc?.zones).toEqual(map.zones)
    })

    test('two touching objects that look the same land as two', () => {
        const [one, other] = [
            { ...HAB, object: 1 },
            { ...HAB, object: 2 },
        ]
        const map: MapDoc = {
            ...mapWith([]),
            tiles: new Map([
                ['1,1', one],
                ['2,1', other],
                ['3,1', other],
            ]),
        }
        const { doc } = placed(map, copyOf(map, '1,1', '2,1'), at(5, 5))
        const sizes = mapObjects(doc ?? map).map(({ cells }) => cells.size)
        expect(sizes).toEqual([1, 2, 1, 2])
    })

    test('right on top of itself only makes it stamped, so a second time adds no undo step', () => {
        const map = mapWith(HAB_TILES.map((id) => [id, HAB]))
        const copy = copyOf(map, '2,2')
        const once = placed(map, copy, copy.anchor)
        expect(once.history.past).toHaveLength(1)
        if (!once.doc) throw new Error('No map')
        expect(placed(once.doc, copy, copy.anchor).history.past).toEqual([])
    })
})
