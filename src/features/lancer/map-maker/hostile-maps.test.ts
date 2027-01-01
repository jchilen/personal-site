import { afterEach, describe, expect, test, vi } from 'vitest'
import { cellId } from '@/lib/grid/cells'
import type { CellId } from '@/lib/grid/types'
import {
    HOSTILE_MAPS,
    HOSTILE_TYPES,
    saveWith,
    SCRIPT_NAMES,
    VALID_OBJECT_TYPES,
    VALID_SAVE,
    VALID_ZONE_TYPES,
} from './hostile-maps.fixture'
import { shapeFrom } from './custom-shapes'
import type { Heights } from './legend'
import { mapDrawing } from './map-drawing'
import { readSavedFile } from './map-file'
import { EMPTY_STATE, mapReducer, type MapAction } from './map-reducer'
import {
    gridFor,
    newMapDoc,
    type Border,
    type Height,
    type MapDoc,
    type NumberedHeight,
} from './map-state'
import { mapSvg } from './map-svg'
import { cleanName } from './names'
import { renumbered, type Merges } from './objects'
import { MAX_FILE_BYTES, parseFile, parseMap, toSaved } from './saved-map'
import { BUILT_IN_ZONE_IDS, customZoneKey } from './zones'

afterEach(() => void vi.restoreAllMocks())

const asFile = (content: BlobPart): File => new File([content], 'map.json')

describe('hostile files', () => {
    test('the valid one they’re all made from does load', () => {
        expect(parseMap(saveWith({})).doc).toBeDefined()
    })

    test.each(HOSTILE_MAPS)('%s is rejected, quietly', (_, text) => {
        const logs = (['log', 'warn', 'error'] as const).map((level) =>
            vi.spyOn(console, level),
        )
        expect(parseMap(text)).toEqual({ problem: 'notAMap' })
        for (const log of logs) expect(log).not.toHaveBeenCalled()
        // Nothing got into what every object shares
        expect(Object.keys(Object.prototype)).toEqual([])
        expect('a' in {}).toBe(false)
    })

    test('the object types and custom zones they’re made from do load', () => {
        expect(parseFile(JSON.stringify(VALID_OBJECT_TYPES)).kind).toBe(
            'objectTypes',
        )
        expect(parseFile(JSON.stringify(VALID_ZONE_TYPES)).kind).toBe(
            'customZones',
        )
    })

    test.each(HOSTILE_TYPES)('%s is rejected, quietly', (_, text) => {
        const logs = (['log', 'warn', 'error'] as const).map((level) =>
            vi.spyOn(console, level),
        )
        expect(parseFile(text)).toEqual({ kind: 'notOurs' })
        for (const log of logs) expect(log).not.toHaveBeenCalled()
        expect(Object.keys(Object.prototype)).toEqual([])
        expect('a' in {}).toBe(false)
    })

    test('a file that’s too large is never read', async () => {
        const file = asFile(' '.repeat(10_000_000))
        const reads = (['text', 'arrayBuffer', 'stream'] as const).map((way) =>
            vi.spyOn(file, way),
        )
        expect(await readSavedFile(file)).toEqual({ kind: 'tooLarge' })
        for (const read of reads) expect(read).not.toHaveBeenCalled()
    })

    test('the limit is exact', async () => {
        const text = saveWith({})
        const full = text.padEnd(MAX_FILE_BYTES)
        expect((await readSavedFile(asFile(full))).kind).toBe('map')
        expect((await readSavedFile(asFile(`${full} `))).kind).toBe('tooLarge')
    })

    test('a picture renamed to .json, and text in a broken encoding', async () => {
        const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0])
        expect(await readSavedFile(asFile(png))).toEqual({ kind: 'notOurs' })
        const [before, after] = saveWith({ name: 'a#b' }).split('#b')
        const broken = new Blob([before, new Uint8Array([0xff]), 'b', after])
        expect(await readSavedFile(new File([broken], 'map.json'))).toEqual({
            kind: 'notOurs',
        })
    })
})

