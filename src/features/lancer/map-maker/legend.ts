import {
    isHeight,
    MAX_HEIGHT,
    type CustomZoneType,
    type Height,
    type LegendType,
    type NumberedHeight,
    type TileFill,
} from './map-state'
import { nextColor, solidColor, withOpacity } from './palette'
import { DEFAULT_ZONE_OPACITY } from './zones'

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
        flipped: false,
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
