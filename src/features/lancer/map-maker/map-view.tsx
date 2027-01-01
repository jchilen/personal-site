import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type RefObject,
} from 'react'
import { cellId } from '@/lib/grid/cells'
import { outlinePath } from '@/lib/grid/outline'
import type {
    Cell,
    CellId,
    Grid,
    LatticePoint,
    PixelPoint,
    Size,
} from '@/lib/grid/types'
import { cn } from 'cn'
import { colorAt } from './eyedropper'
import { guideLabel } from './guide'
import {
    CenterMarker,
    GuideLines,
    PlacingGuide,
    PlacingGuideLabel,
} from './guide-lines'
import { MapLayers } from './map-layers'
import { MAP_LINE, MAP_LINE_EDGE, mapLineStyle } from './map-lines'
import { MapPointer } from './map-pointer'
import { gridFor, type MapDoc } from './map-state'
import { describeTile, EXPORT_TILE_SIZE, mapSizeLabel } from './map-text'
import { MovePreview, PastePreview } from './paste-preview'
import { DeletePreview, PlacementPreview } from './placement-preview'
import { RotatePreview } from './rotate-preview'
import { Ruler, RulerLines, type RulerNumber } from './ruler'
import type { Thing } from './selection'
import { SelectionBox, SelectionOutline } from './selection-outline'
import { SpotMenu } from './spot-menu'
import { useEyedropper } from './use-eyedropper'
import { useMapCursor } from './use-map-cursor'
import type { MapEditor } from './use-map-editor'
import { useMapGestures } from './use-map-gestures'
import { useSpaceHeld } from './use-space-held'
import { useToolPointer } from './use-tool-pointer'
import type { Viewport } from './viewport-store'

// The least a zone's line may show on screen, and what shows at 100%: half of its 5.5px
const SMALLEST_ZONE_LINE = 2
const FULL_ZONE_LINE = 2.75

/** Kept as it was when the menu opened, so deleting something doesn't change the list as it fades out */
type MenuSpot = { at: PixelPoint; id: CellId; things: readonly Thing[] }

type MapViewProps = {
    doc: MapDoc
    viewport: Viewport
    mapRef: RefObject<HTMLDivElement | null>
    /** The desktop panel's legend, where dropping an object makes a type of it */
    legendRef: RefObject<HTMLElement | null>
    showRulers: boolean
    showNames: boolean
    swapZoom: boolean
    /** How much of the map's bottom is hidden behind something, in screen pixels */
    coveredBottom?: number
    /** How much of the window's bottom the drawer covers, from 0 to 1 */
    drawerShare?: number
    editor: MapEditor
}

