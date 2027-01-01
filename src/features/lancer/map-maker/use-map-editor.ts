import { useMemo, useRef, useState, type Dispatch } from 'react'
import { cellsInBox } from '@/lib/grid/box'
import type { CellId, Grid, LatticePoint, ResizeChange } from '@/lib/grid/types'
import {
    copySelected,
    landCopy,
    zonesWithoutRoom,
    type MapCopy,
} from './clipboard'
import {
    keepAreas,
    keepObjects,
    mapObjects,
    zoneAreas,
    type MapObject,
    type ZoneArea,
} from './derive'
import { Eyedropper } from './eyedropper'
import { guideLabel } from './guide'
import { editHeight, type HeightEdit } from './legend'
import { resizeContent, type MapAction, type MapState } from './map-reducer'
import { LOCK_REASONS } from './lock-reasons'
import {
    canPlaceZone,
    DEFAULT_MAP_COLORS,
    gridFor,
    type GridKind,
    type MapColors,
    type MapDoc,
    type TileFill,
} from './map-state'
import {
    footprintLabel,
    heightRangeLabel,
    historyMessage,
    rotationNotes,
    mapSizeLabel,
    selectionInText,
    tileCount,
    titleInText,
} from './map-text'
import { landMove, startMove, tileUnder, type Move } from './move'
import { mergeOf, type ObjectMerge } from './merge-objects'
import type { Merges } from './objects'
import type { MergeChoice } from './page-settings'
import { recolor, type ColorChange } from './palette'
import {
    addBox,
    addThing,
    findSelected,
    followStep,
    pick,
    thingsAt,
    thingsTouching,
    toggleAt,
    toSelection,
    withoutThing,
    type Selected,
    type Selection,
    type Thing,
} from './selection'
import {
    brushFootprint,
    erasable,
    ERASER_SIZES,
    footprintAt,
    stampAnchor,
    strokeCells,
    sweptCells,
    type Brush,
    type EraserSize,
    type Tool,
} from './tools'
import {
    startRotation,
    turnObject,
    type Rotation,
    type Turned,
} from './rotation'
import { canTurn, shapeFrom, turnAngle } from './custom-shapes'
import { typeFromObject, type TypeFromObject } from './type-from-object'
import { useBrush, type BrushControls } from './use-brush'
import {
    customZoneKey,
    parseCustomZoneKey,
    zoneLook,
    type ZoneKey,
} from './zones'

/** A drag in progress */
type Stroke =
    | {
          type: 'paint'
          tool: 'draw' | 'erase'
          last: LatticePoint
          /** Every tile it has been over */
          cells: Set<CellId>
      }
    | {
          type: 'box'
          from: LatticePoint
          last: LatticePoint
          /** Adds to the selection instead of replacing it */
          adds: boolean
      }
    | {
          type: 'add'
          last: LatticePoint
          /** What was selected before it, which it adds to */
          before: readonly Selected[]
          cells: Set<CellId>
      }
    | { type: 'move'; last: LatticePoint; move: Move }

type PressOptions = {
    /** Ctrl, Cmd or Shift is held, which adds to the selection or takes something out of it */
    adds?: boolean
    isDouble?: boolean
}

/** Changes to what's selected. Several objects can only change their color and opacity, and only objects have a border */
export type SelectedChanges = Partial<Pick<TileFill, 'name' | 'border'>> &
    ColorChange

