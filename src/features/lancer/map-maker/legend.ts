import {
    isHeight,
    MAX_HEIGHT,
    type CustomZoneType,
    type Height,
    type LegendType,
    type NumberedHeight,
    type TileFill,
} from './map-state'
import { nextColor } from './palette'

// Changes to the legend's types, custom zones, and what's selected, as plain decisions.

export const MAX_NAME_LENGTH = 30
export const LOWEST_HEIGHT = 'half'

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

function nextHeight({ height, lastNumber }: Heights, edit: HeightEdit): Height {
    if ('to' in edit) return edit.to
    if (height === 'infinite') return edit.by === 1 ? height : lastNumber
    if (height === 'half') return edit.by === 1 ? 1 : height
    if (height === 1 && edit.by === -1) return 'half'
    return Math.min(MAX_HEIGHT, height + edit.by)
}

/** A typed height: "½", "0.5" or ".5", or a whole number. Null for anything else */
export function parseHeight(text: string): NumberedHeight | null {
    const typed = text.trim()
    if (['½', '0.5', '.5'].includes(typed)) return 'half'
    const number = /^\d+$/.test(typed) ? Number(typed) : null
    return number !== null && isHeight(number) ? number : null
}

export function newLegendType(legend: readonly LegendType[]): LegendType {
    return {
        id: crypto.randomUUID(),
        color: nextColor(legend.map(({ color }) => color)),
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
        color: nextColor(types.map(({ color }) => color)),
        stampSize: 1,
    }
}
