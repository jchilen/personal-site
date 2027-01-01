import { describe, expect, test } from 'vitest'
import { cellId } from '@/lib/grid/cells'
import type { CellId, ResizeChange } from '@/lib/grid/types'
import { mapObjects, zoneAreas } from './derive'
import {
    DEFAULT_MAP_COLORS,
    gridFor,
    type GridKind,
    type MapContent,
    type TileFill,
} from './map-state'
import { numberByLook } from './objects'
import {
    previewArea,
    previewResize,
    sideLimits,
    type ResizePreview,
} from './resize-preview'

const NONE = { top: 0, right: 0, bottom: 0, left: 0 }
const RED: TileFill = { color: '#ff0000', height: 1, lastNumber: 1 }

function mapWith(
    size: { kind?: GridKind; cols: number; rows: number },
    tiles: CellId[] = [],
    zone: CellId[] = [],
): MapContent {
    const grid = { kind: 'hex' as const, ...size }
    return {
        grid,
        colors: DEFAULT_MAP_COLORS,
        tiles: numberByLook(grid, new Map(tiles.map((id) => [id, RED]))),
        zones: new Map(zone.length > 0 ? [['OZ', new Set(zone)]] : []),
    }
}

function preview(
    map: MapContent,
    change: Partial<ResizeChange>,
): ResizePreview {
    return previewResize(
        map,
        { objects: mapObjects(map), areas: zoneAreas(map) },
        { ...NONE, ...change },
    )
}

test('each side stops where the map would pass 1 or 50, counting the other side', () => {
    const size = { kind: 'hex', cols: 40, rows: 30 } as const
    const change = { ...NONE, bottom: 5, left: -4 }
    expect(sideLimits(size, change, 'top')).toEqual({ min: -34, max: 15 })
    expect(sideLimits(size, change, 'bottom')).toEqual({ min: -29, max: 20 })
    expect(sideLimits(size, change, 'right')).toEqual({ min: -35, max: 14 })
    expect(sideLimits(size, change, 'left')).toEqual({ min: -39, max: 10 })
})

describe('what a resize adds and removes', () => {
    const square = { kind: 'square', cols: 3, rows: 2 } as const

    test('the tiles of the new row and column', () => {
        const { added, removed, size } = preview(mapWith(square), {
            top: 1,
            right: 1,
        })
        expect(size).toEqual({ kind: 'square', cols: 4, rows: 3 })
        expect(added).toEqual(
            new Set(['0,0', '1,0', '2,0', '3,0', '3,1', '3,2']),
        )
        expect(removed.size).toBe(0)
    })

    test('only what loses tiles is marked, by its own piece', () => {
        const map = mapWith(square, ['0,0', '2,0', '2,1'], ['1,0', '2,0'])
        const { losing, removed, columnToAdd } = preview(map, { right: -1 })
        expect(removed).toEqual(new Set(['2,0', '2,1']))
        expect(losing.objects.map(({ cells }) => cells)).toEqual([
            new Set(['2,0', '2,1']),
        ])
        expect(losing.areas).toHaveLength(1)
        expect(columnToAdd).toBeNull()
    })

    test('the drawing covers both maps', () => {
        const map = mapWith(square)
        expect(
            previewArea(
                gridFor(square),
                preview(map, { left: 2, top: 1, right: -1 }),
            ),
        ).toEqual({ x: -200, y: -100, width: 500, height: 300 })
        expect(
            previewArea(gridFor(square), preview(map, { left: -1 })),
        ).toEqual({ x: 0, y: 0, width: 300, height: 200 })
    })
})

