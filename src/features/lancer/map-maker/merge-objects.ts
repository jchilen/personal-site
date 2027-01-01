import { connectedGroups } from '@/lib/grid/groups'
import type { CellId } from '@/lib/grid/types'
import { objectOf, type MapObject } from './derive'
import { gridFor, type MapContent } from './map-state'
import { borderColor } from './object-borders'
import { sameLook } from './objects'

// Joining objects by hand, which works however they were made

type ObjectMap = Pick<MapContent, 'grid' | 'tiles'>

export type ObjectMerge = {
    /** All of the objects' tiles */
    cells: ReadonlySet<CellId>
    /** What keeps them from being merged: something that differs between them */
    differ: 'look' | 'name' | null
}

function sameBorderLook(a: MapObject, b: MapObject): boolean {
    if (!a.border || !b.border) return a.border === b.border
    return (
        a.border.style === b.border.style &&
        a.border.thickness === b.border.thickness &&
        borderColor(a.border, a) === borderColor(b.border, b)
    )
}

function firstDifference(objects: readonly MapObject[]): ObjectMerge['differ'] {
    const [first, ...others] = objects
    const isSame = others.every(
        (other) => sameLook(first, other) && sameBorderLook(first, other),
    )
    if (!isSame) return 'look'
    return others.some(({ name }) => name !== first.name) ? 'name' : null
}

/** The objects with any of these tiles as one, or null unless there are at least two in one group */
export function mergeOf(
    { grid, tiles }: ObjectMap,
    selected: Iterable<CellId>,
): ObjectMerge | null {
    const numbers = new Set(
        [...selected].flatMap((id) => tiles.get(id)?.object ?? []),
    )
    if (numbers.size < 2) return null
    const cellsOf = new Map<number, Set<CellId>>()
    for (const [id, { object }] of tiles) {
        if (!numbers.has(object)) continue
        cellsOf.set(object, (cellsOf.get(object) ?? new Set()).add(id))
    }
    const cells = new Set([...cellsOf.values()].flatMap((own) => [...own]))
    if (connectedGroups(gridFor(grid), cells).length > 1) return null
    const objects = [...cellsOf.values()].flatMap(
        (own) => objectOf(own, tiles) ?? [],
    )
    return { cells, differ: firstDifference(objects) }
}

/** The tiles with those objects merged, or the same ones if they can't be. Draw stays out of the result */
export function mergeObjects(
    map: ObjectMap,
    selected: Iterable<CellId>,
): MapContent['tiles'] {
    const merge = mergeOf(map, selected)
    if (!merge || merge.differ) return map.tiles
    const [first] = merge.cells
    const into = map.tiles.get(first)
    const tiles = new Map(map.tiles)
    for (const id of merge.cells) {
        const tile = tiles.get(id)
        if (!tile || !into) continue
        const { object, border } = into
        tiles.set(id, { ...tile, object, border, stamped: true })
    }
    return tiles
}
