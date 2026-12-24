import {
    useEffect,
    useRef,
    useState,
    type FocusEvent,
    type KeyboardEvent,
} from 'react'
import type { Cell, Grid } from '@/lib/grid/types'
import { mapKeyAction } from './input-mapping'
import { EXPORT_TILE_SIZE } from './map-text'
import type { Viewport } from './viewport-store'

const SETTLE_MS = 150

type MapCursor = {
    /** The keyboard's tile, or null while the mouse or a finger is in use */
    cell: Cell | null
    /** What a screen reader should say about it */
    announcement: string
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

/** The arrow keys' tile on the map, and the map's zoom keys */
export function useMapCursor(
    grid: Grid,
    viewport: Viewport,
    describe: (cell: Cell) => string,
): MapCursor {
    // Kept while hidden, so coming back to the keyboard carries on from the same tile
    const [cell, setCell] = useState<Cell | null>(null)
    const [visible, setVisible] = useState(false)
    const [announcement, setAnnouncement] = useState('')
    const settling = useRef<ReturnType<typeof setTimeout>>(undefined)

    useEffect(() => () => clearTimeout(settling.current), [])

    function moveTo(next: Cell): void {
        setCell(next)
        setVisible(true)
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
        // Held down, a key repeats about 30 times a second. Only where it stops is worth hearing
        clearTimeout(settling.current)
        settling.current = setTimeout(
            () => setAnnouncement(describe(next)),
            SETTLE_MS,
        )
    }

    function onKeyDown(event: KeyboardEvent): void {
        const action = mapKeyAction(event)
        if (!action) return
        event.preventDefault()
        if (action.type === 'zoomIn') return viewport.step('in')
        if (action.type === 'zoomOut') return viewport.step('out')
        if (action.type === 'fit') return viewport.fit()
        const from = cell ?? middleCell(grid, viewport)
        moveTo(stepFrom(grid, from, action.cols, action.rows))
    }

    return {
        cell: visible ? cell : null,
        announcement,
        mapProps: {
            onKeyDown,
            onFocus: ({ currentTarget }) => {
                // Clicking the map focuses it too, but that isn't using the keyboard
                if (!currentTarget.matches(':focus-visible')) return
                setCell((last) => last ?? middleCell(grid, viewport))
                setVisible(true)
            },
            onBlur: () => setVisible(false),
            onPointerDown: () => setVisible(false),
            onPointerMove: () => setVisible(false),
        },
    }
}
