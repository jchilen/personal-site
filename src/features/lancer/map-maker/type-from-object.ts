import { cellId } from '@/lib/grid/cells'
import {
    MAX_SHAPE_TILES,
    sameWhenTurned,
    shapeFrom,
    shapeProblem,
} from './custom-shapes'
import { numberCell, type MapObject } from './derive'
import { LOCK_REASONS } from './lock-reasons'
import {
    gridFor,
    MAX_LEGEND_TYPES,
    type CustomShape,
    type LegendType,
    type MapDoc,
} from './map-state'
import { sameBorderLook } from './object-borders'
import { sameLook } from './objects'
import { ownShape } from './tools'

// Making an object type from something on the map

/** What an object would be as a type. Only one of `add`, `match`, and `lockedReason` is there */
export type TypeFromObject = {
    shape: CustomShape
    color: string
} & (
    | { add: Omit<LegendType, 'id'> }
    /** One that already makes the same object */
    | { match: LegendType }
    /** Why it can't be one */
    | { lockedReason: string }
)

/** "Custom 1", or the next number that isn't taken */
function customName(legend: readonly LegendType[]): string {
    const names = new Set(legend.map(({ name }) => name))
    let number = 1
    while (names.has(`Custom ${number}`)) number += 1
    return `Custom ${number}`
}

export function typeFromObject(
    { grid: size, tiles, legend }: Pick<MapDoc, 'grid' | 'tiles' | 'legend'>,
    object: MapObject,
): TypeFromObject | null {
    const { kind } = size
    const { color, height, border } = object
    const anchor = numberCell(gridFor(size), object)
    const tile = tiles.get(cellId(anchor))
    if (!tile) return null
    const shape = shapeFrom(kind, object.cells, anchor)
    const shown = { shape, color }

    const match = legend.find(
        (type) =>
            sameLook(type, object) &&
            sameBorderLook(type, object) &&
            sameWhenTurned(ownShape(kind, type), shape),
    )
    if (match) return { ...shown, match }

    const problem = shapeProblem(shape)
    if (shape.cells.length > MAX_SHAPE_TILES)
        return { ...shown, lockedReason: LOCK_REASONS.shapeTooMany[kind] }
    if (problem) return { ...shown, lockedReason: LOCK_REASONS.objectTooLong }
    if (legend.length >= MAX_LEGEND_TYPES)
        return { ...shown, lockedReason: LOCK_REASONS.legendFull }
    const { lastNumber } = tile
    return {
        ...shown,
        add: {
            name: customName(legend),
            color,
            height,
            lastNumber,
            ...(border && { border }),
            footprint: 'custom',
            shape,
        },
    }
}
