import { isOneOf, oneOf } from '@/lib/one-of'
import { GRID_KINDS, isMapLength, type GridKind } from './map-state'

// Small things remembered in this browser, apart from the map itself

/** What the New map form starts with: the last map you created, or no grid type the first time */
export type NewMapChoices = {
    kind: GridKind | null
    cols: number
    rows: number
}

/** Which tools join the objects they touch that look the same. By default, only Draw does */
export const MERGE_CHOICES = ['default', 'on', 'off'] as const
export type MergeChoice = (typeof MERGE_CHOICES)[number]

export type MapSettings = {
    /** Null until it's changed, since the default depends on the screen: on for desktop, off for phones */
    rulers: boolean | null
    /** On the map while editing. Images have their own */
    objectNames: boolean
    swapZoom: boolean
    merging: MergeChoice
}

export const IMAGE_FORMATS = ['png', 'webp', 'svg'] as const
export type ImageFormat = (typeof IMAGE_FORMATS)[number]

/** The parts of the map that can be left out of an image */
export type ExportLayers = {
    gridLines: boolean
    /** Objects' own, and the lines between touching objects */
    borders: boolean
    zones: boolean
    /** Heights and zone names */
    labels: boolean
    objectNames: boolean
}

/** What the Export dialog starts with: the last choices made in it */
export type ExportSettings = ExportLayers & {
    format: ImageFormat
    /** Leaves out the background, whatever its color */
    transparentBackground: boolean
}

const DEFAULT_LENGTH = 25

function field(value: unknown, key: string): unknown {
    if (typeof value !== 'object' || value === null) return undefined
    return new Map<string, unknown>(Object.entries(value)).get(key)
}

export function restoreNewMapChoices(saved: unknown): NewMapChoices {
    const kind = field(saved, 'kind')
    const cols = field(saved, 'cols')
    const rows = field(saved, 'rows')
    return {
        kind: isOneOf(kind, GRID_KINDS) ? kind : null,
        cols: isMapLength(cols) ? cols : DEFAULT_LENGTH,
        rows: isMapLength(rows) ? rows : DEFAULT_LENGTH,
    }
}

export function restoreMapSettings(saved: unknown): MapSettings {
    const rulers = field(saved, 'rulers')
    return {
        rulers: typeof rulers === 'boolean' ? rulers : null,
        objectNames: field(saved, 'objectNames') === true,
        swapZoom: field(saved, 'swapZoom') === true,
        merging: oneOf(field(saved, 'merging'), MERGE_CHOICES, 'default'),
    }
}

export function restoreExportSettings(saved: unknown): ExportSettings {
    return {
        format: oneOf(field(saved, 'format'), IMAGE_FORMATS, 'png'),
        // The grid, borders, and zones are on unless turned off. The rest is off until it's turned on
        gridLines: field(saved, 'gridLines') !== false,
        borders: field(saved, 'borders') !== false,
        zones: field(saved, 'zones') !== false,
        transparentBackground: field(saved, 'transparentBackground') === true,
        labels: field(saved, 'labels') === true,
        objectNames: field(saved, 'objectNames') === true,
    }
}
