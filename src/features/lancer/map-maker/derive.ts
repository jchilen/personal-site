import { cellId, parseCellId, readingOrder } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import { rankLabelCells } from '@/lib/grid/label-placement'
import type { Cell, CellId, FootprintSize, Grid } from '@/lib/grid/types'
import { gridFor, type Border, type Height, type MapContent } from './map-state'
import { objectGroups } from './objects'
import { zoneDrawingOrder, type ZoneKey } from './zones'

// Only tiles are stored. Objects and zone areas are worked out from them

/** Tiles with the same object number (see objects.ts) */
export type MapObject = {
    cells: ReadonlySet<CellId>
    color: string
    height: Height
    border?: Border
    /** The most common name among its tiles */
    name?: string
    /** The most common footprint among its stamped tiles */
    footprint?: FootprintSize
    /** The tile its number goes on, if Stamp placed it with a custom footprint */
    anchor?: CellId
}

/** Tiles of one zone type, joined edge to edge */
export type ZoneArea = { zone: ZoneKey; cells: ReadonlySet<CellId> }

// Tiles without one don't count, and the first in reading order wins a tie
function mostCommon<T>(values: readonly (T | undefined)[]): T | undefined {
    const counts = new Map<T, number>()
    for (const value of values) {
        if (value !== undefined) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    const [first] = [...counts].sort(([, a], [, b]) => b - a)
    return first?.[0]
}

/** Some of an object's tiles as an object of their own */
export function objectOf(
    cells: ReadonlySet<CellId>,
    tiles: MapContent['tiles'],
): MapObject | null {
    const [first] = cells
    const fill = tiles.get(first)
    if (!fill) return null
    const fills = [...cells]
        .map(parseCellId)
        .sort(readingOrder)
        .map((cell) => tiles.get(cellId(cell)))
    const name = mostCommon(fills.map((tile) => tile?.name))
    const footprint = mostCommon(fills.map((tile) => tile?.footprint))
    // Several that were merged go back to the best tile
    const [anchor, ...otherAnchors] = [...cells].filter(
        (id) => tiles.get(id)?.anchor,
    )
    const { color, height, border } = fill
    return {
        cells,
        color,
        height,
        ...(border && { border }),
        ...(name && { name }),
        ...(footprint && { footprint }),
        ...(anchor && otherAnchors.length === 0 && { anchor }),
    }
}

export function mapObjects({
    grid,
    tiles,
}: Pick<MapContent, 'grid' | 'tiles'>): MapObject[] {
    return objectGroups(grid, tiles).flatMap(
        (cells) => objectOf(cells, tiles) ?? [],
    )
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

const objectKey = ({
    color,
    height,
    border,
    name,
    footprint,
    anchor,
}: MapObject): string =>
    JSON.stringify([
        color,
        height,
        border?.style,
        border?.thickness,
        border?.color,
        name,
        footprint,
        anchor,
    ])
const zoneKey = ({ zone }: ZoneArea): string => zone

/**
 * Hands back last time's object or area wherever nothing about it changed. Painting one tile makes a
 * whole new list, and this lets everything already worked out for the others be used again
 */
function keepUnchanged<T extends { cells: ReadonlySet<CellId> }>(
    keyOf: (thing: T) => string,
): (next: readonly T[]) => T[] {
    let last = new Map<string, T>()
    return (next) => {
        const kept = next.map((thing) => {
            const [first] = thing.cells
            const key = `${first} ${keyOf(thing)}`
            const before = last.get(key)
            const isSame =
                before?.cells.size === thing.cells.size &&
                [...thing.cells].every((id) => before.cells.has(id))
            return [key, isSame ? before : thing] as const
        })
        last = new Map(kept)
        return kept.map(([, thing]) => thing)
    }
}

export const keepObjects = (): ((next: readonly MapObject[]) => MapObject[]) =>
    keepUnchanged(objectKey)
export const keepAreas = (): ((next: readonly ZoneArea[]) => ZoneArea[]) =>
    keepUnchanged(zoneKey)

const rankings = new WeakMap<Grid, WeakMap<ReadonlySet<CellId>, Cell[]>>()

/** The best tiles for a group's text, best first. Worked out once for as long as the group exists */
export function labelCells(grid: Grid, cells: ReadonlySet<CellId>): Cell[] {
    const known = rankings.get(grid) ?? new WeakMap()
    rankings.set(grid, known)
    const ranked = known.get(cells) ?? rankLabelCells(grid, cells)
    known.set(cells, ranked)
    return ranked
}

/** The tile an object's number goes on */
export function numberCell(
    grid: Grid,
    { cells, anchor }: Pick<MapObject, 'cells' | 'anchor'>,
): Cell {
    return anchor ? parseCellId(anchor) : labelCells(grid, cells)[0]
}
