import { describe, expect, test } from 'vitest'
import {
    fitView,
    limitView,
    minZoom,
    resizeView,
    revealBox,
    roomForBox,
    sidesInView,
    viewAtSide,
    zoomAround,
    zoomLabel,
} from './viewport'

const MAP = { width: 3000, height: 2000 }
const VISIBLE = { width: 600, height: 500 }

describe('fitting the map', () => {
    test('shows all of it, centered in the spare direction', () => {
        // 600 / 3000 is tighter than 500 / 2000, leaving 500 - 400 spare below
        expect(fitView(MAP, VISIBLE)).toEqual({ x: 0, y: 50, zoom: 0.2 })
    })

    test('never enlarges a tiny map past 200%', () => {
        expect(fitView({ width: 50, height: 50 }, VISIBLE)).toEqual({
            x: 250,
            y: 200,
            zoom: 2,
        })
    })

    test('the smallest zoom is 10%, or Fit when that is smaller', () => {
        expect(minZoom(MAP, VISIBLE)).toBe(0.1)
        // A 50 × 50 hex map on a 320px phone
        expect(
            minZoom({ width: 5050, height: 4359 }, { width: 320, height: 337 }),
        ).toBeCloseTo(0.0634, 4)
    })
})

describe('limits', () => {
    test("can't move past any edge of the map", () => {
        expect(limitView({ x: 90, y: 90, zoom: 1 }, MAP, VISIBLE)).toEqual({
            x: 0,
            y: 0,
            zoom: 1,
        })
        expect(
            limitView({ x: -9999, y: -9999, zoom: 1 }, MAP, VISIBLE),
        ).toEqual({ x: -2400, y: -1500, zoom: 1 })
    })

    test('centers a map that is smaller than the view', () => {
        expect(limitView({ x: 0, y: 0, zoom: 0.1 }, MAP, VISIBLE)).toEqual({
            x: 150,
            y: 150,
            zoom: 0.1,
        })
    })

    test('with the bottom covered, the last rows still come up above the cover', () => {
        const aboveDrawer = { width: 600, height: 200 }
        const { y, zoom } = viewAtSide(
            { x: 0, y: 0, zoom: 1 },
            'bottom',
            MAP,
            aboveDrawer,
        )
        expect(MAP.height * zoom + y).toBe(200)
    })

    test('says which sides are in view', () => {
        const none = { top: false, right: false, bottom: false, left: false }
        const middle = { x: -500, y: -500, zoom: 1 }
        expect(sidesInView(middle, MAP, VISIBLE)).toEqual(none)
        const corner = viewAtSide(
            viewAtSide(middle, 'right', MAP, VISIBLE),
            'bottom',
            MAP,
            VISIBLE,
        )
        expect(sidesInView(corner, MAP, VISIBLE)).toEqual({
            ...none,
            right: true,
            bottom: true,
        })
        expect(sidesInView(fitView(MAP, VISIBLE), MAP, VISIBLE)).toEqual({
            top: true,
            right: true,
            bottom: true,
            left: true,
        })
    })
})

describe('zooming toward a point', () => {
    const view = { x: -500, y: -400, zoom: 0.5 }

    test('keeps the spot under the pointer in place', () => {
        const point = { x: 200, y: 300 }
        const next = zoomAround(view, point, 0.8, MAP, VISIBLE)
        expect(next.zoom).toBe(0.8)
        // The same map pixel is under the pointer before and after
        expect((point.x - next.x) / next.zoom).toBeCloseTo(1400)
        expect((point.y - next.y) / next.zoom).toBeCloseTo(1400)
    })

    test('stops at the limits without drifting', () => {
        const closest = { x: -445, y: -445, zoom: 2 }
        expect(zoomAround(closest, { x: 10, y: 10 }, 9, MAP, VISIBLE)).toEqual(
            closest,
        )
        expect(zoomAround(view, { x: 0, y: 0 }, 0.001, MAP, VISIBLE).zoom).toBe(
            0.1,
        )
    })
})

describe('revealing a tile', () => {
    const view = { x: -1000, y: -500, zoom: 1 }
    const tile = { width: 100, height: 100 }

    test('leaves the view alone when the tile is already visible', () => {
        const box = { x: 1200, y: 700, ...tile }
        expect(revealBox(view, box, MAP, VISIBLE)).toEqual(view)
    })

    test('moves just far enough in each direction', () => {
        const after = { x: 1700, y: 1200, ...tile }
        expect(revealBox(view, after, MAP, VISIBLE)).toEqual({
            x: -1200,
            y: -800,
            zoom: 1,
        })
        const before = { x: 900, y: 300, ...tile }
        expect(revealBox(view, before, MAP, VISIBLE)).toEqual({
            x: -900,
            y: -300,
            zoom: 1,
        })
    })
})

test('resizing the view keeps the same spot in the middle', () => {
    const view = { x: -1000, y: -500, zoom: 1 }
    const wider = { width: 800, height: 400 }
    // The middle was at map pixel (1300, 750)
    expect(resizeView(view, MAP, VISIBLE, wider)).toEqual({
        x: -900,
        y: -550,
        zoom: 1,
    })
})

test('labels a zoom as a whole percentage', () => {
    expect(zoomLabel(0.1732)).toBe('17%')
})

describe('room past the edge of the map', () => {
    // Past the left and bottom edges
    const BOX = { x: -100, y: 1900, width: 200, height: 250 }
    const roomy = { ...MAP, room: roomForBox(BOX, MAP) }

    test('is only on the sides that the box goes past', () => {
        expect(roomy.room).toEqual({ top: 0, right: 0, bottom: 150, left: 100 })
    })

    test('lets a map that fills the view move just far enough', () => {
        const fitted = fitView(MAP, VISIBLE)
        // At 20%, 100 pixels of the map are 20 on screen. There was already room below
        expect(revealBox(fitted, BOX, roomy, VISIBLE)).toEqual({
            x: 20,
            y: 50,
            zoom: 0.2,
        })
        // Zoomed in, it can be moved that far and no further
        const far = { x: 999, y: -9999, zoom: 1 }
        expect(limitView(far, roomy, VISIBLE)).toEqual({
            x: 100,
            y: 500 - 2000 - 150,
            zoom: 1,
        })
        expect(limitView(far, MAP, VISIBLE)).toEqual({
            x: 0,
            y: 500 - 2000,
            zoom: 1,
        })
    })

    test('goes back to the middle once it’s gone', () => {
        const moved = revealBox(fitView(MAP, VISIBLE), BOX, roomy, VISIBLE)
        expect(limitView(moved, MAP, VISIBLE)).toEqual(fitView(MAP, VISIBLE))
    })
})
