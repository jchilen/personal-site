import type { Size } from '@/lib/grid/types'
import type { PathShape, Shape, TextShape } from './map-drawing'
import { MAP_FONT, MAP_FONT_WEIGHT } from './measure-label'
import { opacityOf, solidColor } from './palette'

type Attributes = Record<string, string | number | undefined>

function escapeXml(text: string): string {
    return text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
}

function element(name: string, attributes: Attributes, inside = ''): string {
    const text = Object.entries(attributes)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => {
            // Three decimals is far finer than a pixel
            const short =
                typeof value === 'number' ? Number(value.toFixed(3)) : value
            return ` ${key}="${escapeXml(String(short))}"`
        })
        .join('')
    return inside ? `<${name}${text}>${inside}</${name}>` : `<${name}${text}/>`
}

function pathElement(
    { path, fill, stroke, opacity }: PathShape,
    clipId: string | undefined,
): string {
    const dash = stroke?.dash
    return element('path', {
        d: path,
        fill: fill ?? 'none',
        'fill-rule': fill && 'evenodd',
        stroke: stroke?.color,
        'stroke-width': stroke?.width,
        'stroke-dasharray': dash && `${dash.on} ${dash.off}`,
        'stroke-dashoffset': dash?.offset,
        [fill ? 'fill-opacity' : 'opacity']: opacity,
        'clip-path': clipId && `url(#${clipId})`,
    })
}

function textElement(shape: TextShape): string {
    const { text, x, y, size, color, spacing, outlineWidth } = shape
    return element(
        'text',
        {
            x,
            y,
            fill: color,
            'font-size': size,
            ...(spacing > 0 && { 'letter-spacing': spacing }),
            ...(outlineWidth > 0 && {
                stroke: '#000000',
                'stroke-width': outlineWidth,
                'stroke-linejoin': 'round',
                'paint-order': 'stroke',
            }),
        },
        escapeXml(text),
    )
}

/** A whole SVG file. `fontCss` holds the fonts its text needs, so it looks the same anywhere */
export function mapSvg(
    { width, height }: Size,
    /** Null leaves it out */
    background: string | null,
    shapes: readonly Shape[],
    fontCss: string,
): string {
    const clips = [
        ...new Set(
            shapes.flatMap((shape) =>
                shape.type === 'path' && shape.clip ? [shape.clip] : [],
            ),
        ),
    ]
    const clipIds = new Map(clips.map((path, i) => [path, `zone-${i + 1}`]))
    const definitions = clips
        .map((path) =>
            element(
                'clipPath',
                { id: clipIds.get(path) },
                element('path', { d: path, 'clip-rule': 'evenodd' }),
            ),
        )
        .join('')
    const drawn = shapes
        .map((shape) =>
            shape.type === 'text'
                ? textElement(shape)
                : pathElement(shape, shape.clip && clipIds.get(shape.clip)),
        )
        .join('')
    return element(
        'svg',
        {
            xmlns: 'http://www.w3.org/2000/svg',
            width,
            height,
            viewBox: `0 0 ${width} ${height}`,
            'font-family': `${MAP_FONT}, sans-serif`,
            'font-weight': MAP_FONT_WEIGHT,
            'text-anchor': 'middle',
        },
        [
            fontCss && element('style', {}, fontCss),
            definitions && element('defs', {}, definitions),
            background !== null &&
                element('rect', {
                    width,
                    height,
                    fill: solidColor(background),
                    'fill-opacity':
                        opacityOf(background) < 1
                            ? opacityOf(background)
                            : undefined,
                }),
            drawn,
        ]
            .filter(Boolean)
            .join(''),
    )
}
