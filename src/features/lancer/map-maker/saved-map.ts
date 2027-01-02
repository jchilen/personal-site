import { cellId } from '@/lib/grid/cells'
import {
    FOOTPRINT_SIZES,
    type CellId,
    type FootprintSize,
} from '@/lib/grid/types'
import { isOneOf } from '@/lib/one-of'
import { MAX_SHAPE_TILES, shapeFrom, shapeProblem } from './custom-shapes'
import { MAX_NAME_LENGTH } from './legend'
import {
    BORDER_STYLES,
    BORDER_THICKNESSES,
    DEFAULT_MAP_COLORS,
    GRID_KINDS,
    gridFor,
    isHeight,
    isMapLength,
    MAX_CUSTOM_ZONE_TYPES,
    MAX_LEGEND_TYPES,
    MAX_MAP_NAME_LENGTH,
    MAX_PLACED_ZONES,
    UNTITLED,
    type Border,
    type CustomShape,
    type CustomZoneType,
    type GridSize,
    type LegendType,
    type MapColors,
    type MapDoc,
    type MapTemplates,
    type PlacedTile,
    type TileFill,
} from './map-state'
import { autoName, heightTitle } from './map-text'
import { hasHiddenCharacters } from './names'
import { numberByLook, objectGroups, renumbered } from './objects'
import { cleanColor, isHexColor, withOpacity } from './palette'
import {
    BUILT_IN_ZONE_IDS,
    customZoneKey,
    DEFAULT_ZONE_OPACITY,
    isBuiltInZone,
    parseCustomZoneKey,
    type ZoneKey,
} from './zones'

/**
 * The saved format's version. Autosave and downloaded map files use the same format. Each older
 * version has a migration below that turns it into the next one:
 * - 1: a stamped piece had its size as its name
 * - 2: every height has the number it goes back to from ∞, and stamped pieces have a footprint
 * - 3: the map has a name, for its files
 * - 4: heights can be below zero, which a page from before would call a broken file
 * - 5: colors can have an opacity. Before, every object was solid and every zone faint
 * - 6: the map has its own background and grid colors
 * - 7: object types have no `flipped`, which a page from before would call a broken file
 * - 8: objects have numbers, so two that look the same can touch. Before, those were one object. They
 *   can also have a border, a stamped one says so, and types can have a custom
 *   footprint and be turned
 */
export const SAVE_VERSION = 8

export type SavedMap = MapTemplates & {
    version: number
    name: string
    grid: GridSize
    colors: MapColors
    tiles: [CellId, PlacedTile][]
    zones: [ZoneKey, CellId[]][]
}

/** The map in a form JSON can hold, marked with the format's version */
export function toSaved(doc: MapDoc): SavedMap {
    return {
        version: SAVE_VERSION,
        name: doc.name,
        grid: doc.grid,
        colors: doc.colors,
        // From 1 again. Placing things leaves gaps, and files have no numbers past their tile count
        tiles: [...renumbered(doc.grid, doc.tiles)],
        zones: [...doc.zones].map(([zone, cells]) => [zone, [...cells]]),
        legend: doc.legend,
        customZoneTypes: doc.customZoneTypes,
        zoneStampSizes: doc.zoneStampSizes,
    }
}

/**
 * The version of files with only object types or only custom zones, which change apart from maps.
 * - 1: object types had a `flipped`, which is ignored
 * - 2: they don't
 * - 3: they can have a border, which a page from before would leave out
 * - 4: they can have a custom footprint, and be turned, which a page from before would call a broken file
 */
export const TYPES_VERSION = 4

// Without IDs, since each type gets a new one where it's loaded
export type ObjectType = Omit<LegendType, 'id'>
export type ZoneType = Omit<CustomZoneType, 'id'>

// Written in the file as its `kind`. A map has none
const TYPES_FILES = {
    'object-types': 'objectTypes',
    'custom-zones': 'customZones',
} as const
type SavedKind = keyof typeof TYPES_FILES

type SavedTypes = {
    kind: SavedKind
    version: number
    types: readonly (ObjectType | ZoneType)[]
}

