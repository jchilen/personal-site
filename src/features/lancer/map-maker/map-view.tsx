import { useMemo } from 'react'
import { parseCellId } from '@/lib/grid/cells'
import { gridLinesPath, outlinePath } from '@/lib/grid/outline'
import { mapObjects, placeText } from './derive'
import { gridFor, type GridSize, type MapDoc } from './map-state'
import { EXPORT_TILE_SIZE, heightLabel, mapSizeLabel } from './map-text'
import { GRID_LINE_COLOR, MAP_BACKGROUND, numberColor } from './palette'

type Shape = { key: string; path: string; color: string }
type NumberLabel = {
    key: string
    text: string
    x: number
    y: number
    color: string
}

/** Everything the map draws for its objects: their filled shapes, and the height on each */
function objectDrawing(
    size: GridSize,
    tiles: MapDoc['tiles'],
): { shapes: Shape[]; numbers: NumberLabel[] } {
    const grid = gridFor(size)
    const objects = mapObjects({ grid: size, tiles })
    const shapes = objects.map(({ cells, color }) => {
        // Objects never share a tile, so any one of its tiles identifies it
        const [firstCell] = cells
        return {
            key: firstCell,
            path: outlinePath(grid, cells, EXPORT_TILE_SIZE),
            color,
        }
    })
    const numbers = [...placeText(grid, objects, [])].flatMap(
        ([id, { object }]) => {
            if (!object) return []
            const { x, y } = grid.toPixels(
                grid.labelPoint(parseCellId(id)),
                EXPORT_TILE_SIZE,
            )
            const text = heightLabel(object.height)
            return { key: id, text, x, y, color: numberColor(object.color) }
        },
    )
    return { shapes, numbers }
}

/** The map, scaled to fit the space it's given. Drawn in the export's pixels */
export function MapView({ doc }: { doc: MapDoc }) {
    const { grid: size, tiles } = doc
    const { width, height } = useMemo(
        () => gridFor(size).pixelSize(EXPORT_TILE_SIZE),
        [size],
    )
    const gridLines = useMemo(
        () => gridLinesPath(gridFor(size), EXPORT_TILE_SIZE),
        [size],
    )
    const { shapes, numbers } = useMemo(
        () => objectDrawing(size, tiles),
        [size, tiles],
    )

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={mapSizeLabel(size)}
            className="size-full"
        >
            <rect width={width} height={height} fill={MAP_BACKGROUND} />
            {shapes.map(({ key, path, color }) => (
                <path key={key} d={path} fill={color} fillRule="evenodd" />
            ))}
            <path
                d={gridLines}
                fill="none"
                stroke={GRID_LINE_COLOR}
                vectorEffect="non-scaling-stroke"
            />
            {numbers.map(({ key, text, x, y, color }) => (
                <text
                    key={key}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={EXPORT_TILE_SIZE * 0.45}
                    fill={color}
                    className="font-heading font-bold"
                >
                    {text}
                </text>
            ))}
        </svg>
    )
}
