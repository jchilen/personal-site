import { describe, expect, test } from 'vitest'
import { cellId, parseCellId } from '@/lib/grid/cells'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { CellId } from '@/lib/grid/types'
import { newMapDoc, type LegendType, type MapDoc } from './map-state'
import {
    erasable,
    eraserCells,
    findBrush,
    footprintAt,
    footprintShape,
    stampFootprint,
    strokeCells,
    wouldReplace,
} from './tools'
import { customZoneKey } from './zones'

const CRATES: LegendType = {
    id: 'crates',
    color: '#137ece',
    height: 1,
    lastNumber: 1,
    footprint: 3,
    flipped: false,
}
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

    test('has its own stamp size', () => {
        const size = (choice: Parameters<typeof findBrush>[1]) =>
            stampFootprint(doc, findBrush(doc, choice)).size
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
                const erased = new Set(eraserCells(grid, from, to, size))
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

    test('an eraser held still covers its footprint once', () => {
        const grid = hexRowsEvenGrid(12, 12)
        const point = grid.center({ col: 5, row: 5 })
        expect(eraserCells(grid, point, point, 3)).toHaveLength(7)
        expect(eraserCells(grid, point, point, 2)).toHaveLength(3)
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
        const flipped = footprintShape('hex', 2, { flipped: true })
        expect(flipped.middle).toEqual({ x: tileCenter.x, y: tileCenter.y - 2 })
    })
})

describe('what a tool affects', () => {
    const cells: CellId[] = ['1,1', '2,1']

    test('replacing is only another color or height', () => {
        const on = (color: string, height: 1 | 2) =>
            wouldReplace(
                new Map([['1,1', { color, height, lastNumber: height }]]),
                cells,
                CRATES,
            )
        expect(wouldReplace(new Map(), cells, CRATES)).toBe(false)
        expect(on('#137ece', 1)).toBe(false)
        expect(on('#137ece', 2)).toBe(true)
        expect(on('#e66e6a', 1)).toBe(true)
    })

    test('the eraser clears any object, or only the brush’s zone', () => {
        const map: MapDoc = {
            ...doc,
            tiles: new Map([
                ['1,1', { color: '#e66e6a', height: 2, lastNumber: 2 }],
            ]),
            zones: new Map([
                ['EZ', new Set<CellId>(['2,1'])],
                ['CZ', new Set<CellId>(['1,1'])],
            ]),
        }
        expect(erasable(map, { layer: 'object', type: CRATES }, cells)).toEqual(
            ['1,1'],
        )
        expect(erasable(map, { layer: 'zone', zone: 'EZ' }, cells)).toEqual([
            '2,1',
        ])
        expect(erasable(map, { layer: 'zone', zone: 'DZ' }, cells)).toEqual([])
    })
})
