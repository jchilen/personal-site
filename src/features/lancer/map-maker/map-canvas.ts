import type { Grid, Size } from '@/lib/grid/types'
import type { PathShape, Shape, TextShape } from './map-drawing'
import { EXPORT_TILE_SIZE } from './map-text'
import { MAP_FONT, MAP_FONT_WEIGHT } from './measure-label'
import { wholeCharacters } from './names'

// Every browser the site supports can make one this big, so smaller maps skip the check
const ALWAYS_FITS = 4096 * 4096

type Canvas = { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D }

function makeCanvas({ width, height }: Size): Canvas | null {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    return context && { canvas, context }
}

/** Gives back its memory now. Safari only has so much for every canvas together */
function release({ canvas }: Canvas): void {
    canvas.width = 0
    canvas.height = 0
}

/** Whether an empty canvas can be drawn on. Too big, it silently stays blank. Leaves it empty */
function holdsPixels({ canvas, context }: Canvas): boolean {
    const [x, y] = [canvas.width - 1, canvas.height - 1]
    context.fillRect(x, y, 1, 1)
    const [, , , alpha] = context.getImageData(x, y, 1, 1).data
    context.clearRect(x, y, 1, 1)
    return alpha === 255
}

function canMake(size: Size): boolean {
    if (size.width * size.height <= ALWAYS_FITS) return true
    const made = makeCanvas(size)
    if (!made) return false
    try {
        return holdsPixels(made)
    } catch {
        return false
    } finally {
        release(made)
    }
}

/**
 * The most pixels per tile an image of this map can have, up to the usual 100. A whole number, since
 * Foundry's grid size has to match it
 */
export function largestTileSize(
    grid: Pick<Grid, 'pixelSize'>,
    fits: (size: Size) => boolean = canMake,
): number {
    if (fits(grid.pixelSize(EXPORT_TILE_SIZE))) return EXPORT_TILE_SIZE
    let works = 1
    let fails = EXPORT_TILE_SIZE
    while (fails - works > 1) {
        const middle = Math.floor((works + fails) / 2)
        if (fits(grid.pixelSize(middle))) works = middle
        else fails = middle
    }
    return works
}

let webpWorks: boolean | undefined

/** Whether this browser can make WebP images. Safari can't, and gives a PNG without saying so */
export function canMakeWebp(): boolean {
    webpWorks ??=
        makeCanvas({ width: 1, height: 1 })
            ?.canvas.toDataURL('image/webp')
            .startsWith('data:image/webp') ?? false
    return webpWorks
}

function drawPath(context: CanvasRenderingContext2D, shape: PathShape): void {
    const { path, fill, stroke, opacity = 1, clip } = shape
    context.save()
    context.globalAlpha = opacity
    if (clip) context.clip(new Path2D(clip), 'evenodd')
    const outline = new Path2D(path)
    if (fill) {
        context.fillStyle = fill
        context.fill(outline, 'evenodd')
    }
    if (stroke) {
        context.strokeStyle = stroke.color
        context.lineWidth = stroke.width
        if (stroke.dash) {
            context.setLineDash([stroke.dash.on, stroke.dash.off])
            context.lineDashOffset = stroke.dash.offset
        }
        context.stroke(outline)
    }
    context.restore()
}

function drawText(context: CanvasRenderingContext2D, shape: TextShape): void {
    const { text, x, y, size, color, spacing, outlineWidth } = shape
    context.save()
    context.font = `${MAP_FONT_WEIGHT} ${size}px ${MAP_FONT}, sans-serif`
    const widthOf = (part: string): number => context.measureText(part).width
    // Letter by letter when they're spaced out, since Safari's canvas has no letter spacing
    const pieces = spacing === 0 ? [text] : wholeCharacters(text)
    const left = x - (widthOf(text) + spacing * pieces.length) / 2
    const placed = pieces.map((piece, i) => {
        // Measured together, since some pairs of letters sit closer than others
        const before = widthOf(pieces.slice(0, i + 1).join('')) - widthOf(piece)
        return { piece, x: left + before + spacing * i }
    })
    if (outlineWidth > 0) {
        context.strokeStyle = '#000000'
        context.lineWidth = outlineWidth
        context.lineJoin = 'round'
        for (const { piece, x: at } of placed) context.strokeText(piece, at, y)
    }
    context.fillStyle = color
    for (const { piece, x: at } of placed) context.fillText(piece, at, y)
    context.restore()
}

// Lossless WebP comes out larger than the PNG
const WEBP_QUALITY = 0.92

// Long enough that the pauses cost little, short enough that the page keeps responding
const MOST_WORK_MS = 40

/** Lets the page respond in the middle of long work */
function pause(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve))
}

/** A PNG or WebP image of these shapes. Fails if the browser can't make one */
export async function mapBitmap(
    size: Size,
    /** Null leaves it out */
    background: string | null,
    shapes: readonly Shape[],
    tileSize: number,
    type: 'image/png' | 'image/webp',
    signal: AbortSignal,
): Promise<Blob> {
    const made = makeCanvas(size)
    if (!made) throw new Error('No canvas')
    const { canvas, context } = made
    try {
        // Before drawing, since the image itself can be see-through anywhere
        if (!holdsPixels(made)) throw new Error('The canvas is blank')
        if (background !== null) {
            context.fillStyle = background
            context.fillRect(0, 0, size.width, size.height)
        }
        const scale = tileSize / EXPORT_TILE_SIZE
        context.scale(scale, scale)
        let started = performance.now()
        for (const shape of shapes) {
            if (performance.now() - started > MOST_WORK_MS) {
                await pause()
                signal.throwIfAborted()
                started = performance.now()
            }
            if (shape.type === 'text') drawText(context, shape)
            else drawPath(context, shape)
        }
        const blob = await new Promise<Blob | null>((resolve) =>
            // Only WebP has a quality. PNG never loses anything
            canvas.toBlob(resolve, type, WEBP_QUALITY),
        )
        if (blob?.type !== type) throw new Error(`No ${type} image`)
        return blob
    } finally {
        release(made)
    }
}
