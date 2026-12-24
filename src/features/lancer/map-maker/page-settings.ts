import { isOneOf } from '@/lib/one-of'
import { GRID_KINDS, isMapLength, type GridKind } from './map-state'

// Small things remembered in this browser, apart from the map itself

/** What the New map form starts with: the last map you created, or no grid type the first time */
export type NewMapChoices = {
    kind: GridKind | null
    cols: number
    rows: number
}

export type MapSettings = {
    /** Null until it's changed, since the default depends on the screen: on for desktop, off for phones */
    rulers: boolean | null
    swapZoom: boolean
}

const DEFAULT_LENGTH = 30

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
        swapZoom: field(saved, 'swapZoom') === true,
    }
}
