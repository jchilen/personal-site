import { describe, expect, test } from 'vitest'
import { cellId } from './cells'
import { hexRowsEvenGrid } from './hex-rows-even'
import type { Cell, Grid } from './types'

const cell = (col: number, row: number): Cell => ({ col, row })
const ids = (cells: Cell[]): string[] => cells.map(cellId).sort()

describe('tiles', () => {
    test('a 4 × 3 map has 12 full hexes and 3 half hexes', () => {
        const grid = hexRowsEvenGrid(4, 3)
        expect(grid.cells).toHaveLength(15)
        expect(ids(grid.cells.filter(grid.isHalf))).toEqual([
            '-1,1',
            '4,0',
            '4,2',
        ])
    })

    test('half hexes exist only on the side their row leaves open', () => {
        const grid = hexRowsEvenGrid(4, 3)
        expect(grid.has(cell(-1, 0))).toBe(false)
        expect(grid.has(cell(4, 1))).toBe(false)
    })

    test('the top-left hex is full and touches the top and left edges', () => {
        const grid = hexRowsEvenGrid(4, 3)
        expect(grid.isHalf(cell(0, 0))).toBe(false)
        const corners = grid.corners(cell(0, 0))
        expect(corners).toHaveLength(6)
        expect(Math.min(...corners.map(({ x }) => x))).toBe(0)
        expect(Math.min(...corners.map(({ y }) => y))).toBe(0)
    })

    test('odd rows are shifted half a hex to the right', () => {
        const grid = hexRowsEvenGrid(4, 3)
        expect(grid.center(cell(0, 0))).toEqual({ x: 1, y: 2 })
        expect(grid.center(cell(0, 1))).toEqual({ x: 2, y: 5 })
        expect(grid.center(cell(0, 2))).toEqual({ x: 1, y: 8 })
    })

    test('half hexes are cut off at the sides of the map', () => {
        const grid = hexRowsEvenGrid(4, 3)
        expect(grid.corners(cell(-1, 1))).toEqual([
            { x: 0, y: 3 },
            { x: 1, y: 4 },
            { x: 1, y: 6 },
            { x: 0, y: 7 },
        ])
        expect(grid.corners(cell(4, 0))).toEqual([
            { x: 9, y: 4 },
            { x: 8, y: 3 },
            { x: 8, y: 1 },
            { x: 9, y: 0 },
        ])
    })

    test('text on a half hex goes in the middle of the visible part', () => {
        const grid = hexRowsEvenGrid(4, 3)
        expect(grid.labelPoint(cell(1, 1))).toEqual(grid.center(cell(1, 1)))
        expect(grid.labelPoint(cell(-1, 1)).x).toBeCloseTo(4 / 9)
        expect(grid.labelPoint(cell(4, 0)).x).toBeCloseTo(9 - 4 / 9)
    })
})

describe('neighbors', () => {
    const grid = hexRowsEvenGrid(6, 5)

    test('on an even row', () => {
        expect(ids(grid.neighbors(cell(2, 2)))).toEqual(
            ['1,2', '3,2', '1,1', '2,1', '1,3', '2,3'].sort(),
        )
    })

    test('on an odd row', () => {
        expect(ids(grid.neighbors(cell(2, 1)))).toEqual(
            ['1,1', '3,1', '2,0', '3,0', '2,2', '3,2'].sort(),
        )
    })

    test('of the half hexes on each side', () => {
        expect(ids(grid.neighbors(cell(-1, 1)))).toEqual(['0,0', '0,1', '0,2'])
        expect(ids(grid.neighbors(cell(6, 2)))).toEqual(['5,1', '5,2', '5,3'])
    })

    test('of a hex in the corner of the map', () => {
        expect(ids(grid.neighbors(cell(0, 0)))).toEqual(['-1,1', '0,1', '1,0'])
    })

    test('are the same as adjacent tiles', () => {
        for (const hex of grid.cells) {
            expect(grid.adjacent(hex)).toEqual(grid.neighbors(hex))
        }
    })
})

describe('tile under a point', () => {
    const grid = hexRowsEvenGrid(4, 3)

    test('the gaps between the points of the top and bottom rows are not tiles', () => {
        expect(grid.cellAt({ x: 2, y: 0.2 })).toBeNull()
        expect(grid.cellAt({ x: 2, y: 9.8 })).toBeNull()
    })

    test('a point exactly on the side of the map is still a tile', () => {
        expect(grid.cellAt({ x: 0, y: 2 })).toEqual(cell(0, 0))
        expect(grid.cellAt({ x: 9, y: 5 })).toEqual(cell(3, 1))
    })
})

