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

// A saved color is lowercase text, like #137ece. One that isn't solid ends with its opacity, as in
// #137ece80, always a whole percent. So one color is only ever written one way, and comparing the text
// compares both

const HEX_COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i

/** True for a color written like #137ece or #137ece80 */
export function isHexColor(value: unknown): value is string {
    return typeof value === 'string' && HEX_COLOR.test(value)
}

/** From 0 to 1, in whole percents */
export function opacityOf(color: string): number {
    if (color.length < 9) return 1
    return Math.round((parseInt(color.slice(7), 16) / 255) * 100) / 100
}

/** The color without its opacity */
export function solidColor(color: string): string {
    return color.slice(0, 7)
}

export function withOpacity(color: string, opacity: number): string {
    const solid = solidColor(color)
    if (opacity >= 1) return solid
    const alpha = Math.round(opacity * 255)
    return solid + alpha.toString(16).padStart(2, '0')
}

/** The one way a color is saved */
export function cleanColor(color: string): string {
    return withOpacity(color.toLowerCase(), opacityOf(color))
}

/** What was picked: a solid color, an opacity from 0 to 1, or both. The rest stays as it was */
export type ColorChange = { color?: string; opacity?: number }

export function recolor(
    before: string,
    { color = before, opacity = opacityOf(before) }: ColorChange,
): string {
    return cleanColor(withOpacity(color, opacity))
}

type Rgb = readonly number[]

function rgbOf(color: string): Rgb {
    return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))
}

/** What a color looks like over another */
function over(below: Rgb, color: string): Rgb {
    const opacity = opacityOf(color)
    return rgbOf(color).map(
        (channel, i) => channel * opacity + below[i] * (1 - opacity),
    )
}

/** How much light a channel gives off, from 0 to 1 */
function linear(value: number): number {
    const channel = value / 255
    return channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4
}

// WCAG's relative luminance: 0 for black, 1 for white
function luminance(color: Rgb): number {
    const [red, green, blue] = color.map(linear)
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrasts(color: Rgb): { black: number; white: number } {
    const light = luminance(color)
    return { black: (light + 0.05) / 0.05, white: 1.05 / (light + 0.05) }
}

/** WCAG's contrast between two solid colors, from 1 up to 21 */
export function contrastBetween(a: string, b: string): number {
    const [dark, light] = [a, b]
        .map((color) => luminance(rgbOf(color)))
        .sort((one, other) => one - other)
    return (light + 0.05) / (dark + 0.05)
}

// Björn Ottosson's OKLab, where colors that look equally different are about equally far apart
function oklab(color: Rgb): Rgb {
    const [r, g, b] = color.map(linear)
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
}

/** How different two colors look: 0 for the same, and 1 for black and white */
function colorDistance(a: Rgb, b: Rgb): number {
    const [one, other] = [oklab(a), oklab(b)]
    return Math.hypot(...one.map((value, i) => value - other[i]))
}

/** A solid color with some of another one in it: 0 for none, and 1 for only the other */
export function mixColors(color: string, other: string, share: number): string {
    return `#${over(rgbOf(color), withOpacity(other, share))
        .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
        .join('')}`
}

// WCAG's least for large text
const READABLE_CONTRAST = 3

/**
 * Black or white, whichever has more contrast on an object of this color. The zones over it, lowest
 * first, only change that if the number would be hard to read, so a faint one never does. A see-through
 * object shows the map's background, and if that's see-through too, black behind it
 */
export function numberColor(
    fill: string,
    zones: readonly string[] = [],
    background: string = MAP_BACKGROUND,
): '#000000' | '#ffffff' {
    const behind = over(rgbOf(MAP_BACKGROUND), background)
    const object = over(behind, fill)
    const shown = contrasts(zones.reduce(over, object))
    const { black, white } = contrasts(object)
    const best = black >= white ? 'black' : 'white'
    const other = best === 'black' ? 'white' : 'black'
    const pick = shown[best] >= READABLE_CONTRAST ? best : other
    return pick === 'black' ? '#000000' : '#ffffff'
}

// The map's own colors, the same in light and dark mode

/** For a copy's tiles that would be off the map, and around where something would be replaced */
export const WARNING_COLOR = '#ffb020'
// Instead of it, where it would be hard to tell from what it's drawn on. Not white, which means a clear
// spot, or red, which means off the map
const OTHER_WARNING_COLORS = ['#8ea2ff', '#29e0ff'] as const
/** An object or background closer to the warning color than this is too much like it */
const TOO_CLOSE = 0.14

/**
 * The color that stands out for a whole preview, from everything in it: the object being placed, the ones
 * it would replace, and the map's background
 */
export function warningColor(
    fills: Iterable<string>,
    background: string,
): string {
    const behind = over(rgbOf(MAP_BACKGROUND), background)
    const shown = [behind, ...[...new Set(fills)].map((f) => over(behind, f))]
    const closest = (color: string): number =>
        Math.min(...shown.map((other) => colorDistance(rgbOf(color), other)))
    if (closest(WARNING_COLOR) >= TOO_CLOSE) return WARNING_COLOR
    const [periwinkle, cyan] = OTHER_WARNING_COLORS
    return closest(cyan) > closest(periwinkle) ? cyan : periwinkle
}

/** Whatever is about to be erased, deleted, or cut off by a resize */
export const REMOVAL_COLOR = '#ff4d4d'

/** What a map's background and grid start out as. Each map can have its own */
export const MAP_BACKGROUND = '#000000'
export const GRID_LINE_COLOR = '#5b5f66'

/** The squares behind a color that isn't solid. Dark like the map, so a number on it stays readable */
export const CHECKER_COLORS = ['#000000', '#383838'] as const
