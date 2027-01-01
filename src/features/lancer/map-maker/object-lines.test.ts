import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { gridFor, type GridSize, type PlacedTile } from './map-state'
import { touchingLinesPath } from './object-lines'

const SQUARE: GridSize = { kind: 'square', cols: 5, rows: 5 }
const HEX: GridSize = { kind: 'hex', cols: 5, rows: 5 }

/** Each list of tiles is one object, and they all look the same */
function linesOf(size: GridSize, ...objects: CellId[][]): string {
    const tiles = new Map<CellId, PlacedTile>(
        objects.flatMap((ids, i) =>
            ids.map((id) => [
                id,
                { color: '#ff0000', height: 1, lastNumber: 1, object: i + 1 },
            ]),
        ),
    )
    return touchingLinesPath(gridFor(size), tiles, 100)
}

describe('lines between touching objects', () => {
    test('are only on the edge two objects share', () => {
        expect(linesOf(SQUARE, ['0,0'], ['1,0'])).toBe('M100 0L100 100')
        // Whichever was placed first
        expect(linesOf(SQUARE, ['1,0'], ['0,0'])).toBe('M100 100L100 0')
    })

    test('aren’t inside an object, around it, or where two only share a corner', () => {
        expect(linesOf(SQUARE)).toBe('')
        expect(linesOf(SQUARE, ['0,0', '1,0', '1,1'])).toBe('')
        expect(linesOf(SQUARE, ['0,0'], ['1,1'], ['3,0'])).toBe('')
    })

    test('go around a corner in one piece', () => {
        // The second object is around the first one's bottom right corner
        expect(linesOf(SQUARE, ['0,0'], ['1,0', '1,1', '0,1'])).toBe(
            'M100 0L100 100L0 100',
        )
    })

    test('a ring has one all the way around what’s in it', () => {
        const ring: CellId[] = [
            ...(['0,0', '1,0', '2,0', '0,1'] as const),
            ...(['2,1', '0,2', '1,2', '2,2'] as const),
        ]
        expect(linesOf(SQUARE, ring, ['1,1'])).toMatch(/^M[^M]+Z$/)
    })

    test('hexes share one side', () => {
        expect(linesOf(HEX, ['1,1'], ['2,1'])).toMatch(/^M[^ML]+L[^ML]+$/)
        // Three around a corner have three sides between them
        const three = linesOf(HEX, ['1,1'], ['2,1'], ['2,2'])
        expect(three.match(/L/g)).toHaveLength(3)
    })
})
