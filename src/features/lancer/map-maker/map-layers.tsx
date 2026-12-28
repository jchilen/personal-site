import { memo, useId, useMemo, type CSSProperties } from 'react'
import { gridLinesPath, outlinePath } from '@/lib/grid/outline'
import type { Grid } from '@/lib/grid/types'
import { placeText, type MapObject, type ZoneArea } from './derive'
import { mapLabels, type MapLabel } from './map-labels'
import type { MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import {
    MAP_FONT_WEIGHT,
    measureLabel,
    ZONE_LETTER_SPACING,
} from './measure-label'
import { GRID_LINE_COLOR, MAP_BACKGROUND } from './palette'
import { useMapFont } from './use-map-font'
import { useViewport } from './use-viewport'
import type { Viewport } from './viewport-store'
import { zoneDrawings, type ZoneDash, type ZoneDrawing } from './zone-outlines'

// Smaller than this on screen, text is only specks
const SMALLEST_READABLE = 7

// A zone's sizes at 100% zoom, in map pixels. Lines and glows are clipped to the zone, so only the
// inner half of each shows. --zone-scale enlarges them all when zoomed out, so they stay visible
const ZONE_LINE = 5.5
const ZONE_GLOW = 12
const ZONE_EDGE = 1.4
const ZONE_DASH = 7

function zoneSize(size: number): string {
    return `calc(${size}px * var(--zone-scale))`
}

type MapLayersProps = {
    grid: Grid
    content: MapContent
    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
    viewport: Viewport
}

/** The map itself. Zooming and panning move its parent, so nothing here renders again */
export const MapLayers = memo(function MapLayers({
    grid,
    content,
    objects,
    areas,
    viewport,
}: MapLayersProps) {
    const { width, height } = grid.pixelSize(EXPORT_TILE_SIZE)
    const gridLines = useMemo(
        () => gridLinesPath(grid, EXPORT_TILE_SIZE),
        [grid],
    )
    const fontReady = useMapFont()
    const labels = useMemo(
        () =>
            // Text would jump once its real width is known, so it waits
            fontReady
                ? mapLabels(
                      grid,
                      placeText(grid, objects, areas),
                      EXPORT_TILE_SIZE,
                      measureLabel,
                  )
                : [],
        [fontReady, grid, objects, areas],
    )
    const zones = useMemo(
        () => zoneDrawings(grid, content.zones, EXPORT_TILE_SIZE),
        [grid, content.zones],
    )

    return (
        <>
            <rect width={width} height={height} fill={MAP_BACKGROUND} />
            <ObjectFills grid={grid} objects={objects} />
            <path
                d={gridLines}
                fill="none"
                stroke={GRID_LINE_COLOR}
                vectorEffect="non-scaling-stroke"
            />
            <Labels
                labels={labels.filter(({ kind }) => kind === 'number')}
                viewport={viewport}
            />
            {zones.map((zone) => (
                <Zone key={zone.zone} drawing={zone} />
            ))}
            {/* After every zone, so the edges stay crisp over bright fills */}
            {zones.map(({ zone, outline }) => (
                <path
                    key={zone}
                    d={outline}
                    fill="none"
                    stroke="#000000"
                    strokeOpacity={0.8}
                    style={{ strokeWidth: zoneSize(ZONE_EDGE) }}
                />
            ))}
            <Labels
                labels={labels.filter(({ kind }) => kind === 'zone')}
                viewport={viewport}
            />
        </>
    )
})

export function ObjectFills({
    grid,
    objects,
}: Pick<MapLayersProps, 'grid' | 'objects'>) {
    return objects.map(({ cells, color }) => {
        // Objects never share a tile, so any one of its tiles identifies it
        const [firstCell] = cells
        return (
            <ObjectFill
                key={firstCell}
                grid={grid}
                cells={cells}
                color={color}
            />
        )
    })
}

/** Remembered, so painting only traces the objects it changes */
const ObjectFill = memo(function ObjectFill({
    grid,
    cells,
    color,
}: { grid: Grid } & Pick<MapObject, 'cells' | 'color'>) {
    return (
        <path
            d={outlinePath(grid, cells, EXPORT_TILE_SIZE)}
            fill={color}
            fillRule="evenodd"
        />
    )
})

function dashStyle(dash: ZoneDash | null): CSSProperties {
    if (!dash) return {}
    return {
        strokeDasharray: `${zoneSize(ZONE_DASH)} ${zoneSize(ZONE_DASH * (dash.of - 1))}`,
        strokeDashoffset: zoneSize(-ZONE_DASH * dash.turn),
    }
}

export function Zone({
    drawing: { color, outline, lines },
}: {
    drawing: ZoneDrawing
}) {
    const clipId = useId()
    return (
        <g clipPath={`url(#${clipId})`} fill="none" stroke={color}>
            <clipPath id={clipId}>
                <path d={outline} clipRule="evenodd" />
            </clipPath>
            <path
                d={outline}
                fill={color}
                fillOpacity={0.1}
                fillRule="evenodd"
                stroke="none"
            />
            <path
                d={outline}
                strokeOpacity={0.3}
                style={{ strokeWidth: zoneSize(ZONE_GLOW) }}
            />
            {lines.map(({ path, dash }, i) => (
                <path
                    key={i}
                    d={path}
                    style={{
                        strokeWidth: zoneSize(ZONE_LINE),
                        ...dashStyle(dash),
                    }}
                />
            ))}
        </g>
    )
}

export function Labels({
    labels,
    viewport,
}: {
    labels: readonly MapLabel[]
    viewport: Viewport
}) {
    // Grouped by size, so each group can hide itself without the rest rendering again
    const sizes = [...new Set(labels.map(({ size }) => size))]
    return sizes.map((size) => (
        <ReadableText key={size} size={size} viewport={viewport}>
            {labels
                .filter((label) => label.size === size)
                .map(({ key, kind, text, x, y, color }) => (
                    <text
                        key={key}
                        x={x}
                        y={y}
                        fill={color}
                        {...(kind === 'zone' && {
                            letterSpacing: size * ZONE_LETTER_SPACING,
                            stroke: '#000000',
                            strokeWidth: size * 0.25,
                            strokeLinejoin: 'round',
                            paintOrder: 'stroke',
                        })}
                    >
                        {text}
                    </text>
                ))}
        </ReadableText>
    ))
}

function ReadableText({
    size,
    viewport,
    children,
}: {
    size: number
    viewport: Viewport
    children: React.ReactNode
}) {
    const readable = useViewport(
        viewport,
        ({ view }) => size * view.zoom >= SMALLEST_READABLE,
    )
    return (
        <g
            display={readable ? undefined : 'none'}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={size}
            fontWeight={MAP_FONT_WEIGHT}
            className="font-heading"
        >
            {children}
        </g>
    )
}
