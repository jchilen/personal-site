import { clamp, makeEdge, midpoint, nearestPoint } from './cells'
import type {
    Cell,
    Edge,
    FootprintSize,
    Grid,
    LatticePoint,
    ResizeChange,
    ResizedGrid,
    UnshiftedResize,
} from './types'

// Lattice units: half a square both ways, so centers and corners are whole numbers.

// Clockwise from the top right, as offsets from the center
const CORNERS: readonly LatticePoint[] = [
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: -1, y: -1 },
]

// EDGE_NEIGHBORS[i] is across the edge from CORNERS[i] to the next corner
const EDGE_NEIGHBORS: readonly Cell[] = [
    { col: 1, row: 0 },
    { col: 0, row: 1 },
    { col: -1, row: 0 },
    { col: 0, row: -1 },
]

const CORNER_NEIGHBORS: readonly Cell[] = [
    { col: 1, row: -1 },
    { col: 1, row: 1 },
    { col: -1, row: 1 },
    { col: -1, row: -1 },
]

function step(cell: Cell, by: Cell): Cell {
    return { col: cell.col + by.col, row: cell.row + by.row }
}

function carry(cell: Cell, from: Cell, to: Cell): Cell {
    return step(cell, { col: to.col - from.col, row: to.row - from.row })
}

const TURNS = 4

/** Any number of quarter turns to the right */
function turn(cell: Cell, around: Cell, turns: number): Cell {
    let by = { col: cell.col - around.col, row: cell.row - around.row }
    for (let i = ((turns % TURNS) + TURNS) % TURNS; i > 0; i--)
        by = { col: -by.row, row: by.col }
    return step(around, by)
}

function centerOf({ col, row }: Cell): LatticePoint {
    return { x: 2 * col + 1, y: 2 * row + 1 }
}

function cornersOf(cell: Cell): LatticePoint[] {
    const center = centerOf(cell)
    return CORNERS.map(({ x, y }) => ({ x: center.x + x, y: center.y + y }))
}

function squaredDistance(a: LatticePoint, b: LatticePoint): number {
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}

/**
 * Every square the line between two centers touches. Through an exact corner, that includes the
 * squares on both sides of it, so the result always connects edge to edge.
 */
function line(from: Cell, to: Cell): Cell[] {
    const distanceX = Math.abs(to.col - from.col)
    const distanceY = Math.abs(to.row - from.row)
    const stepX: Cell = { col: Math.sign(to.col - from.col), row: 0 }
    const stepY: Cell = { col: 0, row: Math.sign(to.row - from.row) }
    const cells = [from]
    let current = from
    let movedX = 0
    let movedY = 0
    while (movedX < distanceX || movedY < distanceY) {
        // Which comes first along the line: the next vertical grid line, or the next horizontal?
        const order =
            (1 + 2 * movedX) * distanceY - (1 + 2 * movedY) * distanceX
        if (order === 0) cells.push(step(current, stepX), step(current, stepY))
        if (order <= 0) {
            current = step(current, stepX)
            movedX++
        }
        if (order >= 0) {
            current = step(current, stepY)
            movedY++
        }
        cells.push(current)
    }
    return cells
}

export function squareGrid(cols: number, rows: number): Grid {
    const size = { width: 2 * cols, height: 2 * rows }
    const middle = { x: cols, y: rows }

    const cells = Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols }, (_, col) => ({ col, row })),
    ).flat()

    function has({ col, row }: Cell): boolean {
        return col >= 0 && col < cols && row >= 0 && row < rows
    }

    function edges(cell: Cell): Edge[] {
        const corners = cornersOf(cell)
        return corners.map((corner, i) => {
            const across = step(cell, EDGE_NEIGHBORS[i])
            return makeEdge(
                corner,
                corners[(i + 1) % corners.length],
                has(across) ? across : null,
            )
        })
    }

    function neighbors(cell: Cell): Cell[] {
        return EDGE_NEIGHBORS.map((by) => step(cell, by)).filter(has)
    }

    function adjacent(cell: Cell): Cell[] {
        return [...EDGE_NEIGHBORS, ...CORNER_NEIGHBORS]
            .map((by) => step(cell, by))
            .filter(has)
    }

    /** The square nearest to a point, on the map */
    function closestCell({ x, y }: LatticePoint): Cell {
        return {
            col: clamp(Math.floor(x / 2), 0, cols - 1),
            row: clamp(Math.floor(y / 2), 0, rows - 1),
        }
    }

    function cellAt(point: LatticePoint): Cell | null {
        const { x, y } = point
        if (x < 0 || x > size.width || y < 0 || y > size.height) return null
        return closestCell(point)
    }

    function snapPoint(point: LatticePoint): LatticePoint {
        const cell = closestCell(point)
        const midpoints = edges(cell).map(({ from, to }) => midpoint(from, to))
        return nearestPoint(
            point,
            // The first wins a tie
            [middle, centerOf(cell), ...cornersOf(cell), ...midpoints],
            squaredDistance,
        )
    }

    function footprint(
        footprintSize: FootprintSize,
        point: LatticePoint,
    ): Cell[] {
        const cell = cellAt(point)
        if (!cell) return []
        // Odd sizes are centered on the tile, and even sizes on the nearest corner between tiles
        const isEven = footprintSize % 2 === 0
        const middle = isEven
            ? { col: Math.round(point.x / 2), row: Math.round(point.y / 2) }
            : cell
        const reach = Math.floor(footprintSize / 2)
        return Array.from({ length: footprintSize ** 2 }, (_, i) => ({
            col: middle.col - reach + (i % footprintSize),
            row: middle.row - reach + Math.floor(i / footprintSize),
        })).filter(has)
    }

    function resize({ top, right, bottom, left }: ResizeChange): ResizedGrid {
        const grid = squareGrid(cols + left + right, rows + top + bottom)
        return {
            grid,
            offset: { x: 2 * left, y: 2 * top },
            move: (cell) => {
                const moved = step(cell, { col: left, row: top })
                return grid.has(moved) ? moved : null
            },
        }
    }

    // Squares never shift
    function unshifted(change: ResizeChange): UnshiftedResize {
        const { offset, move } = resize(change)
        return { offset, keeps: (cell) => move(cell) !== null }
    }

    return {
        kind: 'square',
        cols,
        rows,
        cells,
        size,
        middle,
        has,
        isHalf: () => false,
        center: centerOf,
        corners: cornersOf,
        edges,
        labelPoint: centerOf,
        neighbors,
        adjacent,
        cellAt,
        snapPoint,
        line,
        footprint,
        carry,
        turns: TURNS,
        turn,
        distance: (a, b) =>
            Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)),
        squaredDistance,
        needsShift: () => false,
        resize,
        unshifted,
        toPixels: ({ x, y }, tileSize) => ({
            x: (x * tileSize) / 2,
            y: (y * tileSize) / 2,
        }),
        toLattice: ({ x, y }, tileSize) => ({
            x: (x * 2) / tileSize,
            y: (y * 2) / tileSize,
        }),
        pixelSize: (tileSize) => ({
            width: Math.ceil(cols * tileSize),
            height: Math.ceil(rows * tileSize),
        }),
    }
}
