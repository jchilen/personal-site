import type { CSSProperties } from 'react'
import { numberColor } from './palette'

// The page's own lines over the map, like the selection and the guide. They're black or white,
// whichever a number on that background would be, with an edge in the other so they show over any fill.
// Both are set once, around everything that's drawn over a map

export const MAP_LINE = 'var(--map-line)'
export const MAP_LINE_EDGE = 'var(--map-line-edge)'

export function mapLineStyle(
    background: string,
): CSSProperties & Record<'--map-line' | '--map-line-edge', string> {
    const line = numberColor(background)
    return {
        '--map-line': line,
        '--map-line-edge': line === '#ffffff' ? '#000000' : '#ffffff',
    }
}
