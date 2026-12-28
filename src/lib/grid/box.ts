import { cellId } from './cells'
import type { CellId, Grid, LatticePoint } from './types'

type Range = { from: number; to: number }

function rangeOf(values: readonly number[]): Range {
    return { from: Math.min(...values), to: Math.max(...values) }
}

function overlaps(a: Range, b: Range): boolean {
    return a.from < b.to && b.from < a.to
}

/**
 * Every tile a box touches, given two opposite corners of it. Sharing only an edge or a corner doesn't
 * count. Two convex shapes are apart exactly when, seen from the direction of one of their sides,
 * there's a gap between them (the separating axis theorem)
 */
export function cellsInBox(
    grid: Grid,
    a: LatticePoint,
    b: LatticePoint,
): Set<CellId> {
    const across = rangeOf([a.x, b.x])
    const down = rangeOf([a.y, b.y])
    const boxCorners = [across.from, across.to].flatMap((x) =>
        [down.from, down.to].map((y) => ({ x, y })),
    )
    const touched = grid.cells.filter((cell) => {
        const corners = grid.corners(cell)
        return (
            overlaps(rangeOf(corners.map(({ x }) => x)), across) &&
            overlaps(rangeOf(corners.map(({ y }) => y)), down) &&
            corners.every((corner, i) => {
                const next = corners[(i + 1) % corners.length]
                // How far a point is to the side of this edge
                const sideways = ({ x, y }: LatticePoint): number =>
                    x * (next.y - corner.y) - y * (next.x - corner.x)
                return overlaps(
                    rangeOf(corners.map(sideways)),
                    rangeOf(boxCorners.map(sideways)),
                )
            })
        )
    })
    return new Set(touched.map(cellId))
}
