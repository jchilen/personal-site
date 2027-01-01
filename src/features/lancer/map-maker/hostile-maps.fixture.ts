// Map files made to break the page, for the unit tests and the browser tests. Every one has to be
// rejected whole. Only test files import this

const TILE = { color: '#137ece', height: 2, lastNumber: 2 }
const BORDER = { style: 'double', thickness: 'M', color: '#0a3f6780' }
const OBJECT_TYPE = { ...TILE, footprint: 2, border: BORDER }
const SHAPE = { kind: 'hex', cells: ['0,-1', '0,0', '1,0', '0,1'] }
const CUSTOM_TYPE = { ...TILE, footprint: 'custom', shape: SHAPE }
const LEGEND_TYPE = { id: 'a', ...OBJECT_TYPE }
const CUSTOM_ZONE = { name: 'Fire', color: '#ff88001a', stampSize: 3 }
const ZONE_TYPE = { id: 'z', ...CUSTOM_ZONE }

/** A save with some of everything, which loads */
export const VALID_SAVE = {
    version: 8,
    name: 'Frontiers',
    grid: { kind: 'hex', cols: 6, rows: 5 },
    colors: { background: '#f5f0e6', grid: '#5b5f6680' },
    tiles: [
        ['0,0', { ...TILE, name: 'Crate', footprint: 1, object: 1 }],
        ['1,0', { ...TILE, object: 1 }],
        // It touches the other one and looks the same
        [
            '0,1',
            { ...TILE, object: 2, border: BORDER, stamped: true, anchor: true },
        ],
        [
            '-1,1',
            {
                color: '#00ff0080',
                height: 'infinite',
                lastNumber: 'half',
                object: 3,
            },
        ],
    ],
    zones: [
        ['EZ', ['0,0', '1,0']],
        ['custom:#ff88001a:Fire', ['2,2']],
    ],
    legend: [
        { ...LEGEND_TYPE, name: 'Hab' },
        { id: 'b', ...CUSTOM_TYPE, rotation: 120 },
        // Kept while another footprint is picked
        { id: 'c', ...OBJECT_TYPE, shape: { ...SHAPE, kind: 'square' } },
    ],
    customZoneTypes: [ZONE_TYPE],
    zoneStampSizes: { EZ: 4 },
}

type Changes = Record<string, unknown>

const shapeWith = (changes: Changes): Changes => ({
    footprint: 'custom',
    shape: { ...SHAPE, ...changes },
})

/** What each bad footprint tries, for the types in a map and in a file of their own */
const BAD_SHAPES: readonly (readonly [string, Changes])[] = [
    ['a custom footprint without its shape', { footprint: 'custom' }],
    ['another word for a footprint', { footprint: 'toString' }],
    ...[null, 7, 'hex', [], {}].map(
        (shape) =>
            [
                `the shape ${JSON.stringify(shape)}`,
                { footprint: 'custom', shape },
            ] as const,
    ),
    // Even while another footprint is picked
    ['a broken shape that’s not in use', { footprint: 2, shape: {} }],
    ...[0, 45, 360, -60, 60.5, '60', null, [60]].map(
        (rotation) =>
            [
                `a rotation of ${JSON.stringify(rotation)}`,
                { rotation },
            ] as const,
    ),
    ['a shape for an unknown grid', shapeWith({ kind: 'triangle' })],
    ['a shape with no tiles', shapeWith({ cells: [] })],
    ['a shape whose tiles are text', shapeWith({ cells: '0,0' })],
    ['a shape in two pieces', shapeWith({ cells: ['0,0', '2,0'] })],
    ['a shape with a tile twice', shapeWith({ cells: ['0,0', '0,0'] })],
    [
        'a shape of 101 tiles',
        shapeWith({
            kind: 'square',
            cells: Array.from(
                { length: 101 },
                (_, i) => `${i % 11},${Math.floor(i / 11)}`,
            ),
        }),
    ],
    [
        'a shape of 100,000 tiles',
        shapeWith({ cells: Array(100_000).fill('0,0') }),
    ],
    [
        'a shape that goes too far out',
        shapeWith({ cells: Array.from({ length: 27 }, (_, i) => `${i},0`) }),
    ],
    ...[
        '99,99',
        '100,0',
        '99999999,0',
        '1.5,0',
        '01,0',
        '-0,0',
        '1e0,0',
        '0, 0',
        '0',
        '',
        '__proto__',
        0,
        null,
        [0, 0],
    ].map(
        (cell) =>
            [
                `a shape with a tile at ${JSON.stringify(cell)}`,
                shapeWith({ cells: ['0,0', cell] }),
            ] as const,
    ),
]

