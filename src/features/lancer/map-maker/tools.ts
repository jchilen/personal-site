import { cellId } from '@/lib/grid/cells'
import type {
    CellId,
    FootprintOptions,
    FootprintSize,
    Grid,
    LatticePoint,
} from '@/lib/grid/types'
import {
    gridFor,
    type GridKind,
    type GridSize,
    type LegendType,
    type MapContent,
    type MapDoc,
    type TileFill,
} from './map-state'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    isBuiltInZone,
    type ZoneKey,
} from './zones'

// What each tool does to which tiles. Nothing here changes the map.

export type Tool = 'stamp' | 'draw' | 'select' | 'erase'

export const ERASER_SIZES = [1, 2, 3] as const
export type EraserSize = (typeof ERASER_SIZES)[number]

/** What was picked in the legend or zones. Only the ID, so edits to a type show up at once */
export type BrushChoice =
    { layer: 'object'; id: string } | { layer: 'zone'; zone: ZoneKey }

/** What the tools paint with, which also decides the layer they work on */
export type Brush =
    { layer: 'object'; type: LegendType } | { layer: 'zone'; zone: ZoneKey }

/** Finds what was picked, or the first type if it's gone or nothing has been picked yet */
export function findBrush(
    { legend, customZoneTypes }: MapDoc,
    choice: BrushChoice | null,
): Brush {
    if (choice?.layer === 'zone') {
        const { zone } = choice
        const exists =
            isBuiltInZone(zone) ||
            customZoneTypes.some((type) => customZoneKey(type) === zone)
        if (exists) return choice
    }
    const type =
        legend.find(
            ({ id }) => choice?.layer === 'object' && id === choice.id,
        ) ?? legend.at(0)
    // A saved map can have an empty legend
    return type
        ? { layer: 'object', type }
        : { layer: 'zone', zone: BUILT_IN_ZONE_IDS[0] }
}

/** The footprint picked in the Selected panel, for Stamp and Draw */
export function brushFootprint(
    { zoneStampSizes, customZoneTypes }: MapDoc,
    brush: Brush,
): { size: FootprintSize; options: FootprintOptions } {
    if (brush.layer === 'object') {
        const { footprint, flipped } = brush.type
        return { size: footprint, options: { flipped } }
    }
    const { zone } = brush
    const size = isBuiltInZone(zone)
        ? zoneStampSizes[zone]
        : customZoneTypes.find((type) => customZoneKey(type) === zone)
              ?.stampSize
    return { size: size ?? 1, options: {} }
}

/** The tiles of a stamp or eraser at a point, or none off the map */
export function footprintAt(
    grid: Grid,
    point: LatticePoint,
    size: FootprintSize,
    options?: FootprintOptions,
): CellId[] {
    return grid.footprint(size, point, options).map(cellId)
}

const SHAPE_GRIDS: Record<GridKind, GridSize> = {
    hex: { kind: 'hex', cols: 13, rows: 13 },
    square: { kind: 'square', cols: 13, rows: 13 },
}
const SHAPE_CENTER = { col: 6, row: 6 }

/** A footprint on its own, with room for all of it, and the point it's centered on */
export type FootprintShape = {
    grid: Grid
    cells: ReadonlySet<CellId>
    /** The middle of the whole shape, which the mouse holds it by */
    middle: LatticePoint
    /** The middle of the tile it was placed on, which the keyboard holds it by */
    tileCenter: LatticePoint
}

export function footprintShape(
    kind: GridKind,
    size: FootprintSize,
    options?: FootprintOptions,
): FootprintShape {
    const grid = gridFor(SHAPE_GRIDS[kind])
    const tileCenter = grid.center(SHAPE_CENTER)
    const cells = grid.footprint(size, tileCenter, options)
    const centers = cells.map(grid.center)
    const mean = (values: number[]): number =>
        values.reduce((sum, value) => sum + value, 0) / values.length
    return {
        grid,
        cells: new Set(cells.map(cellId)),
        middle: {
            x: mean(centers.map(({ x }) => x)),
            y: mean(centers.map(({ y }) => y)),
        },
        tileCenter,
    }
}

function between(
    from: LatticePoint,
    to: LatticePoint,
    share: number,
): LatticePoint {
    return {
        x: from.x + (to.x - from.x) * share,
        y: from.y + (to.y - from.y) * share,
    }
}

/** The last point still on the map, going from a point on it to one off it */
function lastPointOnMap(
    grid: Grid,
    inside: LatticePoint,
    outside: LatticePoint,
): LatticePoint {
    let on = 0
    let off = 1
    // Each round halves the gap, so this gets far closer than a pixel
    for (let i = 0; i < 20; i++) {
        const middle = (on + off) / 2
        if (grid.cellAt(between(inside, outside, middle))) on = middle
        else off = middle
    }
    return between(inside, outside, on)
}

/**
 * Every tile a brush of one tile passes over between two pointer positions, with no gaps, however
 * fast it moved. Either end can be off the map
 */
export function strokeCells(
    grid: Grid,
    from: LatticePoint,
    to: LatticePoint,
): CellId[] {
    const startsOn = grid.cellAt(from) !== null
    const endsOn = grid.cellAt(to) !== null
    if (!startsOn && !endsOn) return []
    const start = grid.cellAt(startsOn ? from : lastPointOnMap(grid, to, from))
    const end = grid.cellAt(endsOn ? to : lastPointOnMap(grid, from, to))
    return start && end ? grid.line(start, end).map(cellId) : []
}

// In lattice units, where a tile is 2 wide
const SAMPLE_GAP = 0.5

/** Like strokeCells, for Draw and Erase with any footprint, which lands where a stamp would */
export function sweptCells(
    grid: Grid,
    from: LatticePoint,
    to: LatticePoint,
    size: FootprintSize,
    options?: FootprintOptions,
): CellId[] {
    if (size === 1) return strokeCells(grid, from, to)
    const distance = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
    const samples = Math.ceil(distance / SAMPLE_GAP)
    const cells = Array.from({ length: samples + 1 }, (_, i) =>
        footprintAt(
            grid,
            between(from, to, samples === 0 ? 0 : i / samples),
            size,
            options,
        ),
    )
    return [...new Set(cells.flat())]
}

/** True if painting here would take tiles from an object with another color or height */
export function wouldReplace(
    tiles: MapContent['tiles'],
    cells: readonly CellId[],
    { color, height }: TileFill,
): boolean {
    return cells.some((id) => {
        const current = tiles.get(id)
        return (
            current !== undefined &&
            (current.color !== color.toLowerCase() || current.height !== height)
        )
    })
}

/** Which of these tiles the eraser would clear: any with something on them, or only the brush's zone */
export function erasable(
    { tiles, zones }: MapContent,
    brush: Brush,
    cells: Iterable<CellId>,
): CellId[] {
    const layers =
        brush.layer === 'zone'
            ? [zones.get(brush.zone)]
            : [tiles, ...zones.values()]
    return [...cells].filter((id) => layers.some((layer) => layer?.has(id)))
}
