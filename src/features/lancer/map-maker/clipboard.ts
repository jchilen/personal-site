import { cellId, parseCellId } from '@/lib/grid/cells'
import type { Cell, CellId, Grid } from '@/lib/grid/types'
import {
    canPlaceZone,
    gridFor,
    type GridKind,
    type GridSize,
    type MapContent,
    type TileFill,
} from './map-state'
import { selectionInText } from './map-text'
import type { Selected } from './selection'
import type { ZoneKey } from './zones'

// Copying what's selected, and where a copy lands. Nothing here changes the map.

type Contents = Pick<MapContent, 'tiles' | 'zones'>

/** Tiles and zones as they were when they were copied, where they were on that map */
export type MapCopy = Contents & {
    kind: GridKind
    /** Partway through a sentence: "Hab block", "2 tiles of EZ", or "3 objects" */
    title: string
    /** The tile the pointer holds it by. It can be an empty one */
    anchor: Cell
}

/** Null if nothing is selected */
export function copySelected(
    map: MapContent,
    selected: readonly Selected[],
): MapCopy | null {
    const tiles = new Map<CellId, TileFill>()
    const zones = new Map<ZoneKey, ReadonlySet<CellId>>()
    for (const { thing, cells } of selected) {
        if (thing.layer === 'zone') {
            const { zone } = thing
            zones.set(zone, new Set([...(zones.get(zone) ?? []), ...cells]))
            continue
        }
        for (const id of cells) {
            const fill = map.tiles.get(id)
            if (fill) tiles.set(id, fill)
        }
    }
    const anchor = middleTile(gridFor(map.grid), cellsOf({ tiles, zones }))
    if (!anchor) return null
    const title = selectionInText(selected)
    return { kind: map.grid.kind, title, anchor, tiles, zones }
}

function cellsOf({ tiles, zones }: Contents): Set<CellId> {
    return new Set([
        ...tiles.keys(),
        ...[...zones.values()].flatMap((cells) => [...cells]),
    ])
}

/** The tile nearest the average of these tiles' centers */
function middleTile(grid: Grid, cells: ReadonlySet<CellId>): Cell | null {
    if (cells.size === 0) return null
    const sum = { x: 0, y: 0 }
    for (const id of cells) {
        const { x, y } = grid.center(parseCellId(id))
        sum.x += x
        sum.y += y
    }
    return grid.cellAt({ x: sum.x / cells.size, y: sum.y / cells.size })
}

/** What a click would place */
export type Landing = Contents & {
    /** The copy's own tiles that would be off the map, so they're left out */
    dropped: readonly CellId[]
    /** True if it would take tiles from an object with another color or height */
    replaces: boolean
}

/** The copied zones that a map with too many different ones has no room for */
export function zonesWithoutRoom(
    map: MapContent,
    zones: Iterable<ZoneKey>,
): ZoneKey[] {
    const after = new Map(map.zones)
    return [...zones].filter((zone) => {
        if (!canPlaceZone({ zones: after }, zone)) return true
        after.set(zone, new Set())
        return false
    })
}

/** Where a copy lands with its anchor on a tile */
export function landCopy(map: MapContent, copy: MapCopy, to: Cell): Landing {
    const grid = gridFor(map.grid)
    const moved = (id: CellId): CellId | null => {
        const cell = grid.carry(parseCellId(id), copy.anchor, to)
        return grid.has(cell) ? cellId(cell) : null
    }

    const tiles = new Map<CellId, TileFill>()
    let replaces = false
    for (const [id, fill] of copy.tiles) {
        const at = moved(id)
        if (!at) continue
        tiles.set(at, fill)
        const current = map.tiles.get(at)
        replaces ||=
            current !== undefined &&
            (current.color !== fill.color || current.height !== fill.height)
    }

    const landed = new Map<ZoneKey, ReadonlySet<CellId>>()
    for (const [zone, cells] of copy.zones) {
        const kept = new Set([...cells].flatMap((id) => moved(id) ?? []))
        if (kept.size > 0) landed.set(zone, kept)
    }
    const noRoom = zonesWithoutRoom(map, landed.keys())
    const zones = new Map(
        [...landed].filter(([zone]) => !noRoom.includes(zone)),
    )

    const dropped = [...cellsOf(copy)].filter((id) => moved(id) === null)
    return { tiles, zones, dropped, replaces }
}

/** A copy on a map of its own, with room for all of it, for the ghost */
export type CopyShape = {
    content: Omit<MapContent, 'colors'>
    grid: Grid
    /** Its anchor on that map */
    anchor: Cell
    /** Where one of the copy's tiles is on that map */
    place: (id: CellId) => CellId
}

// Room for a hex row's half-tile shift, and for text to stick out
const SPARE = 3

export function copyShape(copy: MapCopy): CopyShape {
    const reach = [...cellsOf(copy)]
        .map(parseCellId)
        .reduce(
            (furthest, { col, row }) =>
                Math.max(
                    furthest,
                    Math.abs(col - copy.anchor.col),
                    Math.abs(row - copy.anchor.row),
                ),
            0,
        )
    const anchor = { col: reach + SPARE, row: reach + SPARE }
    const length = 2 * (reach + SPARE) + 1
    const size: GridSize = { kind: copy.kind, cols: length, rows: length }
    const grid = gridFor(size)
    const place = (id: CellId): CellId =>
        cellId(grid.carry(parseCellId(id), copy.anchor, anchor))
    return {
        content: {
            grid: size,
            tiles: new Map(
                [...copy.tiles].map(([id, fill]) => [place(id), fill]),
            ),
            zones: new Map(
                [...copy.zones].map(([zone, cells]) => [
                    zone,
                    new Set([...cells].map(place)),
                ]),
            ),
        },
        grid,
        anchor,
        place,
    }
}
