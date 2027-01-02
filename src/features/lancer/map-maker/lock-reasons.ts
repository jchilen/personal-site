import { MAX_SHAPE_REACH, MAX_SHAPE_TILES } from './custom-shapes'
import {
    MAX_CUSTOM_ZONE_TYPES,
    MAX_HEIGHT,
    MAX_LEGEND_TYPES,
    MAX_MAP_SIZE,
    MAX_PLACED_ZONES,
    MIN_MAP_SIZE,
} from './map-state'
import { counted } from './map-text'
import type { ResizeSide } from './resize-preview'
import { MAX_SAVED } from './saved-maps'
import type { MapSide } from './viewport'

/** Why a control can't be used right now, shown as its tooltip while it's locked */
export const LOCK_REASONS = {
    noMap: 'Make a map first',
    noGridType: 'Pick hex or square',
    nothingToUndo: 'Nothing to undo',
    nothingToRedo: 'Nothing to redo',
    highestNumber: `${MAX_HEIGHT} is the highest number`,
    alreadyInfinite: 'Already ∞',
    defaultLegend: 'Already the default object types',
    defaultMapColors: 'Already the default colors',
    nothingToResize: 'Adjust a value to resize',
    noShift: 'Pick a shift direction before resizing',
    builtInZone: 'Only custom zones can be renamed',
    nothingToDownload: {
        objectTypes: 'No object types to download',
        customZones: 'No custom zones to download',
    },
    nothingToSave: {
        objectTypes: 'No object types to save',
        customZones: 'No custom zones to save',
    },
    alreadyInZones: 'Already in zones',
    legendFull: `There can't be more than ${MAX_LEGEND_TYPES} object types`,
    mapZonesFull: `The map can't have more than ${MAX_PLACED_ZONES} different zones`,
    zonesFull: `There can't be more than ${MAX_CUSTOM_ZONE_TYPES} custom zones`,
    mergeLooks: 'Objects must have the same color, opacity, height, and border',
    mergeNames: 'Objects must have the same name',
    emptyShape: {
        hex: 'Pick at least one hex',
        square: 'Pick at least one square',
    },
    shapeApart: {
        hex: 'All hexes must connect',
        square: 'All squares must connect',
    },
    shapeTooMany: {
        hex: `A custom shape can't have more than ${MAX_SHAPE_TILES} hexes`,
        square: `A custom shape can't have more than ${MAX_SHAPE_TILES} squares`,
    },
    shapeTooLong: {
        hex: `A custom shape can't go more than ${MAX_SHAPE_REACH} hexes from its dot`,
        square: `A custom shape can't go more than ${MAX_SHAPE_REACH} squares from its dot`,
    },
    sameAtEveryAngle: 'This shape looks the same at every angle',
    objectTooLong: 'This object is too long to be an object type',
    exporting: 'Exporting…',
    noName: 'Give it a name first',
    nameTaken: 'Another saved map has this name',
    savedMapsFull: `You have ${MAX_SAVED} saved maps. Delete one to make room.`,
    savedSetsFull: `You have ${MAX_SAVED} saved sets. Delete one to make room.`,
} as const

/** Why a side can't add any more rows or columns */
export function mapFullReason(side: ResizeSide): string {
    return side === 'left' || side === 'right'
        ? `The map can't be wider than ${counted(MAX_MAP_SIZE, 'column')}`
        : `The map can't be taller than ${counted(MAX_MAP_SIZE, 'row')}`
}

/** Why a side can't remove any more rows or columns */
export function mapSmallestReason(side: ResizeSide): string {
    const line = side === 'left' || side === 'right' ? 'column' : 'row'
    return `The map needs at least ${counted(MIN_MAP_SIZE, line)}`
}

/** Why the pan pad can't go any further that way */
export function atSideReason(side: MapSide): string {
    return `Already at the ${side} edge`
}
