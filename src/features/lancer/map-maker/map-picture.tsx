import type { CSSProperties } from 'react'
import { mapObjects } from './derive'
import { MapShapes } from './map-shapes'
import { gridFor, type MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'

/** Its width and height on screen, like the size-14 it's drawn at */
const SIZE = 56
// How wide a zone's line is next to the same line on the map at full size
const ZONE_SCALE = 0.35

/** A whole map, small enough for a list */
export function MapPicture({ map }: { map: MapContent }) {
    const grid = gridFor(map.grid)
    const { width, height } = grid.pixelSize(EXPORT_TILE_SIZE)
    // How many map pixels one pixel on screen covers
    const perPixel = Math.max(width, height) / SIZE
    const zoneScale: CSSProperties & Record<'--zone-scale', number> = {
        '--zone-scale': Math.max(1, perPixel * ZONE_SCALE),
    }
    return (
        <svg
            aria-hidden="true"
            data-testid="map-picture"
            viewBox={`0 0 ${width} ${height}`}
            style={zoneScale}
            className="size-full"
        >
            <MapShapes
                grid={grid}
                content={map}
                objects={mapObjects(map)}
                hasGridLines={false}
            />
        </svg>
    )
}
