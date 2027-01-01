import { describe, expect, test } from 'vitest'
import { cellId, parseCellId } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import { FOOTPRINT_SIZES, type CellId } from '@/lib/grid/types'
import {
    newMapDoc,
    type LegendType,
    type MapDoc,
    type PlacedTile,
} from './map-state'
import type { Merges } from './objects'
import {
    erasable,
    sweptCells,
    findBrush,
    editableShape,
    footprintAt,
    stampAnchor,
    typeFootprint,
    typeTurns,
    footprintShape,
    brushFootprint,
    strokeCells,
    tilesToReplace,
    canTurnType,
} from './tools'
import { customZoneKey } from './zones'

const CRATES = {
    id: 'crates',
    color: '#137ece',
    height: 1,
    lastNumber: 1,
    footprint: 3,
} satisfies LegendType
const FIRE = { id: 'fire', name: 'Fire', color: '#ff8800' }

const doc: MapDoc = {
    ...newMapDoc({ kind: 'hex', cols: 10, rows: 10 }),
    legend: [{ ...CRATES, id: 'first', footprint: 1 }, CRATES],
    customZoneTypes: [{ ...FIRE, stampSize: 4 }],
    zoneStampSizes: { EZ: 5 },
}

describe('the brush', () => {
    test('is what was picked', () => {
        expect(findBrush(doc, { layer: 'object', id: 'crates' })).toEqual({
            layer: 'object',
            type: CRATES,
        })
        const fire = { layer: 'zone', zone: customZoneKey(FIRE) } as const
        expect(findBrush(doc, fire)).toEqual(fire)
    })

    test('is the first type before anything is picked, or once that’s gone', () => {
        const first = { layer: 'object', type: doc.legend[0] }
        expect(findBrush(doc, null)).toEqual(first)
        expect(findBrush(doc, { layer: 'object', id: 'gone' })).toEqual(first)
        expect(
            findBrush(doc, { layer: 'zone', zone: 'custom:#000000:Gone' }),
        ).toEqual(first)
    })

    test('is a zone if the legend is empty', () => {
        expect(findBrush({ ...doc, legend: [] }, null).layer).toBe('zone')
    })

    test('has its own footprint', () => {
        const size = (choice: Parameters<typeof findBrush>[1]) =>
            brushFootprint(doc, findBrush(doc, choice))
        expect(size({ layer: 'object', id: 'crates' })).toBe(3)
        expect(size({ layer: 'zone', zone: 'EZ' })).toBe(5)
        expect(size({ layer: 'zone', zone: 'CZ' })).toBe(1)
        expect(size({ layer: 'zone', zone: customZoneKey(FIRE) })).toBe(4)
    })
})

