import { gridLinesPath } from '@/lib/grid/outline'
import type { Grid } from '@/lib/grid/types'
import type { MapObject } from './derive'
import { MapBackground } from './map-background'
import {
    ObjectBorders,
    ObjectFills,
    TouchingLines,
    ZoneLines,
    ZoneTints,
} from './map-layers'
import type { MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { opacityOf, solidColor } from './palette'
import { zoneDrawings } from './zone-outlines'

/** A map without its text, which would be too small to read */
export function MapShapes({
    grid,
    content,
    objects,
    hasGridLines = true,
}: {
    grid: Grid
    content: MapContent
    objects: readonly MapObject[]
    /** Too fine to see when the whole map is tiny */
    hasGridLines?: boolean
}) {
    const { colors } = content
    const zones = zoneDrawings(grid, content.zones, EXPORT_TILE_SIZE)
    return (
        <>
            <MapBackground
                size={grid.pixelSize(EXPORT_TILE_SIZE)}
                color={colors.background}
            />
            <ObjectFills grid={grid} objects={objects} />
            {hasGridLines && (
                <path
                    d={gridLinesPath(grid, EXPORT_TILE_SIZE)}
                    fill="none"
                    stroke={solidColor(colors.grid)}
                    strokeOpacity={opacityOf(colors.grid)}
                    strokeWidth={0.5}
                    vectorEffect="non-scaling-stroke"
                />
            )}
            <ZoneTints zones={zones} />
            <ObjectBorders grid={grid} objects={objects} />
            <TouchingLines grid={grid} tiles={content.tiles} />
            <ZoneLines zones={zones} />
        </>
    )
}
