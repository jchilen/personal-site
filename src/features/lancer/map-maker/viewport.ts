import type { PixelPoint, Size } from '@/lib/grid/types'

// Where the map sits on screen. "Map pixels" are pixels of the exported image, so a zoom of 1 shows
// the map at export size. "Visible" is the part of the map area that nothing covers, measured from
// its top-left corner.

/** A point on the map is drawn at `point × zoom + (x, y)` */
export type View = { x: number; y: number; zoom: number }

export const MAP_SIDES = ['top', 'right', 'bottom', 'left'] as const
export type MapSide = (typeof MAP_SIDES)[number]

/** A box on the map, in map pixels */
export type MapBox = PixelPoint & Size

/** How much further than each of its sides the map can be moved, in map pixels */
type Room = Record<MapSide, number>

/** The map's size, and for as long as there's something past its edge to see, room for that */
export type MapArea = Size & { room?: Room }

const SMALLEST_ZOOM = 0.1
export const MAX_ZOOM = 2

function fitZoom(map: Size, visible: Size): number {
    const zoom = Math.min(
        visible.width / map.width,
        visible.height / map.height,
    )
    return Math.min(zoom, MAX_ZOOM)
}

/** The farthest out the map can go: 10%, or less for a map that needs it to fit */
export function minZoom(map: Size, visible: Size): number {
    return Math.min(SMALLEST_ZOOM, fitZoom(map, visible))
}

function limitOffset(
    offset: number,
    map: number,
    visible: number,
    { before, after }: { before: number; after: number },
): number {
    if (before + after === 0 && map <= visible) return (visible - map) / 2
    // Its start can go this far in, and with space to spare, no less than that
    const atStart = before
    const atEnd = visible - map - after
    return Math.min(
        Math.max(atStart, atEnd),
        Math.max(Math.min(atStart, atEnd), offset),
    )
}

const NO_ROOM: Room = { top: 0, right: 0, bottom: 0, left: 0 }

/** Room for a box that's partly or all past the map's edge */
export function roomForBox({ x, y, width, height }: MapBox, map: Size): Room {
    return {
        top: Math.max(0, -y),
        left: Math.max(0, -x),
        bottom: Math.max(0, y + height - map.height),
        right: Math.max(0, x + width - map.width),
    }
}

/** The closest allowed view: no empty space past an edge, or centered if the map is smaller */
export function limitView(view: View, map: MapArea, visible: Size): View {
    const zoom = Math.min(MAX_ZOOM, Math.max(minZoom(map, visible), view.zoom))
    const { top, right, bottom, left } = map.room ?? NO_ROOM
    return {
        x: limitOffset(view.x, map.width * zoom, visible.width, {
            before: left * zoom,
            after: right * zoom,
        }),
        y: limitOffset(view.y, map.height * zoom, visible.height, {
            before: top * zoom,
            after: bottom * zoom,
        }),
        zoom,
    }
}

/** The whole map, as large as fits */
export function fitView(map: MapArea, visible: Size): View {
    return limitView({ x: 0, y: 0, zoom: fitZoom(map, visible) }, map, visible)
}

/** Zooms so that whatever is at `point` on screen stays there, as far as the limits allow */
export function zoomAround(
    view: View,
    point: PixelPoint,
    zoom: number,
    map: MapArea,
    visible: Size,
): View {
    const allowed = Math.min(MAX_ZOOM, Math.max(minZoom(map, visible), zoom))
    const scale = allowed / view.zoom
    const moved = {
        x: point.x - (point.x - view.x) * scale,
        y: point.y - (point.y - view.y) * scale,
        zoom: allowed,
    }
    return limitView(moved, map, visible)
}

/** Which of the map's sides are in view, so there's nothing more to see that way */
export function sidesInView(
    { x, y, zoom }: View,
    map: Size,
    visible: Size,
): Record<MapSide, boolean> {
    // Rounding can leave the map a hair short of its limit
    const nearly = 0.5
    return {
        top: y >= -nearly,
        left: x >= -nearly,
        bottom: y + map.height * zoom <= visible.height + nearly,
        right: x + map.width * zoom <= visible.width + nearly,
    }
}

/** The view moved to one of the map's sides */
export function viewAtSide(
    view: View,
    side: MapSide,
    map: MapArea,
    visible: Size,
): View {
    const offsets = {
        top: { y: 0 },
        left: { x: 0 },
        bottom: { y: -Infinity },
        right: { x: -Infinity },
    }
    return limitView({ ...view, ...offsets[side] }, map, visible)
}

function revealOffset(
    offset: number,
    start: number,
    end: number,
    visible: number,
): number {
    if (start + offset < 0) return -start
    if (end + offset > visible) return visible - end
    return offset
}

/** Moves the view just enough to bring a box on the map into the visible part */
export function revealBox(
    view: View,
    box: MapBox,
    map: MapArea,
    visible: Size,
): View {
    const { zoom } = view
    const right = (box.x + box.width) * zoom
    const bottom = (box.y + box.height) * zoom
    return limitView(
        {
            x: revealOffset(view.x, box.x * zoom, right, visible.width),
            y: revealOffset(view.y, box.y * zoom, bottom, visible.height),
            zoom,
        },
        map,
        visible,
    )
}

/** A resized view that keeps the same spot in the middle */
export function resizeView(
    view: View,
    map: MapArea,
    from: Size,
    to: Size,
): View {
    const centered = {
        ...view,
        x: view.x + (to.width - from.width) / 2,
        y: view.y + (to.height - from.height) / 2,
    }
    return limitView(centered, map, to)
}

/** "75%" */
export function zoomLabel(zoom: number): string {
    return `${Math.round(zoom * 100)}%`
}
