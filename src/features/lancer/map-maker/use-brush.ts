import { useState, type Dispatch } from 'react'
import type { FootprintSize } from '@/lib/grid/types'
import { neighborAfterRemoval } from '@/lib/focus'
import {
    editHeight,
    newCustomZoneType,
    newLegendType,
    type HeightEdit,
} from './legend'
import type { MapAction } from './map-reducer'
import type { CustomZoneType, LegendType, MapDoc } from './map-state'
import { autoName, heightTitle, titleOf } from './map-text'
import { findBrush, type Brush, type BrushChoice } from './tools'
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

    // A new type becomes the brush. Deleting the brush moves on to the next one
    addLegendType: () => void
    /** An empty name goes back to the automatic one */
    editLegendType: (
        type: LegendType,
        changes: Partial<Omit<LegendType, 'id'>>,
    ) => void
    editLegendHeight: (type: LegendType, edit: HeightEdit) => void
    removeLegendType: (type: LegendType) => void
    addCustomZone: () => void
    editCustomZone: (
        type: CustomZoneType,
        changes: Partial<Omit<CustomZoneType, 'id'>>,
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

/** What the tools paint with, and changes to the types to pick from */
export function useBrush(
    doc: MapDoc | null,
    dispatch: Dispatch<MapAction>,
    announce: (text: string) => void,
): BrushControls {
    const [choice, setChoice] = useState<BrushChoice | null>(null)
    const brush = doc && findBrush(doc, choice)

    const isBrushZone = (type: CustomZoneType): boolean =>
        brush?.layer === 'zone' && brush.zone === customZoneKey(type)

    function editLegendType(
        type: LegendType,
        changes: Partial<Omit<LegendType, 'id'>>,
    ): void {
        const { name = type.name } = changes
        const isOwnName = name !== '' && name !== autoName(type)
        dispatch({
            type: 'editLegendType',
            id: type.id,
            changes: { ...changes, name: isOwnName ? name : undefined },
        })
    }

    return {
        brush,
        pickBrush: setChoice,

        addLegendType: () => {
            if (!doc) return
            const legendType = newLegendType(doc.legend)
            dispatch({ type: 'addLegendType', legendType })
            setChoice(typeChoice(legendType))
            announce(`Added ${titleOf(legendType)}`)
        },
        editLegendType,
        editLegendHeight: (type, edit) => {
            const heights = editHeight(type, edit)
            editLegendType(type, heights)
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
        editCustomZone: (type, changes) => {
            // A zone is picked by its name and color, so the brush has to follow them
            if (isBrushZone(type))
                setChoice(zoneChoice({ ...type, ...changes }))
            dispatch({ type: 'editCustomZoneType', id: type.id, changes })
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
