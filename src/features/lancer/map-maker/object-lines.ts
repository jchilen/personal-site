import { cellId } from '@/lib/grid/cells'
import { edgesPath, outlineEdges } from '@/lib/grid/outline'
import type { CellId, Grid } from '@/lib/grid/types'
import type { MapContent } from './map-state'

/** An SVG path along every edge that two objects share */
export function touchingLinesPath(
    grid: Grid,
    tiles: MapContent['tiles'],
    tileSize: number,
): string {
    const objects = new Map<number, Set<CellId>>()
    for (const [id, { object }] of tiles) {
        const cells = objects.get(object)
        if (cells) cells.add(id)
        else objects.set(object, new Set([id]))
    }
    const edges = [...objects].flatMap(([object, cells]) =>
        outlineEdges(grid, cells).filter(({ outside }) => {
            const other = outside && tiles.get(cellId(outside))?.object
            // Each edge belongs to both. Always taking the same one's side also keeps a line's edges
            // going the same way, so they join at the corners
            return typeof other === 'number' && object < other
        }),
    )
    return edgesPath(grid, edges, tileSize)
}
