import {
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type RefObject,
} from 'react'
import { cellId } from '@/lib/grid/cells'
import { outlinePath } from '@/lib/grid/outline'
import type { Cell, Grid } from '@/lib/grid/types'
import { cn } from 'cn'
import { mapObjects, zoneAreas } from './derive'
import { MapLayers } from './map-layers'
import { gridFor, type MapDoc } from './map-state'
import { describeTile, EXPORT_TILE_SIZE, mapSizeLabel } from './map-text'
import { Ruler, RulerLines } from './ruler'
import { useMapCursor } from './use-map-cursor'
import { useMapGestures } from './use-map-gestures'
import { useSpaceHeld } from './use-space-held'
import type { Viewport } from './viewport-store'

// The least a zone's line may show on screen, and what shows at 100%: half of its 5.5px
const SMALLEST_ZONE_LINE = 2
const FULL_ZONE_LINE = 2.75

type MapViewProps = {
    doc: MapDoc
    viewport: Viewport
    mapRef: RefObject<HTMLDivElement | null>
    showRulers: boolean
    swapZoom: boolean
    /** How much of the map's bottom is hidden behind something, in screen pixels */
    coveredBottom?: number
}

/** The map and its rulers, with zooming, panning, and the keyboard cursor */
export function MapView({
    doc,
    viewport,
    mapRef,
    showRulers,
    swapZoom,
    coveredBottom = 0,
}: MapViewProps) {
    const { grid: size, tiles, zones } = doc
    const grid = useMemo(() => gridFor(size), [size])
    const content = useMemo(
        () => ({ grid: size, tiles, zones }),
        [size, tiles, zones],
    )
    const objects = useMemo(
        () => mapObjects({ grid: size, tiles }),
        [size, tiles],
    )
    const areas = useMemo(() => zoneAreas({ grid: size, zones }), [size, zones])

    const [columns, setColumns] = useState<number[]>([])
    const [rows, setRows] = useState<number[]>([])
    const drawingRef = useRef<SVGGElement>(null)
    const spaceHeld = useSpaceHeld(mapRef)

    useVisibleSize(viewport, mapRef, coveredBottom)
    useLayoutEffect(() => {
        viewport.open(grid.pixelSize(EXPORT_TILE_SIZE))
    }, [viewport, grid])
    useMovingDrawing(viewport, drawingRef)
    useMapGestures(mapRef, { viewport, swapZoom, spaceHeld })
    const cursor = useMapCursor(grid, viewport, (cell) =>
        describeTile(cell, objects, areas),
    )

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
                    />
                    <Ruler
                        axis="rows"
                        grid={grid}
                        viewport={viewport}
                        lit={rows}
                        onChange={setRows}
                    />
                </>
            )}
            <div
                ref={mapRef}
                // Screen readers pass every key on to the page here, so the arrow keys reach it
                role="application"
                aria-label={mapSizeLabel(size)}
                tabIndex={0}
                {...cursor.mapProps}
                className={cn(
                    'relative min-h-0 min-w-0 touch-none overflow-clip select-none not-focus-visible:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                    spaceHeld && 'cursor-grab active:cursor-grabbing',
                )}
            >
                <svg aria-hidden="true" className="absolute inset-0 size-full">
                    <g ref={drawingRef}>
                        <MapLayers
                            grid={grid}
                            content={content}
                            objects={objects}
                            areas={areas}
                            viewport={viewport}
                        />
                        {showRulers && (
                            <RulerLines
                                grid={grid}
                                columns={columns}
                                rows={rows}
                            />
                        )}
                        {cursor.cell && (
                            <CursorTile grid={grid} cell={cursor.cell} />
                        )}
                    </g>
                </svg>
            </div>
            <p role="status" className="sr-only">
                {cursor.announcement}
            </p>
        </div>
    )
}

/** Tells the viewport how much of the map area can be seen, as it changes */
function useVisibleSize(
    viewport: Viewport,
    mapRef: RefObject<HTMLElement | null>,
    coveredBottom: number,
): void {
    useLayoutEffect(() => {
        const map = mapRef.current
        if (!map) return
        const update = (): void =>
            viewport.setVisible({
                width: Math.max(1, map.clientWidth),
                height: Math.max(1, map.clientHeight - coveredBottom),
            })
        update()
        const observer = new ResizeObserver(update)
        observer.observe(map)
        return () => observer.disconnect()
    }, [viewport, mapRef, coveredBottom])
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
                stroke="#000000"
                strokeWidth={6}
                vectorEffect="non-scaling-stroke"
            />
            <path
                d={path}
                stroke="#ffffff"
                strokeWidth={2.5}
                vectorEffect="non-scaling-stroke"
            />
        </g>
    )
}
