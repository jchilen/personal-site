import type { CellId } from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import type { ZoneKey } from './zones'

/** Something on the map that can be selected: an object, or one area of a zone */
export type Thing =
    | { layer: 'object'; object: MapObject; cells: ReadonlySet<CellId> }
    | { layer: 'zone'; zone: ZoneKey; cells: ReadonlySet<CellId> }

/** All of an object or zone area, or some of its tiles */
export type Selection =
    | { layer: 'object'; cells: ReadonlySet<CellId> }
    | { layer: 'zone'; zone: ZoneKey; cells: ReadonlySet<CellId> }

/** A selection, matched up with what it belongs to on the map right now */
export type Selected = {
    thing: Thing
    cells: ReadonlySet<CellId>
    isWhole: boolean
}

type MapThings = {
    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
}

/** Everything at a tile. A click takes the first. Zones go from the top one down */
export function thingsAt(
    { objects, areas }: MapThings,
    id: CellId,
    zonesFirst: boolean,
): Thing[] {
    const object = objects.find(({ cells }) => cells.has(id))
    const objectThings: Thing[] = object
        ? [{ layer: 'object', object, cells: object.cells }]
        : []
    const zoneThings: Thing[] = areas
        .filter(({ cells }) => cells.has(id))
        .toReversed()
        .map(({ zone, cells }) => ({ layer: 'zone', zone, cells }))
    return zonesFirst
        ? [...zoneThings, ...objectThings]
        : [...objectThings, ...zoneThings]
}

export function select(
    thing: Thing,
    cells: ReadonlySet<CellId> = thing.cells,
): Selection {
    return thing.layer === 'object'
        ? { layer: 'object', cells }
        : { layer: 'zone', zone: thing.zone, cells }
}

/**
 * Finds what a selection belongs to. Null if there's no such thing any more, which happens when undo
 * or redo changes the map underneath it
 */
export function findSelected(
    { objects, areas }: MapThings,
    selection: Selection | null,
): Selected | null {
    if (!selection) return null
    const { cells } = selection
    const holdsAll = (thing: { cells: ReadonlySet<CellId> }): boolean =>
        cells.size > 0 && [...cells].every((id) => thing.cells.has(id))

    if (selection.layer === 'object') {
        const object = objects.find(holdsAll)
        return object
            ? {
                  thing: { layer: 'object', object, cells: object.cells },
                  cells,
                  isWhole: cells.size === object.cells.size,
              }
            : null
    }
    const { zone } = selection
    const area = areas.find((other) => other.zone === zone && holdsAll(other))
    return area
        ? {
              thing: { layer: 'zone', zone, cells: area.cells },
              cells,
              isWhole: cells.size === area.cells.size,
          }
        : null
}

/** Adds or removes tiles, ignoring any outside the same object or zone. Null once none are left */
export function changeTiles(
    { thing, cells }: Selected,
    ids: Iterable<CellId>,
    change: 'add' | 'remove',
): Selection | null {
    const next = new Set(cells)
    for (const id of ids) {
        if (change === 'remove') next.delete(id)
        else if (thing.cells.has(id)) next.add(id)
    }
    return next.size > 0 ? select(thing, next) : null
}
