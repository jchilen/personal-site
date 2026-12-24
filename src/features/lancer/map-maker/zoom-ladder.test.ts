import { describe, expect, test } from 'vitest'
import {
    nextZoomLevel,
    NO_TURN,
    turnWheel,
    type ZoomDirection,
} from './zoom-ladder'

const LADDER = [
    10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200,
]

describe('the next zoom level', () => {
    const step = (percent: number, direction: ZoomDirection, min = 10) =>
        Math.round(nextZoomLevel(percent / 100, direction, min / 100) * 1000) /
        10

    test('climbs and descends through every level', () => {
        const up = [10]
        while (up.length < LADDER.length) up.push(step(up.at(-1) ?? 0, 'in'))
        expect(up).toEqual(LADDER)
        const down = [200]
        while (down.length < LADDER.length) {
            down.push(step(down.at(-1) ?? 0, 'out'))
        }
        expect(down).toEqual(LADDER.toReversed())
    })

    test('goes to the nearest level either way from in between', () => {
        expect(step(44, 'in')).toBe(50)
        expect(step(44, 'out')).toBe(40)
        expect(step(84, 'in')).toBe(90)
        expect(step(84, 'out')).toBe(80)
    })

    test('stops at the ends', () => {
        expect(step(200, 'in')).toBe(200)
        expect(step(10, 'out')).toBe(10)
    })

    test('goes below 10% only for a map that needs it to fit', () => {
        expect(step(10, 'out', 7)).toBe(7)
        expect(step(7, 'out', 7)).toBe(7)
        expect(step(7, 'in', 7)).toBe(10)
    })

    test('skips a level that would read as the same percent', () => {
        expect(step(49.8, 'in')).toBe(60)
        expect(step(50.2, 'out')).toBe(40)
    })
})

describe('turning the wheel', () => {
    /** Sends events 10 ms apart, unless told otherwise, and returns the steps they made */
    function steps(events: number[], gap = 10): ZoomDirection[] {
        let turn = NO_TURN
        return events.flatMap((notches, i) => {
            const result = turnWheel(turn, notches, i * gap)
            turn = result.turn
            return result.step ?? []
        })
    }
    const repeat = (count: number, notches: number) =>
        Array.from({ length: count }, () => notches)

    test('one notch is one step', () => {
        expect(steps([1])).toEqual(['out'])
        expect(steps([-1, -1, -1])).toEqual(['in', 'in', 'in'])
    })

    test('a huge delta is still one step, with nothing left over', () => {
        expect(steps([50])).toEqual(['out'])
        expect(steps([-2.7, -0.5])).toEqual(['in'])
    })

    test('tiny deltas add up, a notch’s worth to a step', () => {
        expect(steps(repeat(7, -1 / 8))).toEqual([])
        expect(steps(repeat(8, -1 / 8))).toEqual(['in'])
        expect(steps(repeat(3, 1 / 3))).toEqual(['out'])
        expect(steps(repeat(1000, 0.01))).toHaveLength(10)
    })

    test('uneven deltas keep what’s left over', () => {
        expect(steps(repeat(5, 0.6))).toHaveLength(3)
    })

    test('turning back starts over', () => {
        expect(steps([0.9, -0.2, -0.7])).toEqual([])
        expect(steps([0.9, -0.2, -0.8])).toEqual(['in'])
    })

    test('a pause starts over', () => {
        expect(steps([0.6, 0.6], 150)).toEqual(['out'])
        expect(steps([0.6, 0.6], 250)).toEqual([])
    })
})
