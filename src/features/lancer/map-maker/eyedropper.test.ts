import { describe, expect, test, vi } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { colorAt, Eyedropper } from './eyedropper'
import { customZoneKey, zoneLook, type ZoneKey } from './zones'

test('colorAt takes the object’s color, then the top zone’s', () => {
    const fire = customZoneKey({ name: 'Fire', color: '#ff8800' })
    const map = {
        tiles: new Map([
            [
                '0,0',
                { color: '#137ece', height: 1, lastNumber: 1, object: 1 },
            ] as const,
        ]),
        // Custom zones are drawn over built-in ones, whichever was painted first
        zones: new Map<ZoneKey, ReadonlySet<CellId>>([
            [fire, new Set(['0,0', '1,0'])],
            ['EZ', new Set(['1,0', '2,0'])],
        ]),
    }
    expect(colorAt(map, '0,0')).toEqual({
        color: '#137ece',
        layer: 'object',
    })
    expect(colorAt(map, '1,0')).toEqual({
        color: zoneLook(fire).color,
        layer: 'zone',
    })
    expect(colorAt(map, '2,0')).toEqual({
        color: zoneLook('EZ').color,
        layer: 'zone',
    })
    expect(colorAt(map, '3,0')).toBeNull()
})

describe('Eyedropper', () => {
    test('takes one color, and an empty tile leaves it on', () => {
        const eyedropper = new Eyedropper()
        const onPick = vi.fn()
        eyedropper.connect(onPick)
        eyedropper.start()
        eyedropper.pick(null)
        expect(eyedropper.isOn()).toBe(true)
        const taken = { color: '#137ece', layer: 'object' } as const
        eyedropper.pick(taken)
        expect(onPick.mock.calls).toEqual([[taken]])
        expect(eyedropper.isOn()).toBe(false)
    })

    test('turns off when its picker closes', () => {
        const eyedropper = new Eyedropper()
        const disconnect = eyedropper.connect(() => {})
        eyedropper.start()
        disconnect()
        expect(eyedropper.isOn()).toBe(false)
    })
})
