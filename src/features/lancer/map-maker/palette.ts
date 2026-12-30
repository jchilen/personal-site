/** Colors for new legend types, in order. Checked for color blindness against the black map. */
export const OBJECT_PALETTE = [
    '#137ece',
    '#bbea7a',
    '#e66e6a',
    '#b4acfa',
    '#1ab6a7',
    '#a855a7',
    '#d2a408',
    '#74ecfd',
    '#728426',
    '#fdcabf',
] as const

function hslToHex(hue: number, saturation: number, lightness: number): string {
    // CSS Color 4's conversion, with saturation and lightness from 0 to 1
    const channel = (n: number): string => {
        const k = (n + hue / 30) % 12
        const spread = saturation * Math.min(lightness, 1 - lightness)
        const value =
            lightness - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1))
        return Math.round(value * 255)
            .toString(16)
            .padStart(2, '0')
    }
    return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** The first palette color that isn't used yet, or a random one that shows up well on the black map */
export function nextColor(
    used: readonly string[],
    random: () => number = Math.random,
): string {
    return (
        OBJECT_PALETTE.find((color) => !used.includes(color)) ??
        hslToHex(random() * 360, 0.5 + random() * 0.4, 0.5 + random() * 0.25)
    )
}

export const MAX_RECENT_COLORS = 10

/** Recent picker colors, newest first. The palette's own are always on offer, so they're left out */
export function addRecentColor(
    recent: readonly string[],
    color: string,
): readonly string[] {
    if (OBJECT_PALETTE.some((other) => other === color)) return recent
    return [color, ...recent.filter((other) => other !== color)].slice(
        0,
        MAX_RECENT_COLORS,
    )
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i

/** True for a color written like #137ece */
export function isHexColor(value: unknown): value is string {
    return typeof value === 'string' && HEX_COLOR.test(value)
}

// WCAG's relative luminance: 0 for black, 1 for white
function luminance(color: string): number {
    const [red, green, blue] = [1, 3, 5].map((start) => {
        const channel = parseInt(color.slice(start, start + 2), 16) / 255
        return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** Black or white, whichever has more contrast on this color */
export function numberColor(fill: string): '#000000' | '#ffffff' {
    const light = luminance(fill)
    const contrastWithBlack = (light + 0.05) / 0.05
    const contrastWithWhite = 1.05 / (light + 0.05)
    return contrastWithBlack >= contrastWithWhite ? '#000000' : '#ffffff'
}

// The map's own colors, the same in light and dark mode

/** Around where a stamp or copy will land */
export const LANDING_COLOR = '#ffffff'
/** The same when it would cover part of something else, and for tiles that would be off the map */
export const REPLACE_COLOR = '#ffb020'
/** Whatever is about to be erased, deleted, or cut off by a resize */
export const REMOVAL_COLOR = '#ff4d4d'

export const MAP_BACKGROUND = '#000000'
export const GRID_LINE_COLOR = '#5b5f66'