/** The object types on their own, in a form JSON can hold */
export function toSavedObjectTypes({ legend }: MapTemplates): SavedTypes {
    return {
        kind: 'object-types',
        version: TYPES_VERSION,
        types: legend.map(
            ({
                name,
                color,
                height,
                lastNumber,
                footprint,
                shape,
                rotation,
                border,
            }) => ({
                name,
                color,
                height,
                lastNumber,
                footprint,
                shape,
                rotation,
                border,
            }),
        ),
    }
}

/** The custom zones on their own. The built-in ones are always there, so they aren't saved */
export function toSavedCustomZones({
    customZoneTypes,
}: MapTemplates): SavedTypes {
    return {
        kind: 'custom-zones',
        version: TYPES_VERSION,
        types: customZoneTypes.map(({ name, color, stampSize }) => ({
            name,
            color,
            stampSize,
        })),
    }
}

// Loading a file. It can come from anyone, and may be made to break the page, so nothing in it is
// trusted: one thing wrong rejects all of it, and what's right is copied out field by field

/** The largest file worth reading. The largest map the page can make is smaller (see the tests) */
export const MAX_FILE_BYTES = 2 * 1024 * 1024

export type LoadedMap =
    | { doc: MapDoc; problem?: undefined }
    | { doc?: undefined; problem: 'notAMap' | 'newerVersion' }

/** What a file from this page can hold: a whole map, or only the types to paint with */
export type FileKind = 'map' | 'objectTypes' | 'customZones'

/** What's in a file. `newerVersion` and `notOurs` can't be read any further */
export type LoadedFile =
    | { kind: 'map'; doc: MapDoc }
    | { kind: 'objectTypes'; types: readonly ObjectType[] }
    | { kind: 'customZones'; types: readonly ZoneType[] }
    | { kind: 'newerVersion'; of: FileKind }
    | { kind: 'notOurs' }
    | { kind: 'tooLarge' }

/** Stops reading the file. It never leaves this file */
class NotOurs extends Error {}

function check(isRight: boolean): asserts isRight {
    if (!isRight) throw new NotOurs()
}

/** An object from the file. Only `field` reads from it, and only a migration copies it whole */
type Fields = Readonly<Record<string, unknown>>

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** A value the object holds itself, never one that every object has, like `constructor` */
function field(fields: Fields, key: string): unknown {
    return Object.hasOwn(fields, key) ? fields[key] : undefined
}

const UNSAFE_KEYS: readonly string[] = ['__proto__', 'constructor', 'prototype']

// A map is 4 levels deep. The rest is room for a newer version, which gets its own message
const MAX_DEPTH = 10

/** Looks for keys no map has, all the way down, and for nesting that only an attack would have */
function checkKeys(value: unknown): void {
    // A list of what's left to look at, since calling itself on deep nesting would crash
    const left = [{ value, depth: 1 }]
    for (let next = left.pop(); next; next = left.pop()) {
        const { value: inside, depth } = next
        if (typeof inside !== 'object' || inside === null) continue
        check(depth <= MAX_DEPTH)
        if (!Array.isArray(inside)) {
            check(!UNSAFE_KEYS.some((key) => Object.hasOwn(inside, key)))
        }
        for (const child of Object.values(inside)) {
            left.push({ value: child, depth: depth + 1 })
        }
    }
}

// Migrations only move fields to where the next version has them. Whatever is wrong stays wrong, for
// the checks below to find

function changeEach(
    value: unknown,
    change: (item: unknown) => unknown,
): unknown {
    return Array.isArray(value) ? value.map(change) : value
}

/** What a tile and a legend type had in version 1, and the number to go back to from ∞ */
function fillFromVersion1(fill: Fields): Fields {
    const height = field(fill, 'height')
    return {
        color: field(fill, 'color'),
        height,
        lastNumber: height === 'infinite' ? 1 : height,
        name: field(fill, 'name'),
    }
}

