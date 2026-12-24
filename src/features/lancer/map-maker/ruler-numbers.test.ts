import { describe, expect, test } from 'vitest'
import { numberEvery, rulerMarks } from './ruler-numbers'

describe('numberEvery', () => {
    test.each([
        [100, 1],
        [24, 1],
        [23, 5],
        [8, 5],
        [7.9, 10],
        [5, 10],
    ])('tiles %f px apart are numbered every %i', (spacing, every) => {
        expect(numberEvery(spacing)).toBe(every)
    })
})

describe('rulerMarks', () => {
    const numbers = (spacing: number, lit: number[] = [], offset = 0) =>
        rulerMarks({
            count: 21,
            positionOf: (index) => index * spacing + offset,
            length: 200,
            lit,
        })
            .marks.filter(({ numbered }) => numbered)
            .map(({ index }) => index)

    test('starts from 0, and leaves out what’s off screen', () => {
        expect(numbers(10)).toEqual([0, 5, 10, 15, 20])
        expect(numbers(10, [], -60)).toEqual([10, 15, 20])
    })

    test('has a mark for every tile, numbered or not', () => {
        const { marks } = rulerMarks({
            count: 21,
            positionOf: (index) => index * 10,
            length: 200,
            lit: [],
        })
        expect(marks).toHaveLength(21)
    })

    test('has ticks only when some tiles go without a number', () => {
        const hasTicks = (spacing: number, lit: number[] = []) =>
            rulerMarks({
                count: 21,
                positionOf: (index) => index * spacing,
                length: 200,
                lit,
            }).hasTicks
        expect(hasTicks(24)).toBe(false)
        expect(hasTicks(24, [3])).toBe(false)
        expect(hasTicks(23)).toBe(true)
        expect(hasTicks(5)).toBe(true)
    })

    test('a highlighted number always shows, in place of one it would cover', () => {
        // 15 is only 20px from 13
        expect(numbers(10, [13])).toEqual([0, 5, 10, 13, 20])
        expect(numbers(10, [11, 12])).toEqual([0, 5, 11, 12, 15, 20])
    })
})
