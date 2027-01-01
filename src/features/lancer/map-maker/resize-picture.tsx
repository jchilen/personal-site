import {
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type RefObject,
} from 'react'
import { gridLinesPath, outlinePath } from '@/lib/grid/outline'
import type { Grid, Size } from '@/lib/grid/types'
import { mapObjects, type MapObject } from './derive'
import { MapBackground } from './map-background'
import {
    ObjectBorders,
    ObjectFills,
    TouchingLines,
    ZoneLines,
    ZoneTints,
} from './map-layers'
import { MAP_LINE, MAP_LINE_EDGE, mapLineStyle } from './map-lines'
import { gridFor, type MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { opacityOf, REMOVAL_COLOR, solidColor } from './palette'
import { RemovalHatch } from './removal-hatch'
import { previewArea, type ResizePreview } from './resize-preview'
import { zoneDrawings } from './zone-outlines'

// Sizes on screen, whatever the size of the map
const MIN_HATCH_GAP = 4
const EDGE_WIDTH = 2
const LOSING_WIDTH = 3
// Room at the sides for the outlines
const MARGIN = 3
const ZONE_SCALE = 0.35
const ADDED_OPACITY = 0.22
// Each removed tile is hatched on its own, with a gap around it
const HATCH_SCALE = 0.8
const HATCH_OPACITY = 0.5
const STRIPES_PER_TILE = 3
const REMOVED_SHADE = 0.3

/** The old map and the new one over each other, with what's added and what's removed */
export function ResizePicture({
    map,
    objects,
    preview,
}: {
    map: MapContent
    objects: readonly MapObject[]
    preview: ResizePreview
}) {
    const clip = useId()
    const grid = gridFor(map.grid)
    const newGrid = gridFor(preview.size)
    const { background } = map.colors
    const { origin, after, added, removed, losing } = preview
    const area = previewArea(grid, preview)
    const svgRef = useRef<SVGSVGElement>(null)
    const onScreen = useSizeOf(svgRef)
    // How many map pixels one pixel on screen covers
    const perPixel = Math.max(
        area.width / (onScreen.width - 2 * MARGIN),
        area.height / (onScreen.height - 2 * MARGIN),
    )
    const newSize = newGrid.pixelSize(EXPORT_TILE_SIZE)
    const margin = MARGIN * perPixel
    const hatchGap = Math.max(
        (EXPORT_TILE_SIZE * HATCH_SCALE) / STRIPES_PER_TILE,
        MIN_HATCH_GAP * perPixel,
    )
    const removedPath = outlinePath(grid, removed, EXPORT_TILE_SIZE)
    const isChanged = !after || added.size > 0 || removed.size > 0
    const zoneScale: CSSProperties & Record<'--zone-scale', number> = {
        '--zone-scale': Math.max(1, perPixel * ZONE_SCALE),
    }

    return (
        <svg
            ref={svgRef}
            aria-hidden="true"
            data-testid="resize-picture"
            viewBox={[
                area.x - margin,
                area.y - margin,
                area.width + 2 * margin,
                area.height + 2 * margin,
            ].join(' ')}
            style={{ ...zoneScale, ...mapLineStyle(background) }}
            className="absolute inset-0 size-full"
        >
            {!after && (
                <g transform={`translate(${origin.x} ${origin.y})`}>
                    <MapBackground size={newSize} color={background} />
                    <rect
                        {...newSize}
                        fill={MAP_LINE}
                        fillOpacity={ADDED_OPACITY}
                    />
                </g>
            )}
            {/* Behind the halves cut off tiles that stay, which aren't drawn */}
            <MapBackground
                size={grid.pixelSize(EXPORT_TILE_SIZE)}
                color={background}
            />
            {/* Once the new map is drawn, only the part that falls off is left to show */}
            <clipPath id={clip}>
                <path d={removedPath} />
            </clipPath>
            <g clipPath={after ? `url(#${clip})` : undefined}>
                <Shapes grid={grid} content={map} objects={objects} />
            </g>
            {after && (
                <g transform={`translate(${origin.x} ${origin.y})`}>
                    <Shapes
                        grid={newGrid}
                        content={after}
                        objects={mapObjects(after)}
                    />
                    <path
                        data-testid="added"
                        d={outlinePath(newGrid, added, EXPORT_TILE_SIZE)}
                        fill={MAP_LINE}
                        fillOpacity={ADDED_OPACITY}
                    />
                </g>
            )}
            <g data-testid="removed">
                <path d={removedPath} fillOpacity={REMOVED_SHADE} />
                <g opacity={HATCH_OPACITY}>
                    <RemovalHatch
                        grid={grid}
                        cells={removed}
                        gap={hatchGap}
                        tileScale={HATCH_SCALE}
                    />
                </g>
            </g>
            {isChanged && (
                <g
                    data-testid="new-edge"
                    transform={`translate(${origin.x} ${origin.y})`}
                    fill="none"
                >
                    {(
                        [
                            [MAP_LINE_EDGE, EDGE_WIDTH + 2],
                            [MAP_LINE, EDGE_WIDTH],
                        ] as const
                    ).map(([color, width]) => (
                        <rect
                            key={color}
                            {...newSize}
                            stroke={color}
                            strokeWidth={width}
                            vectorEffect="non-scaling-stroke"
                        />
                    ))}
                </g>
            )}
            {[...losing.objects, ...losing.areas].map(({ cells }, i) => (
                <g key={i} data-testid="losing" fill="none">
                    {/* Dark underneath, so it shows over a red piece too */}
                    {(
                        [
                            ['#000000', LOSING_WIDTH + 2],
                            [REMOVAL_COLOR, LOSING_WIDTH],
                        ] as const
                    ).map(([color, width]) => (
                        <path
                            key={color}
                            d={outlinePath(grid, cells, EXPORT_TILE_SIZE)}
                            stroke={color}
                            strokeWidth={width}
                            vectorEffect="non-scaling-stroke"
                        />
                    ))}
                </g>
            ))}
        </svg>
    )
}

function useSizeOf(ref: RefObject<Element | null>): Size {
    const [size, setSize] = useState<Size>({ width: 300, height: 250 })

    useLayoutEffect(() => {
        const element = ref.current
        if (!element) return
        // clientWidth, since the dialog is slightly shrunk while it opens
        const update = (): void =>
            setSize({
                width: element.clientWidth,
                height: element.clientHeight,
            })
        update()
        const observer = new ResizeObserver(update)
        observer.observe(element)
        return () => observer.disconnect()
    }, [ref])

    return size
}

/** A map without its text, which would be too small to read */
function Shapes({
    grid,
    content,
    objects,
}: {
    grid: Grid
    content: MapContent
    objects: readonly MapObject[]
}) {
    const { colors } = content
    const zones = zoneDrawings(grid, content.zones, EXPORT_TILE_SIZE)
    return (
        <>
            <MapBackground
                size={grid.pixelSize(EXPORT_TILE_SIZE)}
                color={colors.background}
            />
            <ObjectFills grid={grid} objects={objects} />
            <path
                d={gridLinesPath(grid, EXPORT_TILE_SIZE)}
                fill="none"
                stroke={solidColor(colors.grid)}
                strokeOpacity={opacityOf(colors.grid)}
                strokeWidth={0.5}
                vectorEffect="non-scaling-stroke"
            />
            <ZoneTints zones={zones} />
            <ObjectBorders grid={grid} objects={objects} />
            <TouchingLines grid={grid} tiles={content.tiles} />
            <ZoneLines zones={zones} />
        </>
    )
}
