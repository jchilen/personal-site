import { gridLinesPath, outlinePath } from '@/lib/grid/outline'
import type { Grid } from '@/lib/grid/types'
import { mapObjects, placeText, zoneAreas } from './derive'
import {
    ZONE_DASH,
    ZONE_EDGE,
    ZONE_EDGE_OPACITY,
    ZONE_GLOW,
    ZONE_GLOW_OPACITY,
    ZONE_LINE,
    ZONE_TEXT_OUTLINE,
    ZONE_TINT_OPACITY,
} from './layer-styles'
import { mapLabels, type MapLabel, type MeasureLabel } from './map-labels'
import { gridFor, type MapContent } from './map-state'
import { EXPORT_TILE_SIZE } from './map-text'
import { ZONE_LETTER_SPACING } from './measure-label'
import type { ExportLayers } from './page-settings'
import { GRID_LINE_COLOR } from './palette'
import { zoneDrawings, type ZoneDrawing } from './zone-outlines'

// An exported map as a list of shapes, bottom to top, for a canvas or an SVG file to draw. All sizes
// are in map pixels, at the usual tile size

export type PathShape = {
    type: 'path'
    path: string
    /** Fills count overlaps as holes (evenodd) */
    fill?: string
    stroke?: { color: string; width: number; dash?: ZoneStrokeDash }
    opacity?: number
    /** Only what's inside this path shows */
    clip?: string
}

type ZoneStrokeDash = { on: number; off: number; offset: number }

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
    const isZone = kind === 'zone'
    return {
        type: 'text',
        text,
        x,
        y: y + baselineOffset * size,
        size,
        color,
        spacing: isZone ? size * ZONE_LETTER_SPACING : 0,
        outlineWidth: isZone ? size * ZONE_TEXT_OUTLINE : 0,
    }
}

function zoneShapes({ color, outline, lines }: ZoneDrawing): PathShape[] {
    const inside = { type: 'path', clip: outline } as const
    return [
        {
            type: 'path',
            path: outline,
            fill: color,
            opacity: ZONE_TINT_OPACITY,
        },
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

/** Everything in an exported image except its black background, in the page's own layer order */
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
    const labels = layers.labels
        ? mapLabels(
              grid,
              placeText(grid, objects, areas),
              EXPORT_TILE_SIZE,
              measure,
          )
        : []
    const labelsOf = (kind: MapLabel['kind']): TextShape[] =>
        labels
            .filter((label) => label.kind === kind)
            .map((label) => textShape(label, baselineOffset))

    return [
        ...objects.map(({ cells, color }): PathShape => ({
            type: 'path',
            path: outlinePath(grid, cells, EXPORT_TILE_SIZE),
            fill: color,
        })),
        ...(layers.gridLines
            ? [
                  {
                      type: 'path',
                      path: gridLinesPath(grid, EXPORT_TILE_SIZE),
                      stroke: { color: GRID_LINE_COLOR, width: 1 },
                  } as const,
              ]
            : []),
        ...labelsOf('number'),
        ...zones.flatMap(zoneShapes),
        ...zones.map(({ outline }): PathShape => ({
            type: 'path',
            path: outline,
            stroke: { color: '#000000', width: ZONE_EDGE },
            opacity: ZONE_EDGE_OPACITY,
        })),
        ...labelsOf('zone'),
    ]
}
