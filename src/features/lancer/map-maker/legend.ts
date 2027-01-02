import {
    isHeight,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_HEIGHT,
    MAX_LEGEND_TYPES,
    type CustomZoneType,
    type Height,
    type LegendType,
    type NumberedHeight,
    type TileFill,
} from './map-state'
import { nextColor, solidColor, withOpacity } from './palette'
import type { ObjectType, ZoneType } from './saved-map'
import { findNamed, withEnding } from './saved-maps'
import { customZoneKey, DEFAULT_ZONE_OPACITY } from './zones'

// Changes to the legend's types, custom zones, and what's selected, as plain decisions.

export const MAX_NAME_LENGTH = 30
export const LOWEST_HEIGHT = -MAX_HEIGHT

/** The value they all share, or null if they differ */
export function sharedValue<T>(values: readonly T[]): T | null {
    const [first] = values
    return values.every((value) => value === first) ? first : null
}

/** One step down or up, or straight to a height */
export type HeightEdit = { by: 1 | -1 } | { to: Height }

export type Heights = Pick<TileFill, 'height' | 'lastNumber'>

/** The height after an edit, and the number to go back to from ∞ */
export function editHeight(before: Heights, edit: HeightEdit): Heights {
    const height = nextHeight(before, edit)
    return {
        height,
        lastNumber: height === 'infinite' ? before.lastNumber : height,
    }
}

// The steps around 0, which isn't a height. All the others are one apart
const MIDDLE_HEIGHTS: readonly NumberedHeight[] = [
    -1,
    'negativeHalf',
    'half',
    1,
]

function nextHeight({ height, lastNumber }: Heights, edit: HeightEdit): Height {
    if ('to' in edit) return edit.to
    if (height === 'infinite') return edit.by === 1 ? height : lastNumber
    const middle = MIDDLE_HEIGHTS.indexOf(height)
    const next = MIDDLE_HEIGHTS[middle + edit.by]
    if (middle !== -1 && next !== undefined) return next
    if (typeof height === 'string') return height
    return Math.min(MAX_HEIGHT, Math.max(LOWEST_HEIGHT, height + edit.by))
}

/**
 * A typed height: "½", "0.5" or ".5", or a whole number, with "-" or "−" for one below zero. Null for
 * anything else
 */
export function parseHeight(text: string): NumberedHeight | null {
    const typed = text.trim().replace('−', '-')
    if (['½', '0.5', '.5'].includes(typed)) return 'half'
    if (['-½', '-0.5', '-.5'].includes(typed)) return 'negativeHalf'
    const number = /^-?\d+$/.test(typed) ? Number(typed) : null
    return number !== null && isHeight(number) ? number : null
}

export function newLegendType(legend: readonly LegendType[]): LegendType {
    return {
        id: crypto.randomUUID(),
        color: nextColor(legend.map(({ color }) => solidColor(color))),
        height: 1,
        lastNumber: 1,
        footprint: 1,
    }
}

export function newCustomZoneType(
    types: readonly CustomZoneType[],
): CustomZoneType {
    return {
        id: crypto.randomUUID(),
        name: 'Custom',
        color: withOpacity(
            nextColor(types.map(({ color }) => solidColor(color))),
            DEFAULT_ZONE_OPACITY,
        ),
        stampSize: 1,
    }
}

/** Loaded types that can be added, and how many can't */
export type TypesToAdd<T> = {
    added: readonly T[]
    /** Exactly the same as one that's there */
    alreadyHere: number
    /** Past the most there can be */
    noRoom: number
}

function sortLoaded<T>(
    current: readonly T[],
    loaded: readonly T[],
    keyOf: (type: T) => string,
    max: number,
): TypesToAdd<T & { id: string }> {
    const keys = new Set(current.map(keyOf))
    const isNew = loaded.filter((type) => {
        const key = keyOf(type)
        if (keys.has(key)) return false
        keys.add(key)
        return true
    })
    const added = isNew.slice(0, Math.max(0, max - current.length))
    return {
        // A map's own IDs would clash, since every map starts with the same types
        added: added.map((type) => ({ ...type, id: crypto.randomUUID() })),
        alreadyHere: loaded.length - isNew.length,
        noRoom: isNew.length - added.length,
    }
}

/** Everything about an object type that shows. The number to go back to from ∞ doesn't */
function objectTypeKey(type: ObjectType): string {
    const {
        name = '',
        color,
        height,
        footprint,
        shape,
        rotation = 0,
        border,
    } = type
    const { style, thickness, color: borderColor } = border ?? {}
    return JSON.stringify([
        name,
        color,
        height,
        footprint,
        shape?.kind,
        shape?.cells,
        rotation,
        style,
        thickness,
        borderColor,
    ])
}

export function objectTypesToAdd(
    current: readonly ObjectType[],
    loaded: readonly ObjectType[],
): TypesToAdd<LegendType> {
    return sortLoaded(current, loaded, objectTypeKey, MAX_LEGEND_TYPES)
}

type Named = { name?: string }

/**
 * Types from a saved set, numbered where only the name is taken: a red "Crates" next to a blue one
 * becomes "Crates 2". One that was numbered before counts as the same, so adding a set twice doesn't
 * make more of it
 */
function numbered<T extends Named>(
    current: readonly T[],
    added: readonly T[],
    keyOf: (type: T) => string,
): T[] {
    const keys = new Set(current.map(keyOf))
    const named = current.flatMap(({ name }) => (name ? [{ name }] : []))
    return added.map((type) => {
        const { name } = type
        if (!name) return type
        for (let number = 1; ; number++) {
            const next =
                number === 1
                    ? type
                    : {
                          ...type,
                          name: withEnding(name, ` ${number}`, MAX_NAME_LENGTH),
                      }
            if (keys.has(keyOf(next))) return next
            if (findNamed(named, next.name ?? name)) continue
            keys.add(keyOf(next))
            named.push({ name: next.name ?? name })
            return next
        }
    })
}

export function setObjectTypesToAdd(
    current: readonly ObjectType[],
    saved: readonly ObjectType[],
): TypesToAdd<LegendType> {
    return objectTypesToAdd(current, numbered(current, saved, objectTypeKey))
}

export function setZoneTypesToAdd(
    current: readonly ZoneType[],
    saved: readonly ZoneType[],
): TypesToAdd<CustomZoneType> {
    return zoneTypesToAdd(current, numbered(current, saved, customZoneKey))
}

/** Two with the same name and color are one zone, whatever their footprints */
export function zoneTypesToAdd(
    current: readonly ZoneType[],
    loaded: readonly ZoneType[],
): TypesToAdd<CustomZoneType> {
    return sortLoaded(current, loaded, customZoneKey, MAX_CUSTOM_ZONE_TYPES)
}
