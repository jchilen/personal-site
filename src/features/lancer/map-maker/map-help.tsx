import { Fragment, type ReactNode } from 'react'
import { cn } from 'cn'
import {
    MethodologyDialog,
    type Chapter,
} from '@/components/methodology-dialog'
import { KeyCap } from './key-cap'
import { LOWEST_HEIGHT } from './legend'
import { MAX_HEIGHT, MAX_MAP_SIZE } from './map-state'
import { EXPORT_TILE_SIZE, heightLabel } from './map-text'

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

/** A list inside one of its items gets hollow bullets */
function List({ children }: { children: ReactNode }) {
    return (
        <ul className="list-disc space-y-1.5 pl-5 marker:text-primary [&_ul]:mt-1.5 [&_ul]:list-[circle]">
            {children}
        </ul>
    )
}

type Shortcut = {
    keys: readonly string[]
    /** The keys do the same kind of thing one at a time, instead of being pressed together */
    either?: boolean
    /** What to do with the mouse while holding them, or without any */
    mouse?: string
    does: string
}

const ROTATE_KEYS: readonly Shortcut[] = [
    { keys: ['R'], does: 'Rotates the footprint or the selected object right' },
    { keys: ['Shift', 'R'], does: 'Rotates it left' },
]

const SELECT_ACTIONS: readonly Shortcut[] = [
    { keys: [], mouse: 'Double-click', does: 'Selects just that tile' },
    {
        keys: [],
        mouse: 'Drag',
        does: 'Selects every object and zone the box touches',
    },
    {
        keys: [],
        mouse: 'Drag a selected object',
        does: 'Moves everything selected',
    },
    {
        keys: ['Ctrl', 'Shift'],
        either: true,
        mouse: 'click',
        does: 'Adds an object, or takes it out',
    },
    {
        keys: ['Ctrl', 'Shift'],
        either: true,
        mouse: 'drag',
        does: 'Adds every object and zone the box touches',
    },
    {
        keys: [],
        mouse: 'Right-click',
        does: 'Lists everything on that tile, whichever tool is on',
    },
    ...ROTATE_KEYS,
]

const SHORTCUTS: readonly Shortcut[] = [
    { keys: ['Ctrl', 'Z'], does: 'Undo' },
    { keys: ['Ctrl', 'Shift', 'Z'], does: 'Redo' },
    { keys: ['Ctrl', 'C'], does: "Copies what's selected" },
    { keys: ['Ctrl', 'X'], does: "Cuts what's selected" },
    { keys: ['Ctrl', 'V'], does: 'Pastes the last copy' },
    { keys: ['[', ']'], either: true, does: 'Smaller or bigger eraser' },
    ...ROTATE_KEYS,
    { keys: ['Esc'], does: 'Clears the selection, or stops pasting' },
    { keys: ['Ctrl', 'Wheel'], does: 'Zooms' },
    { keys: ['Alt', 'Wheel'], does: 'Scrolls up and down' },
    { keys: ['Shift', 'Wheel'], does: 'Scrolls sideways' },
]

const MAP_SHORTCUTS: readonly Shortcut[] = [
    { keys: ['+', '−'], either: true, does: 'Zoom in or out' },
    { keys: ['0'], does: 'Fit the whole map' },
    { keys: ['Delete'], does: "Delete what's selected" },
]

const joinerClass = 'font-heading text-xs text-muted-foreground'

// The spaces are typed out, so the keys read and copy as "Ctrl + Z"
function KeyCaps({ keys, either, mouse }: Omit<Shortcut, 'does'>) {
    return (
        <>
            {keys.length > 0 && (
                <span className="whitespace-nowrap">
                    {keys.map((key, index) => (
                        <Fragment key={key}>
                            {index > 0 && (
                                <span
                                    className={
                                        either
                                            ? 'text-muted-foreground italic'
                                            : joinerClass
                                    }
                                >
                                    {either ? ' or ' : ' + '}
                                </span>
                            )}
                            <KeyCap>{key}</KeyCap>
                        </Fragment>
                    ))}
                </span>
            )}
            {/* Phones have no room for it beside two keys, so there it can go on a second line */}
            {mouse && keys.length > 0 && ' '}
            {mouse && (
                <span className="whitespace-nowrap">
                    {keys.length > 0 && (
                        <span className={joinerClass}>{'+ '}</span>
                    )}
                    {mouse}
                </span>
            )}
        </>
    )
}

