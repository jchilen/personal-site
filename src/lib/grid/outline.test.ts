import { describe, expect, test } from 'vitest'
import { cellId } from './cells'
import { hexRowsEvenGrid } from './hex-rows-even'
import {
    chainEdges,
    edgesPath,
    gridEdges,
    gridLinesPath,
    insetTilesPath,
    outlineEdges,
    outlinePath,
} from './outline'
import { squareGrid } from './square'
import type { CellId } from './types'

describe('outlines', () => {
    test('one hex has 6 edges in one loop', () => {
        const grid = hexRowsEvenGrid(5, 5)
        const chains = chainEdges(outlineEdges(grid, new Set<CellId>(['2,2'])))
        expect(chains).toEqual([
            { points: grid.corners({ col: 2, row: 2 }), closed: true },
        ])
    })

    test('a half hex is closed along the side of the map', () => {
        const grid = hexRowsEvenGrid(5, 5)
        const chains = chainEdges(outlineEdges(grid, new Set<CellId>(['-1,1'])))
        expect(chains).toEqual([
            { points: grid.corners({ col: -1, row: 1 }), closed: true },
        ])
    })

    test('two hexes side by side leave out the edge between them', () => {
        const grid = hexRowsEvenGrid(5, 5)
        const edges = outlineEdges(grid, new Set<CellId>(['1,2', '2,2']))
        expect(edges).toHaveLength(10)
        expect(chainEdges(edges)).toHaveLength(1)
    })

    test('a ring has a second loop for its hole', () => {
        const grid = hexRowsEvenGrid(5, 5)
        const ring = new Set(grid.neighbors({ col: 2, row: 2 }).map(cellId))
        const chains = chainEdges(outlineEdges(grid, ring))
        expect(
            chains.map(({ points }) => points.length).sort((a, b) => a - b),
        ).toEqual([6, 18])
        expect(chains.every(({ closed }) => closed)).toBe(true)
    })

    test('two squares touching only at a corner get a loop each', () => {
        const grid = squareGrid(5, 5)
        const chains = chainEdges(
            outlineEdges(grid, new Set<CellId>(['1,1', '2,2'])),
        )
        expect(chains.map(({ points }) => points.length)).toEqual([4, 4])
    })

    test('comes out the same whatever order the tiles were added in', () => {
        // A ring of squares with one corner missing, so two of them touch only at a corner there.
        // The outline runs through that corner, around the hole, and back out: 12 edges + 4.
        const grid = squareGrid(5, 5)
        const ring: CellId[] = ['0,0', '1,0', '0,1', '2,1', '0,2', '1,2', '2,2']
        for (const order of [ring, ring.toReversed()]) {
            const chains = chainEdges(outlineEdges(grid, new Set(order)))
            expect(chains.map(({ points }) => points.length)).toEqual([16])
        }
    })

    test('each edge knows the tile inside it and the tile outside it', () => {
        const grid = squareGrid(5, 5)
        const edges = outlineEdges(grid, new Set<CellId>(['0,0']))
        const sides = edges.map(({ inside, outside }) => [
            cellId(inside),
            outside && cellId(outside),
        ])
        expect(sides).toEqual([
            ['0,0', '1,0'],
            ['0,0', '0,1'],
            ['0,0', null],
            ['0,0', null],
        ])
    })

    test('part of an outline is an open line, starting from its first edge', () => {
        const grid = squareGrid(5, 5)
        const [right, bottom, left] = outlineEdges(
            grid,
            new Set<CellId>(['1,1']),
        )
        expect(chainEdges([left, bottom, right])).toEqual([
            {
                points: [
                    { x: 4, y: 2 },
                    { x: 4, y: 4 },
                    { x: 2, y: 4 },
                    { x: 2, y: 2 },
                ],
                closed: false,
            },
        ])
    })
})

describe('SVG paths', () => {
    test('closes a full outline', () => {
        const path = outlinePath(
            squareGrid(5, 5),
            new Set<CellId>(['1,1']),
            100,
        )
        expect(path).toBe('M200 100L200 200L100 200L100 100Z')
    })

    test('leaves part of an outline open', () => {
        const grid = squareGrid(5, 5)
        const [right] = outlineEdges(grid, new Set<CellId>(['1,1']))
        expect(edgesPath(grid, [right], 100)).toBe('M200 100L200 200')
    })

    test('is empty for no tiles', () => {
        expect(outlinePath(squareGrid(5, 5), new Set(), 100)).toBe('')
    })
})

describe('tiles on their own', () => {
    test('each shrinks toward its own middle', () => {
        const grid = squareGrid(2, 1)
        expect(
            insetTilesPath(grid, new Set<CellId>(['0,0', '1,0']), 100, 0.8),
        ).toBe('M90 10L90 90L10 90L10 10ZM190 10L190 90L110 90L110 10Z')
    })

    test('a half hex keeps a gap on its cut side too', () => {
        const grid = hexRowsEvenGrid(2, 1)
        const path = insetTilesPath(grid, new Set<CellId>(['2,0']), 100, 0.8)
        const xs = [...path.matchAll(/[ML]([\d.]+)/g)].map(([, x]) => Number(x))
        expect(xs).toHaveLength(4)
        expect(Math.min(...xs)).toBeGreaterThan(200)
        expect(Math.max(...xs)).toBeLessThan(250)
    })
})

describe('grid lines', () => {
    test('a 2 × 2 square map has 12 edges', () => {
        expect(gridEdges(squareGrid(2, 2))).toHaveLength(12)
    })

    test('a 2 × 2 hex map has 23 edges', () => {
        // 4 full hexes with 6 sides and 2 half hexes with 4 make 32. The 9 shared ones are 2 in
        // each row and 5 between the rows, so 32 - 9 = 23.
        expect(gridEdges(hexRowsEvenGrid(2, 2))).toHaveLength(23)
    })

    test('the path draws each edge once, and none down a hex map’s left or right side', () => {
        const path = gridLinesPath(hexRowsEvenGrid(2, 2), 100)
        const segments = path.split('M').slice(1)
        // Each of the 2 rows touches both sides, so 23 - 4 = 19
        expect(segments).toHaveLength(19)
        expect(new Set(segments).size).toBe(19)
    })

    test('a square map keeps the lines on all four sides', () => {
        const path = gridLinesPath(squareGrid(2, 2), 100)
        expect(path.split('M').slice(1)).toHaveLength(12)
    })
})
