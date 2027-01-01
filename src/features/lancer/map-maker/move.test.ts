import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { landCopy } from './clipboard'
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
import { landMove, startMove, tileUnder, type Move } from './move'
import { numberByLook } from './objects'
import {
    findSelected,
    followStep,
    pick,
    thingsAt,
    type Selected,
    type Selection,
} from './selection'
import { customZoneKey, type ZoneKey } from './zones'

const HAB: TileFill = { color: '#e66e6a', height: 2, lastNumber: 2 }
const WALL: TileFill = { color: '#137ece', height: 1, lastNumber: 1 }

function mapWith(
    objects: readonly (readonly [TileFill, readonly CellId[]])[],
    zones: readonly (readonly [ZoneKey, readonly CellId[]])[] = [],
    kind: GridKind = 'square',
): MapDoc {
    const map = newMapDoc({ kind, cols: 10, rows: 10 })
    const tiles = objects.flatMap(([fill, ids]) =>
        ids.map((id) => [id, fill] as const),
    )
    return {
        ...map,
        tiles: numberByLook(map.grid, new Map(tiles)),
        zones: new Map(zones.map(([zone, ids]) => [zone, new Set(ids)])),
    }
}

const thingsOf = (map: MapDoc): Parameters<typeof startMove>[1] => ({
    objects: mapObjects(map),
    areas: zoneAreas(map),
})

/** Selects the thing at each tile, objects first, as a click does */
const select = (map: MapDoc, ...ids: CellId[]): Selected[] =>
    ids.map((id) => pick(thingsAt(thingsOf(map), id, false)[0]))

/** Presses the middle of a tile, unless `off` moves it */
function pressed(
    map: MapDoc,
    selected: readonly Selected[],
    [col, row]: [number, number],
    off = { x: 0, y: 0 },
): Move | null {
    const { x, y } = gridFor(map.grid).center({ col, row })
    const from = { x: x + off.x, y: y + off.y }
    return startMove(map, thingsOf(map), selected, from)
}

function dropped(
    map: MapDoc,
    move: Move | null,
    [col, row]: [number, number],
    merges = false,
): { state: MapState; doc: MapDoc; landed: Selection } {
    if (!move) throw new Error('Nothing to move')
    const { tiles, zones, landed } = landMove(move, { col, row })
    const state = mapReducer(
        { ...EMPTY_STATE, doc: map },
        { type: 'move', parts: move.parts, landed, tiles, zones, merges },
    )
    if (!state.doc) throw new Error('No map')
    return { state, doc: state.doc, landed }
}

const sorted = (ids: Iterable<CellId>): CellId[] => [...ids].sort()
const cellsIn = (parts: readonly { cells: Iterable<CellId> }[]): CellId[][] =>
    parts.map(({ cells }) => sorted(cells))

describe('starting', () => {
    const map = mapWith(
        [
            [HAB, ['1,1', '2,1']],
            [WALL, ['5,5']],
        ],
        [['EZ', ['1,1', '1,2']]],
    )

    test('only from a selected tile, object or zone', () => {
        const hab = select(map, '1,1')
        expect(pressed(map, hab, [2, 1])).not.toBeNull()
        expect(pressed(map, hab, [5, 5])).toBeNull()
        expect(pressed(map, hab, [1, 2])).toBeNull()
        expect(pressed(map, [], [2, 1])).toBeNull()
        // The object on top isn't selected, but the zone is
        const zone = select(map, '1,2')
        expect(pressed(map, zone, [1, 1])?.copy.tiles.size).toBe(0)
    })

    test('what stays put is handed back as it was, so it is not drawn again', () => {
        const things = thingsOf(map)
        const { x, y } = gridFor(map.grid).center({ col: 1, row: 1 })
        const move = startMove(map, things, select(map, '1,1'), { x, y })
        expect(move?.restThings.objects).toHaveLength(1)
        expect(move?.restThings.objects[0]).toBe(
            things.objects.find(({ cells }) => cells.has('5,5')),
        )
        expect(move?.restThings.areas[0]).toBe(things.areas[0])
    })
})