describe('emoji in names', () => {
    test('a family survives typing, saving and loading', () => {
        const family = '👨\u200d👩\u200d👧\u200d👦 ❤\ufe0f'
        const name = cleanName(family, 30)
        const { doc } = parseMap(
            saveWith({ name, zones: [[`custom:#ff8800:${name}`, ['0,0']]] }),
        )
        expect(doc?.name).toBe(family)
        expect([...(doc?.zones.keys() ?? [])]).toEqual([
            `custom:#ff8800:${family}`,
        ])
    })
})

describe('names that look like code', () => {
    test.each(SCRIPT_NAMES)('%s is only ever text', (name) => {
        const { doc } = parseMap(
            saveWith({
                name,
                tiles: [
                    [
                        '4,3',
                        {
                            color: '#137ece',
                            height: 2,
                            lastNumber: 2,
                            name,
                            object: 1,
                        },
                    ],
                ],
                zones: [[`custom:#ff8800:${name}`, ['0,0', '1,0', '2,0']]],
            }),
        )
        if (!doc) throw new Error('Expected a map')
        expect(doc.name).toBe(name)
        const layers = {
            gridLines: true,
            borders: true,
            zones: true,
            labels: true,
            objectNames: true,
        }
        const svg = mapSvg(
            { width: 650, height: 462 },
            doc.colors.background,
            mapDrawing(doc, layers, () => 10, 0),
            '',
        )
        // Every tag is one the page writes, with only the attributes it writes
        const tags = svg.match(/<[^>]*>/g) ?? []
        const parts = tags.map((tag) => tag.replace(/"[^"]*"/g, '""'))
        for (const part of parts) {
            expect(part).toMatch(
                /^<\/?(svg|defs|clipPath|path|rect|text)( [a-zA-Z-]+="")*\/?>$/,
            )
            expect(part).not.toMatch(/ on|href|src/i)
        }
        // A number, the object's name and the zone's label, with no tags of their own
        expect(svg.match(/<text[ >]/g)).toHaveLength(3)
    })
})

/** The same numbers each run, so a failure can be run again */
function randomFrom(seed: number): () => number {
    let state = seed
    return () => {
        // The mulberry32 generator
        state = (state + 0x6d2b79f5) | 0
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
    }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

// The rules again, written separately and as plainly as possible, to check the loader against
const HIDDEN =
    // eslint-disable-next-line no-control-regex -- These are what it looks for
    /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]|\p{Variation_Selector}/u

const FAMILY = '👩\u200d👧'
const HEART = '❤\ufe0f'

function isObject(value: unknown): value is Record<string, unknown> {
    return Object.prototype.toString.call(value) === '[object Object]'
}
function whole(value: unknown, min: number, max: number): boolean {
    return (
        Number.isInteger(value) && Number(value) >= min && Number(value) <= max
    )
}
function goodName(value: unknown, max: number, canBeEmpty: boolean): boolean {
    if (typeof value !== 'string') return false
    // The emoji below are the only place for the characters that join and color them
    if (HIDDEN.test(value.replaceAll(FAMILY, '').replaceAll(HEART, '')))
        return false
    const { length } = value.trim().normalize('NFC')
    return length <= max && (canBeEmpty || length > 0)
}
// How each whole percent under 100 is written
const ALPHAS = Array.from({ length: 100 }, (_, percent) =>
    Math.round((percent * 255) / 100)
        .toString(16)
        .padStart(2, '0'),
)
const goodColor = (value: unknown): boolean =>
    typeof value === 'string' &&
    /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(value) &&
    (value.length === 7 || ALPHAS.includes(value.slice(7).toLowerCase()))
const goodNumber = (value: unknown): boolean =>
    value === 'half' ||
    value === 'negativeHalf' ||
    whole(value, 1, 99) ||
    whole(value, -99, -1)
function goodBorder(value: unknown): boolean {
    return (
        isObject(value) &&
        ['solid', 'dashed', 'double'].some((it) => it === value.style) &&
        ['S', 'M', 'L'].some((it) => it === value.thickness) &&
        (value.color === undefined || goodColor(value.color))
    )
}
function goodFill(value: unknown): value is Record<string, unknown> {
    return (
        isObject(value) &&
        goodColor(value.color) &&
        goodNumber(value.lastNumber) &&
        (value.height === 'infinite' || value.height === value.lastNumber) &&
        (value.border === undefined || goodBorder(value.border)) &&
        (value.name === undefined || goodName(value.name, 30, true))
    )
}
const goodSize = (size: unknown): boolean =>
    size === undefined || whole(size, 1, 5)
function goodShape(value: unknown): boolean {
    if (!isObject(value) || !isList(value.cells)) return false
    const { kind, cells } = value
    if (kind !== 'hex' && kind !== 'square') return false
    if (!whole(cells.length, 1, 100) || !allDifferent(cells)) return false
    if (
        !cells.every((id) => /^(0|-?[1-9]\d?),(0|-?[1-9]\d?)$/.test(String(id)))
    )
        return false
    if (!cells.every((id) => typeof id === 'string')) return false
    const isHex = kind === 'hex'
    const tiles = cells.map((id) => {
        const [col, y] = String(id).split(',').map(Number)
        return { x: isHex && y % 2 !== 0 ? col + 0.5 : col, y }
    })
    const isNear = tiles.every(({ x, y }) => {
        const [across, down] = [Math.abs(x), Math.abs(y)]
        // Each row down or up also gets you half a hex across
        const steps = isHex
            ? down + Math.max(0, across - down / 2)
            : Math.max(across, down)
        return steps <= 25
    })
    return isNear && inOnePiece(tiles, isHex)
}
const goodType = (type: unknown): boolean =>
    goodFill(type) &&
    (type.shape === undefined || goodShape(type.shape)) &&
    (type.rotation === undefined ||
        (whole(type.rotation, 1, 359) &&
            (Number(type.rotation) % 60 === 0 ||
                Number(type.rotation) % 90 === 0))) &&
    (type.footprint === 'custom'
        ? type.shape !== undefined
        : whole(type.footprint, 1, 5))
function allDifferent(values: readonly unknown[]): boolean {
    return new Set(values).size === values.length
}
const isList = (value: unknown): value is unknown[] => Array.isArray(value)
const isPair = (entry: unknown): entry is [unknown, unknown] =>
    isList(entry) && entry.length === 2
type Fill = Record<string, unknown>

type Spot = { x: number; y: number }

/** Goes through it from one of its tiles, which has to reach the rest */
function inOnePiece(tiles: readonly Spot[], isHex: boolean): boolean {
    const [first, ...others] = tiles
    const reached = [first]
    for (const tile of reached) {
        for (const other of others) {
            if (reached.includes(other)) continue
            const across = Math.abs(tile.x - other.x)
            const down = Math.abs(tile.y - other.y)
            const touches =
                (down === 0 && across === 1) ||
                (down === 1 && across === (isHex ? 0.5 : 0))
            if (touches) reached.push(other)
        }
    }
    return reached.length === tiles.length
}

function goodObjects(
    tiles: [unknown, unknown][],
    isHex: boolean,
    tileCount: number,
): boolean {
    const objects = new Map<unknown, { x: number; y: number; fill: Fill }[]>()
    for (const [id, fill] of tiles) {
        if (!isObject(fill)) return false
        const [col, y] = String(id).split(',').map(Number)
        // A hex map's odd rows are half a tile to the right
        const x = isHex && y % 2 === 1 ? col + 0.5 : col
        const tile = { x, y, fill }
        objects.set(fill.object, [...(objects.get(fill.object) ?? []), tile])
    }
    return [...objects].every(([object, [first, ...others]]) => {
        if (!whole(object, 1, tileCount)) return false
        if (![undefined, true].some((it) => it === first.fill.stamped))
            return false
        const goodAnchor = ({ fill }: { fill: Fill }): boolean =>
            fill.anchor === undefined ||
            (fill.anchor === true && fill.stamped === true)
        const look = ({ fill }: { fill: Fill }): string => {
            const { border } = fill
            const line = isObject(border)
                ? [border.style, border.thickness, border.color]
                : []
            return [fill.color, fill.height, fill.stamped, ...line]
                .join()
                .toLowerCase()
        }
        return (
            inOnePiece([first, ...others], isHex) &&
            [first, ...others].every(
                (tile) => look(tile) === look(first) && goodAnchor(tile),
            )
        )
    })
}
function followsTheRules(save: unknown): boolean {
    if (!isObject(save) || save.version !== 8) return false
    if (/"(__proto__|constructor|prototype)":/.test(JSON.stringify(save)))
        return false
    const { grid, colors, tiles, zones, legend } = save
    const { customZoneTypes, zoneStampSizes } = save
    if (!goodName(save.name, 40, true) || !isObject(grid)) return false
    if (!isObject(colors)) return false
    if (!goodColor(colors.background) || !goodColor(colors.grid)) return false
    const { kind, cols, rows } = grid
    if (kind !== 'hex' && kind !== 'square') return false
    if (!whole(cols, 1, 50) || !whole(rows, 1, 50)) return false
    const isOnMap = (id: unknown): boolean => {
        if (
            typeof id !== 'string' ||
            !/^(-1|0|[1-9]\d?),(0|[1-9]\d?)$/.test(id)
        )
            return false
        const [col, row] = id.split(',').map(Number)
        if (row >= Number(rows)) return false
        // A hex map's even rows end in half a hex, and its odd rows start with one
        const hasHalves = kind === 'hex'
        const first = hasHalves && row % 2 === 1 ? -1 : 0
        const last = Number(cols) - (hasHalves && row % 2 === 0 ? 0 : 1)
        return col >= first && col <= last
    }
    const goodIds = (types: unknown[]): boolean => {
        const ids = types.map((type) => (isObject(type) ? type.id : null))
        return (
            allDifferent(ids) &&
            ids.every(
                (id) => typeof id === 'string' && /^[\w-]{1,64}$/.test(id),
            )
        )
    }
    // Two spellings of one name are one zone
    const sameWay = (key: unknown): string =>
        String(key)
            .normalize('NFC')
            .replace(/^(custom:#[0-9a-f]+:)\s+/, '$1')
            .trimEnd()
    if (!isList(tiles) || !tiles.every(isPair)) return false
    if (!isList(zones) || !zones.every(isPair) || zones.length > 32)
        return false
    if (!isList(legend) || legend.length > 100) return false
    if (!isList(customZoneTypes) || customZoneTypes.length > 24) return false
    return (
        tiles.every(
            ([id, fill]) =>
                isOnMap(id) && goodFill(fill) && goodSize(fill.footprint),
        ) &&
        allDifferent(tiles.map(([id]) => id)) &&
        goodObjects(
            tiles,
            kind === 'hex',
            // A hex map's rows each have one more, from the two halves
            (Number(cols) + (kind === 'hex' ? 1 : 0)) * Number(rows),
        ) &&
        zones.every(([key, cells]) => {
            if (typeof key !== 'string' || !isList(cells)) return false
            const custom = /^custom:(#[0-9a-f]+):([^]*)$/.exec(key)
            return (
                (custom
                    ? goodColor(custom[1]) && goodName(custom[2], 30, false)
                    : BUILT_IN_ZONE_IDS.some((id) => id === key)) &&
                cells.length > 0 &&
                cells.every(isOnMap) &&
                allDifferent(cells)
            )
        }) &&
        allDifferent(zones.map(([key]) => sameWay(key))) &&
        goodIds(legend) &&
        legend.every(goodType) &&
        goodIds(customZoneTypes) &&
        customZoneTypes.every(
            (type) =>
                isObject(type) &&
                goodName(type.name, 30, false) &&
                goodColor(type.color) &&
                whole(type.stampSize, 1, 5),
        ) &&
        isObject(zoneStampSizes) &&
        BUILT_IN_ZONE_IDS.every(
            (id) =>
                zoneStampSizes[id] === undefined ||
                whole(zoneStampSizes[id], 1, 5),
        )
    )
}

function typesFollowTheRules(save: unknown): boolean {
    if (!isObject(save) || !whole(save.version, 1, 4) || !isList(save.types))
        return false
    if (/"(__proto__|constructor|prototype)":/.test(JSON.stringify(save)))
        return false
    if (save.kind === 'object-types')
        return save.types.length <= 100 && save.types.every(goodType)
    return (
        save.kind === 'custom-zones' &&
        save.types.length <= 24 &&
        save.types.every(
            (type) =>
                isObject(type) &&
                goodName(type.name, 30, false) &&
                goodColor(type.color) &&
                whole(type.stampSize, 1, 5),
        )
    )
}

// Some fit somewhere, so changed maps aren't all broken the same way
const VALUES: readonly Json[] = [
    null,
    true,
    false,
    0,
    1,
    2,
    5,
    6,
    50,
    60,
    90,
    360,
    51,
    99,
    100,
    -1,
    1.5,
    1e308,
    '',
    'half',
    'infinite',
    'solid',
    'dashed',
    'L',
    'hex',
    'square',
    'EZ',
    'XZ',
    'Fire',
    '0,0',
    '1,0',
    '-1,1',
    '6,0',
    '9,9',
    '#ff8800',
    '#FF8800',
    'red',
    'custom:#ff8800:Fire',
    'custom:#ff8800:',
    'a\u202eb',
    'a\u200b',
    FAMILY,
    HEART,
    `${HEART}\u200d`,
    'a\ufe0f',
    ' Hab ',
    'a'.repeat(31),
    '3',
    '<script>',
    [],
    {},
    ['0,0'],
    ['0,0', '0,0'],
    { EZ: 3 },
    { EZ: 9 },
]
const KEYS = [
    'border',
    'name',
    'rotation',
    'id',
    'color',
    'extra',
    '__proto__',
    'constructor',
    'EZ',
]

/** Changes one random thing somewhere in it */
function mutate(root: Json, random: () => number): Json {
    const pick = <T>(list: readonly T[]): T =>
        list[Math.floor(random() * list.length)]
    const anything = (): Json => structuredClone(pick(VALUES))
    const holders: (Json[] | { [key: string]: Json })[] = []
    const visit = (value: Json): void => {
        if (typeof value !== 'object' || value === null) return
        holders.push(value)
        Object.values(value).forEach(visit)
    }
    visit(root)
    if (holders.length === 0) return anything()
    const holder = pick(holders)
    const key = pick(Object.keys(holder))
    if (Array.isArray(holder)) {
        const at = Number(key ?? 0)
        const change = pick(['set', 'remove', 'repeat', 'add'])
        if (change === 'set') holder[at] = anything()
        if (change === 'remove') holder.splice(at, 1)
        if (change === 'repeat')
            holder.push(structuredClone(holder[at] ?? null))
        if (change === 'add') holder.push(anything())
        return root
    }
    if (key === undefined || random() < 0.15) {
        // Added the way JSON.parse does, so `__proto__` is an ordinary key
        Object.defineProperty(holder, pick(KEYS), {
            value: anything(),
            configurable: true,
            enumerable: true,
            writable: true,
        })
    } else if (random() < 0.2) delete holder[key]
    else holder[key] = anything()
    return root
}

describe('thousands of random changes', () => {
    test('the loader accepts exactly the maps that follow the rules', () => {
        const random = randomFrom(20261229)
        let accepted = 0
        for (let run = 0; run < 20_000; run++) {
            let save: Json = JSON.parse(JSON.stringify(VALID_SAVE))
            const changes = 1 + Math.floor(random() * 3)
            for (let i = 0; i < changes; i++) save = mutate(save, random)
            const text = JSON.stringify(save)
            const { doc } = parseMap(text)
            const input: unknown = JSON.parse(text)
            // An older version has its own rules, so only what comes out of it is checked
            const isOlder = isObject(input) && whole(input.version, 1, 7)
            if (!isOlder && (doc !== undefined) !== followsTheRules(input))
                throw new Error(`${doc ? 'Accepted' : 'Rejected'}: ${text}`)
            if (!doc) continue
            accepted++
            const saved = JSON.stringify(toSaved(doc))
            expect(followsTheRules(JSON.parse(saved))).toBe(true)
            expect(parseMap(saved).doc).toEqual({
                ...doc,
                tiles: renumbered(doc.grid, doc.tiles),
            })
        }
        // Both answers come up often enough to mean something
        expect(accepted).toBeGreaterThan(1000)
        expect(accepted).toBeLessThan(19_000)
    })

    test.each([
        ['object types', VALID_OBJECT_TYPES],
        ['custom zones', VALID_ZONE_TYPES],
    ])(
        'a file of %s is accepted exactly when it follows the rules',
        (_, valid) => {
            const random = randomFrom(5)
            let accepted = 0
            for (let run = 0; run < 5000; run++) {
                let save: Json = JSON.parse(JSON.stringify(valid))
                const changes = 1 + Math.floor(random() * 2)
                for (let i = 0; i < changes; i++) save = mutate(save, random)
                const text = JSON.stringify(save)
                const file = parseFile(text)
                const isAccepted =
                    file.kind === 'objectTypes' || file.kind === 'customZones'
                const input: unknown = JSON.parse(text)
                const isNewer = isObject(input) && whole(input.version, 4, 1e9)
                if (!isNewer && isAccepted !== typesFollowTheRules(input))
                    throw new Error(
                        `${isAccepted ? 'Accepted' : 'Rejected'}: ${text}`,
                    )
                if (isAccepted) accepted++
            }
            expect(accepted).toBeGreaterThan(250)
            expect(accepted).toBeLessThan(4750)
        },
    )

    test('changing the text itself never breaks the loader', () => {
        const random = randomFrom(7)
        const text = saveWith({})
        for (let run = 0; run < 10_000; run++) {
            const at = Math.floor(random() * text.length)
            const length = Math.floor(random() * 5)
            const added = String.fromCharCode(Math.floor(random() * 0x300))
            const changed = text.slice(0, at) + added + text.slice(at + length)
            const { doc } = parseMap(changed)
            if (
                doc &&
                !followsTheRules(JSON.parse(JSON.stringify(toSaved(doc))))
            )
                throw new Error(`Accepted: ${changed}`)
        }
    })
})

describe('what the page makes itself', () => {
    // Autosave goes through the same checks, so rejecting any of these would lose someone's map
    test('always loads again, whatever was done', () => {
        const random = randomFrom(42)
        const pick = <T>(list: readonly T[]): T =>
            list[Math.floor(random() * list.length)]
        const typed = [
            'Hab',
            ' Fire ',
            'a\u202eb',
            '👩\u200d🚀 crew',
            'é'.repeat(50),
            '\u0958'.repeat(30),
            '🔥'.repeat(30),
            '\u200b',
            '<script>',
            '\0',
        ]
        const name = (): string => cleanName(pick(typed), 30).trim()
        const zoneName = (): string => name() || 'Custom'
        const color = (): string =>
            pick(['#137ece', '#FF8800', '#00ff00', '#abcdef'])
        const heights: Height[] = [
            'negativeHalf',
            -1,
            -7,
            -99,
            'half',
            1,
            7,
            99,
            'infinite',
        ]
        const heightOf = (): Heights => {
            const height = pick(heights)
            return {
                height,
                lastNumber:
                    height === 'infinite'
                        ? pick<NumberedHeight>(['half', 3, -3])
                        : height,
            }
        }
        for (let run = 0; run < 60; run++) {
            const grid = {
                kind: pick(['hex', 'square'] as const),
                cols: 1 + Math.floor(random() * 12),
                rows: 1 + Math.floor(random() * 12),
            }
            let state = {
                ...EMPTY_STATE,
                doc: newMapDoc(grid) as MapDoc | null,
            }
            for (let step = 0; step < 150; step++) {
                const doc = state.doc
                if (!doc) throw new Error('Expected a map')
                const all = gridFor(doc.grid).cells.map(cellId)
                const cells: CellId[] = [pick(all), pick(all), '90,90']
                const custom = () => ({ name: zoneName(), color: color() })
                const zone = pick([
                    pick(BUILT_IN_ZONE_IDS),
                    customZoneKey(custom()),
                    ...doc.zones.keys(),
                ])
                const border = pick<Border | undefined>([
                    undefined,
                    { style: 'dashed', thickness: 'S' },
                    { style: 'double', thickness: 'L', color: color() },
                ])
                const fill = {
                    color: color(),
                    ...heightOf(),
                    name: name(),
                    border,
                }
                const id = crypto.randomUUID()
                const action = pick<() => MapAction>([
                    () => ({
                        type: 'paintTiles',
                        cells,
                        fill,
                        merges: pick<Merges>(['none', 'drawn', 'all']),
                    }),
                    () => ({
                        type: 'paintTiles',
                        cells,
                        fill: { ...fill, footprint: pick([1, 5]) },
                        stamped: true,
                        anchor: pick([undefined, ...cells]),
                    }),
                    () => ({ type: 'eraseTiles', cells }),
                    () => ({
                        type: 'editTiles',
                        cells,
                        changes: { name: name() },
                    }),
                    () => ({ type: 'editTiles', cells, changes: { border } }),
                    () => ({
                        type: 'editHeights',
                        edits: [{ cells, ...heightOf() }],
                    }),
                    () => ({ type: 'paintZone', zone, cells }),
                    () => ({ type: 'eraseZone', zone, cells }),
                    () => ({
                        type: 'editZone',
                        zone,
                        cells,
                        changes: custom(),
                    }),
                    () => ({
                        type: 'resize',
                        change: {
                            top: pick([0, 1, -1]),
                            bottom: 0,
                            left: pick([0, 2]),
                            right: pick([0, -1]),
                            shift: 'left',
                        },
                    }),
                    () => ({
                        type: 'addLegendType',
                        legendType: {
                            ...fill,
                            id,
                            footprint: 2,
                        },
                    }),
                    () => ({
                        type: 'addLegendType',
                        legendType: {
                            ...fill,
                            id,
                            footprint: 'custom',
                            shape: shapeFrom('hex', ['3,3', '4,3', '3,4']),
                        },
                    }),
                    () => ({
                        type: 'addCustomZoneType',
                        zoneType: { ...custom(), id, stampSize: 4 },
                    }),
                    () => ({
                        type: 'editMapColors',
                        changes: {
                            [pick(['background', 'grid'])]: {
                                color: color(),
                                opacity: pick([0, 0.33, 1]),
                            },
                        },
                    }),
                    () => ({
                        type: 'renameMap',
                        name: cleanName(pick(typed), 40).trim(),
                    }),
                    () => ({ type: 'undo' }),
                    () => ({ type: 'redo' }),
                ])()
                state = mapReducer(state, action)
            }
            const { doc } = state
            if (!doc) throw new Error('Expected a map')
            const again = parseMap(JSON.stringify(toSaved(doc)))
            expect(again.problem).toBeUndefined()
            expect(again.doc?.tiles).toEqual(renumbered(doc.grid, doc.tiles))
            expect(again.doc?.zones).toEqual(doc.zones)
        }
    })

    test('even past the most types and zones there can be', () => {
        let state = mapReducer(EMPTY_STATE, {
            type: 'newMap',
            grid: { kind: 'square', cols: 5, rows: 5 },
        })
        for (let i = 0; i < 150; i++) {
            const custom = { name: `Zone ${i}`, color: '#ff8800' }
            for (const action of [
                {
                    type: 'addLegendType',
                    legendType: {
                        id: `new-${i}`,
                        color: '#ff8800',
                        height: 1,
                        lastNumber: 1,
                        footprint: 1,
                    },
                },
                {
                    type: 'addCustomZoneType',
                    zoneType: { id: `${i}`, ...custom, stampSize: 1 },
                },
                {
                    type: 'paintZone',
                    zone: customZoneKey(custom),
                    cells: ['0,0', '1,1'],
                },
            ] satisfies MapAction[])
                state = mapReducer(state, action)
        }
        const { doc } = state
        if (!doc) throw new Error('Expected a map')
        expect(doc.legend).toHaveLength(100)
        expect(doc.customZoneTypes).toHaveLength(24)
        expect(doc.zones.size).toBe(32)
        // Renaming part of a zone would split it into two, so that does nothing now
        const first = customZoneKey({ name: 'Zone 0', color: '#ff8800' })
        const split = mapReducer(state, {
            type: 'editZone',
            zone: first,
            cells: ['1,1'],
            changes: { name: 'Part' },
        })
        expect(split.doc?.zones).toEqual(doc.zones)
        expect(parseMap(JSON.stringify(toSaved(doc))).doc).toEqual(doc)
    })
})
