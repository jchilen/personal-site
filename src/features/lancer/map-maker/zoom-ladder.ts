// The zoom levels that the wheel, buttons, and keys stop at. A pinch can stop anywhere between.

export type ZoomDirection = 'in' | 'out'

const ZOOM_LEVELS = [
    0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.25, 1.5, 1.75,
    2,
]

// Closer to a level than this reads as the same percent, so stepping to it would seem to do nothing
const SAME_LEVEL = 0.005

/** The next level from any zoom, such as Fit. `min` can be below the ladder, for a map that needs it */
export function nextZoomLevel(
    zoom: number,
    direction: ZoomDirection,
    min: number,
): number {
    if (direction === 'in') {
        return (
            ZOOM_LEVELS.find((level) => level > zoom + SAME_LEVEL) ??
            Math.max(...ZOOM_LEVELS)
        )
    }
    return ZOOM_LEVELS.findLast((level) => level < zoom - SAME_LEVEL) ?? min
}

/** Part of a notch turned so far. Positive is toward you, which zooms out */
export type WheelTurn = { notches: number; time: number }

export const NO_TURN: WheelTurn = { notches: 0, time: 0 }

// After a pause this long, what's left of an earlier turn no longer counts
const PAUSE_MS = 200
// Eighths and thirds of a notch don't always add up to exactly 1
const ROUNDING = 1e-6

/**
 * Turns wheel events into whole steps. A notch or more in one event is one step, however large.
 * Smooth-scrolling wheels and trackpads send small parts of a notch, which add up
 */
export function turnWheel(
    before: WheelTurn,
    notches: number,
    time: number,
): { step: ZoomDirection | null; turn: WheelTurn } {
    const continues =
        time - before.time <= PAUSE_MS &&
        Math.sign(before.notches) === Math.sign(notches)
    const total = (continues ? before.notches : 0) + notches
    if (Math.abs(total) < 1 - ROUNDING) {
        return { step: null, turn: { notches: total, time } }
    }
    const isWhole = Math.abs(notches) >= 1
    return {
        step: total > 0 ? 'out' : 'in',
        turn: { notches: isWhole ? 0 : total - Math.sign(total), time },
    }
}
