import type { CSSProperties } from 'react'
import { lineColor } from './palette'

// The page's own lines over the map, like the selection and the guide. They're black or white,
// whichever shows up on the map's background, with an edge in the other so they show over any fill.
// Both are set once, around everything that's drawn over a map

export const MAP_LINE = 'var(--map-line)'
export const MAP_LINE_EDGE = 'var(--map-line-edge)'

export function mapLineStyle(
    background: string,
): CSSProperties & Record<'--map-line' | '--map-line-edge', string> {
    const line = lineColor(background)
    return {
        '--map-line': line,
        '--map-line-edge': line === '#ffffff' ? '#000000' : '#ffffff',
    }
}