describe('snapping', () => {
    const grid = hexRowsEvenGrid(4, 3)

    test('from a gap in the top row, picks the nearest corner', () => {
        expect(grid.snapPoint({ x: 1.9, y: 0.7 })).toEqual({ x: 2, y: 1 })
    })

    test('from outside the map, picks a point on it', () => {
        expect(grid.snapPoint({ x: 3, y: -4 })).toEqual({ x: 3, y: 0 })
        expect(grid.snapPoint({ x: 3, y: 14 })).toEqual({ x: 3, y: 10 })
        expect(grid.snapPoint({ x: -5, y: 2 })).toEqual({ x: 0, y: 2 })
    })
})

describe('footprints', () => {
    const grid = hexRowsEvenGrid(12, 12)
    const middle = grid.center(cell(5, 5))

    test.each([
        [1, 1],
        [2, 3],
        [3, 7],
        [4, 19],
        [5, 37],
    ] as const)('size %i covers %i hexes', (size, count) => {
        expect(grid.footprint(size, middle)).toHaveLength(count)
    })

    test('size 3 is the hex under the pointer and its neighbors', () => {
        expect(ids(grid.footprint(3, middle))).toEqual(
            ids([cell(5, 5), ...grid.neighbors(cell(5, 5))]),
        )
    })

    test('size 2 has one hex on top, around the corner nearest the pointer', () => {
        // The bottom point of (5, 5)
        const corner = { x: middle.x + 0.2, y: middle.y + 1.8 }
        expect(ids(grid.footprint(2, corner))).toEqual(['5,5', '5,6', '6,6'])
    })

    test('size 2 flipped has two hexes on top', () => {
        // The top point of (5, 5)
        const corner = { x: middle.x + 0.2, y: middle.y - 1.8 }
        expect(ids(grid.footprint(2, corner, { flipped: true }))).toEqual([
            '5,4',
            '5,5',
            '6,4',
        ])
    })

    test('size 2 in the exact middle of a hex uses it as the single hex', () => {
        expect(ids(grid.footprint(2, middle))).toEqual(['5,5', '5,6', '6,6'])
        expect(ids(grid.footprint(2, middle, { flipped: true }))).toEqual([
            '5,4',
            '5,5',
            '6,4',
        ])
    })

    test('is cut off at the edge of the map, but keeps half hexes', () => {
        expect(ids(grid.footprint(3, grid.center(cell(0, 0))))).toEqual([
            '-1,1',
            '0,0',
            '0,1',
            '1,0',
        ])
    })

    test('is empty when the pointer is not on a tile', () => {
        expect(grid.footprint(3, { x: -3, y: 5 })).toEqual([])
        expect(grid.footprint(2, { x: 2, y: 0.2 })).toEqual([])
    })
})

describe('lines', () => {
    const grid = hexRowsEvenGrid(8, 9)

    test('along a row', () => {
        expect(grid.line(cell(1, 2), cell(4, 2)).map(cellId)).toEqual([
            '1,2',
            '2,2',
            '3,2',
            '4,2',
        ])
    })

    test('are never longer than they need to be', () => {
        // Straight down 8 rows, which takes 8 steps
        expect(grid.line(cell(3, 0), cell(3, 8))).toHaveLength(9)
        // A steep one: 6 rows down gets you 3 hexes across for free, so 6 steps
        expect(grid.line(cell(1, 0), cell(3, 6))).toHaveLength(7)
        // A shallow one: 6 across and 1 down
        expect(grid.line(cell(0, 0), cell(6, 1))).toHaveLength(8)
    })

    test('cover the same hexes in either direction, even along the edge between two', () => {
        const large = hexRowsEvenGrid(12, 9)
        const there = large.line(cell(0, 0), cell(10, 7))
        const back = large.line(cell(10, 7), cell(0, 0))
        expect(ids(back)).toEqual(ids(there))
    })

    test('down the left side stay on the map', () => {
        expect(grid.line(cell(-1, 1), cell(-1, 5)).map(cellId)).toEqual([
            '-1,1',
            '0,2',
            '-1,3',
            '0,4',
            '-1,5',
        ])
    })

    test('down the right side stay on the map', () => {
        expect(grid.line(cell(8, 0), cell(8, 4)).map(cellId)).toEqual([
            '8,0',
            '7,1',
            '8,2',
            '7,3',
            '8,4',
        ])
    })
})

describe('export size', () => {
    test.each([
        [30, 30, 100, 3050, 2627],
        [32, 28, 100, 3250, 2454],
        [1, 1, 100, 150, 116],
        [50, 50, 87, 4394, 3793],
    ])(
        '%i × %i at %i px per hex is %i × %i',
        (cols, rows, tileSize, width, height) => {
            expect(hexRowsEvenGrid(cols, rows).pixelSize(tileSize)).toEqual({
                width,
                height,
            })
        },
    )

    test('hexes are 100 px from flat side to flat side', () => {
        const grid = hexRowsEvenGrid(3, 3)
        const left = grid.toPixels(grid.center(cell(0, 0)), 100)
        const right = grid.toPixels(grid.center(cell(1, 0)), 100)
        expect(right.x - left.x).toBe(100)
        expect(left).toEqual({ x: 50, y: expect.closeTo(57.735, 3) })
    })
})