/** The valid save with some fields replaced, as a file's text */
export function saveWith(changes: Changes): string {
    return JSON.stringify({ ...VALID_SAVE, ...changes })
}
const withGrid = (changes: Changes): string =>
    saveWith({ grid: { ...VALID_SAVE.grid, ...changes }, tiles: [], zones: [] })
const withColors = (changes: Changes): string =>
    saveWith({ colors: { ...VALID_SAVE.colors, ...changes } })
const withTile = (changes: Changes): string =>
    saveWith({ tiles: [['0,0', { ...TILE, object: 1, ...changes }]] })
const withTileAt = (id: unknown): string =>
    saveWith({ tiles: [[id, { ...TILE, object: 1 }]] })
const withType = (changes: Changes): string =>
    saveWith({ legend: [{ ...LEGEND_TYPE, ...changes }] })
const withZoneType = (changes: Changes): string =>
    saveWith({ customZoneTypes: [{ ...ZONE_TYPE, ...changes }] })
const withZone = (key: unknown, cells: unknown): string =>
    saveWith({ zones: [[key, cells]] })

/** Puts text into a file as it is, for what JSON.stringify can't write */
function raw(text: string, from: string, to: string): string {
    if (!text.includes(from)) throw new Error(`Nothing to replace: ${from}`)
    return text.replace(from, to)
}

const valid = JSON.stringify(VALID_SAVE)
const URL_COLOR = 'red;background:url(https://example.com/x)'

