import type { Cell, CellId, Edge, EdgeId, LatticePoint } from './types'

export function cellId({ col, row }: Cell): CellId {
    return `${col},${row}`
}

export function parseCellId(id: CellId): Cell {
    const [col, row] = id.split(',')
    return { col: Number(col), row: Number(row) }
}

/** For sorting tiles top to bottom, then left to right */
export function readingOrder(a: Cell, b: Cell): number {
    return a.row - b.row || a.col - b.col
}

export function edgeId(a: LatticePoint, b: LatticePoint): EdgeId {
    const [first, second] =
        a.x < b.x || (a.x === b.x && a.y < b.y) ? [a, b] : [b, a]
    return `${first.x},${first.y}|${second.x},${second.y}`
}

export function makeEdge(
    from: LatticePoint,
    to: LatticePoint,
    outside: Cell | null,
): Edge {
    return { id: edgeId(from, to), from, to, outside }
}

export function midpoint(a: LatticePoint, b: LatticePoint): LatticePoint {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/** The candidate closest to a point. The first one wins a tie. */
export function nearestPoint(
    point: LatticePoint,
    candidates: readonly LatticePoint[],
    squaredDistance: (a: LatticePoint, b: LatticePoint) => number,
): LatticePoint {
    return candidates.reduce((best, candidate) =>
        squaredDistance(point, candidate) < squaredDistance(point, best)
            ? candidate
            : best,
    )
}

export function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max)
}