describe('resizing', () => {
    const none = { top: 0, right: 0, bottom: 0, left: 0 }

    // Where every tile sits compared with the first one. Equal lists mean an unchanged shape.
    function shape(grid: Grid, cells: Cell[]): string[] {
        const first = grid.center(cells[0])
        return cells.map((hex) => {
            const { x, y } = grid.center(hex)
            return `${x - first.x},${y - first.y}`
        })
    }

    test('columns on the left push everything right', () => {
        const { grid, move } = hexRowsEvenGrid(4, 3).resize({
            ...none,
            left: 2,
        })
        expect([grid.cols, grid.rows]).toEqual([6, 3])
        expect(move(cell(0, 0))).toEqual(cell(2, 0))
        expect(move(cell(0, 1))).toEqual(cell(2, 1))
    })

    test('rows and columns on the right and bottom move nothing', () => {
        const { grid, move } = hexRowsEvenGrid(4, 3).resize({
            ...none,
            right: 1,
            bottom: 2,
        })
        expect([grid.cols, grid.rows]).toEqual([5, 5])
        expect(move(cell(2, 1))).toEqual(cell(2, 1))
    })

    test('a half hex becomes whole when a column is added on its side', () => {
        const left = hexRowsEvenGrid(4, 3).resize({ ...none, left: 1 })
        expect(left.move(cell(-1, 1))).toEqual(cell(0, 1))
        expect(left.grid.isHalf(cell(0, 1))).toBe(false)
        const right = hexRowsEvenGrid(4, 3).resize({ ...none, right: 1 })
        expect(right.move(cell(4, 0))).toEqual(cell(4, 0))
        expect(right.grid.isHalf(cell(4, 0))).toBe(false)
    })

    test('an even number of top rows moves straight down', () => {
        const { move } = hexRowsEvenGrid(4, 4).resize({ ...none, top: 2 })
        expect(move(cell(1, 0))).toEqual(cell(1, 2))
        expect(move(cell(1, 1))).toEqual(cell(1, 3))
    })

    test('only an odd number of top rows needs a shift direction', () => {
        const grid = hexRowsEvenGrid(4, 4)
        expect([-2, -1, 0, 1, 2].map(grid.needsShift)).toEqual([
            false,
            true,
            false,
            true,
            false,
        ])
        expect(() => grid.resize({ ...none, top: 1 })).toThrow(
            'shift direction',
        )
    })

    test.each([
        [1, 'right', 1],
        [1, 'left', -1],
        [3, 'right', 1],
        [3, 'left', -1],
        [-1, 'right', 1],
        [-1, 'left', -1],
    ] as const)(
        '%i top rows shifted %s keeps shapes intact',
        (top, shift, halfHexes) => {
            const before = hexRowsEvenGrid(12, 12)
            const cells = before.footprint(4, before.center(cell(5, 5)))
            const after = before.resize({ ...none, top, shift })
            const moved = cells.flatMap((hex) => after.move(hex) ?? [])
            expect(moved).toHaveLength(19)
            expect(shape(after.grid, moved)).toEqual(shape(before, cells))

            const from = before.center(cells[0])
            const to = after.grid.center(moved[0])
            expect(to).toEqual({ x: from.x + halfHexes, y: from.y + 3 * top })
        },
    )

    test('shifting drops only the half hexes on that side', () => {
        const before = hexRowsEvenGrid(4, 4)
        const lost = (shift: 'left' | 'right'): string[] => {
            const { move } = before.resize({ ...none, top: 1, shift })
            return ids(before.cells.filter((hex) => move(hex) === null))
        }
        expect(lost('right')).toEqual(['4,0', '4,2'])
        expect(lost('left')).toEqual(['-1,1', '-1,3'])
    })

    test('a column on the side it shifts toward keeps everything', () => {
        const before = hexRowsEvenGrid(4, 4)
        const right = before.resize({
            ...none,
            top: 1,
            right: 1,
            shift: 'right',
        })
        const left = before.resize({ ...none, top: 1, left: 1, shift: 'left' })
        expect(before.cells.every((hex) => right.move(hex) !== null)).toBe(true)
        expect(before.cells.every((hex) => left.move(hex) !== null)).toBe(true)
    })

    test('removing rows drops the tiles in them', () => {
        const before = hexRowsEvenGrid(4, 4)
        const { move } = before.resize({ ...none, top: -2 })
        expect(move(cell(1, 1))).toBeNull()
        expect(move(cell(1, 2))).toEqual(cell(1, 0))
    })
})
