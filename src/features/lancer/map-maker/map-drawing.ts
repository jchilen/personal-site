import { gridLinesPath, outlinePath } from '@/lib/grid/outline'
import type { Grid } from '@/lib/grid/types'
import { mapObjects, zoneAreas, type MapObject } from './derive'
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
import { mapLabels, type MapLabel, type MeasureLabel } from './map-labels'
import { gridFor, type MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { ZONE_LETTER_SPACING } from './measure-label'
import { borderColor, borderLines } from './object-borders'
import { touchingLinesPath } from './object-lines'
import type { ExportLayers } from './page-settings'
import { opacityOf, solidColor } from './palette'
import { zoneDrawings, type ZoneDrawing } from './zone-outlines'

// An exported map as a list of shapes, bottom to top, for a canvas or an SVG file to draw. All sizes
// are in map pixels, at the usual tile size

export type PathShape = {
    type: 'path'
    path: string
    /** Fills count overlaps as holes (evenodd) */
    fill?: string
    stroke?: { color: string; width: number; dash?: StrokeDash }
    opacity?: number
    /** Only what's inside this path shows */
    clip?: string
}

type StrokeDash = { on: number; off: number; offset: number }

export type TextShape = {
    type: 'text'
    text: string
    /** The middle of the text */
    x: number
    /** Its baseline */
    y: number
    size: number
    color: string
    /** Between letters, in map pixels */
    spacing: number
    outlineWidth: number
}

export type Shape = PathShape | TextShape

function textShape(
    { kind, text, x, y, size, color }: MapLabel,
    baselineOffset: number,
): TextShape {
    return {
        type: 'text',
        text,
        x,
        y: y + baselineOffset * size,
        size,
        color,
        spacing: kind === 'zone' ? size * ZONE_LETTER_SPACING : 0,
        outlineWidth: kind === 'number' ? 0 : size * TEXT_OUTLINE,
    }
}

/** Left out for a solid color */
function opacityShape(color: string): Pick<PathShape, 'opacity'> {
    const opacity = opacityOf(color)
    return opacity < 1 ? { opacity } : {}
}

function fillShape(color: string): Pick<PathShape, 'fill' | 'opacity'> {
    return { fill: solidColor(color), ...opacityShape(color) }
}

function gridLines(grid: Grid, color: string): PathShape {
    return {
        type: 'path',
        path: gridLinesPath(grid, EXPORT_TILE_SIZE),
        stroke: { color: solidColor(color), width: 1 },
        ...opacityShape(color),
    }
}

function objectBorder(
    grid: Grid,
    { cells, color, border }: MapObject,
): PathShape[] {
    if (!border) return []
    const stroke = borderColor(border, { color })
    return borderLines(grid, cells, border, EXPORT_TILE_SIZE).map(
        ({ path, width, dash }) => ({
            type: 'path',
            path,
            stroke: { color: solidColor(stroke), width, ...(dash && { dash }) },
            ...opacityShape(stroke),
        }),
    )
}

/** Nothing if no objects touch */
function touchingLines(grid: Grid, tiles: MapContent['tiles']): PathShape[] {
    const path = touchingLinesPath(grid, tiles, EXPORT_TILE_SIZE)
    if (path === '') return []
    return [
        {
            type: 'path',
            path,
            stroke: { color: '#000000', width: TOUCHING_LINE },
            opacity: TOUCHING_LINE_OPACITY,
        },
    ]
}

function zoneLines({ color, outline, lines }: ZoneDrawing): PathShape[] {
    const inside = { type: 'path', clip: outline } as const
    return [
        {
            ...inside,
            path: outline,
            stroke: { color, width: ZONE_GLOW },
            opacity: ZONE_GLOW_OPACITY,
        },
        ...lines.map(({ path, dash }) => ({
            ...inside,
            path,
            stroke: {
                color,
                width: ZONE_LINE,
                ...(dash && {
                    dash: {
                        on: ZONE_DASH,
                        off: ZONE_DASH * (dash.of - 1),
                        offset: -ZONE_DASH * dash.turn,
                    },
                }),
            },
        })),
    ]
}

/** Everything in an exported image except its background, in the page's own layer order */
export function mapDrawing(
    map: MapContent,
    layers: ExportLayers,
    measure: MeasureLabel,
    /** From the middle of some text down to its baseline, as a share of the font size */
    baselineOffset: number,
): Shape[] {
    const grid: Grid = gridFor(map.grid)
    const objects = mapObjects(map)
    const areas = layers.zones ? zoneAreas(map) : []
    const zones = layers.zones
        ? zoneDrawings(grid, map.zones, EXPORT_TILE_SIZE)
        : []
    const labels = mapLabels(
        grid,
        { objects, areas, background: map.colors.background },
        EXPORT_TILE_SIZE,
        measure,
        layers,
    )
    const labelsOf = (kind: MapLabel['kind']): TextShape[] =>
        labels
            .filter((label) => label.kind === kind)
            .map((label) => textShape(label, baselineOffset))

    return [
        ...objects.map(({ cells, color }): PathShape => ({
            type: 'path',
            path: outlinePath(grid, cells, EXPORT_TILE_SIZE),
            ...fillShape(color),
        })),
        ...(layers.gridLines ? [gridLines(grid, map.colors.grid)] : []),
        // Under every number and outline, since they can be solid
        ...zones.map(({ outline, color, opacity }): PathShape => ({
            type: 'path',
            path: outline,
            fill: color,
            opacity,
        })),
        ...(layers.borders
            ? [
                  ...objects.flatMap((object) => objectBorder(grid, object)),
                  ...touchingLines(grid, map.tiles),
              ]
            : []),
        ...labelsOf('number'),
        ...zones.flatMap(zoneLines),
        ...zones.map(({ outline }): PathShape => ({
            type: 'path',
            path: outline,
            stroke: { color: '#000000', width: ZONE_EDGE },
            opacity: ZONE_EDGE_OPACITY,
        })),
        ...labelsOf('name'),
        ...labelsOf('zone'),
    ]
}
