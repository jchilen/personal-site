import { describe, expect, test } from 'vitest'
import {
    customZoneKey,
    parseCustomZoneKey,
    zoneDrawingOrder,
    zoneLook,
    type ZoneKey,
} from './zones'

describe('custom zone keys', () => {
    test('are the same only for the same name and color', () => {
        const fire = customZoneKey({ name: 'Fire', color: '#ff0000' })
        expect(customZoneKey({ name: 'Fire', color: '#FF0000' })).toBe(fire)
        expect(customZoneKey({ name: 'Fire', color: '#ff0001' })).not.toBe(fire)
        expect(customZoneKey({ name: 'Smoke', color: '#ff0000' })).not.toBe(
            fire,
        )
    })

    test('give back the name and color, whatever is in the name', () => {
        for (const name of ['Fire', '', 'a:b:c', 'two\nlines', 'OZ']) {
            const zone = { name, color: '#ff0000' }
            expect(parseCustomZoneKey(customZoneKey(zone))).toEqual(zone)
        }
    })

    test('a custom zone named like a built-in one stays separate', () => {
        const custom = customZoneKey({ name: 'OZ', color: '#65ad61' })
        expect(custom).not.toBe('OZ')
        expect(zoneLook(custom).name).toBe('OZ')
        expect(zoneLook('OZ').name).toBe('Objective Zone')
    })
})

describe('drawing order', () => {
    test('is built-in zones as listed, then custom ones by name', () => {
        const smoke = customZoneKey({ name: 'Smoke', color: '#111111' })
        const fire = customZoneKey({ name: 'Fire', color: '#222222' })
        const keys: ZoneKey[] = [smoke, 'hardCover', fire, 'EZ', 'OZ']
        expect(keys.sort(zoneDrawingOrder)).toEqual([
            'OZ',
            'EZ',
            'hardCover',
            fire,
            smoke,
        ])
    })
})
