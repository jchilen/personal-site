import { useLayoutEffect, useRef } from 'react'
import { outlinePath } from '@/lib/grid/outline'
import type { CellId, Grid, LatticePoint } from '@/lib/grid/types'
import { MAP_LINE, MAP_LINE_EDGE } from './map-lines'
import type { MapPointer } from './map-pointer'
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
                stroke={MAP_LINE_EDGE}
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={path}
                stroke={MAP_LINE}
                strokeWidth={2.5}
                strokeDasharray="6 6"
                vectorEffect="non-scaling-stroke"
                className="animate-marching-ants motion-reduce:animate-none"
            />
        </g>
    )
}

/** The box a drag with Select draws, from where it started to the pointer */
export function SelectionBox({
    grid,
    from,
    pointer,
}: {
    grid: Grid
    from: LatticePoint
    pointer: MapPointer
}) {
    const ref = useRef<SVGGElement>(null)

    // Moved directly, without rendering, like the ghost
    useLayoutEffect(() => {
        const start = grid.toPixels(from, EXPORT_TILE_SIZE)
        const update = (): void => {
            const end = pointer.mapPoint()
            if (!end) return
            const path = `M${start.x} ${start.y}H${end.x}V${end.y}H${start.x}Z`
            for (const line of ref.current?.children ?? []) {
                line.setAttribute('d', path)
            }
        }
        update()
        return pointer.subscribe(update)
    }, [grid, from, pointer])

    return (
        <g ref={ref} data-testid="selection-box">
            {/* An edge underneath, so it shows over the page beside the map too */}
            <path
                fill={MAP_LINE}
                fillOpacity={0.15}
                stroke={MAP_LINE_EDGE}
                strokeWidth={3.5}
                vectorEffect="non-scaling-stroke"
            />
            <path
                fill="none"
                stroke={MAP_LINE}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
            />
        </g>
    )
}
