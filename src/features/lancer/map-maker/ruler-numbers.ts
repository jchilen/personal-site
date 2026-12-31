import { tileNumber } from './map-text'

/** The smallest a button may be, which is also WCAG's smallest target size */
export const RULER_BUTTON_SIZE = 24

// How often to number the tiles, and the room each number needs
const DENSITIES = [
    { every: 1, room: RULER_BUTTON_SIZE },
    { every: 5, room: 40 },
]
const SPARSEST = 10

/** Numbers every tile, or every 5 or 10 when zoomed out. `spacing` is a tile's size on screen */
export function numberEvery(spacing: number): number {
    const fits = DENSITIES.find(({ every, room }) => every * spacing >= room)
    return fits?.every ?? SPARSEST
}

export type RulerMark = {
    /** Counting from 0, unlike the number that's shown */
    index: number
    /** Distance along the ruler, in screen pixels */
    position: number
    numbered: boolean
}

/**
 * The marks in view on a ruler. Highlighted numbers always show, and push out any regular number
 * they'd overlap. Ticks are for counting the tiles between numbers, so they only show when some
 * tiles go without one.
 */
export function rulerMarks({
    count,
    positionOf,
    length,
    lit,
}: {
    count: number
    positionOf: (index: number) => number
    length: number
    lit: readonly number[]
}): { marks: RulerMark[]; hasTicks: boolean } {
    const spacing = positionOf(1) - positionOf(0)
    const every = numberEvery(spacing)
    // 1, 5, 10, 15, … since a ruler always starts at 1
    const isRegular = (index: number): boolean =>
        index === 0 || tileNumber(index) % every === 0
    const crowded = (index: number): boolean =>
        lit.some(
            (other) => Math.abs(other - index) * spacing < RULER_BUTTON_SIZE,
        )
    const marks = Array.from({ length: count }, (_, index) => ({
        index,
        position: positionOf(index),
        numbered: lit.includes(index) || (isRegular(index) && !crowded(index)),
    })).filter(({ position }) => position >= 0 && position <= length)
    return { marks, hasTicks: every > 1 }
}
