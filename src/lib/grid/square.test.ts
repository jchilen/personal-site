import { describe, expect, test } from 'vitest'
import { cellId } from './cells'
import { squareGrid } from './square'
import type { Cell } from './types'

const cell = (col: number, row: number): Cell => ({ col, row })
const ids = (cells: Cell[]): string[] => cells.map(cellId).sort()

describe('tiles', () => {
    test('has no half tiles', () => {
        const grid = squareGrid(4, 3)
        expect(grid.cells).toHaveLength(12)
        expect(grid.cells.some(grid.isHalf)).toBe(false)
    })
})

describe('neighbors', () => {
    const grid = squareGrid(5, 5)

    test('are the 4 tiles that share an edge', () => {
        expect(ids(grid.neighbors(cell(2, 2)))).toEqual([
            '1,2',
            '2,1',
            '2,3',
            '3,2',
        ])
        expect(ids(grid.neighbors(cell(0, 0)))).toEqual(['0,1', '1,0'])
    })

    test('adjacent tiles include the diagonals', () => {
        expect(ids(grid.adjacent(cell(2, 2)))).toEqual(
            ['1,1', '2,1', '3,1', '1,2', '3,2', '1,3', '2,3', '3,3'].sort(),
        )
        expect(ids(grid.adjacent(cell(0, 0)))).toEqual(['0,1', '1,0', '1,1'])
    })
})

describe('footprints', () => {
    const grid = squareGrid(12, 12)

    test.each([1, 2, 3, 4, 5] as const)(
        'size %i is that many squares each way',
        (size) => {
            expect(grid.footprint(size, { x: 11.2, y: 11.2 })).toHaveLength(
                size * size,
            )
        },
    )

    test('odd sizes are centered on the tile under the pointer', () => {
        // Near the edge of (5, 5), but still inside it
        const stamp = grid.footprint(3, { x: 11.9, y: 10.1 })
        expect(ids(stamp)).toEqual(
            [
                '4,4',
                '5,4',
                '6,4',
                '4,5',
                '5,5',
                '6,5',
                '4,6',
                '5,6',
                '6,6',
            ].sort(),
        )
    })

    test('even sizes are centered on the nearest corner', () => {
        // The corner where (4, 4) and (5, 5) meet is at (10, 10)
        expect(ids(grid.footprint(2, { x: 10.4, y: 9.7 }))).toEqual([
            '4,4',
            '4,5',
            '5,4',
            '5,5',
        ])
        const size4 = grid.footprint(4, { x: 10.4, y: 9.7 })
        expect(size4.map(({ col }) => col).sort()[0]).toBe(3)
        expect(
            size4
                .map(({ col }) => col)
                .sort()
                .at(-1),
        ).toBe(6)
    })

    test('is cut off at the edge of the map', () => {
        expect(ids(grid.footprint(3, { x: 1, y: 1 }))).toEqual([
            '0,0',
            '0,1',
            '1,0',
            '1,1',
        ])
    })
})

describe('lines', () => {
    const grid = squareGrid(8, 8)

    test('a diagonal includes the squares on both sides of each corner', () => {
        expect(ids(grid.line(cell(0, 0), cell(2, 2)))).toEqual(
            ['0,0', '1,0', '0,1', '1,1', '2,1', '1,2', '2,2'].sort(),
        )
    })

    test('a shallow line covers every square it passes through', () => {
        expect(grid.line(cell(0, 0), cell(3, 1)).map(cellId)).toEqual([
            '0,0',
            '1,0',
            // Halfway along, it crosses exactly at the corner between (1, 0) and (2, 1)
            '2,0',
            '1,1',
            '2,1',
            '3,1',
        ])
    })

    test('a steep line works the same way, in any direction', () => {
        expect(grid.line(cell(3, 5), cell(2, 3)).map(cellId)).toEqual([
            '3,5',
            '3,4',
            '2,4',
            '2,3',
        ])
    })
})

describe('export size', () => {
    test('is a whole number of tiles', () => {
        expect(squareGrid(20, 15).pixelSize(100)).toEqual({
            width: 2000,
            height: 1500,
        })
    })
})

describe('resizing', () => {
    test('moves by whole tiles, and never needs a shift direction', () => {
        const before = squareGrid(4, 4)
        expect(before.needsShift(1)).toBe(false)
        const { grid, move } = before.resize({
            top: 1,
            right: 0,
            bottom: -1,
            left: -1,
        })
        expect([grid.cols, grid.rows]).toEqual([3, 4])
        expect(move(cell(1, 0))).toEqual(cell(0, 1))
        expect(move(cell(0, 0))).toBeNull()
        expect(move(cell(1, 3))).toBeNull()
    })
})
