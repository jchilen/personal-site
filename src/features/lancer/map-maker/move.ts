import { cellId, parseCellId } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import type { Cell, LatticePoint } from '@/lib/grid/types'
import { copySelected, landCopy, type Landing, type MapCopy } from './clipboard'
import {
    keepAreas,
    keepObjects,
    mapObjects,
    zoneAreas,
    type MapObject,
    type ZoneArea,
} from './derive'
import { withoutParts } from './map-reducer'
import { gridFor, type MapContent } from './map-state'
import { toSelection, type Selected, type Selection } from './selection'

export type Things = {
    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
}

/** The map without a selection, so that it never runs into the tiles it came from */
export type Without = { rest: MapContent; restThings: Things }

export function withoutSelected(
    map: MapContent,
    { objects, areas }: Things,
    parts: Selection,
): Without {
    const rest = withoutParts(map, parts)
    // Hands back the objects that stay put, so only what changes is drawn again
    const [keptObjects, keptAreas] = [keepObjects(), keepAreas()]
    keptObjects(objects)
    keptAreas(areas)
    return {
        rest,
        restThings: {
            objects: keptObjects(mapObjects(rest)),
            areas: keptAreas(zoneAreas(rest)),
        },
    }
}

/** A selection being dragged to another spot */
export type Move = Without & {
    /** Held by the tile that was pressed */
    copy: MapCopy
    /** How far from the middle of that tile the press was */
    grip: LatticePoint
    parts: Selection
}

/** Null if the press wasn't on something that's selected */
export function startMove(
    map: MapContent,
    things: Things,
    selected: readonly Selected[],
    from: LatticePoint,
): Move | null {
    const grid = gridFor(map.grid)
    const anchor = grid.cellAt(from)
    if (!anchor) return null
    const id = cellId(anchor)
    if (!selected.some(({ cells }) => cells.has(id))) return null
    const copy = copySelected(map, selected)
    if (!copy) return null

    const middle = grid.center(anchor)
    const parts = toSelection(selected)
    return {
        ...withoutSelected(map, things, parts),
        copy: { ...copy, anchor },
        grip: { x: from.x - middle.x, y: from.y - middle.y },
        parts,
    }
}

/**
 * The tile that something held by `grip` is over, or null off the map. It's the one nearest to what's
 * shown, so pressing near a tile's edge doesn't move it a tile right away
 */
export function tileUnder(
    map: MapContent,
    { x, y }: LatticePoint,
    grip: LatticePoint,
): Cell | null {
    const grid = gridFor(map.grid)
    const pointed = grid.cellAt({ x, y })
    return pointed && (grid.cellAt({ x: x - grip.x, y: y - grip.y }) ?? pointed)
}

/** Where a move lands, and what's selected after it */
export function landMove(
    { copy, parts, rest }: Move,
    to: Cell,
): Pick<Landing, 'tiles' | 'zones'> & { landed: Selection } {
    const grid = gridFor(rest.grid)
    const { tiles, zones } = landCopy(rest, copy, to)
    const landed = parts.flatMap((part) => {
        const cells = [...part.cells]
            .map((id) => grid.carry(parseCellId(id), copy.anchor, to))
            .filter(grid.has)
            .map(cellId)
        // Losing tiles off the map can leave it in pieces. Each stays only the tiles that moved,
        // even if it joined a neighbor
        return connectedGroups(grid, new Set(cells)).map((group) => ({
            ...part,
            cells: group,
            isEdited: true,
        }))
    })
    return { tiles, zones, landed }
}
