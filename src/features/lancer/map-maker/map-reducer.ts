import { cellId, parseCellId } from '@/lib/grid/cells'
import type { CellId, FootprintSize, ResizeChange } from '@/lib/grid/types'
import {
    EMPTY_HISTORY,
    pushRecord,
    recordChanges,
    redo,
    undo,
    type History,
    type StepKind,
} from './history'
import type { Heights } from './legend'
import {
    canPlaceZone,
    DEFAULT_LEGEND,
    gridFor,
    isMapLength,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_LEGEND_TYPES,
    newMapDoc,
    type CustomZoneType,
    type GridSize,
    type LegendType,
    type MapColors,
    type MapContent,
    type MapDoc,
    type TileFill,
    type UndoableMap,
} from './map-state'
import { cleanColor, recolor, type ColorChange } from './palette'
import type { Selection } from './selection'
import {
    customZoneKey,
    parseCustomZoneKey,
    type BuiltInZoneId,
    type CustomZone,
    type ZoneKey,
} from './zones'

type Cells = Iterable<CellId>

/** Changes to what's on the map. Each is one undo step, or part of one inside a longer step. */
export type ContentAction =
    // Stamping and drawing. Whatever was on these tiles is replaced
    | { type: 'paintTiles'; cells: Cells; fill: TileFill }
    // Everything on these tiles, zones included
    | { type: 'eraseTiles'; cells: Cells }
    // Placing a copy, like stamping all of it at once. Zones past the most a map can have are left out
    | ({ type: 'paste' } & Pick<MapContent, 'tiles' | 'zones'>)
    // Dragging a selection somewhere else, which places it by the same rules
    | ({
          type: 'move'
          parts: Selection
          /** What's selected afterwards */
          landed: Selection
      } & Pick<MapContent, 'tiles' | 'zones'>)
    // Changes the painted tiles among these. An empty name removes it. If the last undo step has the
    // same `group`, this replaces it, so clicking + three times is one step
    | {
          type: 'editTiles'
          cells: Cells
          changes: Partial<Pick<TileFill, 'name'>> & ColorChange
          group?: string
      }
    // A new height for each of several objects, with `group` working the same way
    | {
          type: 'editHeights'
          edits: readonly ({ cells: Cells } & Heights)[]
          group?: string
      }
    // Deleting selected objects. Zones over them stay
    | { type: 'deleteTiles'; cells: Cells }
    | { type: 'paintZone'; zone: ZoneKey; cells: Cells }
    | { type: 'eraseZone'; zone: ZoneKey; cells: Cells }
    // Placed custom zones only. While the `group` stays the same, `zone` stays the key from its start
    | {
          type: 'editZone'
          zone: ZoneKey
          cells: Cells
          changes: Partial<CustomZone>
          group?: string
      }
    | { type: 'deleteZone'; zone: ZoneKey; cells: Cells }
    | { type: 'resize'; change: ResizeChange }
    // The background and grid. `group` works like it does for tiles
    | {
          type: 'editMapColors'
          changes: Partial<Record<keyof MapColors, ColorChange>>
          group?: string
      }

/**
 * Changes to the legend and zone types, which never touch the map. Each is one undo step, except for
 * built-in zones' footprints. `group` works like it does for tiles
 */
export type TemplateAction =
    | { type: 'addLegendType'; legendType: LegendType }
    | {
          type: 'editLegendType'
          id: string
          changes: Partial<Omit<LegendType, 'id'>>
          group?: string
      }
    // From a file. Any past the most there can be are left out
    | { type: 'addLegendTypes'; types: readonly LegendType[] }
    | { type: 'addCustomZoneTypes'; types: readonly CustomZoneType[] }
    | { type: 'removeLegendType'; id: string }
    // Does nothing if a type with this name and color already exists, or at the most there can be
    | { type: 'addCustomZoneType'; zoneType: CustomZoneType }
    | {
          type: 'editCustomZoneType'
          id: string
          changes: Partial<Omit<CustomZoneType, 'id'>>
          group?: string
      }
    | { type: 'removeCustomZoneType'; id: string }
    // Back to the default legend, with no custom zone types
    | { type: 'resetLegend' }

type UndoableAction = ContentAction | TemplateAction

