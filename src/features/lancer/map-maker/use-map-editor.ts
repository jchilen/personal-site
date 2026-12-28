import { useMemo, useRef, useState, type Dispatch } from 'react'
import type { CellId, Grid, LatticePoint } from '@/lib/grid/types'
import {
    keepAreas,
    keepObjects,
    mapObjects,
    zoneAreas,
    type MapObject,
    type ZoneArea,
} from './derive'
import { guideLabel } from './guide'
import type { MapAction, MapState } from './map-reducer'
import { gridFor, type GridKind, type GridSize, type MapDoc } from './map-state'
import {
    footprintLabel,
    historyMessage,
    objectInText,
    thingInText,
    tileCount,
} from './map-text'
import {
    changeTiles,
    findSelected,
    select,
    thingsAt,
    type Selected,
    type Selection,
    type Thing,
} from './selection'
import {
    erasable,
    ERASER_SIZES,
    eraserCells,
    findBrush,
    footprintAt,
    stampFootprint,
    strokeCells,
    type Brush,
    type BrushChoice,
    type EraserSize,
    type Tool,
} from './tools'
import { zoneLook } from './zones'

/** A drag in progress */
type Stroke =
    | {
          type: 'paint'
          tool: 'draw' | 'erase'
          last: LatticePoint
          /** Every tile it has been over */
          cells: Set<CellId>
      }
    /** Shift + drag: adds or removes tiles, whichever the first one did */
    | {
          type: 'tiles'
          last: LatticePoint
          selected: Selected
          change: 'add' | 'remove'
      }

type PressOptions = {
    /** Shift is held, which picks tiles one at a time */
    addTiles?: boolean
    isDouble?: boolean
}

export type MapEditor = {
    tool: Tool
    pickTool: (tool: Tool) => void
    /** Null while there's no map */
    brush: Brush | null
    pickBrush: (choice: BrushChoice | null) => void
    /** Null while there's no map */
    gridKind: GridKind | null
    eraserSize: EraserSize
    setEraserSize: (size: EraserSize) => void
    stepEraserSize: (step: 1 | -1) => void

    objects: readonly MapObject[]
    areas: readonly ZoneArea[]

    /** The placed guide */
    guide: LatticePoint | null
    /** Set while the crosshair follows the pointer. `spot` is where the arrow keys moved it */
    placing: { spot: LatticePoint | null } | null
    /** Removes the guide, or starts or stops placing one */
    toggleGuide: () => void
    movePlacing: (spot: LatticePoint) => void

    selected: Selected | null
    thingsAt: (id: CellId) => Thing[]
    /** Picks from the menu, which works in every tool, so this switches to Select */
    selectThing: (thing: Thing, cells?: ReadonlySet<CellId>) => void
    /** Deletes an object or zone area, or only some of its tiles */
    deleteThing: (thing: Thing, cells?: ReadonlySet<CellId>) => void
    deleteSelected: () => void

    /** Uses the current tool at a point. Draw and Erase then follow `drag` until `release` */
    press: (point: LatticePoint, options?: PressOptions) => void
    drag: (point: LatticePoint) => void
    release: () => void
    isMidStroke: () => boolean

    undo: () => void
    redo: () => void
    /** Stops placing a guide, or else clears the selection */
    cancel: () => void
    /** Back to how the page starts, for a newly opened map */
    reset: () => void

    /** The latest result, for screen readers */
    announcement: string
    announce: (text: string) => void
}

const NO_THINGS: { objects: MapObject[]; areas: ZoneArea[] } = {
    objects: [],
    areas: [],
}

function useThings(doc: MapDoc | null): typeof NO_THINGS {
    const size = doc?.grid
    const tiles = doc?.tiles
    const zones = doc?.zones
    const [keep] = useState(() => ({
        objects: keepObjects(),
        areas: keepAreas(),
    }))
    const objects = useMemo(
        () =>
            size && tiles
                ? keep.objects(mapObjects({ grid: size, tiles }))
                : NO_THINGS.objects,
        [size, tiles, keep],
    )
    const areas = useMemo(
        () =>
            size && zones
                ? keep.areas(zoneAreas({ grid: size, zones }))
                : NO_THINGS.areas,
        [size, zones, keep],
    )
    return useMemo(() => ({ objects, areas }), [objects, areas])
}

