import { describe, expect, test } from 'vitest'
import { outlineEdges } from '@/lib/grid/outline'
import type { CellId, PixelPoint } from '@/lib/grid/types'
import {
    BORDER_STYLES,
    BORDER_THICKNESSES,
    gridFor,
    type Border,
    type GridSize,
} from './map-state'
import { borderColor, borderLines, type BorderLine } from './object-borders'

const SIZES: GridSize[] = [
    { kind: 'square', cols: 6, rows: 6 },
    { kind: 'hex', cols: 6, rows: 6 },
]
const SQUARE = gridFor(SIZES[0])
const SOLID = { style: 'solid', thickness: 'M' } as const

function pointsOf({ path }: BorderLine): PixelPoint[] {
    return path
        .slice(1, -1)
        .split('L')
        .map((point) => {
            const [x, y] = point.split(' ').map(Number)
            return { x, y }
        })
}

/** How far a point is from the line through two others */
function distance(
    { x, y }: PixelPoint,
    from: PixelPoint,
    to: PixelPoint,
): number {
    const across = (to.x - from.x) * (y - from.y)
    const down = (to.y - from.y) * (x - from.x)
    return Math.abs(across - down) / Math.hypot(to.x - from.x, to.y - from.y)
}

describe('borderLines', () => {
    test('a solid one touches the edge from inside', () => {
        const [line, ...others] = borderLines(
            SQUARE,
            new Set(['1,1']),
            SOLID,
            100,
        )
        expect(others).toEqual([])
        expect(line.width).toBe(10)
        expect(line.path).toBe('M195 105L195 195L105 195L105 105Z')
    })

    test('it goes around the whole object, and not between its tiles', () => {
        const cells = new Set<CellId>(['1,1', '2,1', '2,2'])
        const lines = borderLines(SQUARE, cells, SOLID, 100)
        expect(lines).toHaveLength(1)
        // The edge from (1, 1) to (2, 1) is at x = 200, and nothing runs along it there
        const middle = pointsOf(lines[0]).filter(
            ({ x, y }) => Math.abs(x - 200) < 10 && y < 190,
        )
        expect(middle.every(({ y }) => y === 105)).toBe(true)
    })

    test('a hole has one around it too, on the object’s side', () => {
        const ring = new Set<CellId>(
            SQUARE.cells
                .filter(({ col, row }) => col < 3 && row < 3)
                .filter(({ col, row }) => col !== 1 || row !== 1)
                .map(({ col, row }): CellId => `${col},${row}`),
        )
        const lines = borderLines(SQUARE, ring, SOLID, 100)
        expect(lines).toHaveLength(2)
        const hole = lines
            .map(pointsOf)
            .find((points) => points.every(({ x }) => x > 50 && x < 250))
        expect(hole?.map(({ x }) => x).sort()).toEqual(
            expect.arrayContaining([95, 205]),
        )
    })

    test.each(
        SIZES.flatMap((size) =>
            BORDER_STYLES.flatMap((style) =>
                BORDER_THICKNESSES.map(
                    (thickness) => [size.kind, style, thickness, size] as const,
                ),
            ),
        ),
    )('on %s tiles, %s in %s never leaves the object', (...args) => {
        const [, style, thickness, size] = args
        const grid = gridFor(size)
        // With corners that go in and out, and on a hex map, a half tile
        const cells = new Set<CellId>([
            ...(['1,1', '2,1', '2,2', '3,3', '2,3', '4,1'] as const),
            ...(size.kind === 'hex' ? (['-1,3', '0,3'] as const) : []),
        ])
        const lines = borderLines(grid, cells, { style, thickness }, 100)
        const edges = outlineEdges(grid, cells).map(({ from, to }) => [
            grid.toPixels(from, 100),
            grid.toPixels(to, 100),
        ])
        for (const line of lines) {
            const points = pointsOf(line)
            for (const point of points) {
                // Its middle is inside, and half its width away from every side at least
                const at = grid.cellAt(grid.toLattice(point, 100))
                expect(at && cells.has(`${at.col},${at.row}`)).toBe(true)
                const nearest = Math.min(
                    ...edges
                        .filter(
                            ([from, to]) =>
                                Math.min(
                                    Math.hypot(
                                        point.x - from.x,
                                        point.y - from.y,
                                    ),
                                    Math.hypot(point.x - to.x, point.y - to.y),
                                ) < 40,
                        )
                        .map(([from, to]) => distance(point, from, to)),
                )
                expect(nearest).toBeGreaterThanOrEqual(line.width / 2 - 0.01)
            }
        }
    })

    test('a double one is two thinner lines, and every size is wider than the last', () => {
        const widths = BORDER_THICKNESSES.map((thickness) => {
            const lines = borderLines(
                SQUARE,
                new Set(['1,1']),
                { style: 'double', thickness },
                100,
            )
            expect(lines).toHaveLength(2)
            return lines[0].width
        })
        expect(widths).toEqual([...widths].sort((a, b) => a - b))
        expect(new Set(widths).size).toBe(3)
    })

    test('the widest one doesn’t run into itself where one side joins two hexes', () => {
        const grid = gridFor(SIZES[1])
        const lines = borderLines(
            grid,
            new Set(['1,1', '2,1']),
            { style: 'double', thickness: 'L' },
            100,
        )
        const { width } = lines[1]
        const inner = pointsOf(lines[1])
        // The ends of the side they share are in the middle of the object, above each other
        const middle = inner
            .map(({ x }) => x)
            .reduce((sum, x) => sum + x / inner.length, 0)
        const neck = inner.filter(({ x }) => Math.abs(x - middle) < 1)
        expect(neck).toHaveLength(2)
        expect(Math.abs(neck[0].y - neck[1].y)).toBeGreaterThan(width)
    })

    test('thickness goes with the size of the tiles', () => {
        const widthAt = (tileSize: number): number =>
            borderLines(SQUARE, new Set(['1,1']), SOLID, tileSize)[0].width
        expect(widthAt(200)).toBe(2 * widthAt(100))
    })

    test('a whole number of dashes goes around, so none is cut short', () => {
        for (const size of SIZES) {
            const [line] = borderLines(
                gridFor(size),
                new Set(['1,1', '2,1']),
                { style: 'dashed', thickness: 'L' },
                100,
            )
            const points = pointsOf(line)
            const around = points.reduce((sum, { x, y }, i) => {
                const next = points[(i + 1) % points.length]
                return sum + Math.hypot(next.x - x, next.y - y)
            }, 0)
            const { on = 0, off = 0 } = line.dash ?? {}
            const count = around / (on + off)
            expect(Math.abs(count - Math.round(count))).toBeLessThan(0.001)
        }
    })
})

describe('borderColor', () => {
    const colorOn = (color: string, border: Partial<Border> = {}): string =>
        borderColor({ ...SOLID, ...border }, { color })

    test('starts out as a darker shade of the object’s', () => {
        expect(colorOn('#804020')).toBe('#402010')
        // Solid, so it shows on a see-through object
        expect(colorOn('#80402040')).toBe('#402010')
    })

    test('is lighter on an object that’s too dark for that', () => {
        expect(colorOn('#000000')).toBe('#808080')
    })

    test('is the one that was picked', () => {
        expect(colorOn('#804020', { color: '#ffffff80' })).toBe('#ffffff80')
    })
})
