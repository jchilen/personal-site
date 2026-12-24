import { cellId, parseCellId, readingOrder } from './cells'
import { connectedGroups } from './groups'
import type { Cell, CellId, Grid } from './types'

/** How far each tile is from the outside of its group: 1 on the boundary, 2 one step in... */
function tileDepths(
    grid: Grid,
    cells: ReadonlySet<CellId>,
): Map<CellId, number> {
    const depths = new Map<CellId, number>()
    for (const id of cells) {
        const onBoundary = grid
            .edges(parseCellId(id))
            .some(({ outside }) => !outside || !cells.has(cellId(outside)))
        if (onBoundary) depths.set(id, 1)
    }
    // A Map's loop also visits items added along the way, so this works inward layer by layer
    for (const [id, depth] of depths) {
        for (const neighbor of grid.neighbors(parseCellId(id)).map(cellId)) {
            if (cells.has(neighbor) && !depths.has(neighbor))
                depths.set(neighbor, depth + 1)
        }
    }
    return depths
}

/**
 * Ranks the tiles for an object's number or a zone's label, best first. The best one is in the
 * thickest part of the shape:
 *
 * 1. Keep the deepest tiles and those one step shallower. Counting both stops a single slightly
 *    thicker spot, which hex rows cause by chance, from pulling the number into a corner.
 * 2. If those form separate patches, use the one with the most depth, so a second thick spot
 *    can't drag the number toward it.
 * 3. Take the tile nearest that patch's average position, with deeper tiles counting for more.
 *
 * The rest of that patch follows, nearest first, and then every other tile, deepest first. Half
 * tiles are left out unless the group has no full ones.
 */
export function rankLabelCells(grid: Grid, cells: ReadonlySet<CellId>): Cell[] {
    if (cells.size === 0) return []
    const depths = tileDepths(grid, cells)
    const depthOf = (id: CellId): number => depths.get(id) ?? 0

    const fullTiles = [...cells].filter((id) => !grid.isHalf(parseCellId(id)))
    const usable = fullTiles.length > 0 ? fullTiles : [...cells]
    const maxDepth = Math.max(...usable.map(depthOf))
    const candidates = new Set(
        usable.filter((id) => depthOf(id) >= maxDepth - 1),
    )

    const [patch] = connectedGroups(grid, candidates)
        .map((group) => [...group])
        .filter((group) => group.some((id) => depthOf(id) === maxDepth))
        .map((group) => ({
            cells: group.map(parseCellId).sort(readingOrder),
            totalDepth: group.reduce((total, id) => total + depthOf(id), 0),
        }))
        .sort(
            (a, b) =>
                b.totalDepth - a.totalDepth ||
                readingOrder(a.cells[0], b.cells[0]),
        )

    // Everything is multiplied by the total depth instead of dividing by it. That keeps the
    // numbers whole, so real ties are exact and always go to the first tile in reading order.
    const { totalDepth } = patch
    const sum = { x: 0, y: 0 }
    for (const cell of patch.cells) {
        const { x, y } = grid.center(cell)
        const depth = depthOf(cellId(cell))
        sum.x += x * depth
        sum.y += y * depth
    }
    const distance = (cell: Cell): number => {
        const { x, y } = grid.center(cell)
        return grid.squaredDistance(
            { x: x * totalDepth, y: y * totalDepth },
            sum,
        )
    }
    // Sorting keeps ties in the order they started in, which is reading order
    const byDistance = (a: Cell, b: Cell): number => distance(a) - distance(b)
    const patchIds = new Set(patch.cells.map(cellId))
    const others = usable
        .filter((id) => !patchIds.has(id))
        .map(parseCellId)
        .sort(readingOrder)
        .sort(
            (a, b) =>
                depthOf(cellId(b)) - depthOf(cellId(a)) || byDistance(a, b),
        )
    return [...patch.cells.toSorted(byDistance), ...others]
}