/** The current tool, brush, guide and selection, and everything the tools do to the map */
export function useMapEditor(
    { doc, history, step }: MapState,
    dispatch: Dispatch<MapAction>,
): MapEditor {
    const [tool, setTool] = useState<Tool>('stamp')
    const [choice, setChoice] = useState<BrushChoice | null>(null)
    const [eraserSize, setEraserSize] = useState<EraserSize>(1)
    const [placedGuide, setPlacedGuide] = useState<{
        point: LatticePoint
        size: GridSize
    } | null>(null)
    const [placing, setPlacing] = useState<MapEditor['placing']>(null)
    const [selection, setSelection] = useState<Selection | null>(null)
    const [announcement, setAnnouncement] = useState('')
    const stroke = useRef<Stroke | null>(null)

    const things = useThings(doc)
    const brush = doc && findBrush(doc, choice)
    const selected = findSelected(things, selection)
    // A resize changes the size, which leaves the guide behind
    const guide =
        placedGuide && placedGuide.size === doc?.grid ? placedGuide.point : null

    function announce(text: string): void {
        // Screen readers only speak up when the text changes, so a repeat gets an extra space
        setAnnouncement((last) => (last === text ? `${text}\u00a0` : text))
    }

    function paint(cells: readonly CellId[], target: Brush): void {
        if (target.layer === 'zone') {
            return dispatch({ type: 'paintZone', zone: target.zone, cells })
        }
        const { color, height, name } = target.type
        dispatch({
            type: 'paintTiles',
            cells,
            fill: { color, height, ...(name && { name }) },
        })
    }

    function erase(cells: readonly CellId[], target: Brush): void {
        dispatch(
            target.layer === 'zone'
                ? { type: 'eraseZone', zone: target.zone, cells }
                : { type: 'eraseTiles', cells },
        )
    }

    function stamp(
        map: MapDoc,
        grid: Grid,
        target: Brush,
        point: LatticePoint,
    ): void {
        const { size, options } = stampFootprint(map, target)
        const cells = footprintAt(grid, point, size, options)
        if (cells.length === 0) return
        paint(cells, target)
        const placed =
            target.layer === 'zone'
                ? zoneLook(target.zone).label
                : objectInText(target.type)
        announce(`Placed ${placed}`)
    }

    function selectThing(
        thing: Thing,
        cells: ReadonlySet<CellId> = thing.cells,
    ): void {
        setSelection(select(thing, cells))
        const all = cells.size === thing.cells.size
        const part = all ? '' : `${tileCount(cells.size)} of `
        announce(`Selected ${part}${thingInText(thing)}`)
    }

    function findThings(id: CellId): Thing[] {
        return thingsAt(things, id, brush?.layer === 'zone')
    }

    function pressSelect(
        grid: Grid,
        point: LatticePoint,
        { addTiles = false, isDouble = false }: PressOptions,
    ): void {
        const [id] = footprintAt(grid, point, 1)
        const thing = id && findThings(id).at(0)
        if (addTiles && selected) {
            // Outside the selected object or zone, there's nothing to add
            if (!id || !selected.thing.cells.has(id)) return
            stroke.current = {
                type: 'tiles',
                last: point,
                selected,
                change: selected.cells.has(id) ? 'remove' : 'add',
            }
            return changeSelectedTiles([id])
        }
        if (!thing) {
            setSelection(null)
            return announce('Nothing selected')
        }
        selectThing(thing, addTiles || isDouble ? new Set([id]) : undefined)
    }

    function changeSelectedTiles(cells: readonly CellId[]): void {
        const current = stroke.current
        if (current?.type !== 'tiles') return
        const next = changeTiles(current.selected, cells, current.change)
        current.selected = {
            ...current.selected,
            cells: next?.cells ?? new Set(),
        }
        setSelection(next)
    }

    function press(point: LatticePoint, options: PressOptions = {}): void {
        if (!doc || !brush) return
        const grid = gridFor(doc.grid)
        if (placing) {
            const spot = grid.snapPoint(point)
            setPlacedGuide({ point: spot, size: doc.grid })
            setPlacing(null)
            return announce(`Placed guide at ${guideLabel(grid, spot)}`)
        }
        if (tool === 'stamp') return stamp(doc, grid, brush, point)
        if (tool === 'select') return pressSelect(grid, point, options)
        stroke.current = {
            type: 'paint',
            tool,
            last: point,
            cells: new Set(),
        }
        dispatch({ type: 'beginStep', kind: tool })
        drag(point)
    }

    function drag(point: LatticePoint): void {
        const current = stroke.current
        if (!current || !doc || !brush) return
        const grid = gridFor(doc.grid)
        const { last } = current
        current.last = point
        if (current.type === 'tiles') {
            const cells = strokeCells(grid, last, point)
            return changeSelectedTiles(cells)
        }
        const isErasing = current.tool === 'erase'
        const reached = isErasing
            ? eraserCells(grid, last, point, eraserSize)
            : strokeCells(grid, last, point)
        // Erased tiles are counted, so ones that were already empty are left out
        const cells = (
            isErasing ? erasable(doc, brush, reached) : reached
        ).filter((id) => !current.cells.has(id))
        if (cells.length === 0) return
        for (const id of cells) current.cells.add(id)
        if (isErasing) erase(cells, brush)
        else paint(cells, brush)
    }

    function release(): void {
        const current = stroke.current
        if (!current) return
        stroke.current = null
        if (current.type === 'tiles') {
            const { cells, thing } = current.selected
            if (cells.size === 0) return announce('Nothing selected')
            return selectThing(thing, cells)
        }
        dispatch({ type: 'endStep' })
        const { size } = current.cells
        if (current.tool === 'erase') {
            announce(
                size > 0 ? `Erased ${tileCount(size)}` : 'Nothing to erase',
            )
        } else if (size > 0) announce(`Drew ${tileCount(size)}`)
    }

    function deleteThing(
        thing: Thing,
        cells: ReadonlySet<CellId> = thing.cells,
    ): void {
        dispatch(
            thing.layer === 'zone'
                ? { type: 'deleteZone', zone: thing.zone, cells }
                : { type: 'deleteTiles', cells },
        )
        // Otherwise undoing this would bring back an old selection too
        if (selected?.thing.cells === thing.cells) setSelection(null)
        const all = cells.size === thing.cells.size
        const part = all ? '' : `${tileCount(cells.size)} of `
        announce(`Deleted ${part}${thingInText(thing)}`)
    }

    function travel(direction: 'undo' | 'redo'): void {
        const records = direction === 'undo' ? history.past : history.future
        const record = records.at(-1)
        // The reducer does nothing in the middle of a stroke
        if (!record || step) return
        dispatch({ type: direction })
        announce(
            historyMessage(
                direction === 'undo' ? 'Undid' : 'Redid',
                record.kind,
            ),
        )
    }

    function changeEraserSize(size: EraserSize): void {
        setEraserSize(size)
        if (doc) announce(`Erase ${footprintLabel(doc.grid.kind, size)}`)
    }

    return {
        tool,
        pickTool: (next) => {
            setPlacing(null)
            if (next === tool) return
            setTool(next)
            setSelection(null)
        },
        brush,
        pickBrush: setChoice,
        gridKind: doc && doc.grid.kind,
        eraserSize,
        setEraserSize: changeEraserSize,
        stepEraserSize: (change) => {
            const size = ERASER_SIZES.find(
                (size) => size === eraserSize + change,
            )
            if (tool === 'erase' && !placing && size) changeEraserSize(size)
        },

        ...things,

        guide,
        placing,
        toggleGuide: () => {
            if (guide) {
                setPlacedGuide(null)
                announce('Removed guide')
            } else setPlacing(placing ? null : { spot: null })
        },
        movePlacing: (spot) => setPlacing({ spot }),

        selected,
        thingsAt: findThings,
        selectThing: (thing, cells) => {
            setPlacing(null)
            setTool('select')
            selectThing(thing, cells)
        },
        deleteThing,
        deleteSelected: () => {
            if (selected) deleteThing(selected.thing, selected.cells)
        },

        press,
        drag,
        release,
        isMidStroke: () => stroke.current !== null,

        undo: () => travel('undo'),
        redo: () => travel('redo'),
        cancel: () => {
            if (placing) setPlacing(null)
            else if (selected) {
                setSelection(null)
                announce('Nothing selected')
            }
        },
        reset: () => {
            setTool('stamp')
            setPlacing(null)
            setPlacedGuide(null)
            setSelection(null)
            setAnnouncement('')
        },

        announcement,
        announce,
    }
}
