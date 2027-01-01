import type { CellId } from '@/lib/grid/types'
import { objectOf, type MapObject, type ZoneArea } from './derive'
import type { ChangeRecord } from './history'
import type { MapContent } from './map-state'
import type { ZoneKey } from './zones'

/** Something on the map that can be selected: an object, or one area of a zone */
export type Thing =
    | { layer: 'object'; object: MapObject; cells: ReadonlySet<CellId> }
    | { layer: 'zone'; zone: ZoneKey; cells: ReadonlySet<CellId> }

/** All of an object or zone area, or some of its tiles */
export type SelectionPart = {
    cells: ReadonlySet<CellId>
    /**
     * It was edited or moved, so it stays these tiles even if they're now part of something bigger.
     * Otherwise, moving it again would take what it landed next to along
     */
    isEdited?: boolean
} & ({ layer: 'object' } | { layer: 'zone'; zone: ZoneKey })

/** Everything that's selected, in the order it was picked */
export type Selection = readonly SelectionPart[]

/** Part of a selection, matched up with what it belongs to on the map right now */
export type Selected = {
    thing: Thing
    cells: ReadonlySet<CellId>
    isWhole: boolean
    isEdited?: boolean
}

type MapThings = {
    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
}

function objectThing(object: MapObject): Thing {
    return { layer: 'object', object, cells: object.cells }
}

function zoneThing({ zone, cells }: ZoneArea): Thing {
    return { layer: 'zone', zone, cells }
}

/** Everything at a tile. A click takes the first. Zones go from the top one down */
export function thingsAt(
    { objects, areas }: MapThings,
    id: CellId,
    zonesFirst: boolean,
): Thing[] {
    const holdsTile = ({ cells }: { cells: ReadonlySet<CellId> }): boolean =>
        cells.has(id)
    const objectThings = objects.filter(holdsTile).map(objectThing)
    const zoneThings = areas.filter(holdsTile).toReversed().map(zoneThing)
    return zonesFirst
        ? [...zoneThings, ...objectThings]
        : [...objectThings, ...zoneThings]
}

/** Every object and zone with a tile among these */
export function thingsTouching(
    { objects, areas }: MapThings,
    tiles: ReadonlySet<CellId>,
): Thing[] {
    const things = [...objects.map(objectThing), ...areas.map(zoneThing)]
    return things.filter(({ cells }) => [...tiles].some((id) => cells.has(id)))
}

/** A thing, or only some of its tiles, as something selected */
export function pick(
    thing: Thing,
    cells: ReadonlySet<CellId> = thing.cells,
): Selected {
    return { thing, cells, isWhole: cells.size === thing.cells.size }
}

export function toSelection(selected: readonly Selected[]): Selection {
    return selected.map(({ thing, cells, isEdited }) => ({
        ...(thing.layer === 'object'
            ? { layer: thing.layer }
            : { layer: thing.layer, zone: thing.zone }),
        cells,
        ...(isEdited && { isEdited }),
    }))
}

/**
 * Finds what each part of a selection belongs to. A part is left out if there's no such thing any
 * more, which happens when undo or redo changes the map underneath it
 */
export function findSelected(
    { objects, areas }: MapThings,
    selection: Selection,
    tiles: MapContent['tiles'],
): Selected[] {
    return selection.flatMap((part) => {
        const { cells, isEdited } = part
        const holdsAll = (thing: { cells: ReadonlySet<CellId> }): boolean =>
            cells.size > 0 && [...cells].every((id) => thing.cells.has(id))

        if (part.layer === 'object') {
            const object = objects.find(holdsAll)
            if (!object) return []
            const piece = isEdited ? objectOf(cells, tiles) : null
            return { ...pick(objectThing(piece ?? object), cells), isEdited }
        }
        const { zone } = part
        const area = areas.find(
            (other) => other.zone === zone && holdsAll(other),
        )
        if (!area) return []
        const thing = zoneThing(isEdited ? { zone, cells } : area)
        return { ...pick(thing, cells), isEdited }
    })
}

