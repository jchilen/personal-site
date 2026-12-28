import { useId } from 'react'
import { insetTilesPath, outlinePath } from '@/lib/grid/outline'
import type { CellId, Grid } from '@/lib/grid/types'
import { EXPORT_TILE_SIZE } from './map-text'
import { REMOVAL_COLOR } from './palette'

type RemovalHatchProps = {
    grid: Grid
    cells: ReadonlySet<CellId>
    /** From one stripe to the next, in map pixels */
    gap?: number
    /** Hatches each tile on its own, at this part of its size */
    tileScale?: number
}

/** Red stripes over tiles that are about to go */
export function RemovalHatch({
    grid,
    cells,
    gap = 14,
    tileScale,
}: RemovalHatchProps) {
    const hatch = useId()
    return (
        <>
            <pattern
                id={hatch}
                width={gap}
                height={gap}
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
            >
                <rect width={gap / 2} height={gap} fill={REMOVAL_COLOR} />
            </pattern>
            <path
                d={
                    tileScale === undefined
                        ? outlinePath(grid, cells, EXPORT_TILE_SIZE)
                        : insetTilesPath(
                              grid,
                              cells,
                              EXPORT_TILE_SIZE,
                              tileScale,
                          )
                }
                fill={`url(#${hatch})`}
            />
        </>
    )
}
