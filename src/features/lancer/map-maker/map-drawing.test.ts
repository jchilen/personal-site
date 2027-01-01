import { describe, expect, test } from 'vitest'
import type { CellId } from '@/lib/grid/types'
import { mapObjects, zoneAreas } from './derive'
import { mapDrawing, type Shape } from './map-drawing'
import { mapLabels, type MapLabel } from './map-labels'
import { gridFor, newMapDoc, type Border, type MapDoc } from './map-state'
import { mapSvg } from './map-svg'
import type { ExportLayers } from './page-settings'
import { GRID_LINE_COLOR } from './palette'
import { customZoneKey } from './zones'

const FIRE = customZoneKey({ name: 'A<b>&"', color: '#ff8800' })
const MAP: MapDoc = {
    ...newMapDoc({ kind: 'square', cols: 4, rows: 3 }),
    tiles: new Map([
        [
            '0,0',
            {
                color: '#137ece',
                height: 2,
                lastNumber: 2,
                name: 'R&D',
                object: 1,
            },
        ],
    ]),
    zones: new Map([[FIRE, new Set<CellId>(['2,1', '3,1'])]]),
}
const ALL: ExportLayers = {
    gridLines: true,
    borders: true,
    zones: true,
    labels: true,
    objectNames: false,
}

function draw(layers: Partial<ExportLayers>) {
    return mapDrawing(
        MAP,
        { ...ALL, ...layers },
        ({ text, size }) => text.length * size,
        0.25,
    )
}
const textIn = (layers: Partial<ExportLayers>): string[] =>
    draw(layers).flatMap((shape) => (shape.type === 'text' ? shape.text : []))
const colorsIn = (layers: Partial<ExportLayers>): unknown[] =>
    draw(layers).flatMap((shape) =>
        shape.type === 'path' ? [shape.fill, shape.stroke?.color] : [],
    )

describe('mapDrawing', () => {
    test('draws objects, grid lines, zones and labels', () => {
        expect(textIn({})).toEqual(['2', 'A<B>&"'])
        expect(colorsIn({})).toEqual(
            expect.arrayContaining(['#137ece', GRID_LINE_COLOR, '#ff8800']),
        )
    })

    test('each switch leaves out its own layer', () => {
        expect(textIn({ labels: false })).toEqual([])
        expect(textIn({ objectNames: true })).toEqual(['2', 'R&D', 'A<B>&"'])
        expect(textIn({ labels: false, objectNames: true })).toEqual(['R&D'])
        expect(colorsIn({ gridLines: false })).not.toContain(GRID_LINE_COLOR)
        expect(colorsIn({ zones: false })).not.toContain('#ff8800')
    })

    test('two objects that touch have a line between them, over the fills and under the text', () => {
        const look = { color: '#137ece', height: 2, lastNumber: 2 } as const
        const map: MapDoc = {
            ...MAP,
            tiles: new Map([
                ['0,0', { ...look, object: 1 }],
                ['1,0', { ...look, object: 2 }],
            ]),
            zones: new Map([['EZ', new Set<CellId>(['0,0'])]]),
        }
        const shapes = (layers: Partial<ExportLayers>) =>
            mapDrawing(map, { ...ALL, ...layers }, () => 10, 0)
        const isLine = (shape: Shape): boolean =>
            shape.type === 'path' && shape.path === 'M100 0L100 100'
        const all = shapes({})
        const line = all.findIndex(isLine)
        expect(all[line]).toMatchObject({ stroke: { color: '#000000' } })
        const under = all.slice(0, line)
        expect(under.every(({ type }) => type === 'path')).toBe(true)
        const fills = (list: readonly Shape[]): number =>
            list.filter((shape) => shape.type === 'path' && shape.fill).length
        expect(fills(under)).toBe(3)
        expect(fills(all)).toBe(3)
        expect(under.some((shape) => 'clip' in shape)).toBe(false)
        expect(shapes({ borders: false }).some(isLine)).toBe(false)
        expect(shapes({ gridLines: false, zones: false }).some(isLine)).toBe(
            true,
        )
    })

    test('borders are in the image, in their own color, until they’re left out', () => {
        const look = { color: '#804020', height: 2, lastNumber: 2 } as const
        const mapWith = (border: Border): MapDoc => ({
            ...MAP,
            tiles: new Map([['0,0', { ...look, border, object: 1 }]]),
            zones: new Map(),
        })
        const strokes = (border: Border, layers: Partial<ExportLayers> = {}) =>
            mapDrawing(
                mapWith(border),
                { ...ALL, gridLines: false, ...layers },
                () => 10,
                0,
            ).flatMap((shape) =>
                shape.type === 'path' && shape.stroke
                    ? [{ ...shape.stroke, opacity: shape.opacity }]
                    : [],
            )
        for (const thickness of ['S', 'M', 'L'] as const) {
            expect(strokes({ style: 'solid', thickness })).toHaveLength(1)
            expect(strokes({ style: 'double', thickness })).toHaveLength(2)
            const [dashed] = strokes({ style: 'dashed', thickness })
            expect(dashed.dash?.on).toBeGreaterThan(0)
            expect(dashed.color).toBe('#402010')
        }
        const color = '#ffffff80'
        const picked: Border = { style: 'solid', thickness: 'M', color }
        expect(strokes(picked)).toEqual([
            { color: '#ffffff', width: 10, opacity: 0.5 },
        ])
        expect(strokes(picked, { borders: false })).toEqual([])
    })

    test('without zones, their labels go too, and numbers stay', () => {
        expect(textIn({ zones: false })).toEqual(['2'])
    })

    test('text sits on its baseline', () => {
        const number = draw({}).find((shape) => shape.type === 'text')
        // Height 2 in the middle of the first tile, at 41% of its size
        expect(number).toMatchObject({ x: 50, y: 50 + 0.25 * 41, size: 41 })
    })
})