/** The map and its rulers, with zooming, panning, and the keyboard cursor */
export function MapView({
    doc,
    viewport,
    mapRef,
    legendRef,
    showRulers,
    showNames,
    swapZoom,
    coveredBottom = 0,
    drawerShare = 0,
    editor,
}: MapViewProps) {
    const { grid: size, colors, tiles, zones } = doc
    const grid = useMemo(() => gridFor(size), [size])
    const content = useMemo(
        () => ({ grid: size, colors, tiles, zones }),
        [size, colors, tiles, zones],
    )
    const { objects, areas, tool, brush, placing, selected, moving } = editor
    const { rotating } = editor
    const without = moving ?? rotating?.rotation
    const { eyedropper } = editor
    const isPickingColor = useEyedropper(eyedropper)
    // The keyboard can pick from the map too, and has nowhere else to go on phones
    useEffect(() => {
        if (isPickingColor) mapRef.current?.focus({ preventScroll: true })
    }, [isPickingColor, mapRef])

    const [columns, setColumns] = useState<number[]>([])
    const [rows, setRows] = useState<number[]>([])
    // The ruler numbers being pointed at, with the mouse and with the keyboard
    const [hovered, setHovered] = useState<RulerNumber | null>(null)
    const [focused, setFocused] = useState<RulerNumber | null>(null)
    // Resizing can move every tile, so the numbers no longer point at the same ones
    const [litSize, setLitSize] = useState(size)
    if (litSize !== size) {
        setLitSize(size)
        setColumns([])
        setRows([])
    }
    const drawingRef = useRef<SVGGElement>(null)
    const spaceHeld = useSpaceHeld(mapRef)

    useVisibleSize(viewport, mapRef, coveredBottom, drawerShare)
    useLayoutEffect(() => {
        viewport.open(grid.pixelSize(EXPORT_TILE_SIZE))
    }, [viewport, grid])
    useMovingDrawing(viewport, drawingRef)
    useFitOnTurn(viewport)
    useMapGestures(mapRef, {
        viewport,
        swapZoom,
        spaceHeld,
        isMidStroke: editor.isMidStroke,
    })

    const [pointer] = useState(() => new MapPointer(viewport))
    const [menuIsOpen, setMenuIsOpen] = useState(false)
    // Kept after closing, while the menu fades out
    const [menuSpot, setMenuSpot] = useState<MenuSpot>()
    const [deleting, setDeleting] = useState<ReadonlySet<CellId> | null>(null)

    function toLattice({ x, y }: PixelPoint): LatticePoint {
        const { view } = viewport.getState()
        const point = {
            x: (x - view.x) / view.zoom,
            y: (y - view.y) / view.zoom,
        }
        return grid.toLattice(point, EXPORT_TILE_SIZE)
    }

    function openMenu(at: PixelPoint, cell: Cell | null): void {
        if (!cell || isPickingColor) return
        const id = cellId(cell)
        const things = editor.thingsAt(id)
        if (things.length === 0) return
        setMenuSpot({ at, id, things })
        setDeleting(null)
        setMenuIsOpen(true)
    }

    function pickColor(point: LatticePoint): void {
        const cell = grid.cellAt(point)
        if (cell) eyedropper.pick(colorAt(content, cellId(cell)))
    }

    const cursor = useMapCursor({
        grid,
        viewport,
        guide: placing && { spot: placing.spot, onMove: editor.movePlacing },
        onSettle: (cell, guideSpot) =>
            editor.announce(
                guideSpot
                    ? guideLabel(grid, guideSpot)
                    : describeTile(cell, objects, areas),
            ),
        onAct: (point, options) => {
            if (isPickingColor) return pickColor(point)
            editor.press(point, options)
            editor.release()
        },
        onDelete: () => {
            if (!isPickingColor) editor.deleteSelected()
        },
        onMenu: (cell) => {
            const { view } = viewport.getState()
            const middle = grid.toPixels(grid.center(cell), EXPORT_TILE_SIZE)
            openMenu(
                {
                    x: middle.x * view.zoom + view.x,
                    y: middle.y * view.zoom + view.y,
                },
                cell,
            )
        },
    })
    const toolPointer = useToolPointer({
        mapRef,
        legendRef,
        pointer,
        editor,
        spaceHeld,
        isPickingColor,
        toLattice,
        onPress: (point, options) => {
            cursor.startFrom(grid.cellAt(point))
            editor.press(point, options)
        },
        onOpenMenu: (at) => {
            const cell = grid.cellAt(toLattice(at))
            cursor.startFrom(cell)
            openMenu(at, cell)
        },
    })
    const keyboardSpot = useMemo(
        () =>
            cursor.isInUse && cursor.cell
                ? (placing?.spot ?? grid.center(cursor.cell))
                : null,
        [cursor.isInUse, cursor.cell, placing, grid],
    )

    // Of what a click would do
    const showsPreview = !placing && !spaceHeld && !isPickingColor

    return (
        <div
            className={cn(
                'grid size-full',
                showRulers && 'grid-cols-[2rem_1fr] grid-rows-[2rem_1fr]',
            )}
        >
            {showRulers && (
                <>
                    <span />
                    <Ruler
                        axis="columns"
                        grid={grid}
                        viewport={viewport}
                        lit={columns}
                        onChange={setColumns}
                        onHover={setHovered}
                        onKeyboardFocus={setFocused}
                    />
                    <Ruler
                        axis="rows"
                        grid={grid}
                        viewport={viewport}
                        lit={rows}
                        onChange={setRows}
                        onHover={setHovered}
                        onKeyboardFocus={setFocused}
                    />
                </>
            )}
            <div className="relative min-h-0 min-w-0">
                <div
                    ref={mapRef}
                    // Screen readers pass every key on to the page here, so the arrow keys reach it
                    role="application"
                    aria-label={mapSizeLabel(size)}
                    tabIndex={0}
                    onKeyDown={(event) => {
                        // Applies the rotation instead, wherever the cursor is
                        if (rotating && event.key === 'Enter') return
                        cursor.mapProps.onKeyDown(event)
                    }}
                    onFocus={cursor.mapProps.onFocus}
                    onBlur={cursor.mapProps.onBlur}
                    {...toolPointer}
                    onPointerDown={(event) => {
                        eyedropper.startPress()
                        cursor.mapProps.onPointerDown()
                        toolPointer.onPointerDown(event)
                    }}
                    onPointerMove={(event) => {
                        cursor.mapProps.onPointerMove()
                        toolPointer.onPointerMove(event)
                    }}
                    // Only once the click is over. Any sooner, and what a finger lifts from could be the
                    // drawer that has just come back
                    onClick={({ clientX, clientY, currentTarget }) => {
                        if (!isPickingColor || spaceHeld) return
                        const { left, top } =
                            currentTarget.getBoundingClientRect()
                        pickColor(
                            toLattice({ x: clientX - left, y: clientY - top }),
                        )
                    }}
                    className={cn(
                        // Instead of an outline, the cursor tile shows that the map has focus
                        'relative size-full touch-none overflow-clip outline-none select-none',
                        isPickingColor && 'cursor-crosshair',
                        spaceHeld && 'cursor-grab active:cursor-grabbing',
                    )}
                >
                    {/* The pointer belongs to the map area. If a shape in here had it, redrawing that shape
                    partway through a stroke would lose it */}
                    <svg
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 size-full"
                    >
                        <g
                            ref={drawingRef}
                            style={mapLineStyle(colors.background)}
                        >
                            <MapLayers
                                grid={grid}
                                content={without?.rest ?? content}
                                {...(without?.restThings ?? { objects, areas })}
                                showNames={showNames}
                                viewport={viewport}
                            />
                            {showRulers && (
                                <RulerLines
                                    grid={grid}
                                    columns={columns}
                                    rows={rows}
                                    pointedAt={[hovered, focused]}
                                />
                            )}
                            {editor.guide && (
                                <GuideLines grid={grid} point={editor.guide} />
                            )}
                            {rotating && (
                                <RotatePreview
                                    grid={grid}
                                    rotation={rotating.rotation}
                                    turned={rotating.turned}
                                    showNames={showNames}
                                    viewport={viewport}
                                />
                            )}
                            {!without &&
                                selected.map(({ thing, cells }) => (
                                    <SelectionOutline
                                        key={selectionKey(thing, cells)}
                                        grid={grid}
                                        cells={cells}
                                    />
                                ))}
                            {moving && (
                                <MovePreview
                                    move={moving}
                                    merges={editor.merges.place}
                                    grid={grid}
                                    pointer={pointer}
                                    showNames={showNames}
                                    viewport={viewport}
                                />
                            )}
                            {editor.boxStart && (
                                <SelectionBox
                                    grid={grid}
                                    from={editor.boxStart}
                                    pointer={pointer}
                                />
                            )}
                            {placing && <CenterMarker grid={grid} />}
                            {placing && (
                                <PlacingGuide
                                    grid={grid}
                                    pointer={pointer}
                                    keyboardSpot={keyboardSpot}
                                />
                            )}
                            {editor.pasting && showsPreview && (
                                <PastePreview
                                    map={doc}
                                    grid={grid}
                                    copy={editor.pasting}
                                    merges={editor.merges.place}
                                    pointer={pointer}
                                    keyboardSpot={keyboardSpot}
                                    showNames={showNames}
                                    viewport={viewport}
                                />
                            )}
                            {brush &&
                                !editor.pasting &&
                                showsPreview &&
                                tool !== 'select' && (
                                    <PlacementPreview
                                        doc={doc}
                                        grid={grid}
                                        tool={tool}
                                        brush={brush}
                                        eraserSize={editor.eraserSize}
                                        merges={
                                            tool === 'draw'
                                                ? editor.merges.draw
                                                : editor.merges.place
                                        }
                                        painted={editor.painted}
                                        pointer={pointer}
                                        keyboardSpot={keyboardSpot}
                                        showNames={showNames}
                                        viewport={viewport}
                                    />
                                )}
                            {menuIsOpen && deleting && (
                                <DeletePreview grid={grid} cells={deleting} />
                            )}
                            {cursor.cell && !placing && (
                                <CursorTile grid={grid} cell={cursor.cell} />
                            )}
                        </g>
                    </svg>
                    {placing && (
                        <PlacingGuideLabel
                            grid={grid}
                            pointer={pointer}
                            keyboardSpot={keyboardSpot}
                            viewport={viewport}
                        />
                    )}
                </div>
                {/* Outside the map element, since React passes a menu's keys and clicks up to its parents */}
                <SpotMenu
                    open={menuIsOpen}
                    at={menuSpot?.at ?? { x: 0, y: 0 }}
                    tile={menuSpot?.id}
                    things={menuSpot?.things ?? []}
                    onPick={editor.selectThing}
                    onDelete={editor.deleteThing}
                    onPreviewDelete={setDeleting}
                    onClose={() => setMenuIsOpen(false)}
                    onReturnFocus={() => mapRef.current?.focus()}
                />
            </div>
            {/* aria-live too, since that's what keeps a closing dialog from hiding it */}
            <p role="status" aria-live="polite" className="sr-only">
                {editor.announcement}
            </p>
        </div>
    )
}