describe('an odd number of top rows', () => {
    // The right half hex of the top row, and the left one of the row below
    const ends = mapWith({ cols: 4, rows: 4 }, ['4,0'], ['-1,1'])

    test('until a direction is picked, only the rows show', () => {
        const { after, added, removed, losing, columnToAdd, origin } = preview(
            ends,
            { top: -1 },
        )
        expect(after).toBeNull()
        expect(added.size).toBe(0)
        expect(removed).toEqual(new Set(['0,0', '1,0', '2,0', '3,0', '4,0']))
        expect(losing).toEqual({ objects: [], areas: [] })
        expect(columnToAdd).toBeNull()
        // Straight down, with no half step
        expect(origin.x).toBe(0)
    })

    test('the shift moves the map half a hex, and cuts the half hexes on that side', () => {
        const right = preview(ends, { top: 1, shift: 'right' })
        expect(right.origin.x).toBe(-50)
        expect(right.removed).toEqual(new Set(['4,0', '4,2']))
        expect(right.losing.objects).toHaveLength(1)
        expect(right.losing.areas).toHaveLength(0)
        expect(right.columnToAdd).toBe('right')

        const left = preview(ends, { top: 1, shift: 'left' })
        expect(left.origin.x).toBe(50)
        expect(left.removed).toEqual(new Set(['-1,1', '-1,3']))
        expect(left.losing.areas).toHaveLength(1)
        expect(left.columnToAdd).toBe('left')
    })

    test('adding that column keeps the tiles', () => {
        const { losing, columnToAdd } = preview(ends, {
            top: 1,
            shift: 'right',
            right: 1,
        })
        expect(losing.objects).toHaveLength(0)
        expect(columnToAdd).toBeNull()
    })

    test('no column when the shift cuts only empty tiles', () => {
        const map = mapWith({ cols: 4, rows: 4 }, ['1,1'])
        const { removed, columnToAdd } = preview(map, {
            top: 1,
            shift: 'right',
        })
        expect(removed.size).toBeGreaterThan(0)
        expect(columnToAdd).toBeNull()
    })

    test('no column for tiles that other sides cut', () => {
        // The whole last column goes, and (3, 0) would then be a half hex, which the shift cuts
        const lastColumn = mapWith({ cols: 4, rows: 4 }, ['3,1'])
        const change = { top: 1, shift: 'right', right: -1 } as const
        expect(preview(lastColumn, change).losing.objects).toHaveLength(1)
        expect(preview(lastColumn, change).columnToAdd).toBeNull()

        const both = mapWith({ cols: 4, rows: 4 }, ['3,0', '3,1'])
        expect(preview(both, change).columnToAdd).toBe('right')

        // A half hex in a row that's removed anyway
        const topRow = mapWith({ cols: 4, rows: 4 }, ['4,0'])
        expect(
            preview(topRow, { top: -1, shift: 'right' }).columnToAdd,
        ).toBeNull()
    })

    test('no column when the map is already as wide as it can be', () => {
        const change = { top: 1, shift: 'right' } as const
        const widest = mapWith({ cols: 50, rows: 4 }, ['50,0'])
        expect(preview(widest, change).losing.objects).toHaveLength(1)
        expect(preview(widest, change).columnToAdd).toBeNull()
        const almost = mapWith({ cols: 49, rows: 4 }, ['49,0'])
        expect(preview(almost, change).columnToAdd).toBe('right')
        // Counting the columns being added
        expect(preview(almost, { ...change, left: 1 }).columnToAdd).toBeNull()
    })
})

describe.each(['hex', 'square'] as const)('%s grids', (kind) => {
    const grid = gridFor({ kind, cols: 5, rows: 4 })

    test.each([
        { left: -1 },
        { left: 2, right: -3 },
        { top: 2, bottom: -3 },
        { top: -2, left: -2, right: 1 },
    ])('with no shift, %o keeps the tiles that move', (change) => {
        const full = { ...NONE, ...change }
        const { keeps, offset } = grid.unshifted(full)
        const resized = grid.resize(full)
        expect(offset).toEqual(resized.offset)
        for (const cell of grid.cells) {
            expect([cellId(cell), keeps(cell)]).toEqual([
                cellId(cell),
                resized.move(cell) !== null,
            ])
        }
    })

    test('the offset is how far every tile moves', () => {
        const {
            move,
            offset,
            grid: next,
        } = grid.resize({
            ...NONE,
            top: 3,
            left: 1,
            right: 1,
            shift: 'left',
        })
        for (const cell of grid.cells) {
            const moved = move(cell)
            if (!moved) throw new Error('Nothing should fall off')
            const before = grid.center(cell)
            const after = next.center(moved)
            expect({
                x: after.x - before.x,
                y: after.y - before.y,
            }).toEqual(offset)
        }
    })
})