test.each([
    { labels: true, objectNames: false },
    { labels: true, objectNames: true },
    { labels: false, objectNames: true },
    { labels: false, objectNames: false },
])(
    'text is where the map shows it, labels: $labels, names: $objectNames',
    (shown) => {
        const measure = ({
            text,
            size,
        }: Pick<MapLabel, 'text' | 'size'>): number => text.length * size
        const cells: CellId[] = ['0,0', '1,0', '0,1', '1,1']
        const map: MapDoc = {
            ...MAP,
            tiles: new Map(
                cells.map((id) => [
                    id,
                    {
                        color: '#137ece',
                        height: 2,
                        lastNumber: 2,
                        name: 'Hab',
                        object: 1,
                    },
                ]),
            ),
            zones: new Map(
                (['EZ', 'softCover', FIRE] as const).map((zone) => [
                    zone,
                    new Set(cells),
                ]),
            ),
        }
        const things = { objects: mapObjects(map), areas: zoneAreas(map) }
        const onMap = mapLabels(gridFor(map.grid), things, 100, measure, shown)
        const drawn = mapDrawing(map, { ...ALL, ...shown }, measure, 0).flatMap(
            (shape) =>
                shape.type === 'text'
                    ? [[shape.text, shape.x, shape.y, shape.size]]
                    : [],
        )
        expect(drawn.sort()).toEqual(
            onMap.map(({ text, x, y, size }) => [text, x, y, size]).sort(),
        )
    },
)

test('names have the same outline as zone labels, and numbers have none', () => {
    const outlines = draw({ objectNames: true }).flatMap((shape) =>
        shape.type === 'text' ? shape.outlineWidth / shape.size : [],
    )
    expect(outlines).toEqual([0, 0.25, 0.25])
})

