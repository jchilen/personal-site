import { useRef, useState, type KeyboardEvent } from 'react'
import { cn } from 'cn'
import { lockedButtonClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { cellId, parseCellId } from '@/lib/grid/cells'
import type { Cell, CellId, Grid } from '@/lib/grid/types'
import {
    ANCHOR,
    editorTiles,
    shapeFrom,
    shapeProblem,
    type ShapeProblem,
} from './custom-shapes'
import { LOCK_REASONS } from './lock-reasons'
import type { CustomShape, GridKind } from './map-state'
import type { MapDialogProps } from './map-dialogs'
import { countOfKind, EXPORT_TILE_SIZE } from './map-text'
import { numberColor, solidColor } from './palette'

// How much of each tile is filled in, so there's a gap between them
const TILE_FILL = 0.9
const DOT_RADIUS = 9

const REASONS: Record<ShapeProblem, Record<GridKind, string>> = {
    empty: LOCK_REASONS.emptyShape,
    apart: LOCK_REASONS.shapeApart,
    tooMany: LOCK_REASONS.shapeTooMany,
    tooLong: LOCK_REASONS.shapeTooLong,
}

type ShapeEditorProps = {
    kind: GridKind
    /** What it starts with */
    start: CustomShape
    /** The type's color, which fills the picked tiles */
    color: string
    onUse: (shape: CustomShape) => void
}

/** Draws a footprint for an object type */
export function ShapeDialog({
    open,
    onClose,
    onCloseAutoFocus,
    ...editor
}: MapDialogProps & ShapeEditorProps) {
    const tiles = editor.kind === 'hex' ? 'hexes' : 'squares'
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    'max-h-[calc(100dvh-1rem)] overflow-y-auto',
                    reducedMotionClass,
                )}
            >
                <DialogHeader>
                    <DialogTitle>Custom footprint</DialogTitle>
                    <DialogDescription>
                        Click {tiles} to add or remove them. The dot is where
                        Stamp places the shape.
                    </DialogDescription>
                </DialogHeader>
                <ShapeEditor {...editor} />
            </DialogContent>
        </Dialog>
    )
}

/** Starts over each time the dialog opens */
function ShapeEditor({ kind, start, color, onUse }: ShapeEditorProps) {
    const [{ grid, center, cells }] = useState(() =>
        editorTiles(kind, start.cells),
    )
    const [picked, setPicked] = useState<ReadonlySet<CellId>>(
        () =>
            new Set(
                start.cells.map((id) =>
                    cellId(grid.carry(parseCellId(id), ANCHOR, center)),
                ),
            ),
    )
    const shape = shapeFrom(kind, picked, center)
    const problem = shapeProblem(shape)
    const lockedReason = problem && REASONS[problem][kind]

    function toggle(id: CellId): void {
        const next = new Set(picked)
        if (!next.delete(id)) next.add(id)
        setPicked(next)
    }

    return (
        <>
            <ShapeTiles
                grid={grid}
                center={center}
                cells={cells}
                picked={picked}
                color={solidColor(color)}
                onToggle={toggle}
            />
            <DialogFooter className="flex-row items-center justify-between sm:justify-between">
                <p aria-live="polite" className="text-muted-foreground">
                    {countOfKind(kind, picked.size)}
                </p>
                <Hint label={lockedReason}>
                    <Button
                        type="button"
                        // Locked, it's outlined, since the stripes don't show on solid gold
                        variant={lockedReason ? 'outline' : 'default'}
                        aria-disabled={lockedReason !== null}
                        onClick={() => {
                            if (!lockedReason) onUse(shape)
                        }}
                        className={cn(lockedReason && lockedButtonClass)}
                    >
                        Use this shape
                    </Button>
                </Hint>
            </DialogFooter>
        </>
    )
}

type ShapeTilesProps = {
    grid: Grid
    center: Cell
    cells: readonly Cell[]
    picked: ReadonlySet<CellId>
    color: string
    onToggle: (id: CellId) => void
}

const ARROWS = new Map([
    ['ArrowLeft', { col: -1, row: 0 }],
    ['ArrowRight', { col: 1, row: 0 }],
    ['ArrowUp', { col: 0, row: -1 }],
    ['ArrowDown', { col: 0, row: 1 }],
])

