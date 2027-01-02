import { useId } from 'react'
import { cn } from 'cn'
import { cellId, parseCellId } from '@/lib/grid/cells'
import { insetCorners, insetTilesPath } from '@/lib/grid/outline'
import type { CellId, Grid } from '@/lib/grid/types'
import { CheckerPattern } from './checker-pattern'
import { CHECKER_SIZE } from './checkered'
import {
    gridFor,
    type CustomShape,
    type GridKind,
    type GridSize,
    type LegendType,
    type TileFill,
} from './map-state'
import { heightLabel } from './map-text'
import { numberColor, opacityOf, solidColor } from './palette'
import type { Selected, Thing } from './selection'
import { footprintShape, typeFootprint, type Footprint } from './tools'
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

const SHAPE_SIZE = 32
// With more tiles than this across, the gaps between them are too thin to draw
const MOST_TILES_WITH_GAPS = 12

/** Some tiles drawn as large as fits in a square icon, and where they end up in it */
function fitTiles(
    grid: Grid,
    cells: ReadonlySet<CellId>,
    size: number,
): { d: string; viewBox: string } {
    const whole = boundsOf(grid, cells)
    const fill =
        Math.max(whole.width, whole.height) > MOST_TILES_WITH_GAPS
            ? 1
            : ICON_TILE_FILL
    const { left, top, width, height } = boundsOf(grid, cells, fill)
    const tileSize = size / Math.max(width, height)
    const x = (left + width / 2) * tileSize - size / 2
    const y = (top + height / 2) * tileSize - size / 2
    return {
        d: insetTilesPath(grid, cells, tileSize, fill),
        viewBox: `${x} ${y} ${size} ${size}`,
    }
}

/** Some tiles in an object's color */
function ShapeSwatch({
    grid,
    cells,
    color,
    className,
}: {
    grid: Grid
    cells: ReadonlySet<CellId>
    color: string
    className?: string
}) {
    const checker = useId()
    const opacity = opacityOf(color)
    const { d, viewBox } = fitTiles(grid, cells, SHAPE_SIZE)
    return (
        <svg
            viewBox={viewBox}
            aria-hidden="true"
            data-testid="shape-icon"
            className={cn('size-8 shrink-0', className)}
        >
            {opacity < 1 && (
                <>
                    <CheckerPattern id={checker} size={CHECKER_SIZE} />
                    <path d={d} fill={`url(#${checker})`} />
                </>
            )}
            <path d={d} fill={solidColor(color)} fillOpacity={opacity} />
        </svg>
    )
}

/** What a type would stamp, at the angle it's at */
export function TypeSwatch({
    kind,
    type,
    className,
}: {
    kind: GridKind
    type: Omit<LegendType, 'id'>
    className?: string
}) {
    const shape = footprintShape(kind, typeFootprint(kind, type))
    return <ShapeSwatch {...shape} color={type.color} className={className} />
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

/** Something on the map: an object's shape, or only the selected tiles of it, or a zone's color */
export function SelectedSwatch({
    size,
    selected: { thing, cells },
}: {
    size: GridSize
    selected: Selected
}) {
    return thing.layer === 'object' ? (
        <ShapeSwatch
            grid={gridFor(size)}
            cells={cells}
            color={thing.object.color}
            className="size-7"
        />
    ) : (
        <ZoneSwatch kind={size.kind} zone={thing.zone} />
    )
}

/** For something on the map, where there's only room for its height */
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

/** The box around some tiles, in tile widths, with each shrunk to this part of its size */
function boundsOf(
    grid: Grid,
    cells: ReadonlySet<CellId>,
    fill = 1,
): { left: number; top: number; width: number; height: number } {
    const corners = [...cells]
        .flatMap((id) => insetCorners(grid, parseCellId(id), fill))
        .map((corner) => grid.toPixels(corner, 1))
    const left = corners.reduce((least, { x }) => Math.min(least, x), Infinity)
    const top = corners.reduce((least, { y }) => Math.min(least, y), Infinity)
    return {
        left,
        top,
        width: corners.reduce((most, { x }) => Math.max(most, x), 0) - left,
        height: corners.reduce((most, { y }) => Math.max(most, y), 0) - top,
    }
}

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
    const { left, top, width, height } = boundsOf(grid, cells)
    const tileSize = ICON_SIZE / Math.max(ICON_TILES_ACROSS, width, height)
    const center = {
        x: (left + width / 2) * tileSize,
        y: (top + height / 2) * tileSize,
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

/** A custom footprint's shape, filling the icon */
export function CustomShapeIcon({ kind, cells }: CustomShape) {
    const shape = footprintShape(kind, { cells })
    const { d, viewBox } = fitTiles(shape.grid, shape.cells, ICON_SIZE)
    return (
        <svg
            viewBox={viewBox}
            aria-hidden="true"
            fill="currentColor"
            className="size-6"
            data-testid="custom-shape-icon"
        >
            <path d={d} />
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