function tileFromVersion1(entry: unknown): unknown {
    if (!Array.isArray(entry) || entry.length !== 2) return entry
    const [id, saved]: unknown[] = entry
    if (!isFields(saved)) return entry
    const fill = fillFromVersion1(saved)
    const { name, height } = fill
    const footprint = FOOTPRINT_SIZES.find(
        (size) =>
            isHeight(height) &&
            name === autoName({ height, footprint: size }) &&
            name !== heightTitle(height),
    )
    return [id, footprint ? { ...fill, name: undefined, footprint } : fill]
}

function legendTypeFromVersion1(type: unknown): unknown {
    if (!isFields(type)) return type
    return {
        ...fillFromVersion1(type),
        id: field(type, 'id'),
        footprint: field(type, 'footprint'),
    }
}

/** Everything a save has had since version 1 */
function commonFields(save: Fields): Fields {
    return {
        grid: field(save, 'grid'),
        tiles: field(save, 'tiles'),
        zones: field(save, 'zones'),
        legend: field(save, 'legend'),
        customZoneTypes: field(save, 'customZoneTypes'),
        zoneStampSizes: field(save, 'zoneStampSizes'),
    }
}

function fromVersion1(save: Fields): Fields {
    return {
        ...commonFields(save),
        version: 2,
        tiles: changeEach(field(save, 'tiles'), tileFromVersion1),
        legend: changeEach(field(save, 'legend'), legendTypeFromVersion1),
    }
}

// Older maps have no name
function fromVersion2(save: Fields): Fields {
    return { ...commonFields(save), version: 3, name: '' }
}

// Every height from before is still one
function fromVersion3(save: Fields): Fields {
    return { ...commonFields(save), version: 4, name: field(save, 'name') }
}

/** From before colors had an opacity. One that has it anyway is wrong, and null stays wrong */
function colorFromVersion4(color: unknown, opacity: number): string | null {
    return isHexColor(color) && color.length === 7
        ? withOpacity(color, opacity)
        : null
}

function withColorFromVersion4(item: unknown, opacity: number): unknown {
    if (!isFields(item)) return item
    return { ...item, color: colorFromVersion4(field(item, 'color'), opacity) }
}

function tileFromVersion4(entry: unknown): unknown {
    if (!Array.isArray(entry)) return entry
    const [id, fill, ...rest]: unknown[] = entry
    return [id, withColorFromVersion4(fill, 1), ...rest]
}

function zoneFromVersion4(entry: unknown): unknown {
    if (!Array.isArray(entry)) return entry
    const [key, ...rest]: unknown[] = entry
    const custom = typeof key === 'string' ? parseCustomZoneKey(key) : null
    if (!custom) return entry
    const color = colorFromVersion4(custom.color, DEFAULT_ZONE_OPACITY)
    return [color && customZoneKey({ ...custom, color }), ...rest]
}

function fromVersion4(save: Fields): Fields {
    return {
        ...commonFields(save),
        version: 5,
        name: field(save, 'name'),
        tiles: changeEach(field(save, 'tiles'), tileFromVersion4),
        zones: changeEach(field(save, 'zones'), zoneFromVersion4),
        legend: changeEach(field(save, 'legend'), (type) =>
            withColorFromVersion4(type, 1),
        ),
        customZoneTypes: changeEach(field(save, 'customZoneTypes'), (type) =>
            withColorFromVersion4(type, DEFAULT_ZONE_OPACITY),
        ),
    }
}

// Every map looked the same
function fromVersion5(save: Fields): Fields {
    return {
        ...commonFields(save),
        version: 6,
        name: field(save, 'name'),
        colors: DEFAULT_MAP_COLORS,
    }
}

// Object types had a `flipped`, which pointed the 3-hex triangle down. Nothing reads it now
function fromVersion6(save: Fields): Fields {
    return {
        ...commonFields(save),
        version: 7,
        name: field(save, 'name'),
        colors: field(save, 'colors'),
    }
}

// Which tiles are one object is worked out once they're read, in readTiles
function fromVersion7(save: Fields): Fields {
    return {
        ...commonFields(save),
        version: 8,
        name: field(save, 'name'),
        colors: field(save, 'colors'),
    }
}