/** Zones can overlap an object or each other, so the tiles alone don't tell them apart */
function selectionKey(thing: Thing, cells: ReadonlySet<CellId>): string {
    const [first] = cells
    return `${thing.layer === 'zone' ? thing.zone : 'object'} ${first}`
}

type Covered = { bottom: number; drawerShare: number }

function visibleSize(map: HTMLElement, { bottom, drawerShare }: Covered): Size {
    const aboveDrawer =
        window.innerHeight * (1 - drawerShare) - map.getBoundingClientRect().top
    return {
        width: Math.max(1, map.clientWidth),
        height: Math.max(1, Math.min(map.clientHeight - bottom, aboveDrawer)),
    }
}

/** Tells the viewport how much of the map area can be seen, as it changes */
function useVisibleSize(
    viewport: Viewport,
    mapRef: RefObject<HTMLElement | null>,
    bottom: number,
    drawerShare: number,
): void {
    const covered = useRef<Covered>({ bottom, drawerShare })

    useLayoutEffect(() => {
        const map = mapRef.current
        if (!map) return
        const update = (): void =>
            viewport.setVisible(visibleSize(map, covered.current))
        update()
        const observer = new ResizeObserver(update)
        observer.observe(map)
        return () => observer.disconnect()
    }, [viewport, mapRef])

    useLayoutEffect(() => {
        const { current: before } = covered
        const isSame =
            before.bottom === bottom && before.drawerShare === drawerShare
        if (isSame || !mapRef.current) return
        covered.current = { bottom, drawerShare }
        viewport.setCovered(visibleSize(mapRef.current, covered.current))
    }, [viewport, mapRef, bottom, drawerShare])
}