describe('landing', () => {
    test('never runs into the tiles it came from', () => {
        const map = mapWith([[HAB, ['1,1', '2,1', '3,1']]])
        const move = pressed(map, select(map, '1,1'), [1, 1])
        const { doc } = dropped(map, move, [2, 1])
        expect(sorted(doc.tiles.keys())).toEqual(['2,1', '3,1', '4,1'])

        // Two things that would each cover the other
        const pair = mapWith([
            [HAB, ['1,1']],
            [WALL, ['2,1']],
        ])
        const both = pressed(pair, select(pair, '1,1', '2,1'), [1, 1])
        if (!both) throw new Error('Nothing to move')
        const to = { col: 2, row: 1 }
        expect(landCopy(both.rest, both.copy, to).replaces).toBe(false)
        const after = dropped(pair, both, [2, 1]).doc
        expect(after.tiles.get('2,1')).toMatchObject(HAB)
        expect(after.tiles.get('3,1')).toMatchObject(WALL)
        expect(after.tiles.size).toBe(2)
    })

    test('takes the tiles it covers, joins its own kind only if it’s told to, and stays selected', () => {
        const map = mapWith([
            [HAB, ['1,1', '2,1']],
            [HAB, ['7,5']],
            [WALL, ['5,5', '5,6']],
        ])
        const move = pressed(map, select(map, '1,1'), [1, 1])
        const at55 = (doc: MapDoc): CellId[] =>
            sorted(
                mapObjects(doc).find(({ cells }) => cells.has('5,5'))?.cells ??
                    [],
            )
        expect(at55(dropped(map, move, [5, 5]).doc)).toEqual(['5,5', '6,5'])
        const { doc, landed } = dropped(map, move, [5, 5], true)
        expect(doc.tiles.get('5,5')).toMatchObject(HAB)
        expect(doc.tiles.get('5,6')).toMatchObject(WALL)
        expect(at55(doc)).toEqual(['5,5', '6,5', '7,5'])
        const selected = findSelected(thingsOf(doc), landed, doc.tiles)
        expect(cellsIn(selected)).toEqual([['5,5', '6,5']])
    })

    test('the pieces left on the map all stay selected', () => {
        // Losing its top row leaves two legs
        const map = mapWith([[HAB, ['1,1', '2,1', '3,1', '1,2', '3,2']]])
        const move = pressed(map, select(map, '1,1'), [1, 2])
        const { doc, landed } = dropped(map, move, [5, 0])
        expect(sorted(doc.tiles.keys())).toEqual(['5,0', '7,0'])
        const selected = findSelected(thingsOf(doc), landed, doc.tiles)
        expect(cellsIn(selected)).toEqual([['5,0'], ['7,0']])
    })

    test('a zone moves on a map with no room for another', () => {
        const zones = Array.from(
            { length: MAX_PLACED_ZONES },
            (_, i) =>
                [
                    customZoneKey({ name: `Zone ${i}`, color: '#ffffff' }),
                    [`${i % 10},${Math.floor(i / 10)}`],
                ] as [ZoneKey, CellId[]],
        )
        const map = mapWith([], zones)
        const move = pressed(map, select(map, '0,0'), [0, 0])
        const { doc } = dropped(map, move, [9, 9])
        expect(doc.zones.get(zones[0][0])).toEqual(new Set(['9,9']))
        expect(doc.zones.size).toBe(MAX_PLACED_ZONES)
    })

    test.each([3, 4])('hexes keep their shape going to row %i', (row) => {
        const shape: CellId[] = ['2,2', '3,2', '4,2', '2,3']
        const map = mapWith([[HAB, shape]], [], 'hex')
        const move = pressed(map, select(map, '2,2'), [2, 2])
        const { doc } = dropped(map, move, [5, row])
        const grid = gridFor(map.grid)
        const offsets = (ids: Iterable<CellId>, from: CellId): string[] => {
            const middle = (id: CellId): { x: number; y: number } => {
                const [col, row] = id.split(',').map(Number)
                return grid.center({ col, row })
            }
            const start = middle(from)
            return [...ids]
                .map(middle)
                .map(({ x, y }) => `${x - start.x} ${y - start.y}`)
                .sort()
        }
        expect(offsets(doc.tiles.keys(), `5,${row}`)).toEqual(
            offsets(shape, '2,2'),
        )
    })
})

describe('where it is held', () => {
    const map = mapWith([[HAB, ['1,1']]])
    const nearRight = { x: 0.9, y: 0 }
    const { x, y } = gridFor(map.grid).center({ col: 1, row: 1 })

    test('pressing near an edge does not move it a tile right away', () => {
        const move = pressed(map, select(map, '1,1'), [1, 1], nearRight)
        if (!move) throw new Error('Nothing to move')
        expect(move.grip.x).toBeCloseTo(0.9)
        const under = (dx: number): unknown =>
            tileUnder(map, { x: x + nearRight.x + dx, y }, move.grip)
        expect(under(0.2)).toEqual({ col: 1, row: 1 })
        expect(under(1.2)).toEqual({ col: 2, row: 1 })
    })

    test('over any tile it lands, and off the map it does not', () => {
        // Held by its right side, over the left part of the first column
        expect(tileUnder(map, { x: 0.1, y }, nearRight)).toEqual({
            col: 0,
            row: 1,
        })
        expect(tileUnder(map, { x: -0.1, y }, nearRight)).toBeNull()
    })
})

describe('undo', () => {
    const map = mapWith([
        [HAB, ['1,1', '2,1']],
        [WALL, ['5,5', '6,5', '7,5']],
    ])
    const move = pressed(map, select(map, '1,1'), [1, 1])

    test('a move is one step, and one that goes nowhere is none', () => {
        const { state } = dropped(map, move, [5, 5])
        expect(state.history.past.map(({ kind }) => kind)).toEqual(['move'])
        const undone = mapReducer(state, { type: 'undo' })
        expect(undone.doc?.tiles).toEqual(map.tiles)
        expect(dropped(map, move, [1, 1]).state.history.past).toEqual([])
    })

    test('the selection goes back with it, and forward again', () => {
        const { state, landed } = dropped(map, move, [5, 5])
        const [record] = state.history.past
        const back = followStep(landed, record, 'undo')
        expect(cellsIn(back)).toEqual([['1,1', '2,1']])
        expect(followStep(back, record, 'redo')).toEqual(landed)
        // Something else was selected since
        const other: Selection = [
            { layer: 'object', cells: new Set(['7,5'] as const) },
        ]
        expect(cellsIn(followStep(other, record, 'undo'))).toEqual([['7,5']])
    })
})
