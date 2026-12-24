import { describe, expect, test } from 'vitest'
import { squareGrid } from '@/lib/grid/square'
import type { CellId } from '@/lib/grid/types'
import { customZoneKey, type ZoneKey } from './zones'
import { zoneDrawings } from './zone-outlines'

const GRID = squareGrid(4, 4)

function draw(zones: [ZoneKey, CellId[]][]) {
    const drawings = zoneDrawings(
        GRID,
        new Map(zones.map(([zone, cells]) => [zone, new Set(cells)])),
        10,
    )
    return new Map(drawings.map((drawing) => [drawing.zone, drawing]))
}

/** How many tile sides a path covers, as [solid, dashed or shared] */
function sideCounts(
    drawing: ReturnType<typeof draw> extends Map<ZoneKey, infer D>
        ? D | undefined
        : never,
) {
    const count = (path: string): number =>
        path
            .split('M')
            .slice(1)
            .reduce((total, chain) => {
                const points = chain.split('L').length
                return total + (chain.endsWith('Z') ? points : points - 1)
            }, 0)
    const lines = drawing?.lines ?? []
    const total = (dashed: boolean) =>
        lines
            .filter(({ dash }) => (dash !== null) === dashed)
            .reduce((sum, { path }) => sum + count(path), 0)
    return [total(false), total(true)]
}

describe('zoneDrawings', () => {
    test('a zone on its own is one solid loop', () => {
        const zone = draw([['EZ', ['0,0', '1,0']]]).get('EZ')
        expect(zone?.lines).toEqual([
            { path: expect.stringMatching(/^M.*Z$/), dash: null },
        ])
        expect(sideCounts(zone)).toEqual([6, 0])
    })

    test('zones side by side both stay solid', () => {
        const zones = draw([
            ['EZ', ['0,0']],
            ['DZ', ['1,0']],
        ])
        expect(sideCounts(zones.get('EZ'))).toEqual([4, 0])
        expect(sideCounts(zones.get('DZ'))).toEqual([4, 0])
    })

    test('only the part inside another zone is dashed', () => {
        // DZ covers the middle column, and EZ crosses it. They share the middle tile
        const zones = draw([
            ['EZ', ['0,1', '1,1', '2,1']],
            ['DZ', ['1,0', '1,1', '1,2']],
        ])
        expect(sideCounts(zones.get('EZ'))).toEqual([6, 2])
        expect(sideCounts(zones.get('DZ'))).toEqual([6, 2])
    })

    test('zones sharing an edge from the same side take turns along one path', () => {
        // EZ's left, top, and bottom sides at 0,0 are also DZ's
        const zones = draw([
            ['EZ', ['0,0', '1,0']],
            ['DZ', ['0,0']],
        ])
        const shared = (zone: ZoneKey) =>
            zones
                .get(zone)
                ?.lines.find(
                    ({ dash }) =>
                        dash?.of === 2 && dash.turn === (zone === 'EZ' ? 0 : 1),
                )
        expect(shared('EZ')?.path).toBeTruthy()
        expect(shared('EZ')?.path).toBe(shared('DZ')?.path)
        // DZ's right side is inside EZ, so all four of its sides are dashed one way or the other
        expect(sideCounts(zones.get('DZ'))).toEqual([0, 4])
        expect(sideCounts(zones.get('EZ'))).toEqual([3, 3])
    })

    test('the shared path doesn’t depend on painting order', () => {
        const cells: CellId[] = ['0,0', '1,0', '1,1']
        const one = draw([
            ['EZ', cells],
            ['DZ', cells],
        ])
        const other = draw([
            ['DZ', cells.toReversed()],
            ['EZ', cells.toReversed()],
        ])
        expect(one.get('DZ')?.lines).toEqual(other.get('DZ')?.lines)
    })

    test('three zones on one edge get a turn each', () => {
        const custom = customZoneKey({ name: 'Lava', color: '#ff0000' })
        const zones = draw([
            ['EZ', ['0,0']],
            ['DZ', ['0,0']],
            [custom, ['0,0']],
        ])
        const dashes = [...zones.values()].map(({ lines }) => lines[0].dash)
        expect(dashes).toEqual([
            { turn: 0, of: 3 },
            { turn: 1, of: 3 },
            { turn: 2, of: 3 },
        ])
    })
})