export type MapAction =
    | ContentAction
    | TemplateAction
    // A built-in zone's footprint for Stamp and Draw. Undo doesn't cover it
    | { type: 'setZoneStampSize'; zone: BuiltInZoneId; size: FootprintSize }
    // Starts empty, but keeps the current legend and zone types
    | { type: 'newMap'; grid: GridSize }
    | { type: 'loadMap'; doc: MapDoc }
    | { type: 'renameMap'; name: string }
    // Everything between these is one undo step, like a brush stroke
    | { type: 'beginStep'; kind: StepKind }
    | { type: 'endStep' }
    // Both do nothing in the middle of a step
    | { type: 'undo' }
    | { type: 'redo' }

export type MapState = {
    /** Null until the first map is made */
    doc: MapDoc | null
    history: History
    /** The step in progress, and the map as it was when the step began */
    step: { kind: StepKind; start: UndoableMap } | null
}

export const EMPTY_STATE: MapState = {
    doc: null,
    history: EMPTY_HISTORY,
    step: null,
}

const STEP_KINDS: Record<UndoableAction['type'], StepKind> = {
    paintTiles: 'stamp',
    eraseTiles: 'erase',
    paste: 'paste',
    move: 'move',
    editTiles: 'edit',
    editHeights: 'edit',
    deleteTiles: 'delete',
    paintZone: 'stamp',
    eraseZone: 'erase',
    editZone: 'edit',
    deleteZone: 'delete',
    resize: 'resize',
    editMapColors: 'map colors',
    addLegendType: 'object type change',
    addLegendTypes: 'object type change',
    editLegendType: 'object type change',
    removeLegendType: 'object type change',
    addCustomZoneType: 'custom zone change',
    addCustomZoneTypes: 'custom zone change',
    editCustomZoneType: 'custom zone change',
    removeCustomZoneType: 'custom zone change',
    resetLegend: 'reset',
}

// Colors are compared as text, so each has only one way to be written, and an empty name is none
function cleanFill({ color, name, footprint, ...heights }: TileFill): TileFill {
    return {
        color: cleanColor(color),
        ...heights,
        ...(name && { name }),
        ...(footprint && { footprint }),
    }
}

function withoutTiles(map: MapContent, cells: Cells): MapContent {
    const tiles = new Map(map.tiles)
    for (const id of cells) tiles.delete(id)
    return { ...map, tiles }
}

function withZone(
    map: MapContent,
    zone: ZoneKey,
    cells: ReadonlySet<CellId>,
): MapContent {
    const zones = new Map(map.zones)
    if (cells.size > 0) zones.set(zone, cells)
    else zones.delete(zone)
    return { ...map, zones }
}

function addToZone(map: MapContent, zone: ZoneKey, cells: Cells): MapContent {
    const grid = gridFor(map.grid)
    const added = [...cells].filter((id) => grid.has(parseCellId(id)))
    return withZone(
        map,
        zone,
        new Set([...(map.zones.get(zone) ?? []), ...added]),
    )
}

function removeFromZone(
    map: MapContent,
    zone: ZoneKey,
    cells: Cells,
): MapContent {
    const remaining = new Set(map.zones.get(zone))
    for (const id of cells) remaining.delete(id)
    return withZone(map, zone, remaining)
}

/** The map without a selection */
export function withoutParts(map: MapContent, parts: Selection): MapContent {
    return parts.reduce(
        (next, part) =>
            part.layer === 'zone'
                ? removeFromZone(next, part.zone, part.cells)
                : withoutTiles(next, part.cells),
        map,
    )
}

function withCopy(
    map: MapContent,
    copy: Pick<MapContent, 'tiles' | 'zones'>,
): MapContent {
    const grid = gridFor(map.grid)
    const tiles = new Map(map.tiles)
    for (const [id, fill] of copy.tiles) {
        if (grid.has(parseCellId(id))) tiles.set(id, cleanFill(fill))
    }
    return [...copy.zones].reduce<MapContent>(
        (next, [zone, cells]) =>
            canPlaceZone(next, zone) ? addToZone(next, zone, cells) : next,
        { ...map, tiles },
    )
}

