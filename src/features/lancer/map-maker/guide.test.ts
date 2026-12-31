import { describe, expect, test } from 'vitest'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { Grid, LatticePoint } from '@/lib/grid/types'
import { guideLabel, stepGuide } from './guide'

const hex = hexRowsEvenGrid(20, 20)
const square = squareGrid(20, 20)

describe('guide coordinates', () => {
    test('whole numbers at tile centers', () => {
        expect(guideLabel(hex, hex.center({ col: 0, row: 0 }))).toBe('(1, 1)')
        expect(guideLabel(hex, hex.center({ col: 12, row: 10 }))).toBe(
            '(13, 11)',
        )
        expect(guideLabel(square, square.center({ col: 12, row: 7 }))).toBe(
            '(13, 8)',
        )
    })

    test('go from corner to corner of the map without going below zero', () => {
        const big = hexRowsEvenGrid(25, 25)
        const corners = big.cells
            .flatMap((cell) => big.corners(cell))
            .map((corner) => guideLabel(big, corner).match(/[\d.-]+/g))
        const across = corners.map((label) => Number(label?.[0]))
        const down = corners.map((label) => Number(label?.[1]))
        expect([Math.min(...across), Math.max(...across)]).toEqual([0.5, 26])
        expect([Math.min(...down), Math.max(...down)]).toEqual([0.33, 25.67])

        const flat = squareGrid(30, 30)
        expect(guideLabel(flat, { x: 0, y: 0 })).toBe('(0.5, 0.5)')
        expect(
            guideLabel(flat, { x: flat.size.width, y: flat.size.height }),
        ).toBe('(30.5, 30.5)')
    })

    test('odd hex rows sit half a tile over', () => {
        expect(guideLabel(hex, hex.center({ col: 12, row: 11 }))).toBe(
            '(13.5, 12)',
        )
    })

    test('at most two decimals at corners and edges', () => {
        const { x, y } = hex.center({ col: 12, row: 11 })
        expect(guideLabel(hex, { x: x + 1, y: y - 1 })).toBe('(14, 11.67)')
        expect(guideLabel(hex, { x: x - 0.5, y: y - 1.5 })).toBe(
            '(13.25, 11.5)',
        )
        expect(guideLabel(square, { x: 0, y: 2 })).toBe('(0.5, 1.5)')
    })
})

const ARROWS = [
    { cols: 1, rows: 0 },
    { cols: -1, rows: 0 },
    { cols: 0, rows: 1 },
    { cols: 0, rows: -1 },
]

describe('the map’s exact center', () => {
    // One more row or column can move it from a tile's center to a corner, an edge, or none of them
    test.each([
        ['25 × 25 hex', hexRowsEvenGrid(25, 25), '(13.25, 13)'],
        ['24 × 24 hex', hexRowsEvenGrid(24, 24), '(12.75, 12.5)'],
        ['25 × 24 hex', hexRowsEvenGrid(25, 24), '(13.25, 12.5)'],
        ['25 × 25 square', squareGrid(25, 25), '(13, 13)'],
        ['24 × 24 square', squareGrid(24, 24), '(12.5, 12.5)'],
        ['30 × 30 square', squareGrid(30, 30), '(15.5, 15.5)'],
        ['25 × 24 square', squareGrid(25, 24), '(13, 12.5)'],
    ])('on a %s map', (_, grid, at) => {
        const { width, height } = grid.size
        const center = { x: width / 2, y: height / 2 }
        const near = { x: center.x + 0.1, y: center.y - 0.1 }
        for (const point of [center, near]) {
            expect(grid.snapPoint(point)).toEqual(center)
        }
        expect(guideLabel(grid, center)).toBe(`${at} DEAD CENTER`)
    })

    test('is only taken when it’s the nearest, or tied for it', () => {
        const grid = hexRowsEvenGrid(25, 25)
        const tile = grid.center({ col: 12, row: 12 })
        const between = (tile.x + grid.middle.x) / 2
        const snap = (x: number) => grid.snapPoint({ x, y: tile.y })
        expect(snap(between)).toEqual(grid.middle)
        expect(snap(between - 0.01)).toEqual(tile)
        expect(guideLabel(grid, tile)).toBe('(13, 13)')
    })

    test('is a stop for the arrow keys', () => {
        const grid = hexRowsEvenGrid(25, 25)
        const tile = grid.center({ col: 12, row: 12 })
        const steps = [ARROWS[0], ARROWS[0], ARROWS[1], ARROWS[1]]
        let point = tile
        const labels = steps.map((arrow) => {
            point = stepGuide(grid, point, arrow)
            return guideLabel(grid, point)
        })
        expect(labels).toEqual([
            '(13.25, 13) DEAD CENTER',
            '(13.5, 13)',
            '(13.25, 13) DEAD CENTER',
            '(13, 13)',
        ])
    })
})

describe('stepping a guide with the arrow keys', () => {
    test('from a square’s center, goes to its edge, then the next center', () => {
        const start = square.center({ col: 3, row: 3 })
        const once = stepGuide(square, start, ARROWS[0])
        expect(guideLabel(square, once)).toBe('(4.5, 4)')
        const twice = stepGuide(square, once, ARROWS[0])
        expect(guideLabel(square, twice)).toBe('(5, 4)')
    })

    test('stays put at the edge of the map', () => {
        for (const grid of [hexRowsEvenGrid(3, 3), squareGrid(3, 3)]) {
            const start = grid.center({ col: 0, row: 0 })
            let point = start
            for (let i = 0; i < 10; i++) {
                point = stepGuide(grid, point, ARROWS[1])
            }
            expect(point.x).toBe(0)
        }
    })

    const key = ({ x, y }: LatticePoint): string => `${x},${y}`
    function everySpot(grid: Grid): Set<string> {
        return new Set(
            grid.cells.flatMap((cell) =>
                [
                    grid.middle,
                    grid.center(cell),
                    ...grid.corners(cell),
                    ...grid.edges(cell).map(({ from, to }) => ({
                        x: (from.x + to.x) / 2,
                        y: (from.y + to.y) / 2,
                    })),
                ].map(key),
            ),
        )
    }

    test.each([
        ['hex', hexRowsEvenGrid(4, 4)],
        ['odd-height hex', hexRowsEvenGrid(5, 5)],
        ['square', squareGrid(4, 4)],
    ])('reaches every center, corner, and edge on a %s map', (_, grid) => {
        const start = grid.center({ col: 1, row: 1 })
        const reached = new Map([[key(start), start]])
        for (const point of reached.values()) {
            for (const arrow of ARROWS) {
                const next = stepGuide(grid, point, arrow)
                reached.set(key(next), next)
            }
        }
        expect(new Set(reached.keys())).toEqual(everySpot(grid))
    })
})
