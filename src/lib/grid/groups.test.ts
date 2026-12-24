import { describe, expect, test } from 'vitest'
import { connectedGroups } from './groups'
import { hexRowsEvenGrid } from './hex-rows-even'
import { squareGrid } from './square'
import type { CellId } from './types'

function groupsOf(groups: Set<CellId>[]): string[][] {
    return groups.map((group) => [...group].sort())
}

describe('connectedGroups', () => {
    test('joins tiles that share an edge', () => {
        const cells = new Set<CellId>(['0,0', '1,0', '2,0', '4,0'])
        expect(groupsOf(connectedGroups(squareGrid(5, 5), cells))).toEqual([
            ['0,0', '1,0', '2,0'],
            ['4,0'],
        ])
    })

    test('keeps squares that only touch at a corner apart', () => {
        const cells = new Set<CellId>(['0,0', '1,1'])
        expect(connectedGroups(squareGrid(5, 5), cells)).toHaveLength(2)
    })

    test('joins half hexes to the full hexes beside them', () => {
        const cells = new Set<CellId>(['-1,1', '0,2', '-1,3'])
        expect(connectedGroups(hexRowsEvenGrid(5, 5), cells)).toHaveLength(1)
    })

    test('only joins neighbors that pass the check', () => {
        const colors = new Map<CellId, string>([
            ['0,0', 'red'],
            ['1,0', 'red'],
            ['2,0', 'blue'],
            ['3,0', 'red'],
        ])
        const groups = connectedGroups(
            squareGrid(5, 5),
            new Set(colors.keys()),
            (a, b) => colors.get(a) === colors.get(b),
        )
        expect(groupsOf(groups)).toEqual([['0,0', '1,0'], ['2,0'], ['3,0']])
    })
})