function editZone(
    map: MapContent,
    zone: ZoneKey,
    cells: Cells,
    changes: Partial<CustomZone>,
): MapContent {
    const custom = parseCustomZoneKey(zone)
    const current = map.zones.get(zone)
    if (!custom || !current) return map
    const edited = [...cells].filter((id) => current.has(id))
    const rest = removeFromZone(map, zone, edited)
    const key = customZoneKey({ ...custom, ...changes })
    // Editing only part of a zone splits it into two
    return canPlaceZone(rest, key) ? addToZone(rest, key, edited) : map
}

/** The map after a resize, or the same map if the change isn't allowed */
export function resizeContent(
    map: MapContent,
    change: ResizeChange,
): MapContent {
    const { kind, cols, rows } = map.grid
    const size: GridSize = {
        kind,
        cols: cols + change.left + change.right,
        rows: rows + change.top + change.bottom,
    }
    const before = gridFor(map.grid)
    if (!isMapLength(size.cols) || !isMapLength(size.rows)) return map
    if (before.needsShift(change.top) && !change.shift) return map

    const { move } = before.resize(change)
    const moveId = (id: CellId): CellId | null => {
        const moved = move(parseCellId(id))
        return moved && cellId(moved)
    }

    const tiles = new Map<CellId, TileFill>()
    for (const [id, fill] of map.tiles) {
        const moved = moveId(id)
        if (moved) tiles.set(moved, fill)
    }
    const zones = new Map<ZoneKey, ReadonlySet<CellId>>()
    for (const [zone, cells] of map.zones) {
        const moved = new Set([...cells].flatMap((id) => moveId(id) ?? []))
        if (moved.size > 0) zones.set(zone, moved)
    }
    return { ...map, grid: size, tiles, zones }
}

function changeContent(map: MapContent, action: ContentAction): MapContent {
    switch (action.type) {
        case 'paintTiles': {
            const grid = gridFor(map.grid)
            const fill = cleanFill(action.fill)
            const tiles = new Map(map.tiles)
            for (const id of action.cells) {
                if (grid.has(parseCellId(id))) tiles.set(id, fill)
            }
            return { ...map, tiles }
        }
        case 'paste':
            return withCopy(map, action)
        case 'move':
            return withCopy(withoutParts(map, action.parts), action)
        case 'eraseTiles': {
            const cells = [...action.cells]
            return [...map.zones.keys()].reduce(
                (next, zone) => removeFromZone(next, zone, cells),
                withoutTiles(map, cells),
            )
        }
        case 'deleteTiles':
            return withoutTiles(map, action.cells)
        case 'editTiles': {
            const tiles = new Map(map.tiles)
            const { color, opacity, ...rest } = action.changes
            for (const id of action.cells) {
                const fill = tiles.get(id)
                if (!fill) continue
                const picked = recolor(fill.color, { color, opacity })
                tiles.set(id, cleanFill({ ...fill, ...rest, color: picked }))
            }
            return { ...map, tiles }
        }
        case 'editHeights': {
            const tiles = new Map(map.tiles)
            for (const { cells, height, lastNumber } of action.edits) {
                for (const id of cells) {
                    const fill = tiles.get(id)
                    if (fill) tiles.set(id, { ...fill, height, lastNumber })
                }
            }
            return { ...map, tiles }
        }
        case 'paintZone':
            return canPlaceZone(map, action.zone)
                ? addToZone(map, action.zone, action.cells)
                : map
        case 'eraseZone':
        case 'deleteZone':
            return removeFromZone(map, action.zone, action.cells)
        case 'editZone':
            return editZone(map, action.zone, action.cells, action.changes)
        case 'resize':
            return resizeContent(map, action.change)
        case 'editMapColors': {
            const { background = {}, grid = {} } = action.changes
            return {
                ...map,
                colors: {
                    background: recolor(map.colors.background, background),
                    grid: recolor(map.colors.grid, grid),
                },
            }
        }
    }
}

