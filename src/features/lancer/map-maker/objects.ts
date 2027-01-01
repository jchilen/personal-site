import { cellId, parseCellId } from '@/lib/grid/cells'
import { connectedGroups } from '@/lib/grid/groups'
import type { CellId } from '@/lib/grid/types'
import {
    gridFor,
    sameBorder,
    type GridSize,
    type MapContent,
    type PlacedTile,
    type TileFill,
} from './map-state'

// Which tiles are one object. Each tile has its object's number, and the map always keeps to this: the
// tiles with one number are joined edge to edge, have the same color, height, and border, and are all
// drawn or all stamped. So two objects can touch and look the same, and still be two

type Tiles = MapContent['tiles']

type Look = Pick<TileFill, 'color' | 'height'>

/** Objects that match like this can become one. Their borders can differ, and the one they become keeps its own */
export function sameLook(a: Look, b: Look): boolean {
    return a.color === b.color && a.height === b.height
}

/** Each object's tiles */
export function objectGroups(size: GridSize, tiles: Tiles): Set<CellId>[] {
    return connectedGroups(gridFor(size), new Set(tiles.keys()), (a, b) => {
        const [one, other] = [tiles.get(a), tiles.get(b)]
        return (
            one !== undefined &&
            other !== undefined &&
            one.object === other.object &&
            one.stamped === other.stamped &&
            sameLook(one, other) &&
            sameBorder(one.border, other.border)
        )
    })
}

function numbered(
    tiles: ReadonlyMap<CellId, TileFill>,
    groups: readonly ReadonlySet<CellId>[],
): Tiles {
    const objectAt = new Map(
        groups.flatMap((cells, i) => [...cells].map((id) => [id, i + 1])),
    )
    return new Map(
        [...tiles].map(([id, fill]) => [
            id,
            { ...fill, object: objectAt.get(id) ?? 0 },
        ]),
    )
}

/** Tiles from before objects had numbers, when neighbors with the same color and height were one */
export function numberByLook(
    size: GridSize,
    tiles: ReadonlyMap<CellId, TileFill>,
): Tiles {
    const groups = connectedGroups(
        gridFor(size),
        new Set(tiles.keys()),
        (a, b) => {
            const [one, other] = [tiles.get(a), tiles.get(b)]
            return (
                one !== undefined && other !== undefined && sameLook(one, other)
            )
        },
    )
    return numbered(tiles, groups)
}

/** The same objects, numbered from 1 with no gaps */
export function renumbered(size: GridSize, tiles: Tiles): Tiles {
    return numbered(tiles, objectGroups(size, tiles))
}

function highestNumber(tiles: Tiles): number {
    let highest = 0
    for (const { object } of tiles.values()) highest = Math.max(highest, object)
    return highest
}

/** Gives every piece of an object that was cut up its own number, except the first */
export function separatePieces(size: GridSize, tiles: Tiles): Tiles {
    const used = new Set<number>()
    const next = new Map(tiles)
    let highest = highestNumber(tiles)
    let isChanged = false
    for (const cells of objectGroups(size, tiles)) {
        const [first] = cells
        const object = tiles.get(first)?.object ?? 0
        if (!used.has(object)) {
            used.add(object)
            continue
        }
        isChanged = true
        highest += 1
        for (const id of cells) {
            const tile = tiles.get(id)
            if (tile) next.set(id, { ...tile, object: highest })
        }
    }
    return isChanged ? next : tiles
}

function tilesByObject(tiles: Tiles): Map<number, CellId[]> {
    const objects = new Map<number, CellId[]>()
    for (const [id, { object }] of tiles) {
        const cells = objects.get(object)
        if (cells) cells.push(id)
        else objects.set(object, [id])
    }
    return objects
}

/**
 * Gives an object that exactly covers an old one its number, so that placing the same thing in the same
 * spot changes nothing
 */
export function keepNumbers(before: Tiles, after: Tiles): Tiles {
    if (before === after) return after
    const old = tilesByObject(before)
    const next = new Map(after)
    for (const [object, cells] of tilesByObject(after)) {
        const covered = before.get(cells[0])?.object
        if (old.has(object) || covered === undefined) continue
        const isSame =
            old.get(covered)?.length === cells.length &&
            cells.every((id) => before.get(id)?.object === covered)
        if (!isSame) continue
        for (const id of cells) {
            const tile = after.get(id)
            if (tile) next.set(id, { ...tile, object: covered })
        }
    }
    return next
}

