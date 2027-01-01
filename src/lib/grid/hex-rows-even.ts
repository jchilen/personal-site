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

// Pointy-top hexes in horizontal rows, matching Foundry's "Hexagonal Rows - Even": row 0 starts
// with a full hex in the top-left corner, and odd rows are shifted half a hex to the right.
//
// Lattice units: x is half a hex width, and y is stretched by √3 so corners are whole numbers.

/** Axial coordinates: moving by (q, r) is the same step on every row, unlike (col, row) */
type Axial = { q: number; r: number }

const SQRT3 = Math.sqrt(3)

// Clockwise from the top right, as offsets from the center
const CORNERS: readonly LatticePoint[] = [
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: 0, y: 2 },
    { x: -1, y: 1 },
    { x: -1, y: -1 },
    { x: 0, y: -2 },
]

// NEIGHBORS[i] is across the edge from CORNERS[i] to the next corner
const NEIGHBORS: readonly Axial[] = [
    { q: 1, r: 0 },
    { q: 0, r: 1 },
    { q: -1, r: 1 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
    { q: 1, r: -1 },
]

// Which of the corners above are on the map, for a hex cut in half by its left or right side
const LEFT_SIDE_CORNERS = [5, 0, 1, 2]
const RIGHT_SIDE_CORNERS = [2, 3, 4, 5]

// The visible half's center of mass is 4/9 of a unit in from the cut
const HALF_LABEL_OFFSET = 4 / 9

// Small enough never to matter on screen, big enough to settle ties between hexes
const NUDGE = 1e-6

function isOdd(value: number): boolean {
    return value % 2 !== 0
}

function toAxial({ col, row }: Cell): Axial {
    return { q: col - (row - (row & 1)) / 2, r: row }
}

function fromAxial({ q, r }: Axial): Cell {
    return { col: q + (r - (r & 1)) / 2, row: r }
}

function centerOf({ col, row }: Cell): LatticePoint {
    return { x: 2 * col + 1 + (row & 1), y: 3 * row + 2 }
}

/** The hex containing a point, whether or not it's on the map */
function hexAt({ x, y }: LatticePoint): Cell {
    const r = (y - 2) / 3
    const q = (x - 1 - r) / 2
    const s = -q - r
    let roundedQ = Math.round(q)
    let roundedR = Math.round(r)
    const roundedS = Math.round(s)
    // Rounding can break q + r + s = 0, so work out the least certain one from the other two
    const errorQ = Math.abs(roundedQ - q)
    const errorR = Math.abs(roundedR - r)
    const errorS = Math.abs(roundedS - s)
    if (errorQ > errorR && errorQ > errorS) roundedQ = -roundedR - roundedS
    else if (errorR > errorS) roundedR = -roundedQ - roundedS
    // Adding 0 turns -0 into 0
    return fromAxial({ q: roundedQ + 0, r: roundedR + 0 })
}

function hexDistance(a: Cell, b: Cell): number {
    const from = toAxial(a)
    const to = toAxial(b)
    const dq = to.q - from.q
    const dr = to.r - from.r
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr))
}

/** By the same axial step for every hex, since (col, row) steps differ between odd and even rows */
function carry(cell: Cell, from: Cell, to: Cell): Cell {
    const { q, r } = toAxial(cell)
    const start = toAxial(from)
    const end = toAxial(to)
    return fromAxial({ q: q + end.q - start.q, r: r + end.r - start.r })
}

const TURNS = 6

/** Any number of sixths of a turn to the right */
function turn(cell: Cell, around: Cell, turns: number): Cell {
    const middle = toAxial(around)
    const from = toAxial(cell)
    let step: Axial = { q: from.q - middle.q, r: from.r - middle.r }
    for (let i = ((turns % TURNS) + TURNS) % TURNS; i > 0; i--)
        step = { q: -step.r, r: step.q + step.r }
    return fromAxial({ q: middle.q + step.q, r: middle.r + step.r })
}