function changeDoc(doc: MapDoc, action: UndoableAction): MapDoc {
    switch (action.type) {
        case 'addLegendType':
            if (doc.legend.length >= MAX_LEGEND_TYPES) return doc
            return { ...doc, legend: [...doc.legend, action.legendType] }
        case 'addLegendTypes':
            return {
                ...doc,
                legend: [...doc.legend, ...action.types].slice(
                    0,
                    MAX_LEGEND_TYPES,
                ),
            }
        case 'addCustomZoneTypes':
            return {
                ...doc,
                customZoneTypes: [
                    ...doc.customZoneTypes,
                    ...action.types,
                ].slice(0, MAX_CUSTOM_ZONE_TYPES),
            }
        case 'editLegendType':
            return {
                ...doc,
                legend: doc.legend.map((type) =>
                    type.id === action.id
                        ? { ...type, ...action.changes }
                        : type,
                ),
            }
        case 'removeLegendType':
            return {
                ...doc,
                legend: doc.legend.filter((type) => type.id !== action.id),
            }
        case 'addCustomZoneType': {
            const key = customZoneKey(action.zoneType)
            if (
                doc.customZoneTypes.length >= MAX_CUSTOM_ZONE_TYPES ||
                doc.customZoneTypes.some((type) => customZoneKey(type) === key)
            ) {
                return doc
            }
            return {
                ...doc,
                customZoneTypes: [...doc.customZoneTypes, action.zoneType],
            }
        }
        case 'editCustomZoneType':
            return {
                ...doc,
                customZoneTypes: doc.customZoneTypes.map((type) =>
                    type.id === action.id
                        ? { ...type, ...action.changes }
                        : type,
                ),
            }
        case 'removeCustomZoneType':
            return {
                ...doc,
                customZoneTypes: doc.customZoneTypes.filter(
                    (type) => type.id !== action.id,
                ),
            }
        case 'resetLegend':
            return { ...doc, legend: DEFAULT_LEGEND, customZoneTypes: [] }
        default:
            return { ...doc, ...changeContent(doc, action) }
    }
}

function endStep(state: MapState): MapState {
    const { doc, step } = state
    if (!doc || !step) return state
    const record = recordChanges(step.kind, step.start, doc)
    return {
        ...state,
        step: null,
        history: record ? pushRecord(state.history, record) : state.history,
    }
}

/**
 * Where a change starts from. An edit in the same group as the last undo step starts over from before
 * that step. Otherwise, dragging through a color that matches an overlapping zone would merge the two
 * for good
 */
function startOfChange(
    doc: MapDoc,
    history: History,
    group: string | undefined,
): { map: MapDoc; history: History } {
    const continues =
        group !== undefined && history.past.at(-1)?.group === group
    return continues ? undo(doc, history) : { map: doc, history }
}

/**
 * The map after an action. It never changes the state it's given, and an action that changes
 * nothing returns the same state and adds no undo step. Before there's a map, only making or
 * loading one does anything.
 */
export function mapReducer(state: MapState, action: MapAction): MapState {
    if (action.type === 'newMap') {
        return {
            ...EMPTY_STATE,
            doc: newMapDoc(action.grid, state.doc ?? undefined),
        }
    }
    if (action.type === 'loadMap') return { ...EMPTY_STATE, doc: action.doc }

    const { doc, history, step } = state
    if (!doc) return state

    switch (action.type) {
        case 'renameMap':
            return { ...state, doc: { ...doc, name: action.name } }
        case 'beginStep':
            // If an earlier step never ended, it ends here
            return {
                ...endStep(state),
                step: { kind: action.kind, start: doc },
            }
        case 'endStep':
            return endStep(state)
        case 'undo':
        case 'redo': {
            if (step) return state
            const result = (action.type === 'undo' ? undo : redo)(doc, history)
            return result.map === doc
                ? state
                : { ...state, doc: result.map, history: result.history }
        }
        case 'setZoneStampSize': {
            const { zone, size } = action
            const zoneStampSizes = { ...doc.zoneStampSizes, [zone]: size }
            return { ...state, doc: { ...doc, zoneStampSizes } }
        }
        default: {
            const kind = STEP_KINDS[action.type]
            const group = 'group' in action ? action.group : undefined
            const start = startOfChange(doc, history, step ? undefined : group)
            const changed = changeDoc(start.map, action)
            if (!recordChanges(kind, doc, changed)) return state
            const next = { ...state, doc: changed }
            if (step) return next
            const record = recordChanges(kind, start.map, changed)
            // Without one, the edits have come back around to where they started
            if (!record) return { ...next, history: start.history }
            return {
                ...next,
                history: pushRecord(start.history, {
                    ...record,
                    ...(group && { group }),
                    ...(action.type === 'move' && {
                        moved: { before: action.parts, after: action.landed },
                    }),
                }),
            }
        }
    }
}
