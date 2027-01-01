import { memo, useId, useMemo, type CSSProperties } from 'react'
import { gridLinesPath, outlinePath } from '@/lib/grid/outline'
import type { Grid } from '@/lib/grid/types'
import type { MapObject, ZoneArea } from './derive'
import {
    TEXT_OUTLINE,
    TOUCHING_LINE,
    TOUCHING_LINE_OPACITY,
    ZONE_DASH,
    ZONE_EDGE,
    ZONE_EDGE_OPACITY,
    ZONE_GLOW,
    ZONE_GLOW_OPACITY,
    ZONE_LINE,
} from './layer-styles'
import { MapBackground } from './map-background'
import { mapLabels, type MapLabel } from './map-labels'
import type { Border, MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import {
    MAP_FONT_WEIGHT,
    measureLabel,
    ZONE_LETTER_SPACING,
} from './measure-label'
import { borderColor, borderLines } from './object-borders'
import { touchingLinesPath } from './object-lines'
import { opacityOf, solidColor } from './palette'
import { useMapFont } from './use-map-font'
import { useViewport } from './use-viewport'
import type { Viewport } from './viewport-store'
import { zoneDrawings, type ZoneDash, type ZoneDrawing } from './zone-outlines'

// Smaller than this on screen, text is only specks
const SMALLEST_READABLE = 7

// --zone-scale enlarges lines and glows when zoomed out, so they stay visible
function lineSize(size: number): string {
    return `calc(${size}px * var(--zone-scale))`
}

type MapLayersProps = {
    grid: Grid
    content: MapContent
    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
    showNames: boolean
    viewport: Viewport
}

/** The map itself. Zooming and panning move its parent, so nothing here renders again */
export const MapLayers = memo(function MapLayers({
    grid,
    content,
    objects,
    areas,
    showNames,
    viewport,
}: MapLayersProps) {
    const { colors } = content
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
                      { objects, areas, background: colors.background },
                      EXPORT_TILE_SIZE,
                      measureLabel,
                      { labels: true, objectNames: showNames },
                  )
                : [],
        [fontReady, grid, objects, areas, colors.background, showNames],
    )
    const zones = useMemo(
        () => zoneDrawings(grid, content.zones, EXPORT_TILE_SIZE),
        [grid, content.zones],
    )

    return (
        <>
            <MapBackground
                size={grid.pixelSize(EXPORT_TILE_SIZE)}
                color={colors.background}
            />
            <ObjectFills grid={grid} objects={objects} />
            <path
                d={gridLines}
                fill="none"
                stroke={solidColor(colors.grid)}
                strokeOpacity={opacityOf(colors.grid)}
                vectorEffect="non-scaling-stroke"
                data-testid="grid-lines"
            />
            <ZoneTints zones={zones} />
            <ObjectBorders grid={grid} objects={objects} />
            <TouchingLines grid={grid} tiles={content.tiles} />
            <Labels
                labels={labels.filter(({ kind }) => kind === 'number')}
                viewport={viewport}
            />
            <ZoneLines zones={zones} />
            {/* After every zone, so the edges stay crisp over bright fills */}
            {zones.map(({ zone, outline }) => (
                <path
                    key={zone}
                    d={outline}
                    fill="none"
                    stroke="#000000"
                    strokeOpacity={ZONE_EDGE_OPACITY}
                    style={{ strokeWidth: lineSize(ZONE_EDGE) }}
                />
            ))}
            <Labels
                labels={labels.filter(({ kind }) => kind === 'name')}
                viewport={viewport}
            />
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
            fill={solidColor(color)}
            fillOpacity={opacityOf(color)}
            fillRule="evenodd"
        />
    )
})

/** The objects' own borders. Their sizes never change with the zoom, so they stay a part of the tiles */
export function ObjectBorders({
    grid,
    objects,
}: Pick<MapLayersProps, 'grid' | 'objects'>) {
    return objects.map(({ cells, color, border }) => {
        if (!border) return null
        const [firstCell] = cells
        return (
            <ObjectBorder
                key={firstCell}
                grid={grid}
                cells={cells}
                color={borderColor(border, { color })}
                lineStyle={border.style}
                thickness={border.thickness}
            />
        )
    })
}

const ObjectBorder = memo(function ObjectBorder({
    grid,
    cells,
    color,
    lineStyle,
    thickness,
}: {
    grid: Grid
    cells: MapObject['cells']
    color: string
    lineStyle: Border['style']
    thickness: Border['thickness']
}) {
    const lines = borderLines(
        grid,
        cells,
        { style: lineStyle, thickness },
        EXPORT_TILE_SIZE,
    )
    return (
        <g
            fill="none"
            stroke={solidColor(color)}
            strokeOpacity={opacityOf(color)}
            data-testid="object-border"
        >
            {lines.map(({ path, width, dash }) => (
                <path
                    key={path}
                    d={path}
                    strokeWidth={width}
                    {...(dash && {
                        strokeDasharray: `${dash.on} ${dash.off}`,
                        strokeDashoffset: dash.offset,
                    })}
                />
            ))}
        </g>
    )
})

/** A thin line wherever two objects share an edge, so that ones that look the same can be told apart */
export const TouchingLines = memo(function TouchingLines({
    grid,
    tiles,
}: {
    grid: Grid
    tiles: MapContent['tiles']
}) {
    return (
        <path
            d={touchingLinesPath(grid, tiles, EXPORT_TILE_SIZE)}
            fill="none"
            stroke="#000000"
            strokeOpacity={TOUCHING_LINE_OPACITY}
            style={{ strokeWidth: lineSize(TOUCHING_LINE) }}
            data-testid="touching-lines"
        />
    )
})

function dashStyle(dash: ZoneDash | null): CSSProperties {
    if (!dash) return {}
    return {
        strokeDasharray: `${lineSize(ZONE_DASH)} ${lineSize(ZONE_DASH * (dash.of - 1))}`,
        strokeDashoffset: lineSize(-ZONE_DASH * dash.turn),
    }
}

type ZonesProps = { zones: readonly ZoneDrawing[] }

/** The insides of zones. They go under every number and outline, since they can be solid */
export function ZoneTints({ zones }: ZonesProps) {
    return zones.map(({ zone, color, opacity, outline }) => (
        <path
            key={zone}
            d={outline}
            fill={color}
            fillOpacity={opacity}
            fillRule="evenodd"
        />
    ))
}

/** The outlines of zones, with their glow */
export function ZoneLines({ zones }: ZonesProps) {
    return zones.map((drawing) => (
        <ZoneLine key={drawing.zone} drawing={drawing} />
    ))
}

function ZoneLine({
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
                strokeOpacity={ZONE_GLOW_OPACITY}
                style={{ strokeWidth: lineSize(ZONE_GLOW) }}
            />
            {lines.map(({ path, dash }, i) => (
                <path
                    key={i}
                    d={path}
                    style={{
                        strokeWidth: lineSize(ZONE_LINE),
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
                        })}
                        {...(kind !== 'number' && {
                            stroke: '#000000',
                            strokeWidth: size * TEXT_OUTLINE,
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
