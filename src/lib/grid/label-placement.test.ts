import { describe, expect, test } from 'vitest'
import { cellId } from './cells'
import { hexRowsEvenGrid } from './hex-rows-even'
import { rankLabelCells } from './label-placement'
import { squareGrid } from './square'
import type { CellId, FootprintSize, Grid } from './types'

const hexGrid = hexRowsEvenGrid(14, 10)

function row(rowIndex: number, firstCol: number, lastCol: number): CellId[] {
    return Array.from({ length: lastCol - firstCol + 1 }, (_, i) =>
        cellId({ col: firstCol + i, row: rowIndex }),
    )
}

/** Columns firstCol to lastCol on every row from firstRow to lastRow */
function block(
    firstRow: number,
    lastRow: number,
    firstCol: number,
    lastCol: number,
): CellId[] {
    return Array.from({ length: lastRow - firstRow + 1 }, (_, i) =>
        row(firstRow + i, firstCol, lastCol),
    ).flat()
}

function hexagon(col: number, rowIndex: number, size: FootprintSize): CellId[] {
    return hexGrid
        .footprint(size, hexGrid.center({ col, row: rowIndex }))
        .map(cellId)
}

function ranking(grid: Grid, cells: CellId[]): CellId[] {
    return rankLabelCells(grid, new Set(cells)).map(cellId)
}

function labelId(grid: Grid, cells: CellId[]): CellId | undefined {
    return ranking(grid, cells)[0]
}

// The six shapes in the approved mockup, number-placement.png
describe('mockup shapes', () => {
    test('big block with a long arm: the middle of the block', () => {
        expect(labelId(hexGrid, [...hexagon(3, 4, 4), ...row(4, 6, 12)])).toBe(
            '3,4',
        )
    })

    test('thick L: near the inside corner', () => {
        expect(
            labelId(hexGrid, [...block(1, 6, 3, 4), ...block(7, 8, 3, 11)]),
        ).toBe('5,7')
    })

    test('U: the middle of the bottom bar', () => {
        const legs = [...block(1, 6, 2, 3), ...block(1, 6, 10, 11)]
        expect(labelId(hexGrid, [...legs, ...block(7, 8, 2, 11)])).toBe('6,7')
    })

    test('ring: six tiles tie, so the top one wins', () => {
        const hole = new Set(hexagon(6, 5, 3))
        const ring = hexagon(6, 5, 5).filter((id) => !hole.has(id))
        expect(ring).toHaveLength(30)
        expect(labelId(hexGrid, ring)).toBe('6,3')
    })

    test('long wall, 2 tiles thick: the middle of the top row', () => {
        expect(labelId(hexGrid, block(4, 5, 2, 11))).toBe('7,4')
    })

    test('two blocks joined by a thin bridge: the middle of the bigger one', () => {
        const cells = [
            ...hexagon(3, 5, 4),
            ...row(5, 6, 8),
            ...hexagon(10, 5, 3),
        ]
        expect(labelId(hexGrid, cells)).toBe('3,5')
    })
})

describe('half hexes', () => {
    test('are never used when the object has a full hex', () => {
        // (0, 2) is the only full hex, between two half ones
        expect(labelId(hexGrid, ['-1,1', '0,2', '-1,3'])).toBe('0,2')
        expect(labelId(hexGrid, ['14,0', '13,0'])).toBe('13,0')
    })

    test('are used when the object has nothing else', () => {
        expect(labelId(hexGrid, ['-1,1'])).toBe('-1,1')
        expect(labelId(hexGrid, ['14,2'])).toBe('14,2')
    })

    test("don't pull the number toward the side of the map", () => {
        // Counting the half hex, the average would be between (0, 1) and (1, 1), and (0, 1) would
        // win the tie. The three full hexes alone are centered on (1, 1).
        expect(labelId(hexGrid, row(1, -1, 2))).toBe('1,1')
    })

    test('lose a tie they would otherwise win', () => {
        // Both are equally near the average, and the half hex comes first in its row
        expect(labelId(hexGrid, ['-1,1', '0,1'])).toBe('0,1')
    })
})

