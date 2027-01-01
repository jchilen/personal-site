import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectSays,
    openMap,
    ROWS,
    savedMap,
    spot,
    tool,
} from './map-helpers'

const HAB = { color: '#e66e6a', height: 2, name: 'Hab block' }
const CRATES = { color: '#137ece', height: 1, name: 'Crates' }
const FIRE = 'custom:#ff8800:Fire'

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [
        ['1,1', HAB],
        ['2,1', HAB],
        ['8,1', CRATES],
    ],
    // One under an object, and one on its own
    zones: [[FIRE, ['1,1', '5,5']]],
    legend: [{ id: 'a', ...CRATES, footprint: 1, flipped: false }],
    customZoneTypes: [
        { id: 'z', name: 'Fire', color: '#ff8800', stampSize: 1 },
    ],
    zoneStampSizes: {},
}

const picker = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Color', exact: true })
const eyedropper = (page: Page): Locator =>
    page.getByRole('button', { name: 'Pick a color from the map' })
const colorButton = (page: Page): Locator =>
    page.getByRole('button', { name: /, color$/ })
const hex = (page: Page): Locator =>
    picker(page).getByRole('textbox', { name: 'Hex' })
const isOn = (page: Page): Promise<void> =>
    expect(eyedropper(page)).toHaveAttribute('aria-pressed', 'true')
const isOff = (page: Page): Promise<void> =>
    expect(eyedropper(page)).toHaveAttribute('aria-pressed', 'false')

async function clickTile(
    page: Page,
    area: Locator,
    col: number,
    row: number,
): Promise<void> {
    await page.mouse.click(...(await spot(area, col, row)))
}