function isSameKind(a: Thing, b: Thing): boolean {
    if (a.layer === 'object' || b.layer === 'object') return a.layer === b.layer
    return a.zone === b.zone
}

/** Adds a thing, in place of any part of it that was already selected */
export function addThing(
    selected: readonly Selected[],
    added: Selected,
): Selected[] {
    const others = selected.filter(
        ({ thing, cells }) =>
            !isSameKind(thing, added.thing) ||
            ![...cells].every((id) => added.thing.cells.has(id)),
    )
    return [...others, added]
}

/** Drops a thing, or any part of it, from the selection */
export function withoutThing(
    selected: readonly Selected[],
    removed: Thing,
): Selected[] {
    return selected.filter(
        ({ thing, cells }) =>
            !isSameKind(thing, removed) ||
            ![...cells].some((id) => removed.cells.has(id)),
    )
}

/**
 * Ctrl or Shift + click on a tile, with everything that's there. Adds the top thing or takes it out,
 * or only this tile of a thing with some of its tiles selected
 */
export function toggleAt(
    selected: readonly Selected[],
    things: readonly Thing[],
    id: CellId,
): Selected[] {
    const partly = selected.find(
        ({ thing, isWhole }) => !isWhole && thing.cells.has(id),
    )
    if (partly) {
        const cells = new Set(partly.cells)
        if (!cells.delete(id)) cells.add(id)
        return selected.flatMap((part) => {
            if (part !== partly) return part
            return cells.size > 0 ? pick(part.thing, cells) : []
        })
    }
    const [top] = things
    if (!top) return [...selected]
    const current = selected.find(
        ({ thing, cells }) => isSameKind(thing, top) && cells.has(id),
    )
    return current
        ? selected.filter((part) => part !== current)
        : addThing(selected, pick(top))
}

/**
 * Ctrl or Shift + drag, with everything the box touches. While only some tiles of a thing are
 * selected, it adds more of those instead of the things around them
 */
export function addBox(
    selected: readonly Selected[],
    touched: readonly Thing[],
    tiles: ReadonlySet<CellId>,
): Selected[] {
    if (selected.every(({ isWhole }) => isWhole)) {
        return touched.reduce<Selected[]>(
            (all, thing) => addThing(all, pick(thing)),
            [...selected],
        )
    }
    return selected.map((part) => {
        if (part.isWhole) return part
        const { thing, cells } = part
        const added = [...tiles].filter((id) => thing.cells.has(id))
        return pick(thing, new Set([...cells, ...added]))
    })
}

function isSameSelection(a: Selection, b: Selection): boolean {
    return (
        a.length === b.length &&
        a.every((part, i) => {
            const other = b[i]
            const isSameLayer =
                part.layer === 'zone' && other.layer === 'zone'
                    ? part.zone === other.zone
                    : part.layer === other.layer
            return (
                isSameLayer &&
                part.cells.size === other.cells.size &&
                [...part.cells].every((id) => other.cells.has(id))
            )
        })
    )
}

/**
 * The selection after undo or redo, which can move it back, or change a selected zone's name or color
 * back
 */
export function followStep(
    selection: Selection,
    { kind, tiles, zones, selection: followed }: ChangeRecord,
    direction: 'undo' | 'redo',
): Selection {
    if (followed) {
        const { before, after } = followed
        const [from, to] =
            direction === 'undo' ? [after, before] : [before, after]
        if (isSameSelection(selection, from)) return to
    }
    // Only the map's colors, or the types to paint with
    if (tiles.size === 0 && zones.size === 0) return selection
    return selection.map((part) => {
        // The map changed shape, so an edited part is no longer sure to be a thing of its own
        if (kind !== 'edit') return { ...part, isEdited: false }
        if (part.layer === 'object') return part
        const [first] = part.cells
        // The record says which tiles each zone gained, going forward
        const gains = direction === 'redo'
        if (zones.get(part.zone)?.get(first) !== !gains) return part
        const moved = [...zones].find(([, cells]) => cells.get(first) === gains)
        return moved ? { ...part, zone: moved[0] } : part
    })
}
