import { describe, expect, test } from 'vitest'
import { cellId, edgeId, parseCellId } from './cells'

describe('cell IDs', () => {
    test('go to a string and back, including the half hexes at column -1', () => {
        expect(cellId({ col: 12, row: 7 })).toBe('12,7')
        expect(parseCellId('12,7')).toEqual({ col: 12, row: 7 })
        expect(parseCellId(cellId({ col: -1, row: 3 }))).toEqual({
            col: -1,
            row: 3,
        })
    })
})

describe('edge IDs', () => {
    test('are the same whichever corner comes first', () => {
        const a = { x: 3, y: -1 }
        const b = { x: 4, y: 1 }
        expect(edgeId(a, b)).toBe('3,-1|4,1')
        expect(edgeId(b, a)).toBe('3,-1|4,1')
    })

    test('sort by y when the corners are in the same column', () => {
        expect(edgeId({ x: 2, y: 3 }, { x: 2, y: 1 })).toBe('2,1|2,3')
    })
})