/** What each file tries, and its text */
export const HOSTILE_MAPS: readonly (readonly [string, string])[] = [
    // Not maps at all
    ['an empty file', ''],
    ['only spaces', '  \n '],
    ['half a file', valid.slice(0, valid.length / 2)],
    ['two maps in a row', valid + valid],
    ['a script', 'alert(1)'],
    ['null', 'null'],
    ['a list', '[]'],
    ['text', '"map"'],
    ['a number', '3'],
    ['an empty object', '{}'],

    // Keys that could change how every object behaves
    ...['__proto__', 'constructor', 'prototype'].flatMap((key) =>
        (
            [
                ['the map', '{"version"', `{"${key}":{"a":1},"version"`],
                ['the grid', '{"kind"', `{"${key}":{"a":1},"kind"`],
                [
                    'the colors',
                    '{"background"',
                    `{"${key}":{"a":1},"background"`,
                ],
                ['a tile', '{"color"', `{"${key}":{"a":1},"color"`],
                ['the stamp sizes', '{"EZ"', `{"${key}":4,"EZ"`],
                [
                    'an unknown field',
                    '{"version"',
                    `{"extra":[{"deep":{"${key}":1}}],"version"`,
                ],
            ] as const
        ).map(
            ([where, from, to]) =>
                [`${key} in ${where}`, raw(valid, from, to)] as const,
        ),
    ),

    // Versions
    [
        'a see-through object from before there were any',
        saveWith({
            version: 4,
            tiles: [['0,0', { ...TILE, color: '#137ece80' }]],
            zones: [],
            customZoneTypes: [],
        }),
    ],
    [
        'a see-through zone from before they had an opacity',
        saveWith({
            version: 4,
            tiles: [],
            zones: [['custom:#ff880080:Fire', ['2,2']]],
            customZoneTypes: [],
        }),
    ],
    ...['3', 0, -1, 2.5, null, undefined, [3]].map(
        (version) =>
            [
                `version ${JSON.stringify(version)}`,
                saveWith({ version }),
            ] as const,
    ),

    // Every field missing, or something else. Text is a fine name, and 8 is this version
    ...Object.keys(VALID_SAVE).flatMap((key) =>
        [undefined, null, 8, true, 'text', [[]]].flatMap((value) =>
            (key === 'name' && value === 'text') ||
            (key === 'version' && value === 8)
                ? []
                : [
                      [
                          `${key} is ${JSON.stringify(value)}`,
                          saveWith({ [key]: value }),
                      ] as const,
                  ],
        ),
    ),

    // Objects, which are in one piece and look the same all over
    ...[undefined, null, 0, -1, 1.5, '1', [1], 99, 1e308].map(
        (object) =>
            [
                `object number ${JSON.stringify(object)}`,
                withTile({ object }),
            ] as const,
    ),
    [
        'an object in two pieces',
        saveWith({
            tiles: [
                ['0,0', { ...TILE, object: 1 }],
                ['3,0', { ...TILE, object: 1 }],
            ],
        }),
    ],
    [
        'an object in two colors',
        saveWith({
            tiles: [
                ['0,0', { ...TILE, object: 1 }],
                ['1,0', { ...TILE, color: '#ff0000', object: 1 }],
            ],
        }),
    ],
    [
        'an object with two heights',
        saveWith({
            tiles: [
                ['0,0', { ...TILE, object: 1 }],
                ['1,0', { ...TILE, height: 3, lastNumber: 3, object: 1 }],
            ],
        }),
    ],

    [
        'an object that’s half stamped',
        saveWith({
            tiles: [
                ['0,0', { ...TILE, object: 1, stamped: true }],
                ['1,0', { ...TILE, object: 1 }],
            ],
        }),
    ],
    ...[false, null, 0, 1, 'true', {}].map(
        (stamped) =>
            [
                `stamped as ${JSON.stringify(stamped)}`,
                withTile({ stamped }),
            ] as const,
    ),
    ['an anchor in something drawn', withTile({ anchor: true })],
    ...[false, null, 0, 1, 'true', {}].map(
        (anchor) =>
            [
                `anchor as ${JSON.stringify(anchor)}`,
                withTile({ stamped: true, anchor }),
            ] as const,
    ),
    [
        'an object with two borders',
        saveWith({
            tiles: [
                ['0,0', { ...TILE, object: 1, border: BORDER }],
                ['1,0', { ...TILE, object: 1 }],
            ],
        }),
    ],
    ...[
        null,
        'solid',
        [],
        {},
        { ...BORDER, style: 'none' },
        { ...BORDER, style: 'dotted' },
        { ...BORDER, style: undefined },
        { ...BORDER, thickness: 'XL' },
        { ...BORDER, thickness: 5 },
        { ...BORDER, color: null },
        { ...BORDER, color: URL_COLOR },
        { ...BORDER, color: '#fff' },
        { ...BORDER, color: '#ffffff81' },
    ].flatMap((border) => [
        [
            `an object with the border ${JSON.stringify(border)}`,
            withTile({ border }),
        ] as const,
        [
            `a type with the border ${JSON.stringify(border)}`,
            withType({ border }),
        ] as const,
    ]),

    // The grid
    ['a 51 × 51 map', withGrid({ cols: 51, rows: 51 })],
    ['a map with no rows', withGrid({ rows: 0 })],
    ['a negative width', withGrid({ cols: -5 })],
    ['a huge width', withGrid({ cols: 1e308 })],
    [
        'a width too big for a number',
        raw(withGrid({}), '"cols":6', '"cols":1e999'),
    ],
    ['half a column', withGrid({ cols: 4.5 })],
    ['a width as text', withGrid({ cols: '6' })],
    ['an unknown grid', withGrid({ kind: 'triangle' })],
    ['a grid named after a built-in', withGrid({ kind: 'toString' })],

    // The background and grid
    ...['background', 'grid'].flatMap((part) =>
        [URL_COLOR, '#fff', '#137eceff', '#137ece81', 7, null, undefined].map(
            (color) =>
                [
                    `${part} color ${JSON.stringify(color)}`,
                    withColors({ [part]: color }),
                ] as const,
        ),
    ),

    // Where tiles are
    ...[
        '6,5',
        '99999,0',
        '1.5,0',
        '01,0',
        '0, 0',
        '-1,0',
        '0',
        '',
        'NaN,0',
        '__proto__',
        '1e0,0',
    ].map((id) => [`a tile at "${id}"`, withTileAt(id)] as const),
    ['a tile at a number', withTileAt(0)],
    ['a tile at a list', withTileAt([0, 0])],
    [
        'a tile twice',
        saveWith({
            tiles: [
                ['0,0', TILE],
                ['0,0', TILE],
            ],
        }),
    ],
    ['a tile with a third part', saveWith({ tiles: [['0,0', TILE, 1]] })],
    ['a tile that’s null', saveWith({ tiles: [null] })],
    ['a tile that holds a list', saveWith({ tiles: [['0,0', []]] })],
    [
        '30,000 tiles',
        saveWith({
            tiles: Array.from({ length: 30_000 }, () => ['0,0', TILE]),
        }),
    ],
    [
        '100,000 tiles',
        saveWith({
            tiles: Array.from({ length: 100_000 }, () => ['0,0', TILE]),
        }),
    ],

    // What tiles hold
    ...[
        0,
        100,
        -100,
        2.5,
        -2.5,
        -0.5,
        1e308,
        '2',
        '−2',
        'NaN',
        'Infinity',
        null,
        true,
        [2],
    ].map(
        (height) =>
            [
                `height ${JSON.stringify(height)}`,
                withTile({ height, lastNumber: height }),
            ] as const,
    ),
    ['no height', withTile({ height: undefined })],
    ...[0, 100, -100, 'infinite', '7', null, undefined].map(
        (lastNumber) =>
            [
                `going back from ∞ to ${JSON.stringify(lastNumber)}`,
                withTile({ height: 'infinite', lastNumber }),
            ] as const,
    ),
    ['a height with another number to go back to', withTile({ lastNumber: 9 })],
    ...[
        URL_COLOR,
        'red',
        '#fff',
        '#137ecg',
        '#137ece;',
        '#137ece\n',
        ' #137ece',
        // Solid, and 50.6%. The page writes neither like that
        '#137eceff',
        '#137ece81',
        '#137ece8',
        'url(#a)',
        7,
        null,
    ].map(
        (color) =>
            [`color ${JSON.stringify(color)}`, withTile({ color })] as const,
    ),
    ...[0, 6, 1.5, '1', null].map(
        (footprint) =>
            [
                `footprint ${JSON.stringify(footprint)}`,
                withTile({ footprint }),
            ] as const,
    ),

    // Names
    ['a 5,000-character name', withType({ name: 'a'.repeat(5000) })],
    ['a 31-character type name', withType({ name: 'a'.repeat(31) })],
    ['a 41-character map name', saveWith({ name: 'a'.repeat(41) })],
    ['a 31-character zone name', withZoneType({ name: 'a'.repeat(31) })],
    ['a zone without a name', withZoneType({ name: ' ' })],
    ['a name that’s a number', withType({ name: 7 })],
    ['a name that’s null', withTile({ name: null })],
    ...(
        [
            ['a null character', '\0'],
            ['a line break', '\n'],
            ['a right-to-left override', '\u202e'],
            ['a left-to-right embedding', '\u202a'],
            ['a direction isolate', '\u2066'],
            ['the end of an isolate', '\u2069'],
            ['a zero-width space', '\u200b'],
            ['a zero-width joiner', '\u200d'],
            ['an emoji’s color mark', '\ufe0f'],
            ['a byte order mark', '\ufeff'],
            ['half an emoji', '\ud83d'],
        ] as const
    ).flatMap(
        ([what, character]) =>
            [
                [
                    `${what} in the map’s name`,
                    saveWith({ name: `a${character}b` }),
                ],
                [
                    `${what} at the end of a type’s name`,
                    withType({ name: `ab${character}` }),
                ],
                [
                    `${what} in a tile’s name`,
                    withTile({ name: `a${character}b` }),
                ],
                [
                    `${what} in a placed zone`,
                    withZone(`custom:#ff8800:a${character}b`, ['0,0']),
                ],
            ] as const,
    ),

    // Zones
    ...[
        'XZ',
        'toString',
        '__proto__',
        '',
        'custom:',
        'custom:red:Fire',
        'custom:#ff8800:',
        `custom:${URL_COLOR}:Fire`,
        `custom:#ff8800:${'a'.repeat(31)}`,
        5,
        null,
    ].map(
        (key) =>
            [`zone ${JSON.stringify(key)}`, withZone(key, ['0,0'])] as const,
    ),
    ['a zone off the map', withZone('EZ', ['0,0', '9,9'])],
    ['a zone with a tile twice', withZone('EZ', ['0,0', '0,0'])],
    ['a zone with no tiles', withZone('EZ', [])],
    ['a zone whose tiles are text', withZone('EZ', '0,0')],
    [
        'a zone twice',
        saveWith({
            zones: [
                ['EZ', ['0,0']],
                ['EZ', ['1,0']],
            ],
        }),
    ],
    [
        'a custom zone twice, one with its accent apart',
        saveWith({
            zones: [
                ['custom:#ff8800:é', ['0,0']],
                ['custom:#ff8800:e\u0301', ['1,0']],
            ],
        }),
    ],
    [
        'more zones than a map can have',
        saveWith({
            zones: Array.from({ length: 33 }, (_, i) => [
                `custom:#ff8800:${i}`,
                ['0,0'],
            ]),
        }),
    ],

    // The legend and zone types
    [
        'two legend types with one ID',
        saveWith({ legend: [LEGEND_TYPE, LEGEND_TYPE] }),
    ],
    [
        'two zone types with one ID',
        saveWith({ customZoneTypes: [ZONE_TYPE, ZONE_TYPE] }),
    ],
    ...['', 7, null, undefined, 'a b', '"><script>', 'a'.repeat(65)].map(
        (id) => [`ID ${JSON.stringify(id)}`, withType({ id })] as const,
    ),
    ['a legend type without a footprint', withType({ footprint: undefined })],
    ...BAD_SHAPES.map(
        ([title, changes]) => [title, withType(changes)] as const,
    ),
    ['a custom footprint on a tile', withTile(shapeWith({}))],
    [
        '101 legend types',
        saveWith({
            legend: Array.from({ length: 101 }, (_, i) => ({
                ...LEGEND_TYPE,
                id: `${i}`,
            })),
        }),
    ],
    [
        '25 zone types',
        saveWith({
            customZoneTypes: Array.from({ length: 25 }, (_, i) => ({
                ...ZONE_TYPE,
                id: `${i}`,
            })),
        }),
    ],
    [
        'a zone type with a color that loads a picture',
        withZoneType({ color: URL_COLOR }),
    ],
    ['stamp size 12', saveWith({ zoneStampSizes: { EZ: 12 } })],
    ['a stamp size as text', saveWith({ zoneStampSizes: { EZ: '4' } })],

    // Too much of it
    ['lists 100,000 deep', '['.repeat(100_000) + ']'.repeat(100_000)],
    [
        'objects 100,000 deep',
        '{"a":'.repeat(100_000) + '1' + '}'.repeat(100_000),
    ],
    [
        'an unknown field 5,000 deep',
        raw(
            valid,
            '{"version"',
            `{"extra":${'['.repeat(5000)}${']'.repeat(5000)},"version"`,
        ),
    ],
]