/** Every hex within `radius` steps of the center */
function hexesWithin(center: Cell, radius: number): Cell[] {
    const { q, r } = toAxial(center)
    const hexes: Cell[] = []
    for (let dr = -radius; dr <= radius; dr++) {
        const first = Math.max(-radius, -radius - dr)
        const last = Math.min(radius, radius - dr)
        for (let dq = first; dq <= last; dq++)
            hexes.push(fromAxial({ q: q + dq, r: r + dr }))
    }
    return hexes
}

/** Three hexes around the nearest corner: one above two, or flipped, one below two */
function triangleAt({ x, y }: LatticePoint, isFlipped: boolean): Cell[] {
    // The corner is the bottom point of the single hex, so the nearest corner belongs to the hex
    // nearest to a spot 2 units up, or 2 down when flipped. The nudge makes the middle of a tile always
    // pick that tile as the single hex.
    const up = 2 - NUDGE
    const single = hexAt({ x, y: isFlipped ? y + up : y - up })
    const { q, r } = toAxial(single)
    const pair = isFlipped
        ? [NEIGHBORS[4], NEIGHBORS[5]] // top left, top right
        : [NEIGHBORS[2], NEIGHBORS[1]] // bottom left, bottom right
    return [
        single,
        ...pair.map((step) => fromAxial({ q: q + step.q, r: r + step.r })),
    ]
}

