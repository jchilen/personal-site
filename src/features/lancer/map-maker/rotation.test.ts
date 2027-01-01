import { describe, expect, test } from 'vitest'
import { cellId } from '@/lib/grid/cells'
import { hexRowsEvenGrid } from '@/lib/grid/hex-rows-even'
import type { CellId } from '@/lib/grid/types'
import { mapObjects, numberCell, zoneAreas } from './derive'
import { EMPTY_STATE, mapReducer, type MapState } from './map-reducer'
import { gridFor, newMapDoc, type MapDoc, type PlacedTile } from './map-state'
import { rotationNotes } from './map-text'
import type { Merges } from './objects'
import { startRotation, turnObject, type Rotation } from './rotation'
import { pick } from './selection'

const WALL = { color: '#137ece', height: 2, lastNumber: 2, name: 'Wall' }
const BUNKER = { color: '#58c472', height: 1, lastNumber: 1, name: 'Bunker' }

type Piece = {
    cells: readonly CellId[]
    look?: Omit<PlacedTile, 'object'>
    anchor?: CellId
}

function mapOf(...pieces: Piece[]): MapDoc {
    return {
        ...newMapDoc({ kind: 'hex', cols: 10, rows: 10 }),
        tiles: new Map(
            pieces.flatMap(({ cells, look = WALL, anchor }, i) =>
                cells.map((id) => [
                    id,
                    {
                        ...look,
                        object: i + 1,
                        stamped: true,
                        ...(id === anchor && { anchor: true }),
                    },
                ]),
            ),
        ),
        zones: new Map([['EZ', new Set<CellId>(['4,4', '4,5'])]]),
    }
}

/** Starts turning the map's first object */
function rotationOf(doc: MapDoc): Rotation {
    const objects = mapObjects(doc)
    const [object] = objects
    const rotation = startRotation(doc, { objects, areas: zoneAreas(doc) }, [
        pick({ layer: 'object', object, cells: object.cells }),
    ])
    if (!rotation) throw new Error('Expected a rotation')
    return rotation
}

function turned(
    doc: MapDoc,
    turns: number,
    merges: Merges = 'none',
): { state: MapState; notes: ReturnType<typeof rotationNotes> } {
    const rotation = rotationOf(doc)
    const result = turnObject(rotation, turns, merges)
    const { tiles, landed } = result
    return {
        state: mapReducer(mapReducer(EMPTY_STATE, { type: 'loadMap', doc }), {
            type: 'rotate',
            parts: rotation.parts,
            landed,
            tiles,
            zones: new Map(),
            merges,
        }),
        notes: rotationNotes(rotation, result),
    }
}

const objectCells = ({ doc }: MapState): string[][] =>
    doc ? mapObjects(doc).map(({ cells }) => [...cells].sort()) : []

const LINE: Piece = { cells: ['4,4', '5,4', '6,4'], anchor: '4,4' }

