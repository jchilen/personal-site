import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    openMap,
    ROWS,
    savedMap,
    spot,
    tool,
} from './map-helpers'

const HAB = { color: '#e66e6a', height: 2, name: 'Hab block' }
const CRATES = { color: '#137ece', height: 1, name: 'Crates' }

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [
        ['1,1', HAB],
        ['2,1', HAB],
        ['8,1', CRATES],
    ],
    zones: [],
    legend: [{ id: 'a', ...CRATES, footprint: 1, flipped: false }],
    customZoneTypes: [],
    zoneStampSizes: {},
}

const picker = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Color', exact: true })
const colorButton = (page: Page): Locator =>
    page.getByRole('button', { name: /, color$/ })
const hex = (page: Page): Locator =>
    picker(page).getByRole('textbox', { name: 'Hex' })
const slider = (page: Page): Locator =>
    picker(page).getByRole('slider', { name: 'Opacity' })
const expectOpacity = (page: Page, percent: string): Promise<void> =>
    expect(slider(page)).toHaveAttribute('aria-valuetext', percent)
const eyedropper = (page: Page): Locator =>
    page.getByRole('button', { name: 'Pick a color from the map' })

async function typeHex(page: Page, text: string): Promise<void> {
    await hex(page).fill(text)
    await hex(page).press('Enter')
}

const legendColor = async (page: Page): Promise<string> =>
    (await savedMap(page)).legend[0].color
const tileColors = async (page: Page): Promise<string[]> =>
    (await savedMap(page)).tiles.map(([, { color }]) => color)

