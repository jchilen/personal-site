import type { CellId } from '@/lib/grid/types'
import {
    sameCustomZoneTypes,
    sameTile,
    sameLegend,
    sameMapColors,
    sameZoneStampSizes,
    type CustomZoneType,
    type GridSize,
    type LegendType,
    type MapColors,
    type MapTemplates,
    type PlacedTile,
    type UndoableMap,
} from './map-state'
import type { Selection } from './selection'
import type { ZoneKey } from './zones'

export const MAX_UNDO_STEPS = 200

/** What a step did, for announcing "Undid stamp" */
export type StepKind =
    | 'stamp'
    | 'cut'
    | 'paste'
    | 'merge'
    | 'move'
    | 'rotate'
    | 'draw'
    | 'erase'
    | 'edit'
    | 'delete'
    | 'resize'
    | 'map colors'
    | 'object type change'
    | 'custom zone change'
    | 'zone change'
    | 'reset'

type BeforeAfter<T> = { before: T; after: T }

/**
 * One undo step. It holds only what changed, with the values before and after, so 200 steps take
 * far less memory than 200 copies of the map.
 */
export type ChangeRecord = {
    kind: StepKind
    /** Edits in a row with the same group are one step */
    group?: string
    grid?: BeforeAfter<GridSize>
    colors?: BeforeAfter<MapColors>
    /** Whole lists, which share every type that didn't change */
    legend?: BeforeAfter<readonly LegendType[]>
    customZoneTypes?: BeforeAfter<readonly CustomZoneType[]>
    zoneStampSizes?: BeforeAfter<MapTemplates['zoneStampSizes']>
    tiles: ReadonlyMap<CellId, BeforeAfter<PlacedTile | undefined>>
    /** For each zone type, the tiles it gained (true) or lost (false) */
    zones: ReadonlyMap<ZoneKey, ReadonlyMap<CellId, boolean>>
    /** What was selected before and after moving or merging it, so undo and redo can go along */
    selection?: BeforeAfter<Selection>
}

export type History = {
    /** Oldest first */
    past: readonly ChangeRecord[]
    /** The next step to redo comes last */
    future: readonly ChangeRecord[]
}

export const EMPTY_HISTORY: History = { past: [], future: [] }

const NO_CELLS: ReadonlySet<CellId> = new Set()

function changedZoneCells(
    before: ReadonlySet<CellId>,
    after: ReadonlySet<CellId>,
): Map<CellId, boolean> {
    const changes = new Map<CellId, boolean>()
    if (before === after) return changes
    for (const id of before) if (!after.has(id)) changes.set(id, false)
    for (const id of after) if (!before.has(id)) changes.set(id, true)
    return changes
}

/** What's different between two versions of a map, or null if nothing is */
export function recordChanges(
    kind: StepKind,
    before: UndoableMap,
    after: UndoableMap,
): ChangeRecord | null {
    const tiles = new Map<CellId, BeforeAfter<PlacedTile | undefined>>()
    if (before.tiles !== after.tiles) {
        for (const id of new Set([
            ...before.tiles.keys(),
            ...after.tiles.keys(),
        ])) {
            const change = {
                before: before.tiles.get(id),
                after: after.tiles.get(id),
            }
            if (!sameTile(change.before, change.after)) tiles.set(id, change)
        }
    }

    const zones = new Map<ZoneKey, ReadonlyMap<CellId, boolean>>()
    if (before.zones !== after.zones) {
        for (const key of new Set([
            ...before.zones.keys(),
            ...after.zones.keys(),
        ])) {
            const changes = changedZoneCells(
                before.zones.get(key) ?? NO_CELLS,
                after.zones.get(key) ?? NO_CELLS,
            )
            if (changes.size > 0) zones.set(key, changes)
        }
    }

    // Even at the same size, since adding a row on top and removing one below moves everything
    const resized = before.grid !== after.grid
    const sameSize =
        before.grid.cols === after.grid.cols &&
        before.grid.rows === after.grid.rows
    const recolored = !sameMapColors(before.colors, after.colors)
    const newLegend = !sameLegend(before.legend, after.legend)
    const newZoneTypes = !sameCustomZoneTypes(
        before.customZoneTypes,
        after.customZoneTypes,
    )
    const newStampSizes = !sameZoneStampSizes(
        before.zoneStampSizes,
        after.zoneStampSizes,
    )
    if (
        sameSize &&
        !recolored &&
        !newLegend &&
        !newZoneTypes &&
        !newStampSizes &&
        tiles.size === 0 &&
        zones.size === 0
    )
        return null
    return {
        kind,
        ...(resized && { grid: { before: before.grid, after: after.grid } }),
        ...(recolored && {
            colors: { before: before.colors, after: after.colors },
        }),
        ...(newLegend && {
            legend: { before: before.legend, after: after.legend },
        }),
        ...(newZoneTypes && {
            customZoneTypes: {
                before: before.customZoneTypes,
                after: after.customZoneTypes,
            },
        }),
        ...(newStampSizes && {
            zoneStampSizes: {
                before: before.zoneStampSizes,
                after: after.zoneStampSizes,
            },
        }),
        tiles,
        zones,
    }
}

function applyRecord<T extends UndoableMap>(
    map: T,
    record: ChangeRecord,
    side: 'before' | 'after',
): T {
    const tiles = new Map(map.tiles)
    for (const [id, change] of record.tiles) {
        const fill = change[side]
        if (fill) tiles.set(id, fill)
        else tiles.delete(id)
    }

    const zones = new Map(map.zones)
    for (const [key, changes] of record.zones) {
        const cells = new Set(zones.get(key))
        for (const [id, gained] of changes) {
            if (gained === (side === 'after')) cells.add(id)
            else cells.delete(id)
        }
        if (cells.size > 0) zones.set(key, cells)
        else zones.delete(key)
    }

    return {
        ...map,
        grid: record.grid?.[side] ?? map.grid,
        colors: record.colors?.[side] ?? map.colors,
        legend: record.legend?.[side] ?? map.legend,
        customZoneTypes: record.customZoneTypes?.[side] ?? map.customZoneTypes,
        zoneStampSizes: record.zoneStampSizes?.[side] ?? map.zoneStampSizes,
        tiles,
        zones,
    }
}

/** Adds a step, dropping the oldest past the limit. New steps clear anything left to redo. */
export function pushRecord({ past }: History, record: ChangeRecord): History {
    return { past: [...past, record].slice(-MAX_UNDO_STEPS), future: [] }
}

export function undo<T extends UndoableMap>(
    map: T,
    history: History,
): { map: T; history: History } {
    const record = history.past.at(-1)
    if (!record) return { map, history }
    return {
        map: applyRecord(map, record, 'before'),
        history: {
            past: history.past.slice(0, -1),
            future: [...history.future, record],
        },
    }
}

export function redo<T extends UndoableMap>(
    map: T,
    history: History,
): { map: T; history: History } {
    const record = history.future.at(-1)
    if (!record) return { map, history }
    return {
        map: applyRecord(map, record, 'after'),
        history: {
            past: [...history.past, record],
            future: history.future.slice(0, -1),
        },
    }
}
