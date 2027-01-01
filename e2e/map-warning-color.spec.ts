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
    page.getByTestId(outline).locator('path').last()

/** Only its dashes, with no darker line under them. They scale with the map, but never get too thin */
async function expectOneLine(page: Page, outline: string): Promise<void> {
    const line = page.getByTestId(outline).locator('path')
    await expect(line).toHaveCount(1)
    await expect(line).toHaveAttribute('d', /^M.+Z$/)
    await expect(line).toHaveCSS('vector-effect', 'none')
    await expect(line).toHaveCSS('stroke-dasharray', /^[\d.]+px, [\d.]+px$/)
    const width = await line.evaluate((path) => {
        const onMap = parseFloat(getComputedStyle(path).strokeWidth)
        const zoom =
            path instanceof SVGGraphicsElement
                ? (path.getScreenCTM()?.a ?? 0)
                : 0
        return { onMap, onScreen: onMap * zoom }
    })
    expect(width.onMap).toBeGreaterThanOrEqual(8)
    expect(width.onScreen).toBeGreaterThan(2.8)
}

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
            await expectOneLine(page, 'landing')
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
        await expectOneLine(page, 'replaced-edge')
    })

    test(`pasting and moving warn in ${name}`, async ({ page, isMobile }) => {
        test.skip(isMobile, 'Phones have no pointer to hover with')
        const area = await openMap(page, mapWith(colors, '4,4'))
        await tool(page, 'Select').click()
        await page.mouse.click(...(await hexSpot(area, 4, 4)))
        await expectSays(page, 'Selected Wall')
        const expectWarning = async (): Promise<void> => {
            await expect(dashes(page, 'landing')).toHaveAttribute(
                'stroke',
                expected,
            )
            await expectOneLine(page, 'landing')
        }
        await page.mouse.down()
        await page.mouse.move(...(await hexSpot(area, 4, 5)), { steps: 4 })
        await expectWarning()
        await page.keyboard.press('Escape')
        await page.mouse.up()
        await page.keyboard.press('Control+c')
        await page.mouse.move(...(await hexSpot(area, 5, 5)))
        await expectWarning()
    })
}
