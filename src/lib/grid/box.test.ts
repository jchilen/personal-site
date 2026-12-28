import { describe, expect, test } from 'vitest'
import { cellsInBox } from './box'
import { hexRowsEvenGrid } from './hex-rows-even'
import { squareGrid } from './square'

const sorted = (cells: Set<string>): string[] => [...cells].sort()

describe('tiles a box touches', () => {
    // Squares are 2 lattice units wide, and hexes 2 wide with rows 3 apart
    const squares = squareGrid(4, 4)
    const hexes = hexRowsEvenGrid(4, 4)

    test('squares, including ones it only partly covers', () => {
        expect(
            sorted(cellsInBox(squares, { x: 1, y: 1 }, { x: 4.5, y: 1.5 })),
        ).toEqual(['0,0', '1,0', '2,0'])
    })

    test('sharing an edge isn’t touching', () => {
        expect(
            sorted(cellsInBox(squares, { x: 2, y: 2 }, { x: 4, y: 4 })),
        ).toEqual(['1,1'])
    })

    test('drawn from any corner, inside one tile, or past the edge', () => {
        const box = (ax: number, ay: number, bx: number, by: number) =>
            sorted(cellsInBox(squares, { x: ax, y: ay }, { x: bx, y: by }))
        expect(box(3, 3, 1, 1)).toEqual(box(1, 1, 3, 3))
        expect(box(3, 1, 1, 3)).toEqual(box(1, 1, 3, 3))
        expect(box(1.2, 1.2, 1.4, 1.4)).toEqual(['0,0'])
        expect(box(-9, -9, 99, 99)).toHaveLength(16)
        expect(box(-9, -9, -1, -1)).toEqual([])
    })

    test('a hex’s cut-off corners don’t count, though its bounding box would', () => {
        const top = Math.min(
            ...hexes.corners({ col: 1, row: 1 }).map(({ y }) => y),
        )
        const left = Math.min(
            ...hexes.corners({ col: 1, row: 1 }).map(({ x }) => x),
        )
        const corner = cellsInBox(
            hexes,
            { x: left + 0.05, y: top + 0.05 },
            { x: left + 0.15, y: top + 0.1 },
        )
        expect(corner.has('1,1')).toBe(false)
        const middle = hexes.center({ col: 1, row: 1 })
        expect(
            sorted(
                cellsInBox(hexes, middle, {
                    x: middle.x + 0.1,
                    y: middle.y + 0.1,
                }),
            ),
        ).toEqual(['1,1'])
    })
})
