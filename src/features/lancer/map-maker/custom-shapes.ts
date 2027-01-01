import { cellId, parseCellId, readingOrder } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import type { Cell, CellId, Grid } from '@/lib/grid/types'
import {
    gridFor,
    type CustomShape,
    type GridKind,
    type GridSize,
} from './map-state'

// Footprints of someone's own. A shape's tiles are kept as if its anchor were at column 0, row 0, which
// Grid.carry can then put on any tile

/** The most tiles a shape can have */
export const MAX_SHAPE_TILES = 100
/** How far a shape can go from its anchor. A straight wall across the largest map just fits */
export const MAX_SHAPE_REACH = 25
/** How far the editor goes, which is as far as the largest of the other footprints */
const EDITOR_REACH = 3

export const ANCHOR: Cell = { col: 0, row: 0 }
export const ANCHOR_ID = cellId(ANCHOR)

// A grid is kept for as long as its size is, so the sizes are kept too
const sizes = new Map<string, GridSize>()

/** A map of its own for something that reaches this far from its middle tile */
export function roomFor(
    kind: GridKind,
    reach: number,
): { grid: Grid; center: Cell } {
    // One more all around, so no tile is a half one
    const length = 2 * reach + 3
    const key = `${kind} ${length}`
    const size = sizes.get(key) ?? { kind, cols: length, rows: length }
    sizes.set(key, size)
    return {
        grid: gridFor(size),
        center: { col: reach + 1, row: reach + 1 },
    }
}

export function reachOf(kind: GridKind, cells: Iterable<CellId>): number {
    const { grid } = roomFor(kind, 0)
    return Math.max(
        0,
        ...[...cells].map((id) => grid.distance(ANCHOR, parseCellId(id))),
    )
}

/** These tiles as a shape, held by one of them, or by one beside them */
export function shapeFrom(
    kind: GridKind,
    cells: Iterable<CellId>,
    anchor: Cell = ANCHOR,
): CustomShape {
    const { grid } = roomFor(kind, 0)
    return {
        kind,
        // In one order, so that two shapes with the same tiles are written the same way
        cells: [...cells]
            .map((id) => grid.carry(parseCellId(id), anchor, ANCHOR))
            .sort(readingOrder)
            .map(cellId),
    }
}

/** The shape turned to the right around its anchor, in steps of 60° or 90° */
export function turnedShape(
    { kind, cells }: CustomShape,
    turns: number,
): CustomShape {
    const { grid } = roomFor(kind, 0)
    return shapeFrom(
        kind,
        cells.map((id) => cellId(grid.turn(parseCellId(id), ANCHOR, turns))),
    )
}

/** The same for every shape that looks like this one, wherever it's held */
function lookOf(shape: CustomShape): string {
    const [first] = shape.cells
    const { cells } = shapeFrom(shape.kind, shape.cells, parseCellId(first))
    return cells.join(' ')
}

/** False for a shape that looks the same at every angle */
export function canTurn(shape: CustomShape): boolean {
    return lookOf(turnedShape(shape, 1)) !== lookOf(shape)
}

/** The angle of one step, in degrees */
export function turnAngle(kind: GridKind): number {
    return 360 / roomFor(kind, 0).grid.turns
}

/** True if turning one of them can make it look like the other */
export function sameWhenTurned(a: CustomShape, b: CustomShape): boolean {
    if (a.kind !== b.kind || a.cells.length !== b.cells.length) return false
    const { grid } = roomFor(a.kind, 0)
    const look = lookOf(a)
    return Array.from({ length: grid.turns }, (_, turns) => turns).some(
        (turns) => lookOf(turnedShape(b, turns)) === look,
    )
}

/** What keeps some tiles from being a footprint */
export type ShapeProblem = 'empty' | 'apart' | 'tooMany' | 'tooLong'

export function shapeProblem({
    kind,
    cells,
}: CustomShape): ShapeProblem | null {
    if (cells.length === 0) return 'empty'
    if (cells.length > MAX_SHAPE_TILES) return 'tooMany'
    const reach = reachOf(kind, cells)
    if (reach > MAX_SHAPE_REACH) return 'tooLong'
    const { grid, center } = roomFor(kind, reach)
    const placed = cells.map((id) =>
        cellId(grid.carry(parseCellId(id), ANCHOR, center)),
    )
    return connectedGroups(grid, new Set(placed)).length > 1 ? 'apart' : null
}

/** The tiles that the shape editor offers, with room for what's already picked */
export function editorTiles(
    kind: GridKind,
    picked: Iterable<CellId>,
): { grid: Grid; center: Cell; cells: readonly Cell[] } {
    const reach = Math.max(EDITOR_REACH, reachOf(kind, picked))
    const { grid, center } = roomFor(kind, reach)
    return {
        grid,
        center,
        cells: grid.cells.filter(
            (cell) => grid.distance(center, cell) <= reach,
        ),
    }
}
