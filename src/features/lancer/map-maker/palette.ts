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

/** The map's own colors, the same in light and dark mode */
export const MAP_BACKGROUND = '#000000'
export const GRID_LINE_COLOR = '#5b5f66'