describe('mapSvg', () => {
    const svg = mapSvg(
        { width: 400, height: 300 },
        '#000000',
        draw({}),
        '@font-face{}',
    )

    test('is the size of the map', () => {
        expect(svg).toMatch(
            /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="400" height="300" viewBox="0 0 400 300"/,
        )
    })

    test('escapes what people typed', () => {
        expect(svg).toContain('>A&lt;B&gt;&amp;&quot;</text>')
        expect(svg).not.toContain('<B>')
    })

    test('clips each zone to its own shape', () => {
        expect(svg.match(/<clipPath id="zone-1"/g)).toHaveLength(1)
        expect(svg).toContain('clip-path="url(#zone-1)"')
    })

    test('has fonts only when it’s given some', () => {
        expect(svg).toContain('<style>@font-face{}</style>')
        expect(mapSvg({ width: 1, height: 1 }, null, [], '')).not.toContain(
            '<style',
        )
    })
})

describe('opacity', () => {
    const smoke = customZoneKey({ name: 'Smoke', color: '#88888880' })
    const map: MapDoc = {
        ...MAP,
        tiles: new Map([
            [
                '0,0',
                { color: '#137ece40', height: 2, lastNumber: 2, object: 1 },
            ],
        ]),
        zones: new Map([
            ['EZ', new Set<CellId>(['0,0'])],
            [smoke, new Set<CellId>(['0,0'])],
        ]),
    }
    const shapes = mapDrawing(map, ALL, ({ text }) => text.length, 0)

    test('only the insides of objects and zones have it', () => {
        const fills = shapes.flatMap((shape) =>
            shape.type === 'path' && shape.fill
                ? [[shape.fill, shape.opacity]]
                : [],
        )
        expect(fills).toEqual([
            ['#137ece', 0.25],
            ['#65ad61', 0.1],
            ['#888888', 0.5],
        ])
        const text = shapes.flatMap((shape) =>
            shape.type === 'text' ? [shape.color] : [],
        )
        expect(text.sort()).toEqual(['#65ad61', '#888888', '#ffffff'])
    })

    test('every fill is under every number and zone outline', () => {
        const isFill = (shape: (typeof shapes)[number]): boolean =>
            shape.type === 'path' && shape.fill !== undefined
        const firstOther = shapes.findIndex(
            (shape) =>
                shape.type === 'text' ||
                (shape.type === 'path' && shape.clip !== undefined),
        )
        expect(shapes.slice(firstOther).some(isFill)).toBe(false)
    })

    test('an SVG has it as fill-opacity, and none on what’s solid', () => {
        const svg = mapSvg({ width: 400, height: 300 }, '#000000', shapes, '')
        expect(svg).toMatch(/fill="#137ece"[^>]* fill-opacity="0.25"/)
        expect(svg).toMatch(/fill="#888888"[^>]* fill-opacity="0.5"/)
        expect(svg).not.toMatch(/#[0-9a-f]{8}/)
        const solid = mapSvg(
            { width: 400, height: 300 },
            '#000000',
            draw({}),
            '',
        )
        expect(solid).toMatch(/fill="#137ece" fill-rule="evenodd"\/>/)
    })
})

describe('map colors', () => {
    const size = { width: 400, height: 300 }
    const gridOf = (grid: string) =>
        mapDrawing(
            { ...MAP, colors: { ...MAP.colors, grid } },
            ALL,
            () => 10,
            0,
        ).filter((shape) => shape.type === 'path' && shape.stroke?.width === 1)

    test('the grid lines have the map’s color and opacity', () => {
        expect(gridOf('#ff0000')).toEqual([
            {
                type: 'path',
                path: expect.any(String),
                stroke: { color: '#ff0000', width: 1 },
            },
        ])
        expect(gridOf('#ff000080')).toEqual([
            expect.objectContaining({ opacity: 0.5 }),
        ])
    })

    test('an SVG’s background can be any color, see-through, or left out', () => {
        expect(mapSvg(size, '#f5f0e6', [], '')).toContain(
            '<rect width="400" height="300" fill="#f5f0e6"/>',
        )
        expect(mapSvg(size, '#f5f0e680', [], '')).toContain(
            'fill="#f5f0e6" fill-opacity="0.5"/>',
        )
        expect(mapSvg(size, null, [], '')).not.toContain('<rect')
    })
})