/** Each step only knows the next version, so an old save goes through them all */
function toCurrentVersion(save: Fields): Fields {
    let current = save
    if (field(current, 'version') === 1) current = fromVersion1(current)
    if (field(current, 'version') === 2) current = fromVersion2(current)
    if (field(current, 'version') === 3) current = fromVersion3(current)
    if (field(current, 'version') === 4) current = fromVersion4(current)
    if (field(current, 'version') === 5) current = fromVersion5(current)
    if (field(current, 'version') === 6) current = fromVersion6(current)
    if (field(current, 'version') === 7) current = fromVersion7(current)
    return current
}

function readFields(value: unknown): Fields {
    check(isFields(value))
    return value
}

function readList(value: unknown, maxLength: number): readonly unknown[] {
    check(Array.isArray(value) && value.length <= maxLength)
    return value
}

function readName(value: unknown, maxLength: number): string {
    check(typeof value === 'string')
    // Checked before trimming, which would take some of these off the ends
    check(!hasHiddenCharacters(value))
    const name = value.trim().normalize('NFC')
    check(name.length <= maxLength)
    return name
}

function readColor(value: unknown): string {
    check(isHexColor(value))
    // Colors are compared as text, so only the one way to write each is right
    const color = cleanColor(value)
    check(color === value.toLowerCase())
    return color
}

// Whole numbers from -99 to 99, each written the only way the page writes it
const SHAPE_CELL = /^(0|-?[1-9]\d?),(0|-?[1-9]\d?)$/

function readShape(value: unknown): CustomShape {
    const saved = readFields(value)
    const kind = field(saved, 'kind')
    check(isOneOf(kind, GRID_KINDS))
    const ids = readList(field(saved, 'cells'), MAX_SHAPE_TILES).map((id) => {
        check(typeof id === 'string' && SHAPE_CELL.test(id))
        const [col, row] = id.split(',').map(Number)
        return cellId({ col, row })
    })
    check(new Set(ids).size === ids.length)
    const shape = shapeFrom(kind, ids)
    // It has tiles, they all connect, and none is too far out
    check(shapeProblem(shape) === null)
    return shape
}

function readFootprint(value: unknown): FootprintSize {
    check(isOneOf(value, FOOTPRINT_SIZES))
    return value
}

/** An ID nothing before it in the list has. Two the same would mix up which type you clicked */
function readId(value: unknown, used: Set<string>): string {
    check(typeof value === 'string' && /^[\w-]{1,64}$/.test(value))
    check(!used.has(value))
    used.add(value)
    return value
}

function readGrid(value: unknown): GridSize {
    const grid = readFields(value)
    const kind = field(grid, 'kind')
    const cols = field(grid, 'cols')
    const rows = field(grid, 'rows')
    check(isOneOf(kind, GRID_KINDS) && isMapLength(cols) && isMapLength(rows))
    return { kind, cols, rows }
}

function readMapColors(value: unknown): MapColors {
    const colors = readFields(value)
    return {
        background: readColor(field(colors, 'background')),
        grid: readColor(field(colors, 'grid')),
    }
}

function readBorder(value: unknown): Border {
    const border = readFields(value)
    const style = field(border, 'style')
    const thickness = field(border, 'thickness')
    const color = field(border, 'color')
    check(
        isOneOf(style, BORDER_STYLES) && isOneOf(thickness, BORDER_THICKNESSES),
    )
    return {
        style,
        thickness,
        ...(color !== undefined && { color: readColor(color) }),
    }
}

/** What a tile and a type both have */
function readLook(fill: Fields): Omit<TileFill, 'footprint'> {
    const border = field(fill, 'border')
    const height = field(fill, 'height')
    const lastNumber = field(fill, 'lastNumber')
    const savedName = field(fill, 'name')
    check(isHeight(height) && isHeight(lastNumber) && lastNumber !== 'infinite')
    check(height === 'infinite' || lastNumber === height)
    // The page saves a name that was cleared as an empty one
    const name =
        savedName === undefined ? '' : readName(savedName, MAX_NAME_LENGTH)
    return {
        color: readColor(field(fill, 'color')),
        height,
        lastNumber,
        ...(border !== undefined && { border: readBorder(border) }),
        ...(name !== '' && { name }),
    }
}

