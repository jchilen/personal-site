import { describe, expect, test } from 'vitest'
import { cellId } from '@/lib/grid/cells'
import type { CellId } from '@/lib/grid/types'
import {
    editorTiles,
    MAX_SHAPE_REACH,
    MAX_SHAPE_TILES,
    shapeFrom,
    shapeProblem,
} from './custom-shapes'

const row = (length: number, from = 0): CellId[] =>
    Array.from({ length }, (_, i) => cellId({ col: from + i, row: 0 }))

describe('what can be a footprint', () => {
    test('needs a tile', () => {
        expect(shapeProblem({ kind: 'hex', cells: [] })).toBe('empty')
    })

    test('has to connect by its sides', () => {
        const corner = ['0,0', '1,1'] as const
        expect(shapeProblem({ kind: 'square', cells: corner })).toBe('apart')
        // On the same tiles, hexes one row down and half a hex over share a side
        const hexes = ['0,0', '0,1'] as const
        expect(shapeProblem({ kind: 'hex', cells: hexes })).toBe(null)
        const apart = ['0,0', '2,0'] as const
        expect(shapeProblem({ kind: 'hex', cells: apart })).toBe('apart')
    })

    test('can leave a hole where its anchor is', () => {
        const ring = ['0,-1', '-1,-1', '1,0', '-1,0', '0,1', '-1,1'] as const
        expect(shapeProblem({ kind: 'hex', cells: ring })).toBe(null)
    })

    test('has a limit on its tiles, and on how far they go', () => {
        const block = (count: number): CellId[] =>
            Array.from({ length: count }, (_, i) =>
                cellId({ col: i % 10, row: Math.floor(i / 10) }),
            )
        expect(
            shapeProblem({ kind: 'square', cells: block(MAX_SHAPE_TILES) }),
        ).toBe(null)
        expect(
            shapeProblem({ kind: 'square', cells: block(MAX_SHAPE_TILES + 1) }),
        ).toBe('tooMany')
        const longest = row(2 * MAX_SHAPE_REACH + 1, -MAX_SHAPE_REACH)
        expect(shapeProblem({ kind: 'hex', cells: longest })).toBe(null)
        const tooLong = row(MAX_SHAPE_REACH + 2)
        expect(shapeProblem({ kind: 'hex', cells: tooLong })).toBe('tooLong')
    })
})

describe('tiles on a map as a shape', () => {
    test('come out the same from any row, and in any order', () => {
        // The same three hexes, one on a row that's shifted half a hex
        const even = shapeFrom('hex', ['4,4', '5,4', '4,5'], {
            col: 4,
            row: 4,
        })
        const odd = shapeFrom('hex', ['5,6', '4,5', '5,5'], { col: 4, row: 5 })
        expect(even.cells).toEqual(['0,0', '1,0', '0,1'])
        expect(odd).toEqual(even)
    })
})

describe('the shape editor', () => {
    test('offers 37 hexes or 49 squares, with its anchor in the middle', () => {
        expect(editorTiles('hex', ['0,0']).cells).toHaveLength(37)
        expect(editorTiles('square', ['0,0']).cells).toHaveLength(49)
    })

    test('grows to fit a larger shape', () => {
        const { cells, center } = editorTiles('square', row(6))
        expect(cells).toHaveLength(11 * 11)
        expect(cells).toContainEqual({ ...center, col: center.col + 5 })
    })
})
