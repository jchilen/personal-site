import type { MeasureLabel } from './map-labels'
import { wholeCharacters } from './names'

/** Oxanium has no ∞, so that comes from the second one */
export const MAP_FONT = "'Oxanium Variable', 'Site Infinity'"
export const MAP_FONT_WEIGHT = 700
/** Zone labels are spaced out, by this share of their font size */
export const ZONE_LETTER_SPACING = 0.08

const SAMPLE_SIZE = 100
let context: CanvasRenderingContext2D | null | undefined

const FONT_AT_SAMPLE_SIZE = `${MAP_FONT_WEIGHT} ${SAMPLE_SIZE}px ${MAP_FONT}`

/** Waits for the map's font. Without it, text is drawn and measured in the browser's own */
export async function loadMapFont(): Promise<void> {
    // A character from each file, since a font only downloads for text that needs it
    await document.fonts.load(FONT_AT_SAMPLE_SIZE, '1∞Ā').catch(() => {})
}

/**
 * From the middle of a line of text down to its baseline, as a share of the font size. It matches
 * dominant-baseline: central, which the page uses but not every image program knows
 */
export function baselineOffset(): number {
    context ??= document.createElement('canvas').getContext('2d')
    if (!context) return 0
    context.font = FONT_AT_SAMPLE_SIZE
    const { fontBoundingBoxAscent, fontBoundingBoxDescent } =
        context.measureText('1')
    return (fontBoundingBoxAscent - fontBoundingBoxDescent) / 2 / SAMPLE_SIZE
}

/** Measures map text with the browser's own text engine. Only right once the map's font has loaded */
export const measureLabel: MeasureLabel = ({ kind, text, size }) => {
    context ??= document.createElement('canvas').getContext('2d')
    if (!context) return 0
    context.font = FONT_AT_SAMPLE_SIZE
    const measured = context.measureText(text)
    if (kind === 'number') {
        // Only the digits themselves, since the blank space around them doesn't need to fit
        const { actualBoundingBoxLeft, actualBoundingBoxRight } = measured
        return (
            ((actualBoundingBoxLeft + actualBoundingBoxRight) / SAMPLE_SIZE) *
            size
        )
    }
    const spacing =
        kind === 'zone' ? wholeCharacters(text).length * ZONE_LETTER_SPACING : 0
    return (measured.width / SAMPLE_SIZE + spacing) * size
}
