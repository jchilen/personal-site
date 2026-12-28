import { cellId, parseCellId } from '@/lib/grid/cells'
import type {
    Cell,
    CellId,
    Grid,
    PixelPoint,
    ResizeChange,
    ShiftDirection,
    Size,
} from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import { resizeContent } from './map-reducer'
import {
    gridFor,
    MAX_MAP_SIZE,
    MIN_MAP_SIZE,
    type GridSize,
    type MapContent,
} from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'

export const RESIZE_SIDES = ['top', 'bottom', 'left', 'right'] as const
export type ResizeSide = (typeof RESIZE_SIDES)[number]

const OPPOSITE: Record<ResizeSide, ResizeSide> = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left',
}

/** How far a side's number can go before the map gets too small or too big */
export function sideLimits(
    { cols, rows }: GridSize,
    change: ResizeChange,
    side: ResizeSide,
): { min: number; max: number } {
    const length = side === 'top' || side === 'bottom' ? rows : cols
    const others = length + change[OPPOSITE[side]]
    return { min: MIN_MAP_SIZE - others, max: MAX_MAP_SIZE - others }
}

export type ResizePreview = {
    /** The new map's size */
    size: GridSize
    /** Its top left corner, in the old map's pixels. The old map never moves in the preview */
    origin: PixelPoint
    /** What's on the new map. Null until a shift direction is picked */
    after: MapContent | null
    /** The new map's tiles that hold nothing from the old one. Empty until a direction is picked */
    added: ReadonlySet<CellId>
    /** The old map's tiles that fall off */
    removed: ReadonlySet<CellId>
    /** Whatever would lose tiles. Empty until a direction is picked */
    losing: { objects: readonly MapObject[]; areas: readonly ZoneArea[] }
    /** The side where 1 more column would keep the painted tiles that only the shift cuts */
    columnToAdd: ShiftDirection | null
}

function idsOf(cells: readonly Cell[]): Set<CellId> {
    return new Set(cells.map(cellId))
}

/** Everything the Resize dialog shows about a change */
export function previewResize(
    map: MapContent,
    { objects, areas }: ResizePreview['losing'],
    change: ResizeChange,
): ResizePreview {
    const grid = gridFor(map.grid)
    const size: GridSize = {
        kind: map.grid.kind,
        cols: map.grid.cols + change.left + change.right,
        rows: map.grid.rows + change.top + change.bottom,
    }
    const originFor = (offset: { x: number; y: number }): PixelPoint =>
        grid.toPixels(
            // Not -offset, since that can be -0
            { x: 0 - offset.x, y: 0 - offset.y },
            EXPORT_TILE_SIZE,
        )
    const { offset, keeps } = grid.unshifted(change)

    const { shift } = change
    const isShifted = grid.needsShift(change.top)
    if (isShifted && !shift) {
        return {
            size,
            origin: originFor(offset),
            after: null,
            added: new Set(),
            removed: idsOf(grid.cells.filter((cell) => !keeps(cell))),
            losing: { objects: [], areas: [] },
            columnToAdd: null,
        }
    }

    const resized = grid.resize(change)
    const filled = new Set<CellId>()
    const removed = new Set<CellId>()
    for (const cell of grid.cells) {
        const moved = resized.move(cell)
        if (moved) filled.add(cellId(moved))
        else removed.add(cellId(cell))
    }
    const losesTiles = ({ cells }: { cells: ReadonlySet<CellId> }): boolean =>
        [...cells].some((id) => removed.has(id))
    const losing = {
        objects: objects.filter(losesTiles),
        areas: areas.filter(losesTiles),
    }
    const shiftCuts = [...losing.objects, ...losing.areas].some(({ cells }) =>
        [...cells].some((id) => removed.has(id) && keeps(parseCellId(id))),
    )
    return {
        size,
        origin: originFor(resized.offset),
        after: resizeContent(map, change),
        added: idsOf(
            resized.grid.cells.filter((cell) => !filled.has(cellId(cell))),
        ),
        removed,
        losing,
        columnToAdd:
            isShifted && shift && shiftCuts && size.cols < MAX_MAP_SIZE
                ? shift
                : null,
    }
}

/** The part of the preview's drawing that holds both the old and the new map, in pixels */
export function previewArea(
    grid: Grid,
    { size, origin }: Pick<ResizePreview, 'size' | 'origin'>,
): PixelPoint & Size {
    const before = grid.pixelSize(EXPORT_TILE_SIZE)
    const after = gridFor(size).pixelSize(EXPORT_TILE_SIZE)
    const x = Math.min(0, origin.x)
    const y = Math.min(0, origin.y)
    return {
        x,
        y,
        width: Math.max(before.width, origin.x + after.width) - x,
        height: Math.max(before.height, origin.y + after.height) - y,
    }
}
