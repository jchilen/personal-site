import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import { squareGrid } from '@/lib/grid/square'
import type { CellId, FootprintSize, Grid } from '@/lib/grid/types'
import { GRID_LINE_COLOR, MAP_BACKGROUND, OBJECT_PALETTE } from './palette'
import {
    BUILT_IN_ZONE_IDS,
    type BuiltInZoneId,
    type CustomZone,
    type ZoneKey,
} from './zones'

export const GRID_KINDS = ['hex', 'square'] as const
export type GridKind = (typeof GRID_KINDS)[number]

/** The fewest and most tiles a map can have each way */
export const MIN_MAP_SIZE = 1
export const MAX_MAP_SIZE = 50

/** The highest height that's still a number */
export const MAX_HEIGHT = 99

/** A whole number is from 1 to MAX_HEIGHT, or below zero from -1 to -MAX_HEIGHT */
export type NumberedHeight = 'half' | 'negativeHalf' | number
export type Height = NumberedHeight | 'infinite'

export function isHeight(value: unknown): value is Height {
    if (value === 'half' || value === 'negativeHalf' || value === 'infinite')
        return true
    return (
        typeof value === 'number' &&
        Number.isInteger(value) &&
        value !== 0 &&
        Math.abs(value) <= MAX_HEIGHT
    )
}

export type GridSize = { kind: GridKind; cols: number; rows: number }

export const BORDER_STYLES = ['double', 'solid', 'dashed'] as const
export const BORDER_THICKNESSES = ['S', 'M', 'L'] as const
export type BorderThickness = (typeof BORDER_THICKNESSES)[number]

/** A line just inside an object's outer edge */
export type Border = {
    style: (typeof BORDER_STYLES)[number]
    thickness: BorderThickness
    /** Left out until one is picked. Until then, it's a shade of the object's color */
    color?: string
}

/** How an object looks, and what it's called */
export type TileFill = {
    /** With its opacity, if it isn't solid. So the same color at another opacity is another object */
    color: string
    height: Height
    /** The height, or for ∞ the number it goes back to */
    lastNumber: NumberedHeight
    /** Left out for none */
    border?: Border
    /** One the user typed. Without it, the piece goes by its size or height (see autoName) */
    name?: string
    /** Only for stamped pieces, since a size comes with a footprint */
    footprint?: FootprintSize
}

/** What a painted tile holds */
export type PlacedTile = TileFill & {
    /** The number of the object it's part of (see objects.ts) */
    object: number
    /** Its object was stamped, pasted, or moved, so Draw stays out of it. Left out for a drawn one */
    stamped?: true
    /** Where Stamp placed a custom footprint, which is where the object's number goes */
    anchor?: true
}

/** A footprint of someone's own. Hexes and squares don't fit together the same way, so it's for one of them */
export type CustomShape = {
    kind: GridKind
    /** Joined edge to edge, in reading order, as if its anchor were the tile at 0,0. That can be a gap */
    cells: readonly CellId[]
}

/**
 * A template for stamping objects. Placed tiles keep their own copy of its color and height. Without
 * a name of its own, it goes by its size or height (see titleOf)
 */
export type LegendType = Omit<TileFill, 'footprint'> & {
    id: string
    footprint: FootprintSize | 'custom'
    /** Kept while another footprint is picked, so it can be picked again */
    shape?: CustomShape
    /** How far its footprint is turned to the right, in degrees. Left out for 0 */
    rotation?: number
}

/** A template for placing custom zones, which keep their own copy of its name and color */
export type CustomZoneType = CustomZone & {
    id: string
    stampSize: FootprintSize
}

/** What the map is drawn on. Both can be see-through */
export type MapColors = { background: string; grid: string }

export const DEFAULT_MAP_COLORS: MapColors = {
    background: MAP_BACKGROUND,
    grid: GRID_LINE_COLOR,
}

export function sameMapColors(a: MapColors, b: MapColors): boolean {
    return a.background === b.background && a.grid === b.grid
}

/** The map itself: what's painted, without the types to paint with */
export type MapContent = {
    grid: GridSize
    colors: MapColors
    tiles: ReadonlyMap<CellId, PlacedTile>
    /** Each zone type's tiles. A type with none isn't listed. */
    zones: ReadonlyMap<ZoneKey, ReadonlySet<CellId>>
}

/** The templates to paint with. They're saved with the map */
export type MapTemplates = {
    legend: readonly LegendType[]
    customZoneTypes: readonly CustomZoneType[]
    /** Built-in zones' footprints, for Stamp and Draw. A zone that isn't listed uses size 1 */
    zoneStampSizes: Partial<Record<BuiltInZoneId, FootprintSize>>
}

/** What undo covers */
export type UndoableMap = MapContent & MapTemplates

// The most of each that a map can have. Far more than anyone needs, and few enough that a map always
// loads quickly and fits in a file the page will open

export const MAX_LEGEND_TYPES = 100
export const MAX_CUSTOM_ZONE_TYPES = 24
/** Zones on the map with a different type, name or color. All the built-in ones fit on top of the custom ones */
export const MAX_PLACED_ZONES = 32