test.describe('with a mouse and keyboard', () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(isMobile, 'needs a mouse')
    })

    test('takes an object’s color for a type, then turns off with the picker open', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Draw').click()
        await colorButton(page).click()
        await eyedropper(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            'Pick a color from the map',
        )
        await eyedropper(page).click()
        await isOn(page)
        await expect(area).toHaveCSS('cursor', 'crosshair')
        await page.mouse.move(...(await spot(area, 5, 7)))
        await expect(page.getByTestId('ghost')).toHaveCount(0)

        // An empty tile does nothing. The object is over a zone, and wins
        await clickTile(page, area, 9, 9)
        await isOn(page)
        await clickTile(page, area, 1, 1)
        await isOff(page)
        await expect(hex(page)).toHaveValue('#E66E6A')
        await expect(eyedropper(page)).toBeFocused()
        await expect(area).not.toHaveCSS('cursor', 'crosshair')
        await expect(brush(page, 'Crates')).toBeVisible()
        await expect
            .poll(async () => (await savedMap(page)).legend[0].color)
            .toBe('#e66e6a')
        // Nothing was drawn
        expect((await savedMap(page)).tiles).toHaveLength(MAP.tiles.length)

        // It can still be adjusted, and the next click on the map closes it
        await hex(page).fill('#00ff00')
        await hex(page).press('Enter')
        await expect
            .poll(async () => (await savedMap(page)).legend[0].color)
            .toBe('#00ff00')
        await clickTile(page, area, 9, 9)
        await expect(picker(page)).toHaveCount(0)
        // That click drew a tile too. Everything picked before it was one undo step
        const undo = page.getByRole('button', { name: 'Undo', exact: true })
        await undo.click()
        await expectSays(page, 'Undid draw')
        await undo.click()
        await expectSays(page, 'Undid object type change')
        await expect(colorButton(page)).toContainText('#137ece')
        await expect(undo).toHaveAttribute('aria-disabled', 'true')
    })

    test('takes a zone’s color for what’s selected, which stays selected', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await clickTile(page, area, 1, 1)
        await page.keyboard.down('Shift')
        await clickTile(page, area, 8, 1)
        await page.keyboard.up('Shift')
        await expectSays(page, 'Selected 2 objects')
        await colorButton(page).click()
        await eyedropper(page).click()
        await clickTile(page, area, 5, 5)
        await isOff(page)
        await expect(page.getByTestId('selection')).toHaveCount(2)
        await expect
            .poll(async () =>
                (await savedMap(page)).tiles.map(([, { color }]) => color),
            )
            // Only the color. A zone's opacity is for zones
            .toEqual(['#ff8800', '#ff8800', '#ff8800'])
    })

    test('works for a custom zone', async ({ page }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Stamp').click()
        await brush(page, 'Fire').click()
        await colorButton(page).click()
        await eyedropper(page).click()
        await clickTile(page, area, 8, 1)
        await isOff(page)
        await expect
            .poll(async () => (await savedMap(page)).customZoneTypes[0].color)
            // As faint as it was
            .toBe('#137ece1a')
    })

    test('Esc turns it off and leaves the picker open, and Esc then closes that', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await clickTile(page, area, 1, 1)
        await colorButton(page).click()
        await eyedropper(page).click()
        await isOn(page)
        // Delete is for the selection, which isn't what the map is for now
        await page.keyboard.press('Delete')
        await page.keyboard.press('Escape')
        await isOff(page)
        await expect(picker(page)).toBeVisible()
        await expect(page.getByTestId('selection')).toHaveCount(1)
        // The button has the focus back, so the first one closes its tooltip
        await expect(page.getByRole('tooltip')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('tooltip')).toHaveCount(0)
        await page.keyboard.press('Escape')
        await expect(picker(page)).toHaveCount(0)
        await expect(page.getByTestId('selection')).toHaveCount(1)
    })

    test('dragging draws and moves nothing, and closing the picker turns it off', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await clickTile(page, area, 1, 1)
        await colorButton(page).click()
        await eyedropper(page).click()
        await page.mouse.move(...(await spot(area, 1, 1)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 4, 6)), { steps: 4 })
        await expect(page.getByTestId('move-start')).toHaveCount(0)
        await expect(page.getByTestId('selection-box')).toHaveCount(0)
        await page.mouse.up()
        await isOn(page)
        await tool(page, 'Draw').click()
        await expect(picker(page)).toHaveCount(0)
        await expect(area).not.toHaveCSS('cursor', 'crosshair')
    })

    test('the arrow keys and Enter pick too', async ({ page }) => {
        const area = await openMap(page, {
            ...MAP,
            // Wherever the keyboard starts, there's an object
            tiles: Array.from({ length: COLS * ROWS }, (_, i) => [
                `${i % COLS},${Math.floor(i / COLS)}`,
                HAB,
            ]),
        })
        await colorButton(page).focus()
        await page.keyboard.press('Enter')
        await expect(picker(page)).toBeVisible()
        await eyedropper(page).focus()
        await page.keyboard.press('Enter')
        await expect(area).toBeFocused()
        await page.keyboard.press('ArrowDown')
        await expect(page.getByTestId('map-cursor')).toBeVisible()
        await page.keyboard.press('Enter')
        await isOff(page)
        await expect(eyedropper(page)).toBeFocused()
        await expect(hex(page)).toHaveValue('#E66E6A')
    })
})

test('on a phone, the drawer moves away until a tile is tapped', async ({
    page,
    isMobile,
}) => {
    test.skip(!isMobile, 'needs a phone')
    const area = await openMap(page, MAP)
    await page.getByRole('button', { name: 'Crates Objects' }).tap()
    await page.getByRole('tab', { name: 'Selected' }).tap()
    const drawer = page.getByRole('dialog', { name: 'Brush and selection' })
    // At its tallest, it covers the whole map
    await drawer.getByRole('button', { name: 'Make taller' }).tap()
    await colorButton(page).tap()
    await eyedropper(page).tap()
    await expect(drawer).not.toBeInViewport()
    await expect(picker(page)).toBeHidden()

    const tap = async (col: number, row: number): Promise<void> =>
        page.touchscreen.tap(...(await spot(area, col, row)))
    await tap(9, 9)
    await expect(drawer).not.toBeInViewport()
    await tap(2, 1)
    await expect(drawer).toBeInViewport()
    await expect(picker(page)).toBeInViewport({ ratio: 1 })
    await isOff(page)
    await expect(hex(page)).toHaveValue('#E66E6A')
    await expectNoAxeViolations(page)
    await expect
        .poll(async () => (await savedMap(page)).legend[0].color)
        .toBe('#e66e6a')
    expect((await savedMap(page)).tiles).toHaveLength(MAP.tiles.length)

    // Without a keyboard, anything else on the page brings it back
    await eyedropper(page).tap()
    await expect(drawer).not.toBeInViewport()
    await page.getByRole('button', { name: 'Crates Objects' }).tap()
    await expect(drawer).toBeInViewport()
})
