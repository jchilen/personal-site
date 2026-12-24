import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { CellId, FootprintSize, Grid } from '@/lib/grid/types'
import { OBJECT_PALETTE } from './palette'
import type { BuiltInZoneId, CustomZone, ZoneKey } from './zones'

export const GRID_KINDS = ['hex', 'square'] as const
export type GridKind = (typeof GRID_KINDS)[number]

/** The fewest and most tiles a map can have each way */
export const MIN_MAP_SIZE = 1
export const MAX_MAP_SIZE = 50

export const HEIGHTS = [
    'half',
    1,
    2,
    3,
    4,
    5,
    6,
    7,
    8,
    9,
    10,
    'infinite',
] as const
export type Height = (typeof HEIGHTS)[number]

export type GridSize = { kind: GridKind; cols: number; rows: number }

/** What a painted tile holds. Neighbors with the same color and height are one object. */
export type TileFill = { color: string; height: Height; name?: string }

/** A template for stamping objects. Placed tiles keep their own copy of its color and height. */
export type LegendType = TileFill & {
    id: string
    footprint: FootprintSize
    /** Hex size 2 only: false has one hex on top, and true has two */
    flipped: boolean
}

/** A template for placing custom zones, which keep their own copy of its name and color */
export type CustomZoneType = CustomZone & {
    id: string
    stampSize: FootprintSize
}

/** The map itself: what's painted, without the legend. This is what undo covers. */
export type MapContent = {
    grid: GridSize
    tiles: ReadonlyMap<CellId, TileFill>
    /** Each zone type's tiles. A type with none isn't listed. */
    zones: ReadonlyMap<ZoneKey, ReadonlySet<CellId>>
}

/** The templates to paint with. They're saved with the map, but undo doesn't cover them. */
export type MapTemplates = {
    legend: readonly LegendType[]
    customZoneTypes: readonly CustomZoneType[]
    /** Built-in zones' stamp sizes. A zone that isn't listed uses size 1. */
    zoneStampSizes: Partial<Record<BuiltInZoneId, FootprintSize>>
}

export type MapDoc = MapContent & MapTemplates

// TODO(phase 6): a placeholder until the real default types are chosen
const DEFAULT_HEIGHTS: readonly Height[] = ['half', 1, 2, 3]

export const DEFAULT_LEGEND: readonly LegendType[] = DEFAULT_HEIGHTS.map(
    (height, i) => ({
        id: `default-${i + 1}`,
        color: OBJECT_PALETTE[i],
        height,
        footprint: 1,
        flipped: false,
    }),
)

export const DEFAULT_TEMPLATES: MapTemplates = {
    legend: DEFAULT_LEGEND,
    customZoneTypes: [],
    zoneStampSizes: {},
}

/** An empty map. Without templates, it gets the default legend and no custom zones. */
export function newMapDoc(
    grid: GridSize,
    {
        legend,
        customZoneTypes,
        zoneStampSizes,
    }: MapTemplates = DEFAULT_TEMPLATES,
): MapDoc {
    return {
        grid,
        tiles: new Map(),
        zones: new Map(),
        legend,
        customZoneTypes,
        zoneStampSizes,
    }
}

/** True if starting over would lose something: any painted tile or zone */
export function hasContent({ tiles, zones }: MapContent): boolean {
    return tiles.size > 0 || zones.size > 0
}

export function isMapLength(value: unknown): value is number {
    return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value >= MIN_MAP_SIZE &&
        value <= MAX_MAP_SIZE
    )
}

/** True if both hold the same color, height, and name (or both are empty) */
export function sameFill(a?: TileFill, b?: TileFill): boolean {
    return (
        a?.color === b?.color && a?.height === b?.height && a?.name === b?.name
    )
}

/** True when there's nothing for "Reset legend" to reset */
export function isDefaultLegend({
    legend,
    customZoneTypes,
}: MapTemplates): boolean {
    return (
        customZoneTypes.length === 0 &&
        legend.length === DEFAULT_LEGEND.length &&
        legend.every((type, i) => {
            const original = DEFAULT_LEGEND[i]
            return (
                sameFill(type, original) &&
                type.footprint === original.footprint &&
                type.flipped === original.flipped
            )
        })
    )
}

// Grids list every tile, so build each size once. The entry goes when its GridSize does.
const grids = new WeakMap<GridSize, Grid>()

/** The grid math for a map's size */
export function gridFor(size: GridSize): Grid {
    const existing = grids.get(size)
    if (existing) return existing
    const make = size.kind === 'hex' ? hexRowsEvenGrid : squareGrid
    const grid = make(size.cols, size.rows)
    grids.set(size, grid)
    return grid
}