describe('turning a placed object', () => {
    test('goes around the tile with its number, in one undo step', () => {
        const doc = mapOf(LINE)
        const { state, notes } = turned(doc, 1)
        expect(objectCells(state)).toEqual([['4,4', '4,5', '5,6']])
        expect(notes).toEqual({ replaces: null, loses: null })
        expect(state.history.past.map(({ kind }) => kind)).toEqual(['rotate'])
        // Zones stay where they are
        expect(state.doc?.zones).toEqual(doc.zones)
        expect(mapReducer(state, { type: 'undo' }).doc?.tiles).toEqual(
            doc.tiles,
        )
    })

    test('turns back to exactly where it was, even with no anchor to start', () => {
        const doc = mapOf({ cells: ['4,4', '5,4', '6,4', '6,5'] })
        for (const turns of [1, 2, 3, 4, 5]) {
            const { doc: after } = turned(doc, turns).state
            if (!after) throw new Error('Expected a map')
            const back = turned(after, 6 - turns).state
            expect(objectCells(back)).toEqual(
                objectCells({ ...EMPTY_STATE, doc }),
            )
        }
    })

    test('keeps its number on the same tile', () => {
        // Either tile would do for the number
        const doc = mapOf({ cells: ['4,4', '5,4'] })
        const numberTiles = (map: MapDoc | null): CellId[] =>
            map
                ? mapObjects(map).map((object) =>
                      cellId(numberCell(gridFor(map.grid), object)),
                  )
                : []
        for (const turns of [1, 2, 3, 4, 5]) {
            expect(numberTiles(turned(doc, turns).state.doc)).toEqual(
                numberTiles(doc),
            )
        }
    })

    test('replaces what’s there, and says whose tiles', () => {
        const bunker: Piece = { cells: ['4,5', '5,5', '5,6'], look: BUNKER }
        const { state, notes } = turned(mapOf(LINE, bunker), 1)
        expect(notes.replaces).toBe('Replaces 2 tiles of Bunker.')
        expect(objectCells(state)).toEqual([['5,5'], ['4,4', '4,5', '5,6']])

        const other: Piece = { cells: ['4,5'], look: BUNKER }
        const unnamed: Piece = {
            cells: ['5,6'],
            look: { ...BUNKER, name: undefined },
        }
        expect(turned(mapOf(LINE, other), 1).notes.replaces).toBe(
            'Replaces 1 tile of Bunker.',
        )
        expect(turned(mapOf(LINE, unnamed), 1).notes.replaces).toBe(
            'Replaces 1 tile of Height 1.',
        )
        expect(turned(mapOf(LINE, other, unnamed), 1).notes.replaces).toBe(
            'Replaces 2 tiles of 2 objects.',
        )
    })

    test('loses the hexes past the edge, and can end up in pieces', () => {
        const atTop: Piece = {
            cells: ['4,1', '4,2', '4,3', '4,4'],
            anchor: '4,1',
        }
        const grid = hexRowsEvenGrid(10, 10)
        const { state, notes } = turned(mapOf(atTop), 3)
        expect(notes.loses).toBe(
            '2 hexes are off the map. Applying removes them, leaving a 2-hex Wall.',
        )
        expect(objectCells(state).flat()).toHaveLength(2)
        expect(
            [...(state.doc?.tiles.keys() ?? [])].every((id) => {
                const [col, row] = id.split(',').map(Number)
                return grid.has({ col, row })
            }),
        ).toBe(true)

        // Bends down between its ends, so it's the middle that goes past the edge
        const bent: Piece = {
            cells: ['2,0', '2,1', '3,1', '4,0'],
            anchor: '2,0',
        }
        const pieces = turned(mapOf(bent), 3)
        expect(pieces.notes.loses).toBe(
            '2 hexes are off the map. Applying removes them, leaving 2 pieces of Wall.',
        )
        expect(objectCells(pieces.state)).toEqual([['2,0'], ['0,0']])

        const one: Piece = { cells: ['4,0', '4,1'], anchor: '4,0' }
        expect(
            turned(mapOf({ ...one, look: { ...WALL, name: undefined } }), 3)
                .notes.loses,
        ).toBe(
            '1 hex is off the map. Applying removes it, leaving a 1-hex Height 2.',
        )
    })

    test('says “an” before 8, 11, and 18 hexes', () => {
        for (const [length, article] of [
            [7, 'a 7'],
            [8, 'an 8'],
            [10, 'a 10'],
        ] as const) {
            // Along the top edge, with one hex below that turns up past it
            const row = Array.from({ length }, (_, col): CellId => `${col},0`)
            const doc = mapOf({ cells: [...row, '0,1'], anchor: '0,0' })
            const rotation = rotationOf(doc)
            const result = turnObject(rotation, 0, 'none')
            expect(
                rotationNotes(rotation, {
                    ...result,
                    tiles: new Map([...result.tiles].slice(0, length)),
                    dropped: [{ col: 0, row: -1 }],
                }).loses,
            ).toContain(`leaving ${article}-hex Wall.`)
        }
    })

    test('merges with what it touches only if placing does', () => {
        const beside: Piece = { cells: ['3,5'] }
        const doc = mapOf(LINE, beside)
        expect(objectCells(turned(doc, 1).state)).toHaveLength(2)
        expect(objectCells(turned(doc, 1, 'all').state)).toHaveLength(1)
    })
})