describe('other shapes', () => {
    test('works the same on squares', () => {
        expect(labelId(squareGrid(10, 10), block(2, 4, 3, 5))).toBe('4,3')
    })

    test('a wall along the edge of the map counts the edge as outside', () => {
        // 3 rows deep against the top: only the middle row is one step in
        expect(labelId(squareGrid(10, 10), block(0, 2, 0, 4))).toBe('2,1')
    })

    test('two equal blocks joined by a bridge: the one further left', () => {
        const cells = [
            ...hexagon(3, 5, 4),
            ...row(5, 6, 7),
            ...hexagon(10, 5, 4),
        ]
        expect(labelId(hexGrid, cells)).toBe('3,5')
    })

    test('thicker tiles count for more', () => {
        // A 7-hex block with a 2-hex arm. The average is exactly halfway between (3, 4) and
        // (4, 4), so the first wins. Counting every tile the same would give (4, 4).
        expect(labelId(hexGrid, [...hexagon(3, 4, 3), ...row(4, 5, 6)])).toBe(
            '3,4',
        )
    })

    test('a long wall loses to a smaller but thicker block', () => {
        const wide = hexRowsEvenGrid(30, 12)
        const cells = [
            ...hexagon(3, 5, 4),
            ...row(5, 6, 9),
            ...block(4, 6, 10, 25),
        ]
        expect(labelId(wide, cells)).toBe('3,5')
    })

    test('between two blocks equally thick, the bigger one wins', () => {
        const wide = hexRowsEvenGrid(30, 12)
        const bigger = [...hexagon(10, 5, 4), ...hexagon(11, 5, 4)]
        expect(
            labelId(wide, [...hexagon(3, 5, 4), ...row(5, 6, 7), ...bigger]),
        ).toBe('10,5')
    })

    test('gives nothing for no tiles', () => {
        expect(ranking(hexGrid, [])).toEqual([])
    })
})

describe('next-best tiles', () => {
    test('go outward from the middle, with ties in reading order', () => {
        expect(ranking(squareGrid(10, 10), row(0, 2, 6))).toEqual([
            '4,0',
            '3,0',
            '5,0',
            '2,0',
            '6,0',
        ])
    })

    test('go by depth, then distance, outside the thickest patch', () => {
        // A 5 × 5 block (3 deep) with a tail. The patch is its middle 3 × 3, so the outer ring and
        // the tail, all 1 deep, come after it, nearest first
        const cells = [...block(0, 4, 0, 4), ...row(0, 5, 7)]
        const ranked = ranking(squareGrid(10, 10), cells)
        const patch = block(1, 3, 1, 3)
        expect(ranked[0]).toBe('2,2')
        expect(ranked.slice(0, 9).sort()).toEqual(patch.sort())
        expect(ranked.slice(9, 13)).toEqual(['2,0', '0,2', '4,2', '2,4'])
        expect(ranked.at(-1)).toBe('7,0')
        expect(ranked).toHaveLength(cells.length)
    })

    test('put a deeper tile first even when a shallower one is nearer', () => {
        // The bigger block's patch wins. The smaller block's middle is 2 deep and far away, but
        // still comes before the bigger block's own 1-deep outer ring
        const wide = squareGrid(20, 10)
        const cells = [
            ...block(0, 4, 0, 4),
            ...row(0, 5, 9),
            ...block(0, 2, 10, 12),
        ]
        expect(ranking(wide, cells)[9]).toBe('11,1')
    })

    test('leave out half hexes, unless there is nothing else', () => {
        expect(ranking(hexGrid, ['-1,1', '0,1', '1,1'])).toEqual(['0,1', '1,1'])
        expect(ranking(hexGrid, ['-1,1'])).toEqual(['-1,1'])
    })
})