export type MapEditor = BrushControls & {
    /** Takes colors from the map for the color picker */
    eyedropper: Eyedropper
    tool: Tool
    pickTool: (tool: Tool) => void
    /** Null while there's no map */
    gridKind: GridKind | null
    eraserSize: EraserSize
    setEraserSize: (size: EraserSize) => void
    stepEraserSize: (step: 1 | -1) => void

    objects: readonly MapObject[]
    areas: readonly ZoneArea[]
    /**
     * Which objects that look the same are joined by drawing, and by placing: Stamp, pasting, and moving
     */
    merges: { draw: Merges; place: Merges }
    /** The tiles that the stroke in progress has painted */
    painted: ReadonlySet<CellId> | undefined

    /** The placed guide */
    guide: LatticePoint | null
    /** Set while the crosshair follows the pointer. `spot` is where the arrow keys moved it */
    placing: { spot: LatticePoint | null } | null
    /** Removes the guide, or starts or stops placing one */
    toggleGuide: () => void
    movePlacing: (spot: LatticePoint) => void

    /** Empty when nothing is */
    selected: readonly Selected[]
    /**
     * The phone layout's stand-in for Ctrl and Shift, so taps and drags add to the selection. Turns off
     * once nothing is selected
     */
    isAdding: boolean
    setIsAdding: (isAdding: boolean) => void
    /** What the Selected panel is about */
    panel: 'selection' | 'pasting' | 'brush' | 'nothing'
    /** The copy that Stamp places instead of the brush, until something else is picked */
    pasting: MapCopy | null
    /** Copies what's selected and starts pasting it. Does nothing if nothing is */
    copy: () => void
    /** The same, but takes what's selected off the map */
    cut: () => void
    /** Starts pasting the last copy, if there is one from this kind of grid */
    paste: () => void
    thingsAt: (id: CellId) => Thing[]
    /** Picks from the menu, which works in every tool, so this switches to Select */
    selectThing: (
        thing: Thing,
        cells: ReadonlySet<CellId>,
        options?: { adds: boolean },
    ) => void
    /** Deletes an object or zone area, or only some of its tiles */
    deleteThing: (thing: Thing, cells?: ReadonlySet<CellId>) => void
    deleteSelected: () => void
    /** The selected objects as one, or null unless at least two are selected and they all touch */
    merge: ObjectMerge | null
    /** Merges them, and selects the result. Does nothing if they can't be */
    mergeSelected: () => void
    /**
     * Changes the tiles that were selected, even if they're now part of a bigger zone. Changing the same thing
     * again is one undo step, unless `run` is different
     */
    editSelected: (changes: SelectedChanges, run?: number) => void
    /** The selected object as a new type, or null unless it's all of a single one */
    newType: TypeFromObject | null
    /** Adds it to the legend, and picks it to stamp. Does nothing if it can't be one */
    addNewType: () => void
    /** True while the selection is being dragged over the legend, which would add it there */
    isOverLegend: boolean
    setIsOverLegend: (isOver: boolean) => void
    /** Ends a move by leaving everything where it was, and adds the new type */
    dropOnLegend: () => void

    /** Changes the height of every selected object, as part of the same undo step each time */
    editSelectedHeights: (edit: HeightEdit) => void

    /**
     * Turns what Stamp or Draw is about to place, one step to the right, or left with -1. For a selected
     * object, it only shows a preview, until `applyRotation`
     */
    turn: (by: 1 | -1) => void
    /** The selected object, turned but not yet changed on the map */
    rotating: { angle: number; rotation: Rotation; turned: Turned } | null
    applyRotation: () => void
    /** Leaves the object as it is */
    dropRotation: () => void

    /** Uses the current tool at a point. Draw and Erase then follow `drag` until `release` */
    press: (point: LatticePoint, options?: PressOptions) => void
    /**
     * Starts moving the selection if `from` is on it, and otherwise a selection box, or a stroke while
     * `isAdding`. It then follows `drag` until `release`
     */
    startDragging: (from: LatticePoint, options: { adds: boolean }) => void
    /** Where the selection box started, while there is one */
    boxStart: LatticePoint | null
    /** The selection being moved, while it is */
    moving: Move | null
    drag: (point: LatticePoint) => void
    release: () => void
    isMidStroke: () => boolean

    resize: (change: ResizeChange) => void

    /** Changes to one color are one undo step, unless `run` is different */
    editMapColor: (
        part: keyof MapColors,
        change: ColorChange,
        run: number,
    ) => void
    resetMapColors: () => void

    undo: () => void
    redo: () => void
    /** Drops the selection box, a move, or a rotation, or stops placing a guide or pasting, or clears the selection. False if there was none */
    cancel: () => boolean
    /** Back to how the page starts, for a newly opened map */
    reset: () => void

    /** The latest result, for screen readers */
    announcement: string
    announce: (text: string) => void
}

const MERGES: Record<MergeChoice, MapEditor['merges']> = {
    default: { draw: 'drawn', place: 'none' },
    on: { draw: 'all', place: 'all' },
    off: { draw: 'none', place: 'none' },
}

const NOTHING_SELECTED = 'Nothing selected'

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