test.describe('with a mouse and keyboard', () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(isMobile, 'needs a mouse')
    })

    test('an object starts solid, and its opacity goes from 0 to 100%', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await tool(page, 'Stamp').click()
        await colorButton(page).click()
        await expectOpacity(page, '100%')
        await expect(hex(page)).toHaveValue('#137ECE')
        await expectNoAxeViolations(page)

        await slider(page).press('ArrowLeft')
        await expectOpacity(page, '99%')
        await slider(page).press('Home')
        await expect(hex(page)).toHaveValue('#137ECE00')
        await expect.poll(() => legendColor(page)).toBe('#137ece00')
        // At 0% it still has its color to come back to
        await slider(page).press('ArrowRight')
        await expect.poll(() => legendColor(page)).toBe('#137ece03')
        await slider(page).press('End')
        await expect(hex(page)).toHaveValue('#137ECE')
        await expect.poll(() => legendColor(page)).toBe('#137ece')
    })

    test('the Hex field takes eight digits, and six keep the opacity', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await tool(page, 'Stamp').click()
        await colorButton(page).click()
        await typeHex(page, '#FF000080')
        await expectOpacity(page, '50%')
        await expect.poll(() => legendColor(page)).toBe('#ff000080')
        await typeHex(page, '00ff00')
        await expect(hex(page)).toHaveValue('#00FF0080')
        // The palette keeps it too
        await picker(page)
            .getByRole('listbox', { name: 'Palette' })
            .getByRole('option')
            .first()
            .click()
        await expect(hex(page)).toHaveValue('#137ECE80')
        await typeHex(page, '#12345')
        await expect(hex(page)).toHaveValue('#137ECE80')
        await typeHex(page, '#137eceff')
        await expect(hex(page)).toHaveValue('#137ECE')
        await expect.poll(() => legendColor(page)).toBe('#137ece')
    })

    test('a new custom zone starts at 10%, which can change', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await page.getByRole('button', { name: 'Add custom zone' }).click()
        await brush(page, 'Custom').click()
        await colorButton(page).click()
        await expectOpacity(page, '10%')
        await slider(page).press('End')
        await expect
            .poll(async () => (await savedMap(page)).customZoneTypes[0].color)
            .toMatch(/^#[0-9a-f]{6}$/)
    })

    test('a mixed selection gets the opacity and keeps its colors, in one undo step', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 1, 1)))
        await page.keyboard.down('Shift')
        await page.mouse.click(...(await spot(area, 8, 1)))
        await page.keyboard.up('Shift')
        await colorButton(page).click()
        // Down to 0 and up again, like dragging it there
        await slider(page).press('Home')
        await slider(page).press('PageUp')
        await expect
            .poll(() => tileColors(page))
            .toEqual(['#e66e6a1a', '#e66e6a1a', '#137ece1a'])
        // Then a color, which goes to every one of them
        await typeHex(page, '#00ff00')
        await expect
            .poll(() => tileColors(page))
            .toEqual(['#00ff001a', '#00ff001a', '#00ff001a'])

        await page.keyboard.press('Escape')
        await expect(picker(page)).toHaveCount(0)
        await colorButton(page).press('Control+z')
        await expect
            .poll(() => tileColors(page))
            .toEqual([HAB.color, HAB.color, CRATES.color])
        await expect(
            page.getByRole('button', { name: 'Undo', exact: true }),
        ).toHaveAttribute('aria-disabled', 'true')
    })

    test('the eyedropper takes it, and a reload keeps it', async ({ page }) => {
        const area = await openMap(page, {
            ...MAP,
            version: 5,
            name: '',
            tiles: [['1,1', { ...HAB, color: '#e66e6a80', lastNumber: 2 }]],
            legend: [{ ...MAP.legend[0], lastNumber: 1 }],
        })
        await tool(page, 'Draw').click()
        await colorButton(page).click()
        await eyedropper(page).click()
        await page.mouse.click(...(await spot(area, 1, 1)))
        await expectOpacity(page, '50%')
        await expect(hex(page)).toHaveValue('#E66E6A80')
        await expect.poll(() => legendColor(page)).toBe('#e66e6a80')
        await page.reload()
        await expect(colorButton(page)).toHaveText('#e66e6a80')
    })

    test('the eyedropper takes only the color across objects and zones', async ({
        page,
    }) => {
        const area = await openMap(page, {
            ...MAP,
            version: 5,
            name: '',
            tiles: [['1,1', { ...HAB, color: '#e66e6a80', lastNumber: 2 }]],
            zones: [
                ['custom:#ff880033:Fire', ['5,5']],
                ['custom:#00ff00b3:Acid', ['8,5']],
            ],
            legend: [{ ...MAP.legend[0], color: '#137ece40', lastNumber: 1 }],
            customZoneTypes: [
                { id: 'z', name: 'Fire', color: '#ff880033', stampSize: 1 },
            ],
        })
        const take = async (col: number, row: number): Promise<void> => {
            await eyedropper(page).click()
            await page.mouse.click(...(await spot(area, col, row)))
        }
        await tool(page, 'Draw').click()
        await colorButton(page).click()
        await take(5, 5)
        await expect(hex(page)).toHaveValue('#FF880040')
        await expectOpacity(page, '25%')
        await expect.poll(() => legendColor(page)).toBe('#ff880040')
        await take(1, 1)
        await expect(hex(page)).toHaveValue('#E66E6A80')

        await brush(page, 'Fire').click()
        await colorButton(page).click()
        await take(1, 1)
        await expect(hex(page)).toHaveValue('#E66E6A33')
        await expectOpacity(page, '20%')
        await expect
            .poll(async () => (await savedMap(page)).customZoneTypes[0].color)
            .toBe('#e66e6a33')
        await take(8, 5)
        await expect(hex(page)).toHaveValue('#00FF00B3')
    })
})

test('on a phone, tapping the slider sets it', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'needs a phone')
    await openMap(page, MAP)
    await page.getByRole('button', { name: 'Crates Objects' }).tap()
    await page.getByRole('tab', { name: 'Selected' }).tap()
    await colorButton(page).tap()
    const track = picker(page).getByTestId('opacity-track')
    await expect(track).toBeInViewport({ ratio: 1 })
    await track.tap()
    await expectOpacity(page, '50%')
    await expect.poll(() => legendColor(page)).toBe('#137ece80')
})
