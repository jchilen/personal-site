import { useState, type Dispatch } from 'react'
import type { FootprintSize } from '@/lib/grid/types'
import { neighborAfterRemoval } from '@/lib/focus'
import { turnAngle } from './custom-shapes'
import { LOCK_REASONS } from './lock-reasons'
import {
    editHeight,
    newCustomZoneType,
    newLegendType,
    type HeightEdit,
} from './legend'
import type { ChangeRecord } from './history'
import type { EditAction } from './map-reducer'
import type { CustomZoneType, LegendType, MapDoc } from './map-state'
import { autoName, heightTitle, titleOf } from './map-text'
import {
    canTurnType,
    findBrush,
    typeTurns,
    type Brush,
    type BrushChoice,
} from './tools'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    parseCustomZoneKey,
    type BuiltInZoneId,
    type ZoneKey,
} from './zones'

export type BrushControls = {
    /** Null while there's no map */
    brush: Brush | null
    pickBrush: (choice: BrushChoice | null) => void

    /** Stays on the same custom zone when undo or redo changes its name or color */
    followBrush: (record: ChangeRecord, direction: 'undo' | 'redo') => void

    // A new type becomes the brush. Deleting the brush moves on to the next one
    addLegendType: () => void
    /** Adds one that's already made */
    addToLegend: (legendType: Omit<LegendType, 'id'>) => void
    /**
     * An empty name goes back to the automatic one. Each change is an undo step, but ones with the same
     * `run` are a single step
     */
    editLegendType: (
        type: LegendType,
        changes: Partial<Omit<LegendType, 'id'>>,
        run?: number,
    ) => void
    /** Turns its footprint one step to the right, or left with -1. Each is an undo step */
    turnLegendType: (type: LegendType, by: 1 | -1) => void
    /** Changes in a row to one type are a single undo step */
    editLegendHeight: (type: LegendType, edit: HeightEdit) => void
    removeLegendType: (type: LegendType) => void
    addCustomZone: () => void
    editCustomZone: (
        type: CustomZoneType,
        changes: Partial<Omit<CustomZoneType, 'id'>>,
        run?: number,
    ) => void
    removeCustomZone: (type: CustomZoneType) => void
    setZoneStampSize: (zone: BuiltInZoneId, size: FootprintSize) => void
    /** Makes a type from a custom zone that's on the map, to paint with again */
    addToZones: (zone: ZoneKey) => void
    resetLegend: () => void
}

function typeChoice(type: LegendType | undefined): BrushChoice | null {
    return type ? { layer: 'object', id: type.id } : null
}

function zoneChoice(type: CustomZoneType): BrushChoice {
    return { layer: 'zone', zone: customZoneKey(type) }
}

function runGroup({ id }: { id: string }, run?: number): string | undefined {
    return run === undefined ? undefined : `${id} ${run}`
}

/** What the tools paint with, and changes to the types to pick from */
export function useBrush(
    doc: MapDoc | null,
    dispatch: Dispatch<EditAction>,
    announce: (text: string) => void,
): BrushControls {
    const [choice, setChoice] = useState<BrushChoice | null>(null)
    const brush = doc && findBrush(doc, choice)

    const isBrushZone = (type: CustomZoneType): boolean =>
        brush?.layer === 'zone' && brush.zone === customZoneKey(type)

    function editLegendType(
        type: LegendType,
        changes: Partial<Omit<LegendType, 'id'>>,
        group?: string,
    ): void {
        const { name = type.name } = changes
        const isOwnName = name !== '' && name !== autoName(type)
        dispatch({
            type: 'editLegendType',
            id: type.id,
            changes: { ...changes, name: isOwnName ? name : undefined },
            group,
        })
    }

    function addToLegend(made: Omit<LegendType, 'id'>): void {
        const legendType = { ...made, id: crypto.randomUUID() }
        dispatch({ type: 'addLegendType', legendType })
        setChoice(typeChoice(legendType))
        announce(`Added ${titleOf(legendType)}`)
    }

    return {
        brush,
        pickBrush: setChoice,
        followBrush: ({ customZoneTypes: change }, direction) => {
            if (!change) return
            const [from, to] =
                direction === 'undo'
                    ? [change.after, change.before]
                    : [change.before, change.after]
            const current = from.find(isBrushZone)
            const next = to.find(({ id }) => id === current?.id)
            if (next) setChoice(zoneChoice(next))
        },

        addLegendType: () => {
            if (doc) addToLegend(newLegendType(doc.legend))
        },
        addToLegend,
        editLegendType: (type, changes, run) =>
            editLegendType(type, changes, runGroup(type, run)),
        turnLegendType: (type, by) => {
            if (!doc) return
            const { kind } = doc.grid
            if (!canTurnType(kind, type))
                return announce(LOCK_REASONS.sameAtEveryAngle)
            const step = turnAngle(kind)
            const angle = (typeTurns(kind, type) * step + by * step + 360) % 360
            editLegendType(type, { rotation: angle || undefined })
            announce(`Rotated to ${angle}°`)
        },
        editLegendHeight: (type, edit) => {
            const heights = editHeight(type, edit)
            editLegendType(type, heights, `height ${type.id}`)
            announce(heightTitle(heights.height))
        },
        removeLegendType: (type) => {
            if (!doc) return
            const { legend } = doc
            const index = legend.findIndex(({ id }) => id === type.id)
            if (brush?.layer === 'object' && brush.type.id === type.id) {
                setChoice(typeChoice(neighborAfterRemoval(legend, index)))
            }
            dispatch({ type: 'removeLegendType', id: type.id })
            announce(`Deleted ${titleOf(type)}`)
        },

        addCustomZone: () => {
            if (!doc) return
            const zoneType = newCustomZoneType(doc.customZoneTypes)
            dispatch({ type: 'addCustomZoneType', zoneType })
            setChoice(zoneChoice(zoneType))
            announce(`Added ${zoneType.name}`)
        },
        editCustomZone: (type, changes, run) => {
            // A zone is picked by its name and color, so the brush has to follow them
            if (isBrushZone(type))
                setChoice(zoneChoice({ ...type, ...changes }))
            dispatch({
                type: 'editCustomZoneType',
                id: type.id,
                changes,
                group: runGroup(type, run),
            })
        },
        removeCustomZone: (type) => {
            if (!doc) return
            const zones: ZoneKey[] = [
                ...BUILT_IN_ZONE_IDS,
                ...new Set(doc.customZoneTypes.map(customZoneKey)),
            ]
            const next = neighborAfterRemoval(
                zones,
                zones.indexOf(customZoneKey(type)),
            )
            if (isBrushZone(type) && next) {
                setChoice({ layer: 'zone', zone: next })
            }
            dispatch({ type: 'removeCustomZoneType', id: type.id })
            announce(`Deleted ${type.name}`)
        },
        setZoneStampSize: (zone, size) =>
            dispatch({ type: 'setZoneStampSize', zone, size }),
        addToZones: (zone) => {
            const custom = parseCustomZoneKey(zone)
            if (!custom) return
            dispatch({
                type: 'addCustomZoneType',
                zoneType: { id: crypto.randomUUID(), ...custom, stampSize: 1 },
            })
            announce(`Added ${custom.name} to zones`)
        },

        resetLegend: () => {
            dispatch({ type: 'resetLegend' })
            setChoice(null)
            announce('Reset object types')
        },
    }
}