function selectedObjectsMerge(
    doc: MapDoc,
    selected: readonly Selected[],
): ObjectMerge | null {
    const objects = selected.filter(({ thing }) => thing.layer === 'object')
    // With only some of an object's tiles selected, it's about those tiles
    if (objects.some(({ isWhole }) => !isWhole)) return null
    return mergeOf(
        doc,
        objects.flatMap(({ cells }) => [...cells]),
    )
}

function selectedObjectType(
    doc: MapDoc,
    selected: readonly Selected[],
): TypeFromObject | null {
    const [only] = selected
    if (selected.length !== 1 || !only.isWhole) return null
    const { thing } = only
    return thing.layer === 'object' ? typeFromObject(doc, thing.object) : null
}

/** The current tool, brush, guide and selection, and everything the tools do to the map */
export function useMapEditor(
    { doc, history, step }: MapState,
    dispatch: Dispatch<MapAction>,
    {
        hasAddToggle,
        merging,
    }: {
        /** Desktop has Ctrl and Shift instead */
        hasAddToggle: boolean
        merging: MergeChoice
    },
): MapEditor {
    const [eyedropper] = useState(() => new Eyedropper())
    const [tool, setTool] = useState<Tool>('stamp')
    const [eraserSize, setEraserSize] = useState<EraserSize>(1)
    const [guide, setGuide] = useState<LatticePoint | null>(null)
    const [placing, setPlacing] = useState<MapEditor['placing']>(null)
    // The ID is new each time something else is selected, but not when what's selected is edited
    const [selection, setSelection] = useState<{
        id: number
        parts: Selection
        isAdding: boolean
    }>({ id: 0, parts: [], isAdding: false })
    // While Select is active, the panel only shows the brush after it's clicked. Otherwise, "Delete
    // type" would turn up right where "Delete object" was
    const [brushWasPicked, setBrushWasPicked] = useState(false)
    // Kept after pasting, and for the next map, until the page reloads
    const [copied, setCopied] = useState<MapCopy | null>(null)
    const [isPasting, setIsPasting] = useState(false)
    const pasting = isPasting ? copied : null
    const [boxStart, setBoxStart] = useState<LatticePoint | null>(null)
    const [moving, setMoving] = useState<Move | null>(null)
    const [isOverLegend, setIsOverLegend] = useState(false)
    const [turning, setTurning] = useState<{
        /** What it was made from. If either changes, there's nothing to preview any more */
        doc: MapDoc
        selectionId: number
        rotation: Rotation
        turns: number
    } | null>(null)
    const [announcement, setAnnouncement] = useState('')
    const stroke = useRef<Stroke | null>(null)
    // The zone being edited, as it was when its last undo step began
    const zoneEdit = useRef<{ group: string; zone: ZoneKey } | null>(null)

    const merges = MERGES[merging]
    const things = useThings(doc)
    const brushControls = useBrush(doc, dispatch, announce)
    const { brush } = brushControls
    const selected = doc ? findSelected(things, selection.parts, doc.tiles) : []
    const merge = doc && selectedObjectsMerge(doc, selected)
    const newType = doc && selectedObjectType(doc, selected)
    const isTurning =
        turning !== null &&
        turning.doc === doc &&
        turning.selectionId === selection.id
    const turnedFrom = isTurning ? turning : null
    const rotating = useMemo((): MapEditor['rotating'] => {
        if (!turnedFrom) return null
        const { rotation, turns } = turnedFrom
        return {
            angle: turns * turnAngle(rotation.kind),
            rotation,
            turned: turnObject(rotation, turns, merges.place),
        }
    }, [turnedFrom, merges.place])
    const isAdding = hasAddToggle && selection.isAdding && selected.length > 0

    function announce(text: string): void {
        // Screen readers only speak up when the text changes, so a repeat gets an extra space
        setAnnouncement((last) => (last === text ? `${text}\u00a0` : text))
    }

    function setSelected(next: readonly Selected[]): void {
        setSelection((last) => ({
            id: last.id + 1,
            parts: toSelection(next),
            isAdding: last.isAdding && next.length > 0,
        }))
        setBrushWasPicked(false)
    }

    /** Runs a change to the brush, then shows it in the panel */
    function showBrush(change: () => void): void {
        change()
        setIsPasting(false)
        setSelected([])
        setBrushWasPicked(true)
    }

    function paint(
        cells: readonly CellId[],
        target: Brush,
        stamped?: { anchor?: CellId },
    ): void {
        if (target.layer === 'zone') {
            return dispatch({ type: 'paintZone', zone: target.zone, cells })
        }
        const { color, height, lastNumber, name, border, footprint } =
            target.type
        // Only a stamp has the type's footprint, so only it can be "Size 2"
        const size = stamped && footprint !== 'custom' ? footprint : undefined
        dispatch({
            type: 'paintTiles',
            cells,
            fill: {
                color,
                height,
                lastNumber,
                name,
                border,
                footprint: size,
            },
            stamped: stamped !== undefined,
            anchor: stamped?.anchor,
            merges: stamped ? merges.place : merges.draw,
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
        const footprint = brushFootprint(map, target)
        const cells = footprintAt(grid, point, footprint)
        if (cells.length === 0) return
        paint(cells, target, { anchor: stampAnchor(grid, point, footprint) })
        const placed =
            target.layer === 'zone'
                ? zoneLook(target.zone).label
                : titleInText(target.type)
        announce(`Placed ${placed}`)
    }

    function startPasting(
        copy: MapCopy,
        verb: 'Copied' | 'Cut' | 'Pasting',
    ): void {
        setPlacing(null)
        setTool('stamp')
        setSelected([])
        setIsPasting(true)
        announce(`${verb} ${copy.title}`)
    }

    function placeCopy(map: MapDoc, copy: MapCopy, point: LatticePoint): void {
        const cell = gridFor(map.grid).cellAt(point)
        if (!cell) return
        const { tiles, zones } = landCopy(map, copy, cell)
        const skipsZones = zonesWithoutRoom(map, copy.zones.keys()).length > 0
        if (tiles.size === 0 && zones.size === 0) {
            if (skipsZones) announce(LOCK_REASONS.mapZonesFull)
            return
        }
        dispatch({ type: 'paste', tiles, zones, merges: merges.place })
        announce(
            skipsZones
                ? `Placed what fits. ${LOCK_REASONS.mapZonesFull}`
                : `Placed ${copy.title}`,
        )
    }

    function changeSelected(next: readonly Selected[]): void {
        setSelected(next)
        announce(
            next.length > 0
                ? `Selected ${selectionInText(next)}`
                : NOTHING_SELECTED,
        )
    }

    function findThings(id: CellId): Thing[] {
        return thingsAt(things, id, brush?.layer === 'zone')
    }

    function pressSelect(
        grid: Grid,
        point: LatticePoint,
        { adds = false, isDouble = false }: PressOptions,
    ): void {
        const [id] = footprintAt(grid, point, 1)
        const found = id ? findThings(id) : []
        if (adds || isAdding) {
            // With nothing there, there's nothing to add
            if (found.length > 0) changeSelected(toggleAt(selected, found, id))
            return
        }
        const thing = found.at(0)
        if (!thing) return changeSelected([])
        changeSelected([pick(thing, isDouble ? new Set([id]) : undefined)])
    }

    function selectBox(
        grid: Grid,
        { from, last, adds }: Extract<Stroke, { type: 'box' }>,
    ): void {
        const tiles = cellsInBox(grid, from, last)
        const touched = thingsTouching(things, tiles)
        changeSelected(
            adds
                ? addBox(selected, touched, tiles)
                : touched.map((thing) => pick(thing)),
        )
    }

    function dropBox(): void {
        stroke.current = null
        setBoxStart(null)
    }

    function dropMove(): void {
        stroke.current = null
        setIsOverLegend(false)
        setMoving(null)
    }

    function finishMove({
        move,
        last,
    }: Extract<Stroke, { type: 'move' }>): void {
        dropMove()
        const { copy, grip, parts, rest } = move
        const to = tileUnder(rest, last, grip)
        const { anchor } = copy
        const isBack = to?.col === anchor.col && to.row === anchor.row
        if (!to || isBack) return
        const { tiles, zones, landed } = landMove(move, to)
        dispatch({
            type: 'move',
            parts,
            landed,
            tiles,
            zones,
            merges: merges.place,
        })
        setSelection((last) => ({ ...last, id: last.id + 1, parts: landed }))
        announce(`Moved ${copy.title}`)
    }

    function press(point: LatticePoint, options: PressOptions = {}): void {
        if (!doc || !brush) return
        const grid = gridFor(doc.grid)
        if (placing) {
            const spot = grid.snapPoint(point)
            setGuide(spot)
            setPlacing(null)
            return announce(`Placed guide at ${guideLabel(grid, spot)}`)
        }
        if (rotating) return dropRotation()
        if (tool === 'select') return pressSelect(grid, point, options)
        if (pasting) return placeCopy(doc, pasting, point)
        if (
            tool !== 'erase' &&
            brush.layer === 'zone' &&
            !canPlaceZone(doc, brush.zone)
        ) {
            return announce(LOCK_REASONS.mapZonesFull)
        }
        if (tool === 'stamp') return stamp(doc, grid, brush, point)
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
        if (current.type === 'box' || current.type === 'move') return
        if (current.type === 'add') {
            for (const id of strokeCells(grid, last, point)) {
                current.cells.add(id)
            }
            const { before, cells } = current
            return setSelected(
                addBox(before, thingsTouching(things, cells), cells),
            )
        }
        const isErasing = current.tool === 'erase'
        const footprint = isErasing ? eraserSize : brushFootprint(doc, brush)
        const reached = sweptCells(grid, last, point, footprint)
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
        if (current.type === 'box') {
            dropBox()
            if (doc) selectBox(gridFor(doc.grid), current)
            return
        }
        if (current.type === 'move') return finishMove(current)
        stroke.current = null
        if (current.type === 'add') {
            return announce(`Selected ${selectionInText(selected)}`)
        }
        dispatch({ type: 'endStep' })
        const { size } = current.cells
        if (current.tool === 'erase') {
            announce(
                size > 0 ? `Erased ${tileCount(size)}` : 'Nothing to erase',
            )
        } else if (size > 0) announce(`Drew ${tileCount(size)}`)
    }

    function remove(parts: readonly Selected[], kind: 'delete' | 'cut'): void {
        dispatch({ type: 'beginStep', kind })
        for (const { thing, cells } of parts) {
            dispatch(
                thing.layer === 'zone'
                    ? { type: 'deleteZone', zone: thing.zone, cells }
                    : { type: 'deleteTiles', cells },
            )
        }
        dispatch({ type: 'endStep' })
    }

    function deleteAll(parts: readonly Selected[]): void {
        remove(parts, 'delete')
        announce(`Deleted ${selectionInText(parts)}`)
    }

    function takeCopy(verb: 'Copied' | 'Cut'): void {
        if (!doc || stroke.current) return
        const copy = copySelected(doc, selected)
        if (!copy) return
        if (verb === 'Cut') remove(selected, 'cut')
        setCopied(copy)
        startPasting(copy, verb)
    }

    function turnSelected(by: 1 | -1): void {
        if (!doc || stroke.current) return
        const rotation =
            turnedFrom?.rotation ?? startRotation(doc, things, selected)
        if (!rotation) return
        const { kind, object } = rotation
        if (!canTurn(shapeFrom(kind, object.cells)))
            return announce(LOCK_REASONS.sameAtEveryAngle)
        const all = gridFor(doc.grid).turns
        const turns = ((turnedFrom?.turns ?? 0) + by + all) % all
        const angle = `${turns * turnAngle(kind)}°.`
        // All the way around, it's back where it is on the map
        if (turns === 0) {
            setTurning(null)
            return announce(angle)
        }
        setTurning({ doc, selectionId: selection.id, rotation, turns })
        const turned = turnObject(rotation, turns, merges.place)
        const { replaces, loses } = rotationNotes(rotation, turned)
        announce([angle, replaces, loses].filter(Boolean).join(' '))
    }

    function dropRotation(): void {
        setTurning(null)
        announce('Stopped rotating')
    }

    function applyRotation(): void {
        if (!rotating) return
        const { rotation, turned } = rotating
        const { tiles, landed } = turned
        dispatch({
            type: 'rotate',
            parts: rotation.parts,
            landed,
            tiles,
            zones: new Map(),
            merges: merges.place,
        })
        setSelection((last) => ({ ...last, id: last.id + 1, parts: landed }))
        announce(`Rotated ${titleInText(rotation.object)}`)
    }

    function mergeSelected(): void {
        if (!merge || merge.differ || moving) return
        const parts = toSelection(selected)
        const objects = parts.filter(({ layer }) => layer === 'object')
        const zones = parts.filter(({ layer }) => layer === 'zone')
        const landed: Selection = [
            { layer: 'object', cells: merge.cells },
            ...zones,
        ]
        dispatch({ type: 'merge', parts, landed })
        setSelection((last) => ({ ...last, id: last.id + 1, parts: landed }))
        announce(`Merged ${objects.length} objects`)
    }

    function addNewType(): void {
        if (!newType || !('add' in newType)) return
        const { add } = newType
        showBrush(() => brushControls.addToLegend(add))
        setTool('stamp')
    }

    function editSelected(changes: SelectedChanges, run = 0): void {
        const [first] = selected
        if (!first) return
        const field =
            (['name', 'border'] as const).find((field) => field in changes) ??
            'color'
        const group = `${field} ${selection.id} ${run}`

        const objects = selected.filter(({ thing }) => thing.layer === 'object')
        if (objects.length > 0) {
            const cells = objects.flatMap((part) => [...part.cells])
            dispatch({ type: 'editTiles', cells, changes, group })
            return keepSelected(selected)
        }
        if (first.thing.layer !== 'zone') return
        // The key is the zone's name and color, so editing either one changes it
        const continues = history.past.at(-1)?.group === group
        const last = zoneEdit.current
        const zone =
            continues && last?.group === group ? last.zone : first.thing.zone
        const custom = parseCustomZoneKey(zone)
        if (!custom) return
        const { cells } = first
        zoneEdit.current = { group, zone }
        const { name = custom.name } = changes
        const color = recolor(custom.color, changes)
        dispatch({
            type: 'editZone',
            zone,
            cells,
            changes: { name, color },
            group,
        })
        const edited = customZoneKey({ name, color })
        keepSelected([
            { ...first, thing: { layer: 'zone', zone: edited, cells } },
        ])
    }

    function editSelectedHeights(edit: HeightEdit): void {
        const edits = selected.flatMap(({ thing, cells }) => {
            if (thing.layer === 'zone') return []
            // Tiles that joined at ∞ can have different numbers to go back to. They're one object, so
            // they stay one
            const [firstTile] = cells
            const before = doc?.tiles.get(firstTile)
            return before ? { cells, ...editHeight(before, edit) } : []
        })
        if (edits.length === 0) return
        const group = `height ${selection.id}`
        dispatch({ type: 'editHeights', edits, group })
        announce(
            `Height ${heightRangeLabel(edits.map(({ height }) => height))}`,
        )
        keepSelected(selected)
    }

    /** Keeps the same tiles selected after editing them */
    function keepSelected(edited: readonly Selected[]): void {
        const parts = edited.map((part) => ({ ...part, isEdited: true }))
        setSelection((last) => ({ ...last, parts: toSelection(parts) }))
    }

    /** A resize can move every tile, so nothing may still point at one */
    function forgetPlaces(): void {
        setGuide(null)
        setPlacing(null)
        setSelected([])
    }

    function resize(change: ResizeChange): void {
        if (!doc) return
        const { grid } = resizeContent(doc, change)
        if (grid === doc.grid) return
        dispatch({ type: 'resize', change })
        forgetPlaces()
        announce(`Resized to ${mapSizeLabel(grid)}`)
    }

    function travel(direction: 'undo' | 'redo'): void {
        const records = direction === 'undo' ? history.past : history.future
        const record = records.at(-1)
        // The reducer does nothing in the middle of a stroke
        if (!record || step || moving) return
        dispatch({ type: direction })
        brushControls.followBrush(record, direction)
        if (record.kind === 'resize') forgetPlaces()
        else {
            setSelection((last) => ({
                ...last,
                parts: followStep(last.parts, record, direction),
            }))
        }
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

    const brushOrNothing =
        tool !== 'select' || brushWasPicked ? 'brush' : 'nothing'

    return {
        eyedropper,
        tool,
        pickTool: (next) => {
            setPlacing(null)
            if (next === tool) return
            setIsPasting(false)
            setTool(next)
            setSelected([])
        },
        ...brushControls,
        pickBrush: (choice) => showBrush(() => brushControls.pickBrush(choice)),
        addLegendType: () => showBrush(brushControls.addLegendType),
        addCustomZone: () => showBrush(brushControls.addCustomZone),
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
        merges,
        painted: step?.painted,

        guide,
        placing,
        toggleGuide: () => {
            if (guide) {
                setGuide(null)
                announce('Removed guide')
            } else setPlacing(placing ? null : { spot: null })
        },
        movePlacing: (spot) => setPlacing({ spot }),

        selected,
        isAdding,
        setIsAdding: (next) =>
            setSelection((last) => ({ ...last, isAdding: next })),
        panel:
            selected.length > 0
                ? 'selection'
                : pasting
                  ? 'pasting'
                  : brushOrNothing,
        pasting,
        copy: () => takeCopy('Copied'),
        cut: () => takeCopy('Cut'),
        paste: () => {
            if (stroke.current || pasting) return
            if (copied && copied.kind === doc?.grid.kind) {
                startPasting(copied, 'Pasting')
            }
        },
        thingsAt: findThings,
        selectThing: (thing, cells, { adds } = { adds: false }) => {
            setPlacing(null)
            setIsPasting(false)
            setTool('select')
            const picked = pick(thing, cells)
            changeSelected(
                adds || isAdding ? addThing(selected, picked) : [picked],
            )
        },
        deleteThing: (thing, cells) => {
            deleteAll([pick(thing, cells)])
            // Otherwise undoing this would bring back an old selection too
            const parts = toSelection(withoutThing(selected, thing))
            setSelection((last) => ({
                id: last.id,
                parts,
                isAdding: last.isAdding && parts.length > 0,
            }))
        },
        merge,
        mergeSelected,
        deleteSelected: () => {
            if (selected.length === 0 || moving) return
            deleteAll(selected)
            setSelected([])
        },
        newType,
        addNewType,
        isOverLegend,
        setIsOverLegend,
        dropOnLegend: () => {
            dropMove()
            addNewType()
        },
        editSelected,
        editSelectedHeights,

        turn: (by) => {
            if (tool === 'select') return turnSelected(by)
            const paints = tool === 'stamp' || tool === 'draw'
            if (!paints || pasting || placing || stroke.current) return
            if (brush?.layer === 'object')
                brushControls.turnLegendType(brush.type, by)
        },
        rotating,
        applyRotation,
        dropRotation,

        press,
        startDragging: (from, { adds }) => {
            setTurning(null)
            if (isAdding) {
                stroke.current = {
                    type: 'add',
                    last: from,
                    before: selected,
                    cells: new Set(),
                }
                return drag(from)
            }
            const move =
                doc && !adds ? startMove(doc, things, selected, from) : null
            if (move) {
                stroke.current = { type: 'move', last: from, move }
                return setMoving(move)
            }
            stroke.current = { type: 'box', from, last: from, adds }
            setBoxStart(from)
        },
        boxStart,
        moving,
        drag,
        release,
        isMidStroke: () => stroke.current !== null,

        resize,
        editMapColor: (part, change, run) =>
            dispatch({
                type: 'editMapColors',
                changes: { [part]: change },
                group: `${part} ${run}`,
            }),
        resetMapColors: () => {
            const { background, grid } = DEFAULT_MAP_COLORS
            dispatch({
                type: 'editMapColors',
                changes: {
                    background: { color: background, opacity: 1 },
                    grid: { color: grid, opacity: 1 },
                },
            })
            announce('Reset map colors')
        },
        undo: () => travel('undo'),
        redo: () => travel('redo'),
        cancel: () => {
            if (boxStart) dropBox()
            else if (moving) {
                dropMove()
                announce('Stopped moving')
            } else if (placing) setPlacing(null)
            else if (rotating) dropRotation()
            else if (pasting) {
                setIsPasting(false)
                // Where copying starts, and where a stray click places nothing
                setTool('select')
                announce('Stopped pasting')
            } else if (selected.length > 0) {
                stroke.current = null
                changeSelected([])
            } else return false
            return true
        },
        reset: () => {
            setTool('stamp')
            setIsPasting(false)
            forgetPlaces()
            setAnnouncement('')
        },

        announcement,
        announce,
    }
}