describe('strokes', () => {
    const grids = [hexRowsEvenGrid(12, 12), squareGrid(12, 12)]

    test('fill in the tiles a fast move skipped', () => {
        for (const grid of grids) {
            const from = grid.center({ col: 1, row: 1 })
            const to = grid.center({ col: 9, row: 6 })
            const cells = strokeCells(grid, from, to)
            expect(cells.at(0)).toBe('1,1')
            expect(cells.at(-1)).toBe('9,6')
            for (const [i, id] of cells.slice(1).entries()) {
                const near = grid.adjacent(parseCellId(id)).map(cellId)
                expect(near).toContain(cells[i])
            }
        }
    })

    test('reach the edge when the pointer leaves the map, or comes back', () => {
        const grid = squareGrid(5, 5)
        const inside = grid.center({ col: 2, row: 2 })
        const outside = { x: inside.x + 40, y: inside.y }
        expect(strokeCells(grid, inside, outside)).toEqual([
            '2,2',
            '3,2',
            '4,2',
        ])
        expect(strokeCells(grid, outside, inside)).toEqual([
            '4,2',
            '3,2',
            '2,2',
        ])
        expect(strokeCells(grid, outside, outside)).toEqual([])
    })

    test('a big eraser leaves no gaps either', () => {
        for (const grid of grids) {
            const from = grid.center({ col: 2, row: 2 })
            const to = grid.center({ col: 9, row: 8 })
            for (const size of [2, 3] as const) {
                const erased = new Set(sweptCells(grid, from, to, size))
                for (const end of [from, to]) {
                    for (const id of footprintAt(grid, end, size)) {
                        expect(erased).toContain(id)
                    }
                }
                // Everything the middle of a size 3 eraser passed over
                if (size === 3) {
                    for (const id of strokeCells(grid, from, to)) {
                        expect(erased).toContain(id)
                    }
                }
            }
        }
    })

    test('no footprint leaves gaps on a fast diagonal', () => {
        // Room for the largest one all around
        for (const grid of [hexRowsEvenGrid(24, 24), squareGrid(24, 24)]) {
            const from = grid.center({ col: 5, row: 5 })
            const to = grid.center({ col: 17, row: 14 })
            for (const size of FOOTPRINT_SIZES) {
                const cells = sweptCells(grid, from, to, size)
                const drawn = new Set(cells)
                expect(cells).toHaveLength(drawn.size)
                for (const end of [from, to]) {
                    for (const id of footprintAt(grid, end, size)) {
                        expect(drawn).toContain(id)
                    }
                }
                // One piece, with everything around it in one piece too, so there are no holes
                const others = grid.cells
                    .map(cellId)
                    .filter((id) => !drawn.has(id))
                expect(connectedGroups(grid, drawn)).toHaveLength(1)
                expect(connectedGroups(grid, new Set(others))).toHaveLength(1)
            }
        }
    })

    test('along the edge of the map, only tiles on it are painted', () => {
        const row = (y: number, from: number, to: number): string[] =>
            Array.from({ length: to - from + 1 }, (_, i) => `${from + i},${y}`)
        const square = squareGrid(12, 12)
        const start = square.center({ col: 0, row: 0 })
        const end = square.center({ col: 11, row: 0 })
        expect(new Set(sweptCells(square, start, end, 3))).toEqual(
            new Set([...row(0, 0, 11), ...row(1, 0, 11)]),
        )
        // Down the left side, where every other row starts with half a hex
        const hex = hexRowsEvenGrid(12, 12)
        const cells = sweptCells(
            hex,
            { x: 0.5, y: 2 },
            { x: 0.5, y: hex.size.height - 2 },
            3,
        )
        expect(cells.every((id) => hex.has(parseCellId(id)))).toBe(true)
        const side = hex.cells.filter((cell) => hex.center(cell).x <= 1)
        expect(side.some(hex.isHalf)).toBe(true)
        for (const cell of side) expect(cells).toContain(cellId(cell))
    })

    test('an eraser held still covers its footprint once', () => {
        const grid = hexRowsEvenGrid(12, 12)
        const point = grid.center({ col: 5, row: 5 })
        expect(sweptCells(grid, point, point, 3)).toHaveLength(7)
        expect(sweptCells(grid, point, point, 2)).toHaveLength(3)
    })
})

describe('footprint shapes for the ghost', () => {
    test('show the whole footprint, even where the map would cut it off', () => {
        const count = (kind: 'hex' | 'square') =>
            ([1, 2, 3, 4, 5] as const).map(
                (size) => footprintShape(kind, size).cells.size,
            )
        expect(count('hex')).toEqual([1, 3, 7, 19, 37])
        expect(count('square')).toEqual([1, 4, 9, 16, 25])
    })

    test('the mouse holds a triangle by the corner in its middle', () => {
        const { middle, tileCenter } = footprintShape('hex', 2)
        // The bottom point of the top hex
        expect(middle).toEqual({ x: tileCenter.x, y: tileCenter.y + 2 })
    })
})