function ShortcutRows({ shortcuts }: { shortcuts: readonly Shortcut[] }) {
    return shortcuts.map(({ does, ...keys }) => (
        <tr key={does} className="border-t">
            <td className="py-2 pr-6 sm:whitespace-nowrap">
                <KeyCaps {...keys} />
            </td>
            <td className="w-full py-2">{does}</td>
        </tr>
    ))
}

type ShortcutTableProps = {
    /** Over the first column */
    heading: string
    shortcuts: readonly Shortcut[]
    /** More rows, under a heading of their own */
    children?: ReactNode
}

function ShortcutTable({ heading, shortcuts, children }: ShortcutTableProps) {
    const columnClass =
        'pb-2 text-left font-heading text-[11px] font-semibold tracking-widest text-muted-foreground uppercase'
    return (
        <table className="w-full border-collapse text-base">
            <thead>
                <tr>
                    <th scope="col" className={cn(columnClass, 'pr-6')}>
                        {heading}
                    </th>
                    <th scope="col" className={columnClass}>
                        What it does
                    </th>
                </tr>
            </thead>
            <tbody>
                <ShortcutRows shortcuts={shortcuts} />
            </tbody>
            {children}
        </table>
    )
}

const CHAPTERS: Chapter[] = [
    {
        title: 'Getting started',
        content: (
            <>
                <p>
                    This tool is for creating Lancer maps in either square or
                    hexagonal formats. A map can be up to {MAX_MAP_SIZE} tiles
                    in either direction and lets you place objects or zones.
                </p>
                <p>
                    Click the map size label above the map to change the
                    background and grid colors, or to resize the map.
                </p>
                <Heading>Moving around</Heading>
                <List>
                    <li>
                        Use the mouse wheel to zoom.
                        <List>
                            <li>
                                If you want the mouse wheel to scroll up/down
                                instead, you can turn on{' '}
                                <Name>Swap wheel zoom and scroll</Name> in
                                Settings.
                            </li>
                        </List>
                    </li>
                    <li>
                        You can drag the map with the right or middle mouse
                        buttons.
                    </li>
                    <li>
                        The arrows in the bottom right will pan the map, while
                        the center button resets your zoom.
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
                        <Name>Erase</Name> removes objects and zones as you
                        drag. Its three sizes show up beside it while it's on.
                    </li>
                </List>
                <p>
                    Objects with the same color, opacity, and height become one
                    object if they share a side. By default only Draw joins
                    them, and only to other drawn objects. Change this with{' '}
                    <Name>Merge touching objects</Name> in Settings.
                </p>
            </>
        ),
    },
    {
        title: 'Object types',
        content: (
            <>
                <p>
                    The objects panel shows current object types. Once selected,
                    they can be changed in the Selected panel. Objects already
                    on the map won't change with it.
                </p>
                <List>
                    <li>
                        <Name>Height</Name> is the number on the map:{' '}
                        {heightLabel(LOWEST_HEIGHT)} to −1, −½, ½, 1 to{' '}
                        {MAX_HEIGHT}, or infinity (∞).
                    </li>
                    <li>
                        <Name>Footprint</Name> is the shape that Stamp and Draw
                        paint with. The last button opens an editor for a shape
                        of your own.
                    </li>
                    <li>
                        <Name>Rotate</Name> turns the footprint 60° at a time
                        (90° on square maps). <Name>R</Name> and{' '}
                        <Name>Shift+R</Name> do the same while stamping.
                    </li>
                    <li>
                        <Name>Name</Name> is the title at the top of the
                        Selected panel. Click it to change it. Turn on{' '}
                        <Name>Show object names</Name> in Settings to see names
                        on the map, or <Name>Object names</Name> in Export to
                        include them.
                    </li>
                    <li>
                        <Name>Color</Name> comes from the swatches or the color
                        area. The eyedropper takes the color of something on the
                        map, and the opacity slider makes it see-through.
                    </li>
                    <li>
                        <Name>Border</Name> draws a line just inside the
                        object's outer edge: solid, dashed, or double, in any
                        color and three thicknesses.
                    </li>
                    <li>
                        <Name>Add custom object</Name> turns a selected object's
                        shape into a new object type. On a computer, you can
                        also drag a selected object into Objects.
                    </li>
                    <li>
                        <Name>Merge</Name> joins selected objects that touch
                        into one. They need the same color, opacity, height, and
                        border.
                    </li>
                </List>
            </>
        ),
    },
    {
        title: 'Zones',
        content: (
            <>
                <p>
                    Zones can go on top of objects without replacing them, and
                    different zones can overlap.
                </p>
                <p>
                    <Name>Add custom zone</Name> makes a zone with your own
                    name, color, and opacity.
                </p>
                <List>
                    <li>To rename it, click its name in the Selected panel.</li>
                    <li>
                        Changes only affect what you paint next, not what's
                        already on the map.
                    </li>
                    <li>
                        To paint more of an older version, select it on the map
                        and press <Name>Add to zones</Name>.
                    </li>
                </List>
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
                    With <Name>Select</Name>, click an object to change its
                    height, color, or name, or to delete it.
                </p>
                <ShortcutTable heading="Action" shortcuts={SELECT_ACTIONS} />
                <p>
                    <Name>Ctrl + C</Name> copies what's selected and switches to
                    Stamp. Each click places a copy, until you press Esc or pick
                    another tool. <Name>Ctrl + X</Name> does the same, but
                    removes what's selected. <Name>Ctrl + V</Name> brings the
                    last copy back. The <Name>Copy</Name> and <Name>Cut</Name>{' '}
                    buttons in the Selected panel do the same.
                </p>
                <p>
                    Rotating a placed object shows a preview first. Tiles it
                    would replace are outlined, and hexes past the map's edge
                    show in red and are removed when you apply.
                </p>
                <p>
                    Each line in the right-click list has a button for deleting
                    that specific item.
                </p>
                <p>
                    With several objects selected, you can change their height
                    and color together. If zones are selected too, height and
                    color only change the objects.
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
                    crosshair. It snaps to the centers, corners, and sides of
                    tiles, and to the exact center of the map. Press Guide again
                    to remove it. While you're placing it, a small cross marks
                    the exact center of the map.
                </p>
                <p>
                    Click a number on a ruler to draw a line across the map from
                    it. You can have as many as you like and the rulers
                    themselves can be turned on and off in Settings.
                </p>
                <p>
                    The guide and ruler lines aren't saved with the map, so they
                    won't show up in exports.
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
                    side. Open it from the map size label above the map.
                </p>
                <p>
                    In the preview, red stripes mark the tiles you'd lose, and a
                    red outline marks every object and zone they'd come from.
                </p>
                <p>
                    On a hex map, adding or removing an odd number of rows at
                    the top moves everything half a hex, so you'll have to pick
                    left or right. Shapes stay the same, but a half hex at the
                    edge can fall off.
                </p>
                <p>Resize changes are affected by the undo and redo buttons.</p>
            </>
        ),
    },
    {
        title: 'Export and Foundry',
        content: (
            <>
                <p>
                    There are a few file type options for exporting: PNG works
                    everywhere, WebP files are smaller, and SVG stays sharp at
                    any size.
                </p>
                <p>
                    Hex maps use Foundry's <Name>Hexagonal Rows - Even</Name>{' '}
                    layout, with that the tiles will automatically line up
                    there.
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
                    You can choose whether to include the grid lines, zones,
                    labels, and object names. Labels are the height numbers and
                    zone names. Labels and object names are off to start with.
                    Turn on <Name>Transparent background</Name> to leave the
                    background out of the export.
                </p>
            </>
        ),
    },
    {
        title: 'Saving maps',
        content: (
            <>
                <p>
                    Your map saves itself in this browser as you work, and it's
                    there when you come back. Clearing your browsing data will
                    delete it.
                </p>
                <p>
                    <Name>Map name</Name> is the name above Objects. Once a map
                    has a name, it saves itself in <Name>Saved maps</Name> as
                    you work. Untitled maps aren't saved there until you name
                    them.
                </p>
                <p>
                    <Name>Saved maps</Name> lists the maps saved in this
                    browser. <Name>Save a copy</Name> saves a copy of the open
                    map. <Name>Download</Name> saves the map to a file, and{' '}
                    <Name>Upload</Name> opens one.
                </p>
                <p>
                    Maps are saved along with their object types and custom
                    zones. Opening one replaces the map, object types, and
                    custom zones you have open.
                </p>
                <p>
                    The download and upload buttons next to Objects and Zones
                    handle just the object types or custom zones. Uploading adds
                    them to what you already have.
                </p>
                <p>
                    The bookmark buttons in Objects and Zones save sets of
                    object types and custom zones in this browser.{' '}
                    <Name>Add</Name> adds a saved set to the ones you have.
                </p>
            </>
        ),
    },
    {
        title: 'Shortcuts',
        content: (
            <ShortcutTable heading="Keys" shortcuts={SHORTCUTS}>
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
            </ShortcutTable>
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
