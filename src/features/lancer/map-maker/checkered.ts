import type { CSSProperties } from 'react'
import { CHECKER_COLORS, opacityOf } from './palette'

/** The side of a checkerboard square, in pixels */
export const CHECKER_SIZE = 4

/** A CSS background of a color, or fading to another, over a checkerboard if it isn't solid */
export function checkered(
    color: string,
    { to = color }: { to?: string } = {},
): CSSProperties {
    if (opacityOf(color) === 1) return { background: color }
    const [dark, light] = CHECKER_COLORS
    const size = `${2 * CHECKER_SIZE}px`
    return {
        background: `linear-gradient(to right, ${color}, ${to}), repeating-conic-gradient(${light} 0 25%, ${dark} 0 50%) 0 0 / ${size} ${size}`,
    }
}
