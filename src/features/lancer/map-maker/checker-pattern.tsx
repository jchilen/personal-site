import { CHECKER_COLORS } from './palette'

/** The checkerboard behind a see-through color, to fill a shape with by its `id` */
export function CheckerPattern({
    id,
    size,
}: {
    id: string
    /** The side of one square */
    size: number
}) {
    const [dark, light] = CHECKER_COLORS
    return (
        <pattern
            id={id}
            width={2 * size}
            height={2 * size}
            patternUnits="userSpaceOnUse"
        >
            <rect width={2 * size} height={2 * size} fill={dark} />
            <rect x={size} width={size} height={size} fill={light} />
            <rect y={size} width={size} height={size} fill={light} />
        </pattern>
    )
}
