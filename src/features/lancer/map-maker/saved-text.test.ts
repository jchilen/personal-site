import { expect, test } from 'vitest'
import { savedWhen } from './saved-text'

const NOW = new Date(2026, 11, 3, 18, 30)
const at = (...date: [number, number, number, number, number]): number =>
    new Date(...date).getTime()

test.each([
    [at(2026, 11, 3, 18, 12), 'saved today at 6:12 PM'],
    [at(2026, 11, 3, 0, 0), 'saved today at 12:00 AM'],
    [at(2026, 11, 2, 23, 59), 'saved yesterday at 11:59 PM'],
    // Under 48 hours ago, but not yesterday
    [at(2026, 11, 1, 23, 0), 'saved Dec 1 at 11:00 PM'],
    [at(2025, 11, 3, 9, 5), 'saved Dec 3, 2025 at 9:05 AM'],
])('when a map was saved', (savedAt, text) => {
    expect(savedWhen(savedAt, NOW, { hasTime: true })).toBe(text)
})

test('yesterday can be in another month or year', () => {
    const newYear = new Date(2027, 0, 1, 9, 0)
    expect(savedWhen(at(2026, 11, 31, 20, 0), newYear)).toBe('saved yesterday')
    expect(savedWhen(at(2026, 11, 30, 20, 0), newYear)).toBe(
        'saved Dec 30, 2026',
    )
})