/** Which of the objects that look the same it joins where they touch */
export type Merges = 'none' | 'drawn' | 'all'

export type PlaceOptions = {
    merges: Merges
    /** What the same stroke already painted, which the rest of it joins either way */
    painted?: ReadonlySet<CellId>
}

const NO_CELLS: ReadonlySet<CellId> = new Set()

function canJoin({ stamped }: PlacedTile, merges: Merges): boolean {
    return merges === 'all' || (merges === 'drawn' && !stamped)
}

/** The tiles that placing these would take from objects they don't become part of */
export function replacedTiles(
    tiles: Tiles,
    placed: ReadonlyMap<CellId, Look>,
    { merges, painted = NO_CELLS }: PlaceOptions,
): CellId[] {
    const taken: CellId[] = []
    const covered = new Map<number, CellId[]>()
    for (const [id, fill] of placed) {
        const current = tiles.get(id)
        if (!current || painted.has(id)) continue
        if (!sameLook(current, fill)) taken.push(id)
        else if (!canJoin(current, merges)) {
            const { object } = current
            covered.set(object, [...(covered.get(object) ?? []), id])
        }
    }
    if (covered.size === 0) return taken
    // One that looks the same and is covered whole looks no different afterwards
    const cutUp = new Set<number>()
    for (const [id, { object }] of tiles)
        if (covered.has(object) && !placed.has(id)) cutUp.add(object)
    return [
        ...taken,
        ...[...cutUp].flatMap((object) => covered.get(object) ?? []),
    ]
}

/** The colors on some tiles */
export function colorsOn(tiles: Tiles, cells: Iterable<CellId>): string[] {
    return [...cells].flatMap((id) => tiles.get(id)?.color ?? [])
}

/**
 * Places objects over whatever is on their tiles. Their numbers only say which tiles go together. They
 * get new ones, or that of the object they join. Joining a stamped object, or with one, makes it all stamped
 */
export function placeObjects(
    { grid: size, tiles }: Pick<MapContent, 'grid' | 'tiles'>,
    placed: Tiles,
    { merges, painted = NO_CELLS }: PlaceOptions,
): Tiles {
    const grid = gridFor(size)
    const left = new Map(tiles)
    for (const id of placed.keys()) left.delete(id)
    const next = new Map(separatePieces(size, left))
    const objects = tilesByObject(next)
    let highest = Math.max(highestNumber(tiles), highestNumber(next))

    const wasHere = (object: number): boolean =>
        objects
            .get(object)
            ?.some((id) => !painted.has(id) && !placed.has(id)) ?? false
    const sizeOf = (object: number): number => objects.get(object)?.length ?? 0

    /** The objects that a piece joins, with the one it becomes part of first */
    function joinedBy(piece: ReadonlySet<CellId>): number[] {
        const joined = new Set<number>()
        for (const id of piece) {
            const fill = placed.get(id)
            for (const cell of grid.neighbors(parseCellId(id))) {
                const beside = next.get(cellId(cell))
                if (!fill || !beside || !sameLook(fill, beside)) continue
                if (canJoin(beside, merges) || painted.has(cellId(cell)))
                    joined.add(beside.object)
            }
        }
        return [...joined].sort(
            (a, b) =>
                Number(wasHere(b)) - Number(wasHere(a)) ||
                sizeOf(b) - sizeOf(a),
        )
    }

    for (const piece of objectGroups(size, placed)) {
        const joined = joinedBy(piece)
        const cells = joined.flatMap((object) => objects.get(object) ?? [])
        const into = cells.length > 0 ? next.get(cells[0]) : undefined
        const object = into?.object ?? (highest += 1)
        const fills = new Map(
            [...cells, ...piece].flatMap((id) => {
                const fill = piece.has(id) ? placed.get(id) : next.get(id)
                return fill ? [[id, fill] as const] : []
            }),
        )
        const isStamped = [...fills.values()].some(({ stamped }) => stamped)
        for (const [id, fill] of fills) {
            next.set(id, {
                ...fill,
                object,
                border: into ? into.border : fill.border,
                stamped: isStamped || undefined,
            })
        }
        for (const other of joined) objects.delete(other)
        objects.set(object, [...cells, ...piece])
    }
    return next
}
