import { cn } from 'cn'
import { cellId, parseCellId } from '@/lib/grid/cells'
import type { FootprintSize } from '@/lib/grid/types'
import type { GridKind, TileFill } from './map-state'
import { heightLabel } from './map-text'
import { numberColor } from './palette'
import { footprintShape } from './tools'
import { zoneLook, type ZoneKey } from './zones'

const HEX = '13,0 26,7.5 26,22.5 13,30 0,22.5 0,7.5'
const swatchClass = 'h-8 w-7 shrink-0'

/** An object's color and height */
export function ObjectSwatch({
    color,
    height,
}: Pick<TileFill, 'color' | 'height'>) {
    return (
        <svg viewBox="0 0 26 30" aria-hidden="true" className={swatchClass}>
            <polygon points={HEX} fill={color} />
            <text
                x={13}
                y={15.5}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fill={numberColor(color)}
                className="font-heading font-bold"
            >
                {heightLabel(height)}
            </text>
        </svg>
    )
}

/** A zone's color, outlined and tinted over black like it is on the map */
export function ZoneSwatch({ zone }: { zone: ZoneKey }) {
    const { color } = zoneLook(zone)
    return (
        <svg
            viewBox="-1.5 -1.5 29 33"
            aria-hidden="true"
            className={cn(swatchClass, 'overflow-visible')}
        >
            <polygon points={HEX} fill="#000000" />
            <polygon
                points={HEX}
                fill={color}
                fillOpacity={0.2}
                stroke={color}
                strokeWidth={2.5}
            />
        </svg>
    )
}

// Three tiles across, the widest eraser, fill the icon
const ICON_SIZE = 24
const ICON_TILE = ICON_SIZE / 3
// How much of each tile is filled in, which leaves gaps that show it's made of tiles
const ICON_TILE_FILL = 0.86

/** A footprint's shape. A tile is always the same size, so bigger footprints look bigger */
export function FootprintIcon({
    kind,
    size,
}: {
    kind: GridKind
    size: FootprintSize
}) {
    const { grid, cells, middle } = footprintShape(kind, size)
    const center = grid.toPixels(middle, ICON_TILE)
    return (
        <svg
            viewBox={`${-ICON_SIZE / 2} ${-ICON_SIZE / 2} ${ICON_SIZE} ${ICON_SIZE}`}
            aria-hidden="true"
            fill="currentColor"
            className="size-6"
        >
            {[...cells].map(parseCellId).map((cell) => {
                const tile = grid.toPixels(grid.center(cell), ICON_TILE)
                const points = grid
                    .corners(cell)
                    .map((corner) => grid.toPixels(corner, ICON_TILE))
                    .map(({ x, y }) => ({
                        x: tile.x + (x - tile.x) * ICON_TILE_FILL - center.x,
                        y: tile.y + (y - tile.y) * ICON_TILE_FILL - center.y,
                    }))
                return (
                    <polygon
                        key={cellId(cell)}
                        points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
                    />
                )
            })}
        </svg>
    )
}
