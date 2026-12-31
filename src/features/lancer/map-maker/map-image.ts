import { exportFontCss } from './export-fonts'
import { mapBitmap } from './map-canvas'
import { mapDrawing, type Shape } from './map-drawing'
import { gridFor, type MapContent } from './map-state'
import { baselineOffset, loadMapFont, measureLabel } from './measure-label'
import type { ExportSettings } from './page-settings'
import { mapSvg } from './map-svg'

function textIn(shapes: readonly Shape[]): string {
    return shapes
        .flatMap((shape) => (shape.type === 'text' ? [shape.text] : []))
        .join('')
}

/** An image of the whole map, without anything only the page shows. Fails if it can't be made */
export async function mapImage(
    map: MapContent,
    { format, transparentBackground, ...layers }: ExportSettings,
    tileSize: number,
    signal: AbortSignal,
): Promise<Blob> {
    // Text is measured and drawn with it, so it has to be there first
    if (layers.labels || layers.objectNames) await loadMapFont()
    signal.throwIfAborted()
    const shapes = mapDrawing(map, layers, measureLabel, baselineOffset())
    const background = transparentBackground ? null : map.colors.background
    const size = gridFor(map.grid).pixelSize(tileSize)
    if (format === 'svg') {
        const svg = mapSvg(
            size,
            background,
            shapes,
            await exportFontCss(textIn(shapes)),
        )
        return new Blob([svg], { type: 'image/svg+xml' })
    }
    return mapBitmap(
        size,
        background,
        shapes,
        tileSize,
        `image/${format}`,
        signal,
    )
}