function readFill(tile: Fields): TileFill {
    const footprint = field(tile, 'footprint')
    return {
        ...readLook(tile),
        ...(footprint !== undefined && {
            footprint: readFootprint(footprint),
        }),
    }
}

// Every ID a map this size has. Looking one up both checks it and gives back a properly typed one
type KnownCells = ReadonlyMap<unknown, CellId>

function readCell(value: unknown, known: KnownCells): CellId {
    const id = known.get(value)
    check(id !== undefined)
    return id
}

function readObjectNumber(tile: Fields, known: KnownCells): number {
    const object = field(tile, 'object')
    // There can't be more objects than tiles
    check(Number.isSafeInteger(object))
    check(Number(object) >= 1 && Number(object) <= known.size)
    return Number(object)
}

/** How its object was placed. Only a stamped one has an anchor */
function readPlacing(tile: Fields): Pick<PlacedTile, 'stamped' | 'anchor'> {
    const stamped = field(tile, 'stamped')
    const anchor = field(tile, 'anchor')
    check(stamped === undefined || stamped === true)
    check(anchor === undefined || (anchor === true && stamped === true))
    return {
        ...(stamped && { stamped }),
        ...(anchor && { anchor }),
    }
}

function readTiles(
    value: unknown,
    known: KnownCells,
    grid: GridSize,
    hasObjects: boolean,
): MapDoc['tiles'] {
    const tiles = new Map<CellId, PlacedTile>()
    for (const entry of readList(value, known.size)) {
        const [savedId, savedFill] = readList(entry, 2)
        const id = readCell(savedId, known)
        check(!tiles.has(id))
        const tile = readFields(savedFill)
        // Before, every object merged like a drawn one
        tiles.set(id, {
            ...readFill(tile),
            object: hasObjects ? readObjectNumber(tile, known) : 0,
            ...(hasObjects && readPlacing(tile)),
        })
    }
    if (!hasObjects) return numberByLook(grid, tiles)
    // Each number is one object: in one piece, all drawn or all stamped, and with one color, height, and border
    const numbers = new Set([...tiles.values()].map(({ object }) => object))
    check(objectGroups(grid, tiles).length === numbers.size)
    return tiles
}

function readCustomZone(name: unknown, color: unknown) {
    const zone = {
        name: readName(name, MAX_NAME_LENGTH),
        color: readColor(color),
    }
    // It's all a zone has to go by, so the page never lets it be empty
    check(zone.name !== '')
    return zone
}

function readZoneKey(value: unknown): ZoneKey {
    check(typeof value === 'string')
    if (isBuiltInZone(value)) return value
    const custom = parseCustomZoneKey(value)
    check(custom !== null)
    return customZoneKey(readCustomZone(custom.name, custom.color))
}

function readZones(value: unknown, known: KnownCells): MapDoc['zones'] {
    const zones = new Map<ZoneKey, ReadonlySet<CellId>>()
    for (const entry of readList(value, MAX_PLACED_ZONES)) {
        const [savedKey, savedCells] = readList(entry, 2)
        const key = readZoneKey(savedKey)
        const ids = readList(savedCells, known.size)
        const cells = new Set(ids.map((id) => readCell(id, known)))
        check(!zones.has(key) && cells.size > 0 && cells.size === ids.length)
        zones.set(key, cells)
    }
    return zones
}

// On hex maps and square maps
const ROTATIONS = [60, 90, 120, 180, 240, 270, 300] as const

function readObjectType(type: Fields): ObjectType {
    const footprint = field(type, 'footprint')
    const shape = field(type, 'shape')
    const rotation = field(type, 'rotation')
    check(rotation === undefined || isOneOf(rotation, ROTATIONS))
    // One with a custom footprint has to have the shape for it
    check(footprint !== 'custom' || shape !== undefined)
    return {
        ...readLook(type),
        footprint:
            footprint === 'custom' ? footprint : readFootprint(footprint),
        ...(shape !== undefined && { shape: readShape(shape) }),
        ...(rotation !== undefined && { rotation }),
    }
}