/** Fits the map again when the phone is turned, but not when a window just changes shape */
function useFitOnTurn(viewport: Viewport): void {
    useEffect(() => {
        const { orientation } = screen
        const fit = (): void => viewport.fit()
        orientation.addEventListener('change', fit)
        return () => orientation.removeEventListener('change', fit)
    }, [viewport])
}

/** Moves and scales the drawing with the view, without rendering anything */
function useMovingDrawing(
    viewport: Viewport,
    drawingRef: RefObject<SVGGElement | null>,
): void {
    useLayoutEffect(() => {
        let lastZoom = 0
        const update = (): void => {
            const drawing = drawingRef.current
            if (!drawing) return
            const { x, y, zoom } = viewport.getState().view
            drawing.setAttribute(
                'transform',
                `translate(${x} ${y}) scale(${zoom})`,
            )
            // Only zooming changes how thick the zone lines are drawn
            if (zoom === lastZoom) return
            lastZoom = zoom
            const shown = FULL_ZONE_LINE * zoom
            drawing.style.setProperty(
                '--zone-scale',
                String(Math.max(1, SMALLEST_ZONE_LINE / shown)),
            )
        }
        update()
        return viewport.subscribe(update)
    }, [viewport, drawingRef])
}

function CursorTile({ grid, cell }: { grid: Grid; cell: Cell }) {
    const path = outlinePath(grid, new Set([cellId(cell)]), EXPORT_TILE_SIZE)
    return (
        <g fill="none" data-testid="map-cursor">
            <path
                d={path}
                stroke={MAP_LINE_EDGE}
                strokeWidth={6}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={path}
                stroke={MAP_LINE}
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
            />
        </g>
    )
}
