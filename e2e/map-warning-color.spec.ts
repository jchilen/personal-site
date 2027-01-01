import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    COLS,
    expectSays,
    hexSpot,
    openMap,
    ROWS,
    spot,
    tool,
} from './map-helpers'

// The outline around what would be replaced: amber, unless something there looks too much like it

const AMBER = '#ffb020'
const PERIWINKLE = '#8ea2ff'
const CYAN = '#29e0ff'

const BLUE = '#137ece'
const OCHER = '#c98a10'

type Colors = { placed: string; there: string; background?: string }

const CASES: [string, Colors, string][] = [
    ['amber', { placed: BLUE, there: '#58c472' }, AMBER],
    [
        'periwinkle when placing amber on it',
        { placed: AMBER, there: '#58c472' },
        PERIWINKLE,
    ],
    ['cyan when covering ocher', { placed: '#ff4d4d', there: OCHER }, CYAN],
    [
        'another color on an amber background',
        { placed: '#58c472', there: '#aa5555', background: AMBER },
        PERIWINKLE,
    ],
]

function mapWith({ placed, there, background = '#000000' }: Colors, on = '') {
    const look = { color: placed, height: 2, lastNumber: 2, name: 'Wall' }
    const other = { color: there, height: 1, lastNumber: 1, stamped: true }
    return {
        version: 8,
        name: '',
        grid: { kind: on ? 'hex' : 'square', cols: COLS, rows: ROWS },
        colors: { background, grid: '#5b5f66' },
        tiles: [
            ...['4,5', '5,5'].map((id) => [id, { ...other, object: 1 }]),
            ...(on ? ['4,4', '5,4'] : []).map((id) => [
                id,
                { ...look, object: 2, stamped: true, anchor: id === on },
            ]),
        ].map(([id, tile]) => [
            id,
            Object.fromEntries(
                Object.entries(tile).filter(([, value]) => value !== false),
            ),
        ]),
        zones: [],
        legend: [{ id: 'a', ...look, footprint: 1 }],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

/** The dashes, over their dark edge */
const dashes = (page: Page, outline: string): Locator =>
    page.getByTestId(outline).locator('path[stroke-dasharray]')

for (const [name, colors, expected] of CASES) {
    test(`Stamp and Draw warn in ${name}`, async ({ page, isMobile }) => {
        test.skip(isMobile, 'Phones have no pointer to hover with')
        const area = await openMap(page, mapWith(colors))
        for (const name of ['Stamp', 'Draw']) {
            await tool(page, name).click()
            await page.mouse.move(...(await spot(area, 4, 5)))
            await expect(dashes(page, 'landing')).toHaveAttribute(
                'stroke',
                expected,
            )
            // A clear spot keeps the map's usual line
            await page.mouse.move(...(await spot(area, 8, 8)))
            await expect(dashes(page, 'landing')).toHaveAttribute(
                'stroke',
                /^var\(/,
            )
        }
    })

    test(`rotating warns in ${name}`, async ({ page, isMobile }) => {
        const area = await openMap(page, mapWith(colors, '4,4'))
        await tool(page, 'Select').click()
        await page.mouse.click(...(await hexSpot(area, 4, 4)))
        await expectSays(page, 'Selected Wall')
        if (isMobile)
            await page
                .getByRole('button', { name: 'Wall Selected', exact: true })
                .click()
        await page
            .getByRole('button', { name: 'Rotate right', exact: true })
            .click()
        await expect(dashes(page, 'replaced-edge')).toHaveAttribute(
            'stroke',
            expected,
        )
    })
}