export function hexRowsEvenGrid(cols: number, rows: number): Grid {
    const size = { width: 2 * cols + 1, height: 3 * (rows - 1) + 4 }
    const middle = { x: size.width / 2, y: size.height / 2 }

    function has({ col, row }: Cell): boolean {
        if (row < 0 || row >= rows) return false
        return isOdd(row) ? col >= -1 && col < cols : col >= 0 && col <= cols
    }

    function isHalf(cell: Cell): boolean {
        return has(cell) && (cell.col === -1 || cell.col === cols)
    }

    const cells = Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols + 1 }, (_, i) => ({
            col: isOdd(row) ? i - 1 : i,
            row,
        })),
    ).flat()

    function visibleCorners(cell: Cell): number[] {
        if (!isHalf(cell)) return CORNERS.map((_, i) => i)
        return cell.col === -1 ? LEFT_SIDE_CORNERS : RIGHT_SIDE_CORNERS
    }

    function cornerPoint(cell: Cell, index: number): LatticePoint {
        const center = centerOf(cell)
        return {
            x: center.x + CORNERS[index].x,
            y: center.y + CORNERS[index].y,
        }
    }

    function corners(cell: Cell): LatticePoint[] {
        return visibleCorners(cell).map((index) => cornerPoint(cell, index))
    }

    function edges(cell: Cell): Edge[] {
        const { q, r } = toAxial(cell)
        const visible = visibleCorners(cell)
        return visible.map((index, i) => {
            const next = visible[(i + 1) % visible.length]
            const step = NEIGHBORS[index]
            const across = fromAxial({ q: q + step.q, r: r + step.r })
            // A half hex's cut side has no hex across it on the map, so it comes out as null too
            return makeEdge(
                cornerPoint(cell, index),
                cornerPoint(cell, next),
                has(across) ? across : null,
            )
        })
    }

    function neighbors(cell: Cell): Cell[] {
        const { q, r } = toAxial(cell)
        return NEIGHBORS.map((step) =>
            fromAxial({ q: q + step.q, r: r + step.r }),
        ).filter(has)
    }

    function labelPoint(cell: Cell): LatticePoint {
        const center = centerOf(cell)
        if (!isHalf(cell)) return center
        const inward = cell.col === -1 ? HALF_LABEL_OFFSET : -HALF_LABEL_OFFSET
        return { x: center.x + inward, y: center.y }
    }

    /**
     * Keeps a point just inside the left and right sides. Exactly on a side, rounding could pick
     * the hex beyond it.
     */
    function insideSides({ x, y }: LatticePoint): LatticePoint {
        return { x: clamp(x, NUDGE, size.width - NUDGE), y }
    }

    function cellAt(point: LatticePoint): Cell | null {
        const { x, y } = point
        if (x < 0 || x > size.width || y < 0 || y > size.height) return null
        const cell = hexAt(insideSides(point))
        return has(cell) ? cell : null
    }

    function squaredDistance(a: LatticePoint, b: LatticePoint): number {
        // y is stretched by √3, so real distance is x² + y²/3. Times 3 keeps it whole.
        return 3 * (a.x - b.x) ** 2 + (a.y - b.y) ** 2
    }

    function snapPoint(point: LatticePoint): LatticePoint {
        // The gaps above and below the outer hexes have no tile, so look just inside them
        const y = clamp(point.y, 1 + NUDGE, size.height - 1 - NUDGE)
        const cell = hexAt(insideSides({ x: point.x, y }))
        const midpoints = edges(cell).map(({ from, to }) => midpoint(from, to))
        return nearestPoint(
            point,
            // The first wins a tie
            [middle, centerOf(cell), ...corners(cell), ...midpoints],
            squaredDistance,
        )
    }

    function line(from: Cell, to: Cell): Cell[] {
        const steps = hexDistance(from, to)
        if (steps === 0) return [from]
        const start = centerOf(from)
        const end = centerOf(to)
        return Array.from({ length: steps + 1 }, (_, i) => {
            const t = i / steps
            return hexAt(
                insideSides({
                    // The nudge isn't parallel to any hex side, so no sample sits on an edge
                    x: start.x + (end.x - start.x) * t + NUDGE,
                    y: start.y + (end.y - start.y) * t + 3 * NUDGE,
                }),
            )
        })
    }

    function footprint(
        footprintSize: FootprintSize,
        point: LatticePoint,
        isFlipped = false,
    ): Cell[] {
        const cell = cellAt(point)
        if (!cell) return []
        if (footprintSize === 1) return [cell]
        if (footprintSize === 2) return triangleAt(point, isFlipped).filter(has)
        return hexesWithin(cell, footprintSize - 2).filter(has)
    }

    function resize({
        top,
        right,
        bottom,
        left,
        shift,
    }: ResizeChange): ResizedGrid {
        if (isOdd(top) && !shift) {
            throw new Error('An odd number of top rows needs a shift direction')
        }
        const grid = hexRowsEvenGrid(cols + left + right, rows + top + bottom)
        // Moving down one row in axial coordinates also moves half a hex right, so step q back to
        // cancel it. An odd number of rows leaves half a hex over, to the left or the right.
        const halfStep = isOdd(top) ? (shift === 'right' ? 1 : -1) : 0
        const dq = left + (halfStep - top) / 2
        return {
            grid,
            offset: { x: 2 * left + halfStep, y: 3 * top },
            move: (cell) => {
                const { q, r } = toAxial(cell)
                const moved = fromAxial({ q: q + dq, r: r + top })
                return grid.has(moved) ? moved : null
            },
        }
    }

    function unshifted({
        top,
        right,
        bottom,
        left,
    }: ResizeChange): UnshiftedResize {
        const width = 2 * (cols + left + right) + 1
        return {
            offset: { x: 2 * left, y: 3 * top },
            keeps: (cell) => {
                const row = cell.row + top
                const x = centerOf(cell).x + 2 * left
                // A half hex's center is right on the edge
                return (
                    row >= 0 &&
                    row < rows + top + bottom &&
                    x >= 0 &&
                    x <= width
                )
            },
        }
    }

    return {
        kind: 'hex',
        cols,
        rows,
        cells,
        size,
        middle,
        has,
        isHalf,
        center: centerOf,
        corners,
        edges,
        labelPoint,
        neighbors,
        adjacent: neighbors, // hexes that share a corner always share an edge too
        cellAt,
        snapPoint,
        line,
        footprint,
        carry,
        turns: TURNS,
        turn,
        distance: hexDistance,
        squaredDistance,
        needsShift: isOdd,
        resize,
        unshifted,
        toPixels: ({ x, y }, tileSize) => ({
            x: (x * tileSize) / 2,
            y: (y * tileSize) / 2 / SQRT3,
        }),
        toLattice: ({ x, y }, tileSize) => ({
            x: (x * 2) / tileSize,
            y: (y * 2 * SQRT3) / tileSize,
        }),
        pixelSize: (tileSize) => ({
            width: Math.ceil((size.width * tileSize) / 2),
            height: Math.ceil((size.height * tileSize) / 2 / SQRT3),
        }),
    }
}