describe('what a tool affects', () => {
    const wouldReplace = (
        ...options: Parameters<typeof tilesToReplace>
    ): boolean => tilesToReplace(...options).length > 0

    const cells: CellId[] = ['1,1', '2,1']

    test('taking tiles from an object it doesn’t join is replacing', () => {
        const on = (
            merges: Merges,
            color: string,
            height: 1 | 2,
            ...ids: CellId[]
        ) =>
            wouldReplace(
                new Map(
                    ids.map((id) => [
                        id,
                        { color, height, lastNumber: height, object: 1 },
                    ]),
                ),
                cells,
                CRATES,
                { merges },
            )
        for (const merges of ['all', 'drawn', 'none'] as const) {
            expect(wouldReplace(new Map(), cells, CRATES, { merges })).toBe(
                false,
            )
            expect(on(merges, '#137ece', 2, '1,1')).toBe(true)
            expect(on(merges, '#e66e6a', 1, '1,1')).toBe(true)
            // All of one that looks the same, like right after placing it
            expect(on(merges, '#137ece', 1, '1,1')).toBe(false)
        }
        expect(on('drawn', '#137ece', 1, '1,1', '1,2')).toBe(false)
        expect(on('none', '#137ece', 1, '1,1', '1,2')).toBe(true)
        // Draw stays out of a stamped one
        const stamped = new Map<CellId, PlacedTile>(
            (['1,1', '1,2'] as const).map((id) => [
                id,
                { ...CRATES, object: 1, stamped: true },
            ]),
        )
        for (const [merges, replaces] of [
            ['drawn', true],
            ['all', false],
        ] as const)
            expect(wouldReplace(stamped, cells, CRATES, { merges })).toBe(
                replaces,
            )
        // Going back over its own stroke
        const own = { color: '#137ece', height: 1, lastNumber: 1, object: 1 }
        const stroke: CellId[] = ['1,1', '1,2']
        expect(
            wouldReplace(
                new Map(stroke.map((id) => [id, own])),
                cells,
                CRATES,
                { merges: 'none', painted: new Set(stroke) },
            ),
        ).toBe(false)
    })

    test('the eraser clears anything, or only the brush’s zone', () => {
        const map: MapDoc = {
            ...doc,
            tiles: new Map([
                [
                    '1,1',
                    { color: '#e66e6a', height: 2, lastNumber: 2, object: 1 },
                ],
            ]),
            zones: new Map([
                ['EZ', new Set<CellId>(['2,1'])],
                ['CZ', new Set<CellId>(['1,1'])],
            ]),
        }
        expect(erasable(map, { layer: 'object', type: CRATES }, cells)).toEqual(
            ['1,1', '2,1'],
        )
        expect(erasable(map, { layer: 'zone', zone: 'EZ' }, cells)).toEqual([
            '2,1',
        ])
        expect(erasable(map, { layer: 'zone', zone: 'DZ' }, cells)).toEqual([])
    })
})