/** The tiles to pick from. Tab goes to one of them, and the arrow keys to the others */
function ShapeTiles({
    grid,
    center,
    cells,
    picked,
    color,
    onToggle,
}: ShapeTilesProps) {
    const [current, setCurrent] = useState<CellId>(cellId(center))
    const tiles = useRef(new Map<CellId, SVGPolygonElement>())
    const centerId = cellId(center)

    const corners = cells
        .flatMap(grid.corners)
        .map((corner) => grid.toPixels(corner, EXPORT_TILE_SIZE))
    const left = Math.min(...corners.map(({ x }) => x))
    const top = Math.min(...corners.map(({ y }) => y))
    const width = Math.max(...corners.map(({ x }) => x)) - left
    const height = Math.max(...corners.map(({ y }) => y)) - top
    const middle = grid.toPixels(grid.center(center), EXPORT_TILE_SIZE)
    const firstRow = Math.min(...cells.map(({ row }) => row))

    function pointsOf(cell: Cell): string {
        const { x: middleX, y: middleY } = grid.toPixels(
            grid.center(cell),
            EXPORT_TILE_SIZE,
        )
        return grid
            .corners(cell)
            .map((corner) => grid.toPixels(corner, EXPORT_TILE_SIZE))
            .map(
                ({ x, y }) =>
                    `${middleX + (x - middleX) * TILE_FILL},${middleY + (y - middleY) * TILE_FILL}`,
            )
            .join(' ')
    }

    /** "Row 2, hex 3", counting only the tiles that are shown */
    function nameOf(cell: Cell): string {
        const before = cells.filter(
            ({ col, row }) => row === cell.row && col <= cell.col,
        )
        const name = `Row ${cell.row - firstRow + 1}, ${grid.kind} ${before.length}`
        return cellId(cell) === centerId
            ? `${name}, where Stamp places it`
            : name
    }

    function onKeyDown(event: KeyboardEvent, cell: Cell): void {
        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault()
            return onToggle(cellId(cell))
        }
        const by = ARROWS.get(event.key)
        if (!by) return
        event.preventDefault()
        const from = grid.center(cell)
        // Rows of hexes don't line up, so up and down go to the nearest one
        const [next] = cells
            .filter(
                ({ col, row }) =>
                    row === cell.row + by.row &&
                    (by.col === 0 || col === cell.col + by.col),
            )
            .toSorted(
                (a, b) =>
                    Math.abs(grid.center(a).x - from.x) -
                    Math.abs(grid.center(b).x - from.x),
            )
        if (!next) return
        setCurrent(cellId(next))
        tiles.current.get(cellId(next))?.focus()
    }

    return (
        <svg
            role="group"
            aria-label="Shape"
            viewBox={`${left} ${top} ${width} ${height}`}
            className="mx-auto max-h-[45dvh] w-full max-w-80"
        >
            {cells.map((cell) => {
                const id = cellId(cell)
                const isPicked = picked.has(id)
                return (
                    <polygon
                        key={id}
                        ref={(node) => {
                            if (node) tiles.current.set(id, node)
                            else tiles.current.delete(id)
                        }}
                        role="checkbox"
                        aria-checked={isPicked}
                        aria-label={nameOf(cell)}
                        tabIndex={id === current ? 0 : -1}
                        points={pointsOf(cell)}
                        fill={isPicked ? color : 'transparent'}
                        vectorEffect="non-scaling-stroke"
                        onClick={() => {
                            setCurrent(id)
                            onToggle(id)
                        }}
                        onKeyDown={(event) => onKeyDown(event, cell)}
                        className="cursor-pointer stroke-muted-foreground/60 stroke-1 outline-none hover:stroke-foreground focus-visible:stroke-ring focus-visible:stroke-3"
                    />
                )
            })}
            <circle
                cx={middle.x}
                cy={middle.y}
                r={DOT_RADIUS}
                data-testid="anchor"
                fill={picked.has(centerId) ? numberColor(color) : undefined}
                className={cn(
                    'pointer-events-none',
                    !picked.has(centerId) && 'fill-muted-foreground',
                )}
            />
        </svg>
    )
}
