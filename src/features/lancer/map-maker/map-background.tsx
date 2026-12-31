import { useId } from 'react'
import type { Size } from '@/lib/grid/types'
import { CheckerPattern } from './checker-pattern'
import { opacityOf, solidColor } from './palette'

// In map pixels: five to a tile, so they're still squares with the whole map in view
const SQUARE = 20

/** What the map is drawn on, over a checkerboard if it isn't solid */
export function MapBackground({ size, color }: { size: Size; color: string }) {
    const checker = useId()
    const opacity = opacityOf(color)
    return (
        <>
            {opacity < 1 && (
                <>
                    <CheckerPattern id={checker} size={SQUARE} />
                    <rect
                        {...size}
                        fill={`url(#${checker})`}
                        data-testid="map-checkerboard"
                    />
                </>
            )}
            <rect
                {...size}
                fill={solidColor(color)}
                fillOpacity={opacity}
                data-testid="map-background"
            />
        </>
    )
}