/** A file with only object types, which loads */
export const VALID_OBJECT_TYPES = {
    kind: 'object-types',
    version: 4,
    types: [{ ...OBJECT_TYPE, name: 'Hab' }, OBJECT_TYPE, CUSTOM_TYPE],
}

/** A file with only custom zones, which loads */
export const VALID_ZONE_TYPES = {
    kind: 'custom-zones',
    version: 4,
    types: [CUSTOM_ZONE],
}

/** What each file of object types or custom zones tries, and its text */
export const HOSTILE_TYPES: readonly (readonly [string, string])[] = [
    ...(
        [
            ['object types', VALID_OBJECT_TYPES, OBJECT_TYPE, 101],
            ['custom zones', VALID_ZONE_TYPES, CUSTOM_ZONE, 25],
        ] as const
    ).flatMap(([what, file, type, tooMany]) => {
        const text = JSON.stringify(file)
        const withFields = (changes: Changes): string =>
            JSON.stringify({ ...file, ...changes })
        const withOne = (changes: Changes): string =>
            withFields({ types: [type, { ...type, ...changes }] })
        return (
            [
                ['half a file', text.slice(0, text.length / 2)],
                ['two files in a row', text + text],
                ...['__proto__', 'constructor', 'prototype'].flatMap((key) => [
                    [
                        `${key} in the file`,
                        raw(text, '{"kind"', `{"${key}":{"a":1},"kind"`),
                    ],
                    [
                        `${key} in a type`,
                        raw(text, '[{', `[{"${key}":{"a":1},`),
                    ],
                ]),
                ...['1', 0, -1, 1.5, null, undefined].map((version) => [
                    `version ${JSON.stringify(version)}`,
                    withFields({ version }),
                ]),
                ['an unknown kind', withFields({ kind: 'toString' })],
                ['no kind', withFields({ kind: undefined })],
                ...[undefined, null, 7, 'text', {}, [null], [[]], [7]].map(
                    (types) => [
                        `types that are ${JSON.stringify(types)}`,
                        withFields({ types }),
                    ],
                ),
                [
                    `${tooMany} types`,
                    withFields({ types: Array(tooMany).fill(type) }),
                ],
                ['100,000 types', withFields({ types: Array(1e5).fill(type) })],
                ['a color that loads a picture', withOne({ color: URL_COLOR })],
                [
                    'an opacity the page never writes',
                    withOne({ color: '#137ece81' }),
                ],
                ['no color', withOne({ color: undefined })],
                ['a 31-character name', withOne({ name: 'a'.repeat(31) })],
                ['a name that’s a number', withOne({ name: 7 })],
                [
                    'a right-to-left override in a name',
                    withOne({ name: 'a\u202eb' }),
                ],
                [
                    'an unknown field 5,000 deep',
                    raw(
                        text,
                        '{"kind"',
                        `{"extra":${'['.repeat(5000)}${']'.repeat(5000)},"kind"`,
                    ),
                ],
            ] as [string, string][]
        ).map(([title, text]) => [`${what}: ${title}`, text] as const)
    }),
    ...(
        [
            ['height 100', { height: 100, lastNumber: 100 }],
            ['no height', { height: undefined }],
            [
                'going back from ∞ to ∞',
                { height: 'infinite', lastNumber: 'infinite' },
            ],
            ['no footprint', { footprint: undefined }],
            ['footprint 6', { footprint: 6 }],
            ...BAD_SHAPES,
        ] as const
    ).map(
        ([title, changes]) =>
            [
                `object types: ${title}`,
                JSON.stringify({
                    ...VALID_OBJECT_TYPES,
                    types: [{ ...OBJECT_TYPE, ...changes }],
                }),
            ] as const,
    ),
    ...(
        [
            ['no name', { name: undefined }],
            ['an empty name', { name: ' ' }],
            ['stamp size 12', { stampSize: 12 }],
        ] as const
    ).map(
        ([title, changes]) =>
            [
                `custom zones: ${title}`,
                JSON.stringify({
                    ...VALID_ZONE_TYPES,
                    types: [{ ...CUSTOM_ZONE, ...changes }],
                }),
            ] as const,
    ),
    [
        'object types in a file of custom zones',
        JSON.stringify({ ...VALID_OBJECT_TYPES, kind: 'custom-zones' }),
    ],
]

/** Names that would run as code if the page put them anywhere but in text. These load, as plain text */
export const SCRIPT_NAMES = [
    '<img src=x onerror=alert(1)>',
    '<script>alert(1)</script>',
    'javascript:alert(1)',
    '</text><script>alert(1)//',
    '"onload="alert(1)" x=\'',
    ']]>&lt;<!--${alert(1)}',
] as const
