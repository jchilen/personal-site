import { Fragment, type ReactNode } from 'react'
import { cn } from 'cn'
import {
    MethodologyDialog,
    type Chapter,
} from '@/components/methodology-dialog'
import { MAX_HEIGHT, MAX_MAP_SIZE } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'

/** Something with that name on the page */
function Name({ children }: { children: string }) {
    return <strong className="font-semibold">{children}</strong>
}

function Heading({ children }: { children: string }) {
    return (
        <h4 className="pt-2 font-heading text-sm font-semibold tracking-widest uppercase">
            {children}
        </h4>
    )
}

function List({ children }: { children: ReactNode }) {
    return (
        <ul className="list-disc space-y-1.5 pl-5 marker:text-primary">
            {children}
        </ul>
    )
}

type KeysProps = {
    /** What you press or do, and what it does */
    rows: readonly (readonly [string, string])[]
}

function Keys({ rows }: KeysProps) {
    return (
        <dl className="grid gap-x-6 gap-y-1.5 text-base sm:grid-cols-[auto_1fr]">
            {rows.map(([keys, does]) => (
                <Fragment key={keys}>
                    <dt className="font-heading text-sm font-semibold sm:pt-0.5">
                        {keys}
                    </dt>
                    <dd className="max-sm:mb-1.5">{does}</dd>
                </Fragment>
            ))}
        </dl>
    )
}

type Shortcut = {
    keys: readonly string[]
    /** The keys do the same kind of thing one at a time, instead of being pressed together */
    either?: boolean
    does: string
}

const SHORTCUTS: readonly Shortcut[] = [
    { keys: ['Ctrl', 'Z'], does: 'Undo' },
    { keys: ['Ctrl', 'Shift', 'Z'], does: 'Redo' },
    { keys: ['[', ']'], either: true, does: 'Smaller or bigger eraser' },
    { keys: ['Esc'], does: 'Clears the selection' },
    { keys: ['Ctrl', 'Wheel'], does: 'Zooms' },
    { keys: ['Alt', 'Wheel'], does: 'Scrolls up and down' },
    { keys: ['Shift', 'Wheel'], does: 'Scrolls sideways' },
]

const MAP_SHORTCUTS: readonly Shortcut[] = [
    { keys: ['+', '−'], either: true, does: 'Zoom in or out' },
    { keys: ['0'], does: 'Fit the whole map' },
    { keys: ['Delete'], does: "Delete what's selected" },
]

// The spaces are typed out, so the keys read and copy as "Ctrl + Z"
function KeyCaps({ keys, either = false }: Omit<Shortcut, 'does'>) {
    return keys.map((key, index) => (
        <Fragment key={key}>
            {index > 0 && (
                <span
                    className={
                        either
                            ? 'text-muted-foreground italic'
                            : 'font-heading text-xs text-muted-foreground'
                    }
                >
                    {either ? ' and ' : ' + '}
                </span>
            )}
            <kbd className="inline-block border border-b-2 border-muted-foreground/50 bg-muted/50 px-[7px] py-1 font-heading text-[12.5px] leading-none font-semibold text-foreground">
                {key}
            </kbd>
        </Fragment>
    ))
}

function ShortcutRows({ shortcuts }: { shortcuts: readonly Shortcut[] }) {
    return shortcuts.map(({ keys, either, does }) => (
        <tr key={does} className="border-t">
            <td className="py-2 pr-6 whitespace-nowrap">
                <KeyCaps keys={keys} either={either} />
            </td>
            <td className="w-full py-2">{does}</td>
        </tr>
    ))
}

function ShortcutTable() {
    const columnClass =
        'pb-2 text-left font-heading text-[11px] font-semibold tracking-widest text-muted-foreground uppercase'
    return (
        <table className="w-full border-collapse text-base">
            <thead>
                <tr>
                    <th scope="col" className={cn(columnClass, 'pr-6')}>
                        Keys
                    </th>
                    <th scope="col" className={columnClass}>
                        What it does
                    </th>
                </tr>
            </thead>
            <tbody>
                <ShortcutRows shortcuts={SHORTCUTS} />
            </tbody>
            <tbody>
                <tr>
                    <th
                        scope="rowgroup"
                        colSpan={2}
                        className="pt-7 pb-2 text-left font-heading text-xs font-semibold tracking-widest text-primary uppercase"
                    >
                        After clicking the map
                    </th>
                </tr>
                <ShortcutRows shortcuts={MAP_SHORTCUTS} />
            </tbody>
        </table>
    )
}

