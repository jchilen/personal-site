import {
    useEffect,
    useRef,
    useState,
    type FocusEvent,
    type KeyboardEvent,
} from 'react'
import type { Cell, Grid, LatticePoint } from '@/lib/grid/types'
import { stepGuide } from './guide'
import { mapKeyAction } from './input-mapping'
import { EXPORT_TILE_SIZE } from './map-text'
import type { Viewport } from './viewport-store'

const SETTLE_MS = 150

type MapCursorOptions = {
    grid: Grid
    viewport: Viewport
    /** Set while the arrow keys move the guide being placed, in half-tile steps */
    guide: {
        spot: LatticePoint | null
        onMove: (spot: LatticePoint) => void
    } | null
    /** The arrow keys stopped here, so say what it is */
    onSettle: (cell: Cell, guideSpot: LatticePoint | null) => void
    onAct: (point: LatticePoint, options: { adds: boolean }) => void
    onDelete: () => void
    onMenu: (cell: Cell) => void
}

type MapCursor = {
    /** The keyboard's tile, which is also how the map shows it has focus. Null after a click or tap */
    cell: Cell | null
    /** False once the mouse moves, so previews follow whichever was used last */
    isInUse: boolean
    /** The next arrow key moves on from this tile */
    startFrom: (cell: Cell | null) => void
    mapProps: {
        onKeyDown: (event: KeyboardEvent) => void
        onFocus: (event: FocusEvent) => void
        onBlur: () => void
        onPointerDown: () => void
        onPointerMove: () => void
    }
}

function middleCell(grid: Grid, viewport: Viewport): Cell {
    const { view, visible } = viewport.getState()
    const middle = {
        x: (visible.width / 2 - view.x) / view.zoom,
        y: (visible.height / 2 - view.y) / view.zoom,
    }
    return (
        grid.cellAt(grid.toLattice(middle, EXPORT_TILE_SIZE)) ?? grid.cells[0]
    )
}

/** The tile a step away, or the same one at the edge of the map */
function stepFrom(grid: Grid, from: Cell, cols: number, rows: number): Cell {
    const { col, row } = { col: from.col + cols, row: from.row + rows }
    // Half hexes are only on every other row, so moving up or down from one lands beside it
    const options = rows === 0 ? [col] : [col, col + 1, col - 1]
    const next = options
        .map((option) => ({ col: option, row }))
        .find((cell) => grid.has(cell))
    return next ?? from
}

/** The same tile, or the nearest one if a resize took it away */
function stillOn(grid: Grid, cell: Cell): Cell {
    if (grid.has(cell)) return cell
    const { col, row } = cell
    return {
        col: Math.min(Math.max(col, 0), grid.cols - 1),
        row: Math.min(row, grid.rows - 1),
    }
}

/** The arrow keys' tile on the map, and the map's zoom keys */
export function useMapCursor({
    grid,
    viewport,
    guide,
    onSettle,
    onAct,
    onDelete,
    onMenu,
}: MapCursorOptions): MapCursor {
    // Kept while hidden, so coming back to the keyboard carries on from the same tile
    const [lastCell, setCell] = useState<Cell | null>(null)
    const cell = lastCell && stillOn(grid, lastCell)
    const [visible, setVisible] = useState(false)
    const [isInUse, setIsInUse] = useState(false)
    const settling = useRef<ReturnType<typeof setTimeout>>(undefined)

    useEffect(() => () => clearTimeout(settling.current), [])

    function show(next: Cell): void {
        setCell(next)
        setVisible(true)
        setIsInUse(true)
        const corners = grid
            .corners(next)
            .map((corner) => grid.toPixels(corner, EXPORT_TILE_SIZE))
        const x = Math.min(...corners.map((corner) => corner.x))
        const y = Math.min(...corners.map((corner) => corner.y))
        viewport.reveal({
            x,
            y,
            width: Math.max(...corners.map((corner) => corner.x)) - x,
            height: Math.max(...corners.map((corner) => corner.y)) - y,
        })
    }

    function hide(): void {
        setVisible(false)
        setIsInUse(false)
    }

    function moveTo(next: Cell, guideSpot: LatticePoint | null = null): void {
        show(next)
        // Held down, a key repeats about 30 times a second. Only where it stops is worth hearing
        clearTimeout(settling.current)
        settling.current = setTimeout(
            () => onSettle(next, guideSpot),
            SETTLE_MS,
        )
    }

    function onKeyDown(event: KeyboardEvent): void {
        const action = mapKeyAction(event)
        if (!action) return
        event.preventDefault()
        if (action.type === 'zoomIn' || action.type === 'zoomOut') {
            // Around the cursor, since the map has no other sign of focus and must not lose this one
            return viewport.step(
                action.type === 'zoomIn' ? 'in' : 'out',
                cell && visible
                    ? grid.toPixels(grid.center(cell), EXPORT_TILE_SIZE)
                    : undefined,
            )
        }
        if (action.type === 'fit') return viewport.fit()
        if (action.type === 'delete') return onDelete()

        const from = cell ?? middleCell(grid, viewport)
        if (action.type === 'moveCursor') {
            if (!guide) {
                return moveTo(stepFrom(grid, from, action.cols, action.rows))
            }
            const spot = stepGuide(
                grid,
                guide.spot ?? grid.center(from),
                action,
            )
            guide.onMove(spot)
            return moveTo(grid.cellAt(spot) ?? from, spot)
        }
        // After using the mouse, show where the cursor is before doing anything there
        if (!visible) return moveTo(from)
        // Held down, Enter still counts as one press
        if (event.repeat) return
        clearTimeout(settling.current)
        if (action.type === 'menu') return onMenu(from)
        onAct(guide?.spot ?? grid.center(from), { adds: event.shiftKey })
    }

    return {
        cell: visible ? cell : null,
        isInUse,
        startFrom: (next) => {
            if (next) setCell(next)
        },
        mapProps: {
            onKeyDown,
            onFocus: ({ currentTarget }) => {
                // Clicking the map focuses it too, but that isn't using the keyboard
                if (!currentTarget.matches(':focus-visible')) return
                show(cell ?? middleCell(grid, viewport))
            },
            onBlur: hide,
            onPointerDown: hide,
            onPointerMove: () => setIsInUse(false),
        },
    }
}
