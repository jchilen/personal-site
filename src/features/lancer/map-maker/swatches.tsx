import { useId } from 'react'
import { cn } from 'cn'
import { cellId, parseCellId } from '@/lib/grid/cells'
import { CheckerPattern } from './checker-pattern'
import { CHECKER_SIZE } from './checkered'
import type { GridKind, TileFill } from './map-state'
import { heightLabel } from './map-text'
import { numberColor, opacityOf, solidColor } from './palette'
import type { Thing } from './selection'
import { footprintShape, type Footprint } from './tools'
import { zoneLook, type ZoneKey } from './zones'

// The shape of the map's tiles. Both are as wide, so a number has the same room
const TILE_POINTS: Record<GridKind, string> = {
    hex: '13,0 26,7.5 26,22.5 13,30 0,22.5 0,7.5',
    square: '0,2 26,2 26,28 0,28',
}
/** A tile filled with a color, over a checkerboard if it isn't solid */
function TileFillShape({ kind, color }: { kind: GridKind; color: string }) {
    const checker = useId()
    const opacity = opacityOf(color)
    const points = TILE_POINTS[kind]
    return (
        <>
            {opacity < 1 && (
                <>
                    <CheckerPattern id={checker} size={CHECKER_SIZE} />
                    <polygon points={points} fill={`url(#${checker})`} />
                </>
            )}
            <polygon
                points={points}
                fill={solidColor(color)}
                fillOpacity={opacity}
            />
        </>
    )
}

const swatchClass = 'h-8 w-7 shrink-0'

/** An object's color and height */
export function ObjectSwatch({
    kind,
    color,
    height,
}: Pick<TileFill, 'color' | 'height'> & { kind: GridKind }) {
    return (
        <svg viewBox="0 0 26 30" aria-hidden="true" className={swatchClass}>
            <TileFillShape kind={kind} color={color} />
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

/** A zone's color, outlined like it is on the map */
export function ZoneSwatch({ kind, zone }: { kind: GridKind; zone: ZoneKey }) {
    const { color } = zoneLook(zone)
    return (
        <svg
            viewBox="-1.5 -1.5 29 33"
            aria-hidden="true"
            className={cn(swatchClass, 'overflow-visible')}
        >
            <TileFillShape kind={kind} color={color} />
            <polygon
                points={TILE_POINTS[kind]}
                fill="none"
                stroke={solidColor(color)}
                strokeWidth={2.5}
            />
        </svg>
    )
}

/** For something on the map */
export function ThingSwatch({ kind, thing }: { kind: GridKind; thing: Thing }) {
    return thing.layer === 'object' ? (
        <ObjectSwatch kind={kind} {...thing.object} />
    ) : (
        <ZoneSwatch kind={kind} zone={thing.zone} />
    )
}

const ICON_SIZE = 24
// Anything up to three tiles across, the widest eraser, is drawn to the same scale. Wider ones shrink
// to fit
const ICON_TILES_ACROSS = 3
// How much of each tile is filled in, which leaves gaps that show it's made of tiles
const ICON_TILE_FILL = 0.86

/** A footprint's shape, made of its tiles */
export function FootprintIcon({
    kind,
    footprint,
}: {
    kind: GridKind
    footprint: Footprint
}) {
    const { grid, cells } = footprintShape(kind, footprint)
    const tiles = [...cells].map(parseCellId)
    const corners = tiles
        .flatMap(grid.corners)
        .map((corner) => grid.toPixels(corner, 1))
    const xs = corners.map(({ x }) => x)
    const ys = corners.map(({ y }) => y)
    const [left, right] = [Math.min(...xs), Math.max(...xs)]
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)]
    const tileSize =
        ICON_SIZE / Math.max(ICON_TILES_ACROSS, right - left, bottom - top)
    const center = {
        x: ((left + right) / 2) * tileSize,
        y: ((top + bottom) / 2) * tileSize,
    }
    return (
        <svg
            viewBox={`${-ICON_SIZE / 2} ${-ICON_SIZE / 2} ${ICON_SIZE} ${ICON_SIZE}`}
            aria-hidden="true"
            fill="currentColor"
            className="size-6"
        >
            {tiles.map((cell) => {
                const tile = grid.toPixels(grid.center(cell), tileSize)
                const points = grid
                    .corners(cell)
                    .map((corner) => grid.toPixels(corner, tileSize))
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

/** A plus in a dashed tile, for a footprint that hasn't been drawn yet */
export function NewShapeIcon({ kind }: { kind: GridKind }) {
    return (
        <svg
            viewBox="-2 0 30 30"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            className="size-6"
        >
            <polygon points={TILE_POINTS[kind]} strokeDasharray="4 2.5" />
            <path d="M13 10.5v9M8.5 15h9" strokeWidth={2} />
        </svg>
    )
}