const CHAPTERS: Chapter[] = [
    {
        title: 'Getting started',
        content: (
            <>
                <p>
                    Pick hex or square, set the width and height in tiles, and
                    press <Name>Create map</Name>. A map can be up to{' '}
                    {MAX_MAP_SIZE} tiles each way. Then pick something in the
                    legend and click the map to place it.
                </p>
                <p>
                    Hex maps use Foundry's <Name>Hexagonal Rows - Even</Name>{' '}
                    layout, so the tiles line up when you bring one in.
                </p>
                <Heading>Moving around</Heading>
                <List>
                    <li>The mouse wheel zooms toward the pointer.</li>
                    <li>
                        Drag with the right mouse button to move the map. The
                        middle button works too, and so does holding Space while
                        you drag.
                    </li>
                    <li>
                        The arrows under the Selected panel move the map, and
                        the button in the middle of them fits it all on screen.
                    </li>
                    <li>
                        If you'd rather the wheel scrolled, turn on{' '}
                        <Name>Swap wheel zoom and scroll</Name> in Settings.
                    </li>
                </List>
            </>
        ),
    },
    {
        title: 'Painting',
        content: (
            <>
                <List>
                    <li>
                        <Name>Stamp</Name> places one footprint per click.
                    </li>
                    <li>
                        <Name>Draw</Name> paints with the same footprint for as
                        long as you drag.
                    </li>
                    <li>
                        <Name>Erase</Name> removes tiles as you drag. Its three
                        sizes show up beside it while it's on.
                    </li>
                </List>
                <p>
                    The dashed outline shows which tiles you're about to paint.
                    It turns amber when that would cover part of a piece with a
                    different color or height.
                </p>
                <p>
                    A new piece replaces only the tiles it covers. Pieces with
                    the same color and height become one piece, with one number,
                    wherever they share a side.
                </p>
                <p>
                    Undo takes back a whole stroke at a time. It covers changes
                    to the map but not to the legend, and it starts over when
                    you reload the page.
                </p>
            </>
        ),
    },
    {
        title: 'Legend types',
        content: (
            <>
                <p>
                    Each row in the legend is a type of piece. Click one to
                    paint with it, and to change it in the Selected panel.
                    Pieces already on the map don't change with it.
                </p>
                <List>
                    <li>
                        <Name>Height</Name> is the number on the map: ½, 1 to{' '}
                        {MAX_HEIGHT}, or ∞.
                    </li>
                    <li>
                        <Name>Footprint</Name> is the shape that Stamp and Draw
                        paint with. <Name>Flip</Name> turns the 3-hex triangle
                        upside down.
                    </li>
                    <li>
                        <Name>Name</Name> is for you. It isn't shown on the map.
                    </li>
                </List>
                <Heading>Size or Height?</Heading>
                <p>
                    In Lancer, Size covers both how tall something is and how
                    much room it takes up. So a type you haven't named is called
                    "Size 2" only while its height and its footprint both match
                    Size 2. Otherwise it's "Height 2".
                </p>
                <p>
                    Pieces made with Draw are named by their height, unless
                    you've named the type. A name you've typed carries over to
                    them, the same as with Stamp.
                </p>
            </>
        ),
    },
    {
        title: 'Zones',
        content: (
            <>
                <p>
                    Zones go on top of pieces without replacing them, and
                    different zones can overlap. Pick one to see its full name
                    in the Selected panel, then use Stamp or Draw.
                </p>
                <p>
                    Each zone has its own footprint. While a zone is picked,
                    Erase removes only that zone and leaves everything else.
                </p>
                <p>
                    <Name>Add custom zone</Name> makes one with your own name
                    and color. Changing it later doesn't change what you've
                    already painted. To paint more of an old one, select it on
                    the map and press <Name>Add to zones</Name>.
                </p>
                <p>
                    Where the edge of one zone runs through another, it's drawn
                    as a dashed line.
                </p>
            </>
        ),
    },
    {
        title: 'Selecting and editing',
        content: (
            <>
                <p>
                    With <Name>Select</Name>, click a piece to change its
                    height, color or name, or to delete it. If a zone is on the
                    same tile, you get the piece, unless a zone is what you're
                    painting with.
                </p>
                <Keys
                    rows={[
                        ['Double-click', 'Selects just that tile'],
                        ['Drag', 'Selects everything the box touches'],
                        [
                            'Ctrl or Shift + click',
                            'Adds a piece, or takes it out',
                        ],
                        [
                            'Ctrl or Shift + drag',
                            'Adds everything the box touches',
                        ],
                        [
                            'Right-click',
                            'Lists everything on that tile, whichever tool is on',
                        ],
                    ]}
                />
                <p>
                    Each line in the right-click list has a trash can that
                    deletes just that thing.
                </p>
                <p>
                    With several pieces selected, you can change their height
                    and color together.
                </p>
            </>
        ),
    },
    {
        title: 'Guide and rulers',
        content: (
            <>
                <p>
                    Press <Name>Guide</Name>, then click the map to place a
                    crosshair. It snaps to the centers, corners and sides of
                    tiles, and to the exact center of the map, which shows "DEAD
                    CENTER" next to its numbers. Press Guide again to remove it.
                </p>
                <p>
                    Coordinates start from 0 at the top left. Every other row of
                    hexes sits half a tile over, so tiles there read 12.5
                    instead of 12. Corners can read past the last number, like
                    24.67 on a 25 × 25 map, because hexes stick out past their
                    centers.
                </p>
                <p>
                    Click a number on a ruler to draw a line across the map from
                    it. You can have as many as you like. Rulers can be turned
                    on and off in Settings.
                </p>
                <p>
                    The guide and the lines aren't saved with the map, and they
                    don't show up in exports.
                </p>
            </>
        ),
    },
    {
        title: 'Resize',
        content: (
            <>
                <p>
                    <Name>Resize</Name> adds or removes rows and columns on any
                    side. It's in the Map menu, or the ⋯ menu on phones.
                    Negative numbers remove.
                </p>
                <p>
                    In the preview, red stripes mark the tiles you'd lose, and a
                    red outline marks every piece and zone they'd come from.
                </p>
                <p>
                    On a hex map, adding or removing an odd number of rows at
                    the top moves everything half a hex, so you'll pick left or
                    right. Shapes stay the same, but a half hex at the edge can
                    fall off.
                </p>
                <p>Undo puts everything back.</p>
            </>
        ),
    },
    {
        title: 'Export and Foundry',
        content: (
            <>
                <p>
                    <Name>Export</Name> always makes an image of the whole map.
                    PNG works everywhere, WebP files are smaller, and SVG stays
                    sharp at any size. Safari can't make WebP, so it isn't
                    offered there.
                </p>
                <Heading>In Foundry</Heading>
                <ol className="list-decimal space-y-1.5 pl-5 marker:text-primary">
                    <li>Make a scene with the image as its background.</li>
                    <li>
                        Set the grid type to <Name>Hexagonal Rows - Even</Name>,
                        or <Name>Square</Name> for a square map.
                    </li>
                    <li>
                        Set the grid size to{' '}
                        <Name>{String(EXPORT_TILE_SIZE)}</Name>.
                    </li>
                </ol>
                <p>
                    Safari can't make the largest images at full size. When that
                    happens, the Export window tells you the smaller grid size
                    to use instead of {EXPORT_TILE_SIZE}. SVG is always full
                    size.
                </p>
                <p>
                    You can leave out the grid lines, the zones, or the labels.
                    Labels are the numbers and zone names, and they're off to
                    start with. Turn off the grid lines if you'd rather see
                    Foundry's own.
                </p>
            </>
        ),
    },
    {
        title: 'Save and load',
        content: (
            <>
                <p>
                    Your map saves itself in this browser as you work, and it's
                    there when you come back. The browser only keeps one map,
                    and clearing your browsing data deletes it.
                </p>
                <p>
                    <Name>Save</Name> downloads the map as a file, along with
                    its legend and custom zones. Use it to keep more than one
                    map, move to another computer, or send a map to someone.
                </p>
                <p>
                    <Name>Load</Name> opens one of those files. It replaces the
                    map, legend and custom zones you have open.
                </p>
            </>
        ),
    },
    {
        title: 'Shortcuts',
        content: <ShortcutTable />,
    },
    {
        title: 'Phones and tablets',
        content: (
            <>
                <p>
                    The legend, zones and Selected panel are in a drawer. Open
                    it from the bar along the bottom, which shows what you're
                    painting with.
                </p>
                <Keys
                    rows={[
                        [
                            'Tap',
                            'Uses the tool. A stamp lands when you lift your finger, so you can slide it into place first',
                        ],
                        [
                            'Drag',
                            'Paints with Draw, removes with Erase, or draws a box with Select',
                        ],
                        ['Two fingers', 'Move and zoom the map'],
                        ['Double-tap', 'Selects just that tile, with Select'],
                        [
                            'Press and hold',
                            'Lists everything on that tile, with Select',
                        ],
                    ]}
                />
                <p>
                    To select several things, select one, then turn on{' '}
                    <Name>Add to selection</Name> in the Selected tab. Each tap
                    then adds a piece or takes it out.
                </p>
                <p>
                    Rulers start out hidden on phones. You can turn them on in
                    Settings.
                </p>
            </>
        ),
    },
]

type MapHelpProps = {
    open: boolean
    onClose: () => void
    onCloseAutoFocus: (event: Event) => void
}

/** How the page works. The toolbar opens it, or the phone layout's menu */
export function MapHelp(props: MapHelpProps) {
    return (
        <MethodologyDialog
            label="Help"
            title="Map Maker"
            chapters={CHAPTERS}
            openedElsewhere={props}
        />
    )
}