/** The longest name a map can have, and the longest start of a file name */
export const MAX_MAP_NAME_LENGTH = 40

export type MapDoc = MapContent &
    MapTemplates & {
        /** What its files are called. Empty until it's given one, and undo doesn't cover it */
        name: string
    }

const DEFAULT_SIZES: readonly {
    height: NumberedHeight
    footprint: FootprintSize
}[] = [
    { height: 'half', footprint: 1 },
    { height: 1, footprint: 1 },
    { height: 2, footprint: 2 },
    { height: 3, footprint: 3 },
]

export const DEFAULT_LEGEND: readonly LegendType[] = DEFAULT_SIZES.map(
    (size, i) => ({
        id: `default-${i + 1}`,
        color: OBJECT_PALETTE[i],
        ...size,
        lastNumber: size.height,
    }),
)

export const DEFAULT_TEMPLATES: MapTemplates = {
    legend: DEFAULT_LEGEND,
    customZoneTypes: [],
    zoneStampSizes: {},
}

/** An empty map with no name, in the default colors. Without templates, it gets the default legend and no custom zones. */
export function newMapDoc(
    grid: GridSize,
    {
        legend,
        customZoneTypes,
        zoneStampSizes,
    }: MapTemplates = DEFAULT_TEMPLATES,
): MapDoc {
    return {
        name: '',
        grid,
        colors: DEFAULT_MAP_COLORS,
        tiles: new Map(),
        zones: new Map(),
        legend,
        customZoneTypes,
        zoneStampSizes,
    }
}

/** False if the map already has the most zones and this would be one more */
export function canPlaceZone(
    { zones }: Pick<MapContent, 'zones'>,
    zone: ZoneKey,
): boolean {
    return zones.has(zone) || zones.size < MAX_PLACED_ZONES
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

export function sameBorder(a?: Border, b?: Border): boolean {
    return (
        a?.style === b?.style &&
        a?.thickness === b?.thickness &&
        a?.color === b?.color
    )
}

/** True if both hold the same thing (or both are empty) */
export function sameFill(a?: TileFill, b?: TileFill): boolean {
    return sameLook(a, b) && a?.footprint === b?.footprint
}

type Look = Omit<TileFill, 'footprint'>

function sameLook(a?: Look, b?: Look): boolean {
    return (
        a?.color === b?.color &&
        a?.height === b?.height &&
        a?.lastNumber === b?.lastNumber &&
        a?.name === b?.name &&
        sameBorder(a?.border, b?.border)
    )
}

/** True if both hold the same part of the same object (or both are empty) */
export function sameTile(a?: PlacedTile, b?: PlacedTile): boolean {
    return (
        a?.object === b?.object &&
        a?.stamped === b?.stamped &&
        a?.anchor === b?.anchor &&
        sameFill(a, b)
    )
}

export function sameShape(a?: CustomShape, b?: CustomShape): boolean {
    return a?.kind === b?.kind && a?.cells.join(' ') === b?.cells.join(' ')
}

/** True if both make the same objects */
function sameTemplate(a: LegendType, b: LegendType): boolean {
    return (
        sameLook(a, b) &&
        a.footprint === b.footprint &&
        (a.rotation ?? 0) === (b.rotation ?? 0) &&
        sameShape(a.shape, b.shape)
    )
}

function sameLegendType(a: LegendType, b: LegendType): boolean {
    return a.id === b.id && sameTemplate(a, b)
}

function sameCustomZoneType(a: CustomZoneType, b: CustomZoneType): boolean {
    return (
        a.id === b.id &&
        a.name === b.name &&
        a.color === b.color &&
        a.stampSize === b.stampSize
    )
}

function sameList<T>(
    a: readonly T[],
    b: readonly T[],
    isSame: (a: T, b: T) => boolean,
): boolean {
    return (
        a === b ||
        (a.length === b.length && a.every((item, i) => isSame(item, b[i])))
    )
}

export function sameLegend(
    a: readonly LegendType[],
    b: readonly LegendType[],
): boolean {
    return sameList(a, b, sameLegendType)
}

export function sameCustomZoneTypes(
    a: readonly CustomZoneType[],
    b: readonly CustomZoneType[],
): boolean {
    return sameList(a, b, sameCustomZoneType)
}

export function sameZoneStampSizes(
    a: MapTemplates['zoneStampSizes'],
    b: MapTemplates['zoneStampSizes'],
): boolean {
    return BUILT_IN_ZONE_IDS.every((id) => (a[id] ?? 1) === (b[id] ?? 1))
}

/** True when there's nothing for "Reset legend" to reset */
export function isDefaultLegend({
    legend,
    customZoneTypes,
}: MapTemplates): boolean {
    return (
        customZoneTypes.length === 0 &&
        legend.length === DEFAULT_LEGEND.length &&
        legend.every((type, i) => sameTemplate(type, DEFAULT_LEGEND[i]))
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
