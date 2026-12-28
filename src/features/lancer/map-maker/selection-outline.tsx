import { outlinePath } from '@/lib/grid/outline'
import type { CellId, Grid } from '@/lib/grid/types'
import { EXPORT_TILE_SIZE } from './map-text'

/** What's selected: black and white dashes that move along its outline */
export function SelectionOutline({
    grid,
    cells,
}: {
    grid: Grid
    cells: ReadonlySet<CellId>
}) {
    const path = outlinePath(grid, cells, EXPORT_TILE_SIZE)
    return (
        <g fill="none" data-testid="selection">
            <path
                d={path}
                stroke="#000000"
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={path}
                stroke="#ffffff"
                strokeWidth={2.5}
                strokeDasharray="6 6"
                vectorEffect="non-scaling-stroke"
                className="animate-marching-ants motion-reduce:animate-none"
            />
        </g>
    )
}
