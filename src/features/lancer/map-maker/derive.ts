import { cellId, parseCellId, readingOrder } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import { rankLabelCells } from '@/lib/grid/label-placement'
import type { Cell, CellId, FootprintSize, Grid } from '@/lib/grid/types'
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
    /** The most common footprint among its stamped tiles */
    footprint?: FootprintSize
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

/** Tiles of one color and height as an object, whatever else they're joined to */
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
    const { color, height } = fill
    return {
        cells,
        color,
        height,
        ...(name && { name }),
        ...(footprint && { footprint }),
    }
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
    return groups.flatMap((cells) => objectOf(cells, tiles) ?? [])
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

const objectKey = ({ color, height, name, footprint }: MapObject): string =>
    JSON.stringify([color, height, name, footprint])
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
