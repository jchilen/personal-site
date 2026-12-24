import { cellId } from '@/lib/grid/cells'
import { FOOTPRINT_SIZES, type CellId } from '@/lib/grid/types'
import { isOneOf, oneOf } from '@/lib/one-of'
import {
    DEFAULT_LEGEND,
    GRID_KINDS,
    HEIGHTS,
    gridFor,
    isMapLength,
    type CustomZoneType,
    type GridSize,
    type LegendType,
    type MapDoc,
    type MapTemplates,
    type TileFill,
} from './map-state'
import { isHexColor } from './palette'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    isBuiltInZone,
    parseCustomZoneKey,
    type ZoneKey,
} from './zones'

/**
 * The saved format's version. Autosave and downloaded map files use the same format. When it
 * changes, add a step here that turns the old version into the next one, like chance-to-hit's
 * saved-settings.ts.
 */
export const SAVE_VERSION = 1

export type SavedMap = MapTemplates & {
    version: number
    grid: GridSize
    tiles: [CellId, TileFill][]
    zones: [ZoneKey, CellId[]][]
}

/** The map in a form JSON can hold, marked with the format's version */
export function toSaved(doc: MapDoc): SavedMap {
    return {
        version: SAVE_VERSION,
        grid: doc.grid,
        tiles: [...doc.tiles],
        zones: [...doc.zones].map(([zone, cells]) => [zone, [...cells]]),
        legend: doc.legend,
        customZoneTypes: doc.customZoneTypes,
        zoneStampSizes: doc.zoneStampSizes,
    }
}

type Fields = Record<string, unknown>

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null
}

function list(value: unknown): unknown[] {
    return Array.isArray(value) ? value : []
}

function restoreGrid(value: unknown): GridSize | null {
    if (!isFields(value)) return null
    const { kind, cols, rows } = value
    if (!isOneOf(kind, GRID_KINDS)) return null
    if (!isMapLength(cols) || !isMapLength(rows)) return null
    return { kind, cols, rows }
}

function restoreFill(value: unknown): TileFill | null {
    if (!isFields(value)) return null
    const { color, height, name } = value
    if (!isHexColor(color) || !isOneOf(height, HEIGHTS)) return null
    return {
        color: color.toLowerCase(),
        height,
        ...(typeof name === 'string' && name !== '' && { name }),
    }
}

function restoreZoneKey(value: unknown): ZoneKey | null {
    if (typeof value !== 'string') return null
    if (isBuiltInZone(value)) return value
    const custom = parseCustomZoneKey(value)
    return custom && customZoneKey(custom)
}

// Two types sharing an ID would confuse the page about which one you clicked, so a later one with
// a used or missing ID gets a new one
function restoreId(value: unknown, used: Set<string>): string {
    const id =
        typeof value === 'string' && value !== '' && !used.has(value)
            ? value
            : crypto.randomUUID()
    used.add(id)
    return id
}

function restoreLegend(value: unknown): readonly LegendType[] {
    // An empty legend is fine if you deleted every type, but a missing one gets the defaults
    if (!Array.isArray(value)) return DEFAULT_LEGEND
    const used = new Set<string>()
    return value.flatMap((item: unknown) => {
        const fill = restoreFill(item)
        if (!fill || !isFields(item)) return []
        return {
            id: restoreId(item.id, used),
            ...fill,
            footprint: oneOf(item.footprint, FOOTPRINT_SIZES, 1),
            flipped: item.flipped === true,
        }
    })
}

function restoreCustomZoneTypes(value: unknown): CustomZoneType[] {
    const used = new Set<string>()
    return list(value).flatMap((item) => {
        if (!isFields(item)) return []
        const { id, name, color, stampSize } = item
        if (typeof name !== 'string' || !isHexColor(color)) return []
        return {
            id: restoreId(id, used),
            name,
            color: color.toLowerCase(),
            stampSize: oneOf(stampSize, FOOTPRINT_SIZES, 1),
        }
    })
}

function restoreZoneStampSizes(value: unknown): MapDoc['zoneStampSizes'] {
    const sizes: MapDoc['zoneStampSizes'] = {}
    if (!isFields(value)) return sizes
    for (const id of BUILT_IN_ZONE_IDS) {
        const size = value[id]
        if (isOneOf(size, FOOTPRINT_SIZES)) sizes[id] = size
    }
    return sizes
}

/**
 * Rebuilds a map from whatever was saved, or gives null if it isn't a map from this page: no
 * usable version or grid. Past that, each broken tile, zone, or type is skipped on its own, and
 * the rest still loads.
 */
export function restoreMap(saved: unknown): MapDoc | null {
    if (!isFields(saved)) return null
    // A newer version could mean anything, so don't guess
    if (saved.version !== SAVE_VERSION) return null
    const grid = restoreGrid(saved.grid)
    if (!grid) return null

    // Looking IDs up here both checks them and gives back a properly typed one
    const cells = new Map<unknown, CellId>(
        gridFor(grid).cells.map((cell) => [cellId(cell), cellId(cell)]),
    )

    const tiles = new Map<CellId, TileFill>()
    for (const entry of list(saved.tiles)) {
        const [savedId, savedFill] = list(entry)
        const id = cells.get(savedId)
        const fill = restoreFill(savedFill)
        if (id && fill) tiles.set(id, fill)
    }

    const zones = new Map<ZoneKey, ReadonlySet<CellId>>()
    for (const entry of list(saved.zones)) {
        const [savedKey, savedCells] = list(entry)
        const key = restoreZoneKey(savedKey)
        const ids = list(savedCells).flatMap((id) => cells.get(id) ?? [])
        if (key && ids.length > 0) {
            zones.set(key, new Set([...(zones.get(key) ?? []), ...ids]))
        }
    }

    return {
        grid,
        tiles,
        zones,
        legend: restoreLegend(saved.legend),
        customZoneTypes: restoreCustomZoneTypes(saved.customZoneTypes),
        zoneStampSizes: restoreZoneStampSizes(saved.zoneStampSizes),
    }
}
