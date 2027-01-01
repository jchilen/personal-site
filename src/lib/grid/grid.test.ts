import { describe, expect, test } from 'vitest'
import { cellId } from './cells'
import { hexRowsEvenGrid } from './hex-rows-even'
import { squareGrid } from './square'
import { FOOTPRINT_SIZES } from './types'
import type { Cell, Grid, LatticePoint } from './types'

// Rules both kinds of grid have to follow, whatever math is behind them

const GRIDS: [string, Grid][] = [
    ['hex, even number of rows', hexRowsEvenGrid(5, 4)],
    ['hex, odd number of rows', hexRowsEvenGrid(4, 5)],
    ['hex, one tile', hexRowsEvenGrid(1, 1)],
    ['square', squareGrid(5, 4)],
    ['square, one tile', squareGrid(1, 1)],
]

const ids = (cells: Cell[]): string[] => cells.map(cellId)

function between(
    from: LatticePoint,
    to: LatticePoint,
    share: number,
): LatticePoint {
    return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
    }
}

/** Where a tile's middle ends up when it turns by this angle around another's, in real proportions */
function turnedCenter(
    grid: Grid,
    { cell, around, angle }: { cell: Cell; around: Cell; angle: number },
): LatticePoint {
    // The distance between rows is a little under a hex's width
    const tall = grid.turns === 6 ? Math.sqrt(3) / 3 : 1
    const from = grid.center(cell)
    const middle = grid.center(around)
    const x = from.x - middle.x
    const y = (from.y - middle.y) * tall
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    return {
        x: middle.x + x * cos - y * sin,
        y: middle.y + (x * sin + y * cos) / tall,
    }
}

test.each([
    ['hexes', hexRowsEvenGrid(5, 4)],
    ['squares', squareGrid(5, 4)],
])('%s turn to the right around one of them', (_, grid) => {
    for (const around of [
        { col: 2, row: 1 },
        { col: 2, row: 2 },
    ])
        for (const cell of grid.cells)
            for (let turns = -1; turns <= grid.turns; turns++) {
                const turned = grid.center(grid.turn(cell, around, turns))
                const angle = (turns * 2 * Math.PI) / grid.turns
                const expected = turnedCenter(grid, { cell, around, angle })
                expect(turned.x).toBeCloseTo(expected.x)
                expect(turned.y).toBeCloseTo(expected.y)
            }
})

describe.each(GRIDS)('%s', (_, grid) => {
    test('lists each tile once, and has() agrees', () => {
        expect(new Set(ids([...grid.cells])).size).toBe(grid.cells.length)
        expect(grid.cells.every(grid.has)).toBe(true)
    })

    test('keeps every corner inside the map', () => {
        for (const { x, y } of grid.cells.flatMap(grid.corners)) {
            expect(x).toBeGreaterThanOrEqual(0)
            expect(x).toBeLessThanOrEqual(grid.size.width)
            expect(y).toBeGreaterThanOrEqual(0)
            expect(y).toBeLessThanOrEqual(grid.size.height)
        }
    })

    test('gives neighbors the same edge ID and the same two corners', () => {
        for (const cell of grid.cells) {
            for (const edge of grid.edges(cell)) {
                if (!edge.outside) continue
                const match = grid
                    .edges(edge.outside)
                    .find(({ id }) => id === edge.id)
                expect(match).toEqual({
                    id: edge.id,
                    from: edge.to,
                    to: edge.from,
                    outside: cell,
                })
            }
        }
    })

    test('has the same neighbors as the tiles across its edges, all of them on the map', () => {
        for (const cell of grid.cells) {
            const across = grid
                .edges(cell)
                .flatMap(({ outside }) => outside ?? [])
            expect(ids(grid.neighbors(cell)).sort()).toEqual(ids(across).sort())
            expect(grid.neighbors(cell).every(grid.has)).toBe(true)
        }
    })

    test('finds a tile from its center, its label point, and just inside each corner', () => {
        for (const cell of grid.cells) {
            const label = grid.labelPoint(cell)
            expect(grid.cellAt(grid.center(cell))).toEqual(cell)
            expect(grid.cellAt(label)).toEqual(cell)
            for (const corner of grid.corners(cell)) {
                expect(grid.cellAt(between(corner, label, 0.01))).toEqual(cell)
            }
        }
    })

    test('finds no tile outside the map', () => {
        const { width, height } = grid.size
        const middle = { x: width / 2, y: height / 2 }
        expect(grid.cellAt({ ...middle, x: -0.01 })).toBeNull()
        expect(grid.cellAt({ ...middle, x: width + 0.01 })).toBeNull()
        expect(grid.cellAt({ ...middle, y: -0.01 })).toBeNull()
        expect(grid.cellAt({ ...middle, y: height + 0.01 })).toBeNull()
    })

    test('snaps to every center, corner, and edge midpoint from close by', () => {
        for (const cell of grid.cells) {
            const midpoints = grid
                .edges(cell)
                .map(({ from, to }) => between(from, to, 0.5))
            for (const target of [
                grid.center(cell),
                ...grid.corners(cell),
                ...midpoints,
            ]) {
                expect(grid.snapPoint(target)).toEqual(target)
                expect(
                    grid.snapPoint({ x: target.x + 0.1, y: target.y - 0.1 }),
                ).toEqual(target)
            }
        }
    })

    test('draws lines with no gaps between any two tiles', () => {
        for (const from of grid.cells) {
            for (const to of grid.cells) {
                const line = grid.line(from, to)
                expect(line[0]).toEqual(from)
                expect(line.at(-1)).toEqual(to)
                expect(line.every(grid.has)).toBe(true)
                line.slice(1).forEach((cell, i) => {
                    // Squares can list both sides of a corner in a row, which touch diagonally
                    expect(ids(grid.adjacent(line[i]))).toContain(cellId(cell))
                })
            }
        }
    })

    test('draws the same line in either direction', () => {
        for (const from of grid.cells) {
            for (const to of grid.cells) {
                expect(ids(grid.line(from, to)).sort()).toEqual(
                    ids(grid.line(to, from)).sort(),
                )
            }
        }
    })

    test('keeps footprints on the map, with no tile listed twice', () => {
        for (const cell of grid.cells) {
            for (const size of FOOTPRINT_SIZES) {
                const stamp = grid.footprint(size, grid.center(cell))
                expect(ids(stamp)).toContain(cellId(cell))
                expect(stamp.every(grid.has)).toBe(true)
                expect(new Set(ids(stamp)).size).toBe(stamp.length)
            }
        }
    })

    test('carries a group anywhere without changing its shape', () => {
        const from = { col: 1, row: 1 }
        const start = grid.center(from)
        // Rows and columns both ways, by odd and even amounts
        for (const to of [-3, -2, -1, 0, 1, 2, 5].flatMap((col) =>
            [-3, -2, 0, 1, 2, 3].map((row) => ({ col, row })),
        )) {
            const end = grid.center(to)
            for (const cell of grid.cells) {
                const before = grid.center(cell)
                const after = grid.center(grid.carry(cell, from, to))
                expect(after).toEqual({
                    x: before.x + end.x - start.x,
                    y: before.y + end.y - start.y,
                })
            }
        }
    })

    test('converts to pixels and back', () => {
        const point = { x: 3, y: 5 }
        const back = grid.toLattice(grid.toPixels(point, 87), 87)
        expect(back.x).toBeCloseTo(3)
        expect(back.y).toBeCloseTo(5)
    })
})