describe('custom footprints', () => {
    const shape = { kind: 'hex', cells: ['0,0', '1,0', '0,1'] } as const
    const WALL = { ...CRATES, id: 'wall', footprint: 'custom', shape } as const

    test('land around the tile under the pointer, in the same shape on every row', () => {
        const grid = hexRowsEvenGrid(10, 10)
        const at = (col: number, row: number): CellId[] =>
            footprintAt(grid, grid.center({ col, row }), shape)
        expect(at(4, 4)).toEqual(['4,4', '5,4', '4,5'])
        expect(at(4, 5)).toEqual(['4,5', '5,5', '5,6'])
        // What's off the map is left out
        expect(at(9, 9)).toEqual(['9,9'])
        expect(footprintAt(grid, { x: -3, y: 5 }, shape)).toEqual([])
    })

    test('keep their number on the anchor, unless it’s a gap', () => {
        const grid = hexRowsEvenGrid(10, 10)
        const point = grid.center({ col: 4, row: 4 })
        expect(stampAnchor(grid, point, shape)).toBe('4,4')
        expect(stampAnchor(grid, point, { cells: ['1,0'] })).toBeUndefined()
        expect(stampAnchor(grid, point, 3)).toBeUndefined()
        expect(footprintShape('hex', shape).anchor).toBeDefined()
    })

    test('are one tile on the other kind of map, which they don’t fit', () => {
        expect(typeFootprint('hex', WALL)).toEqual(shape)
        expect(typeFootprint('square', WALL)).toBe(1)
        // The shape waits while another footprint is picked
        expect(typeFootprint('hex', { ...WALL, footprint: 2 })).toBe(2)
    })

    test('sweep along a stroke with no gaps', () => {
        const grid = hexRowsEvenGrid(10, 10)
        const swept = sweptCells(
            grid,
            grid.center({ col: 1, row: 4 }),
            grid.center({ col: 7, row: 4 }),
            shape,
        )
        expect(connectedGroups(grid, new Set(swept))).toHaveLength(1)
        // 1 to 8 on the anchor's row, and 1 to 7 on the one below
        expect(swept).toHaveLength(15)
    })

    test('the editor starts from the type’s footprint, or its own shape', () => {
        expect(editableShape('hex', { ...CRATES }).cells).toHaveLength(7)
        expect(editableShape('hex', { ...WALL, footprint: 1 })).toEqual(shape)
        expect(editableShape('square', WALL).cells).toEqual(['0,0'])
    })
})

describe('turning a footprint', () => {
    const WALL = {
        ...CRATES,
        id: 'wall',
        footprint: 'custom',
        shape: { kind: 'hex', cells: ['0,0', '1,0', '0,1'] },
    } as const

    test('lands on the turned shape, and a full turn is back to normal', () => {
        const grid = hexRowsEvenGrid(10, 10)
        const at = (rotation: number): CellId[] =>
            footprintAt(
                grid,
                grid.center({ col: 4, row: 4 }),
                typeFootprint('hex', { ...WALL, rotation }),
            ).sort()
        expect(at(0)).toEqual(['4,4', '4,5', '5,4'])
        expect(at(60)).toEqual(['3,5', '4,4', '4,5'])
        expect(at(180)).toEqual(['3,3', '3,4', '4,4'])
        expect(at(300)).toEqual(['4,3', '4,4', '5,4'])
    })

    test('only the three hexes of size 2 turn, out of the usual ones', () => {
        const turning = (kind: 'hex' | 'square'): number[] =>
            FOOTPRINT_SIZES.filter((footprint) =>
                canTurnType(kind, { footprint }),
            )
        expect(turning('hex')).toEqual([2])
        expect(turning('square')).toEqual([])
        expect(canTurnType('hex', WALL)).toBe(true)
        // It's one square there
        expect(canTurnType('square', WALL)).toBe(false)

        const grid = hexRowsEvenGrid(10, 10)
        const at = (rotation: number): CellId[] =>
            footprintAt(
                grid,
                grid.center({ col: 4, row: 4 }),
                typeFootprint('hex', { footprint: 2, rotation }),
            ).sort()
        // One over two, and two over one
        expect(at(0)).toEqual(at(120))
        expect(at(60)).toEqual(at(300))
        const rows = (cells: CellId[]): number[] =>
            cells.map((id) => parseCellId(id).row).sort()
        expect(rows(at(0))).toEqual([4, 5, 5])
        expect(rows(at(60))).toEqual([3, 3, 4])
    })

    test('a rotation from the other kind of map is 0° here', () => {
        expect(typeTurns('hex', { rotation: 90 })).toBe(0)
        expect(typeTurns('square', { rotation: 90 })).toBe(1)
        expect(typeTurns('square', { rotation: 180 })).toBe(2)
        expect(typeTurns('hex', { rotation: 180 })).toBe(3)
    })

    test('the editor opens it the way it’s turned', () => {
        expect(editableShape('hex', { ...WALL, rotation: 180 }).cells).toEqual([
            '-1,-1',
            '-1,0',
            '0,0',
        ])
    })
})