function readZoneType(type: Fields): ZoneType {
    return {
        ...readCustomZone(field(type, 'name'), field(type, 'color')),
        stampSize: readFootprint(field(type, 'stampSize')),
    }
}

function readLegend(value: unknown): readonly LegendType[] {
    const used = new Set<string>()
    return readList(value, MAX_LEGEND_TYPES).map((item) => {
        const type = readFields(item)
        return { id: readId(field(type, 'id'), used), ...readObjectType(type) }
    })
}

function readCustomZoneTypes(value: unknown): readonly CustomZoneType[] {
    const used = new Set<string>()
    return readList(value, MAX_CUSTOM_ZONE_TYPES).map((item) => {
        const type = readFields(item)
        return { id: readId(field(type, 'id'), used), ...readZoneType(type) }
    })
}

function readZoneStampSizes(value: unknown): MapDoc['zoneStampSizes'] {
    const saved = readFields(value)
    const sizes: MapDoc['zoneStampSizes'] = {}
    for (const id of BUILT_IN_ZONE_IDS) {
        const size = field(saved, id)
        if (size !== undefined) sizes[id] = readFootprint(size)
    }
    return sizes
}

/** The first version where objects have numbers */
const OBJECTS_VERSION = 8

function readMap(save: Fields, savedVersion: number): MapDoc {
    const grid = readGrid(field(save, 'grid'))
    const known: KnownCells = new Map(
        gridFor(grid).cells.map((cell) => [cellId(cell), cellId(cell)]),
    )
    return {
        name: readName(field(save, 'name'), MAX_MAP_NAME_LENGTH) || UNTITLED,
        grid,
        colors: readMapColors(field(save, 'colors')),
        tiles: readTiles(
            field(save, 'tiles'),
            known,
            grid,
            savedVersion >= OBJECTS_VERSION,
        ),
        zones: readZones(field(save, 'zones'), known),
        legend: readLegend(field(save, 'legend')),
        customZoneTypes: readCustomZoneTypes(field(save, 'customZoneTypes')),
        zoneStampSizes: readZoneStampSizes(field(save, 'zoneStampSizes')),
    }
}

function readVersion(save: Fields): number {
    const version = field(save, 'version')
    check(Number.isSafeInteger(version) && Number(version) >= 1)
    return Number(version)
}

function readTypesFile(save: Fields, savedKind: SavedKind): LoadedFile {
    const kind = TYPES_FILES[savedKind]
    if (readVersion(save) > TYPES_VERSION)
        return { kind: 'newerVersion', of: kind }
    const types = field(save, 'types')
    return kind === 'objectTypes'
        ? {
              kind,
              types: readList(types, MAX_LEGEND_TYPES).map((type) =>
                  readObjectType(readFields(type)),
              ),
          }
        : {
              kind,
              types: readList(types, MAX_CUSTOM_ZONE_TYPES).map((type) =>
                  readZoneType(readFields(type)),
              ),
          }
}

/** What a file's text holds. It's either all valid or it's rejected, and this never throws */
export function parseFile(text: string): LoadedFile {
    try {
        const save: unknown = JSON.parse(text)
        checkKeys(save)
        check(isFields(save))
        const savedKind = field(save, 'kind')
        if (savedKind === 'object-types' || savedKind === 'custom-zones')
            return readTypesFile(save, savedKind)
        const version = readVersion(save)
        if (version > SAVE_VERSION) return { kind: 'newerVersion', of: 'map' }
        return { kind: 'map', doc: readMap(toCurrentVersion(save), version) }
    } catch {
        // Nothing about the error is shown or logged, since it can quote the file
        return { kind: 'notOurs' }
    }
}

/** The map in this browser's autosave, or in a file's text */
export function parseMap(text: string): LoadedMap {
    const file = parseFile(text)
    if (file.kind === 'map') return { doc: file.doc }
    return file.kind === 'newerVersion' && file.of === 'map'
        ? { problem: 'newerVersion' }
        : { problem: 'notAMap' }
}
