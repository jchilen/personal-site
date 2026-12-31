import { cleanColor, withOpacity } from './palette'

// The zone types. Placed zones are grouped by a key, so "the same type" is one comparison:
// built-in zones use their fixed ID, and custom ones their name and color together, because each
// placed custom zone is an independent copy of the type it came from.

/** How solid the inside of a zone is, unless a custom one is given its own opacity */
export const DEFAULT_ZONE_OPACITY = 0.1

const BUILT_IN = {
    OZ: { label: 'OZ', name: 'Objective Zone', color: '#65ad61' },
    EZ: { label: 'EZ', name: 'Extraction Zone', color: '#65ad61' },
    DZ: { label: 'DZ', name: 'Deployment Zone', color: '#4a79c6' },
    IZ: { label: 'IZ', name: 'Ingress Zone', color: '#f1ce65' },
    EDZ: { label: 'EDZ', name: 'Enemy Deployment Zone', color: '#ea979a' },
    CZ: { label: 'CZ', name: 'Control Zone', color: '#64f3d7' },
    softCover: { label: 'Soft Cover', name: 'Soft Cover', color: '#57bcfa' },
    hardCover: { label: 'Hard Cover', name: 'Hard Cover', color: '#b75d8e' },
} as const

export const BUILT_IN_ZONE_IDS = [
    'OZ',
    'EZ',
    'DZ',
    'IZ',
    'EDZ',
    'CZ',
    'softCover',
    'hardCover',
] as const satisfies readonly (keyof typeof BUILT_IN)[]
export type BuiltInZoneId = (typeof BUILT_IN_ZONE_IDS)[number]

export type CustomZoneKey = `custom:${string}`
export type ZoneKey = BuiltInZoneId | CustomZoneKey

export type CustomZone = { name: string; color: string }

/**
 * What a zone looks like: `label` is the text on the map, and `name` is written out in full. The
 * color's opacity is only for its inside. Its outline and label are always solid
 */
export type ZoneLook = { label: string; name: string; color: string }

const CUSTOM_KEY = /^custom:(#[0-9a-f]{6}(?:[0-9a-f]{2})?):(.*)$/s

export function customZoneKey({ name, color }: CustomZone): CustomZoneKey {
    return `custom:${cleanColor(color)}:${name}`
}

/** The name and color in a custom zone's key, or null if it isn't one */
export function parseCustomZoneKey(key: string): CustomZone | null {
    const match = CUSTOM_KEY.exec(key)
    return match && { color: match[1], name: match[2] }
}

export function isBuiltInZone(key: string): key is BuiltInZoneId {
    return BUILT_IN_ZONE_IDS.some((id) => id === key)
}

// Worked out once, since sorting zones looks them up over and over
const BUILT_IN_LOOKS: ReadonlyMap<ZoneKey, ZoneLook> = new Map(
    BUILT_IN_ZONE_IDS.map((id) => {
        const { color, ...names } = BUILT_IN[id]
        return [
            id,
            { ...names, color: withOpacity(color, DEFAULT_ZONE_OPACITY) },
        ]
    }),
)

export function zoneLook(key: ZoneKey): ZoneLook {
    const builtIn = BUILT_IN_LOOKS.get(key)
    if (builtIn) return builtIn
    const custom = parseCustomZoneKey(key)
    if (!custom) throw new Error(`Not a zone: ${key}`)
    return { label: custom.name, ...custom }
}

/**
 * For sorting zones into the order they're drawn, so the last is on top: built-in ones as listed
 * above, then custom ones by name. It doesn't depend on when each was painted, so undoing or
 * reloading never changes which zone is on top.
 */
export function zoneDrawingOrder(a: ZoneKey, b: ZoneKey): number {
    const position = (key: ZoneKey): number =>
        isBuiltInZone(key)
            ? BUILT_IN_ZONE_IDS.indexOf(key)
            : BUILT_IN_ZONE_IDS.length
    const nameA = zoneLook(a).name
    const nameB = zoneLook(b).name
    if (position(a) !== position(b)) return position(a) - position(b)
    if (nameA !== nameB) return nameA < nameB ? -1 : 1
    return a < b ? -1 : a > b ? 1 : 0
}
