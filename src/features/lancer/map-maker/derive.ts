import { cellId, parseCellId, readingOrder } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import { rankLabelCells } from '@/lib/grid/label-placement'
import type { CellId, Grid } from '@/lib/grid/types'
import {
    gridFor,
    type Height,
    type MapContent,
    type TileFill,
} from './map-state'
import { zoneDrawingOrder, type ZoneKey } from './zones'

// Only tiles are stored. Objects and zone areas are worked out from them, so merging, splitting,
// and "newest wins" need no code of their own.

/** Tiles joined edge to edge, all with the same color and height */
export type MapObject = {
    cells: ReadonlySet<CellId>
    color: string
    height: Height
    /** The most common name among its tiles */
    name?: string
}

/** Tiles of one zone type, joined edge to edge */
export type ZoneArea = { zone: ZoneKey; cells: ReadonlySet<CellId> }

/**
 * The text in one tile. With more than one entry, the object's number goes in the upper part and
 * the zone labels, smaller, below it.
 */
export type TileText = { object?: MapObject; zones: ZoneArea[] }

// Unnamed tiles don't count, and the first name in reading order wins a tie
function commonName(
    cells: ReadonlySet<CellId>,
    tiles: MapContent['tiles'],
): string | undefined {
    const counts = new Map<string, number>()
    for (const cell of [...cells].map(parseCellId).sort(readingOrder)) {
        const name = tiles.get(cellId(cell))?.name
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const [first] = [...counts].sort(([, a], [, b]) => b - a)
    return first?.[0]
}

export function mapObjects({
    grid,
    tiles,
}: Pick<MapContent, 'grid' | 'tiles'>): MapObject[] {
    const matches = (a?: TileFill, b?: TileFill): boolean =>
        a?.color === b?.color && a?.height === b?.height
    const groups = connectedGroups(
        gridFor(grid),
        new Set(tiles.keys()),
        (a, b) => matches(tiles.get(a), tiles.get(b)),
    )
    return groups.flatMap((cells) => {
        const [first] = cells
        const fill = tiles.get(first)
        if (!fill) return []
        const name = commonName(cells, tiles)
        const { color, height } = fill
        return { cells, color, height, ...(name && { name }) }
    })
}

/** Every zone area in drawing order, so the last one is on top */
export function zoneAreas({
    grid,
    zones,
}: Pick<MapContent, 'grid' | 'zones'>): ZoneArea[] {
    return [...zones]
        .sort(([a], [b]) => zoneDrawingOrder(a, b))
        .flatMap(([zone, cells]) =>
            connectedGroups(gridFor(grid), cells).map((group) => ({
                zone,
                cells: group,
            })),
        )
}

/**
 * Decides which tile each object's number and each zone's label goes in. Numbers always get their
 * best tile. A zone's label moves to its next-best tile if the best one is taken, and shares a
 * tile only when the zone has none free.
 */
export function placeText(
    grid: Grid,
    objects: readonly MapObject[],
    areas: readonly ZoneArea[],
): Map<CellId, TileText> {
    const text = new Map<CellId, TileText>()
    for (const object of objects) {
        const [best] = rankLabelCells(grid, object.cells)
        text.set(cellId(best), { object, zones: [] })
    }
    // Smallest zones first, since they have the fewest tiles to choose from
    for (const area of areas.toSorted((a, b) => a.cells.size - b.cells.size)) {
        const ranked = rankLabelCells(grid, area.cells).map(cellId)
        const free = ranked.find((id) => !text.has(id))
        const id = free ?? ranked[0]
        const { object, zones } = text.get(id) ?? { zones: [] }
        text.set(id, { ...(object && { object }), zones: [...zones, area] })
    }
    return text
}
