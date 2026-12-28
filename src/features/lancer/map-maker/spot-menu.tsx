import type { CellId, PixelPoint } from '@/lib/grid/types'
import { reducedMotionClass } from '@/components/motion-styles'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { addsToSelection, isDeleteKey, isMac } from './input-mapping'
import { justThisTile, thingTitle } from './map-text'
import type { Thing } from './selection'
import { TrashButton } from './trash-button'

type SpotMenuProps = {
    open: boolean
    /** Where on the map area to open */
    at: PixelPoint
    /** The tile it's about */
    tile: CellId | undefined
    things: readonly Thing[]
    onPick: (
        thing: Thing,
        cells: ReadonlySet<CellId>,
        options: { adds: boolean },
    ) => void
    onDelete: (thing: Thing, cells: ReadonlySet<CellId>) => void
    /** The mouse is over a delete button, or has left it (null) */
    onPreviewDelete: (cells: ReadonlySet<CellId> | null) => void
    onClose: () => void
    /** Puts focus back on the map */
    onReturnFocus: () => void
}

type Row = {
    /** What it selects */
    label: string
    deleteLabel: string
    thing: Thing
    cells: ReadonlySet<CellId>
}

function menuRows(
    things: readonly Thing[],
    tile: CellId | undefined,
): readonly Row[] {
    const wholes = things.map((thing) => ({
        label: thingTitle(thing),
        deleteLabel: `Delete ${thingTitle(thing)}`,
        thing,
        cells: thing.cells,
    }))
    if (!tile) return wholes
    const single = new Set([tile])
    const tiles = things
        .filter(({ cells }) => cells.size > 1)
        .map((thing) => {
            const text = justThisTile(thing)
            return {
                label: text.replace(/^just/, 'Just'),
                deleteLabel: `Delete ${text}`,
                thing,
                cells: single,
            }
        })
    return [...wholes, ...tiles]
}

/**
 * Everything at one spot on the map, to select or delete. It stays on the page while closed, so that
 * Radix notices when a key opens it and starts on the first item
 */
export function SpotMenu({
    open,
    at,
    tile,
    things,
    onPick,
    onDelete,
    onPreviewDelete,
    onClose,
    onReturnFocus,
}: SpotMenuProps) {
    function deleteRow({ thing, cells }: Row): void {
        // It can still be clicked while it fades out
        if (!open) return
        onDelete(thing, cells)
        onClose()
    }

    /** Shift or Ctrl adds a row to the selection. Radix's own onSelect doesn't say which keys are down */
    function addRow({ thing, cells }: Row): void {
        if (!open) return
        onPick(thing, cells, { adds: true })
        onClose()
    }

    return (
        // Not Radix's ContextMenu, which opens as soon as the right button goes down on some systems,
        // before it's known whether it will be a drag
        <DropdownMenu open={open} onOpenChange={(next) => !next && onClose()}>
            <DropdownMenuTrigger asChild>
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute"
                    style={{ left: at.x, top: at.y }}
                />
            </DropdownMenuTrigger>
            <DropdownMenuContent
                aria-labelledby={undefined}
                aria-label="Select"
                sideOffset={0}
                onContextMenu={(event) => event.preventDefault()}
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    onReturnFocus()
                }}
                className={`w-max max-w-80 ${reducedMotionClass}`}
            >
                {menuRows(things, tile).map((row) => (
                    <DropdownMenuItem
                        key={row.label}
                        // Without this, its name would include the button's
                        aria-label={row.label}
                        aria-keyshortcuts="Delete"
                        onSelect={() =>
                            onPick(row.thing, row.cells, { adds: false })
                        }
                        onClick={(event) => {
                            if (!addsToSelection(event, isMac())) return
                            event.preventDefault()
                            addRow(row)
                        }}
                        onKeyDown={(event) => {
                            const adds = event.key === 'Enter' && event.shiftKey
                            if (!adds && !isDeleteKey(event.key)) return
                            event.preventDefault()
                            if (adds) addRow(row)
                            else deleteRow(row)
                        }}
                        className="justify-between"
                    >
                        <span className="min-w-0 wrap-break-word">
                            {row.label}
                        </span>
                        <TrashButton
                            className="-my-1.5 -mr-1.5"
                            label={row.deleteLabel}
                            onClick={() => deleteRow(row)}
                            onPreview={(isOver) =>
                                onPreviewDelete(isOver ? row.cells : null)
                            }
                        />
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
