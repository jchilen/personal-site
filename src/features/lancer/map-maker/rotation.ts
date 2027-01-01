import { cellId, parseCellId } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import type { Cell, CellId } from '@/lib/grid/types'
import { numberCell, type MapObject } from './derive'
import {
    gridFor,
    type GridKind,
    type MapContent,
    type PlacedTile,
} from './map-state'
import { withoutSelected, type Things, type Without } from './move'
import { colorsOn, replacedTiles, type Merges } from './objects'
import { warningColor } from './palette'
import { toSelection, type Selected, type Selection } from './selection'

// Turning an object that's already on the map. Nothing here changes it

/** An object about to be turned around the tile with its number */
export type Rotation = Without & {
    kind: GridKind
    object: MapObject
    /** Its tiles, where they are now */
    tiles: ReadonlyMap<CellId, PlacedTile>
    pivot: Cell
    parts: Selection
}

/** Null unless it's all of one object */
export function startRotation(
    map: MapContent,
    things: Things,
    selected: readonly Selected[],
): Rotation | null {
    const [only] = selected
    if (selected.length !== 1 || !only.isWhole) return null
    const { thing } = only
    if (thing.layer !== 'object') return null
    const { object } = thing
    const parts = toSelection(selected)
    const tiles = new Map(
        [...object.cells].flatMap((id) => {
            const tile = map.tiles.get(id)
            return tile ? [[id, tile] as const] : []
        }),
    )
    return {
        ...withoutSelected(map, things, parts),
        kind: map.grid.kind,
        object,
        tiles,
        pivot: numberCell(gridFor(map.grid), object),
        parts,
    }
}

/** Where a turned object lands */
export type Turned = {
    /** Its own tiles, without the ones that are off the map */
    tiles: ReadonlyMap<CellId, PlacedTile>
    dropped: readonly Cell[]
    /** The tiles it takes from objects that it doesn't become part of */
    replaced: ReadonlySet<CellId>
    /** The objects those are from */
    replacedObjects: readonly MapObject[]
    /** Around those, in a color that stands out from everything there */
    warning: string
    /** What's selected afterwards. Losing tiles can leave it in pieces */
    landed: Selection
}

export function turnObject(
    { object, rest, restThings, tiles, pivot }: Rotation,
    turns: number,
    merges: Merges,
): Turned {
    const grid = gridFor(rest.grid)
    const dropped: Cell[] = []
    const placed = new Map<CellId, PlacedTile>()
    for (const [id, tile] of tiles) {
        const cell = grid.turn(parseCellId(id), pivot, turns)
        if (!grid.has(cell)) dropped.push(cell)
        else placed.set(cellId(cell), { ...tile, anchor: undefined })
    }
    // Its number stays where it is, so that it can be turned back
    const middle = placed.get(cellId(pivot))
    if (middle) placed.set(cellId(pivot), { ...middle, anchor: true })

    const replaced = new Set(replacedTiles(rest.tiles, placed, { merges }))
    return {
        tiles: placed,
        dropped,
        replaced,
        replacedObjects: restThings.objects.filter(({ cells }) =>
            [...replaced].some((id) => cells.has(id)),
        ),
        warning: warningColor(
            [object.color, ...colorsOn(rest.tiles, replaced)],
            rest.colors.background,
        ),
        landed: connectedGroups(grid, new Set(placed.keys())).map((cells) => ({
            layer: 'object',
            cells,
            isEdited: true,
        })),
    }
}
