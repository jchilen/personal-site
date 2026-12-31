import type { Grid, LatticePoint } from '@/lib/grid/types'
import { tileNumber } from './map-text'

// Where the crosshair can go: tile centers, corners, the middles of tile edges, and the map's exact center.

/** Matches the numbers on the rulers, with at most two decimals */
function tileUnits(tiles: number): string {
    // Number drops the zeros at the end
    return String(Number(tileNumber(tiles).toFixed(2)))
}

export function isDeadCenter(
    { middle }: Grid,
    { x, y }: LatticePoint,
): boolean {
    return x === middle.x && y === middle.y
}

/** "(13.5, 12)": in tiles, with the middle of the top left one at (1, 1) */
export function guideLabel(grid: Grid, spot: LatticePoint): string {
    const { x, y } = spot
    const origin = grid.center({ col: 0, row: 0 })
    const column = grid.center({ col: 1, row: 0 }).x - origin.x
    const row = grid.center({ col: 0, row: 1 }).y - origin.y
    const at = `(${tileUnits((x - origin.x) / column)}, ${tileUnits((y - origin.y) / row)})`
    return isDeadCenter(grid, spot) ? `${at} DEAD CENTER` : at
}

// How much a sideways miss counts against a spot, compared to its distance
const SIDEWAYS_COST = 3

/**
 * The next spot in a direction, for the arrow keys. It's half a tile away or less, so that every
 * corner and edge can be reached. At the edge of the map it stays where it is
 */
export function stepGuide(
    grid: Grid,
    from: LatticePoint,
    { cols, rows }: { cols: number; rows: number },
): LatticePoint {
    // A spot on the map's outer edge can count as off the map, so it goes by the nearest tile
    const cell =
        grid.cellAt(from) ??
        grid.cells.reduce((best, other) =>
            grid.squaredDistance(from, grid.center(other)) <
            grid.squaredDistance(from, grid.center(best))
                ? other
                : best,
        )
    const start = grid.toPixels(from, 1)
    const spots = [
        grid.middle,
        ...[cell, ...grid.adjacent(cell)].flatMap((near) => [
            grid.center(near),
            ...grid.corners(near),
            ...grid.edges(near).map(({ from: a, to: b }) => ({
                x: (a.x + b.x) / 2,
                y: (a.y + b.y) / 2,
            })),
        ]),
    ]
    let best = from
    let bestCost = Infinity
    for (const spot of spots) {
        const { x, y } = grid.toPixels(spot, 1)
        const dx = x - start.x
        const dy = y - start.y
        const ahead = dx * cols + dy * rows
        const sideways = Math.abs(dx * rows) + Math.abs(dy * cols)
        // More sideways than ahead belongs to another arrow key
        if (ahead < 0.01 || sideways > ahead + 0.01) continue
        const cost = ahead ** 2 + SIDEWAYS_COST * sideways ** 2
        if (cost < bestCost - 1e-9) {
            best = spot
            bestCost = cost
        }
    }
    return best
}
