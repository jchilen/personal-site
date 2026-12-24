import { cellId, parseCellId } from './cells'
import type { CellId, Grid } from './types'

/**
 * Splits tiles into groups joined edge to edge. Tiles that only touch at a corner stay apart.
 * `sameGroup` can add a condition, such as two neighbors having the same color.
 */
export function connectedGroups(
    grid: Grid,
    cells: ReadonlySet<CellId>,
    sameGroup: (a: CellId, b: CellId) => boolean = () => true,
): Set<CellId>[] {
    const seen = new Set<CellId>()
    const groups: Set<CellId>[] = []
    for (const start of cells) {
        if (seen.has(start)) continue
        seen.add(start)
        const group = new Set([start])
        // A Set's loop also visits items added along the way, so this spreads until it runs out
        for (const id of group) {
            for (const neighbor of grid
                .neighbors(parseCellId(id))
                .map(cellId)) {
                if (!cells.has(neighbor) || seen.has(neighbor)) continue
                if (!sameGroup(id, neighbor)) continue
                seen.add(neighbor)
                group.add(neighbor)
            }
        }
        groups.push(group)
    }
    return groups
}
