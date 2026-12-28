import type { MeasureLabel } from './map-labels'

/** Oxanium has no ∞, so that comes from the second one */
export const MAP_FONT = "'Oxanium Variable', 'Site Infinity'"
export const MAP_FONT_WEIGHT = 700
/** Zone labels are spaced out, by this share of their font size */
export const ZONE_LETTER_SPACING = 0.08

const SAMPLE_SIZE = 100
let context: CanvasRenderingContext2D | null | undefined

/** Measures map text with the browser's own text engine. Only right once the map's font has loaded */
export const measureLabel: MeasureLabel = ({ kind, text, size }) => {
    context ??= document.createElement('canvas').getContext('2d')
    if (!context) return 0
    context.font = `${MAP_FONT_WEIGHT} ${SAMPLE_SIZE}px ${MAP_FONT}`
    const measured = context.measureText(text)
    if (kind === 'number') {
        // Only the digits themselves, since the blank space around them doesn't need to fit
        const { actualBoundingBoxLeft, actualBoundingBoxRight } = measured
        return (
            ((actualBoundingBoxLeft + actualBoundingBoxRight) / SAMPLE_SIZE) *
            size
        )
    }
    const spacing = text.length * ZONE_LETTER_SPACING
    return (measured.width / SAMPLE_SIZE + spacing) * size
}
