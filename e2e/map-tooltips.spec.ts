import { expect, test, type Locator, type Page } from '@playwright/test'
import { COLS, openMap, pickMapAction, ROWS, tool } from './map-helpers'
import { DEFAULT_LEGEND } from './seed-map'

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [],
    zones: [],
    legend: DEFAULT_LEGEND,
    customZoneTypes: [],
    zoneStampSizes: {},
}

const button = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })

const rulerNumber = (page: Page, name: string): Locator =>
    page
        .getByRole('toolbar', { name: /^(Columns|Rows)$/ })
        .getByRole('button', { name, exact: true })

async function expectTooltip(page: Page, text: string): Promise<void> {
    await expect(page.getByRole('tooltip')).toHaveText([text])
}

/** Waits out the one that's closing. The next can't open if the mouse jumps away while it fades */
async function expectNoTooltip(page: Page): Promise<void> {
    await expect(page.getByRole('tooltip')).toHaveCount(0)
}

test.describe('with a mouse', () => {
    test.skip(({ isMobile }) => isMobile, 'touch screens have no tooltips')

    test('the tools say what they do, on hover and on focus', async ({
        page,
    }) => {
        await openMap(page, MAP)
        for (const [name, does] of [
            ['Stamp', 'Place one footprint per click'],
            ['Draw', 'Paint while you drag'],
            ['Select', 'Select, edit, and move things on the map'],
            ['Erase', 'Remove objects and zones while you drag'],
            ['Guide', 'Place a crosshair that snaps in place'],
        ]) {
            await tool(page, name).hover()
            await expectTooltip(page, does)
        }
        // In steps, since a jump still counts as on its way into the tooltip
        await page.mouse.move(0, 0, { steps: 10 })
        await expectNoTooltip(page)

        await tool(page, 'Stamp').focus()
        await page.keyboard.press('Tab')
        await expect(tool(page, 'Draw')).toBeFocused()
        await expectTooltip(page, 'Paint while you drag')
    })

    test('the height buttons say what they do', async ({ page }) => {
        await openMap(page, MAP)
        await button(page, 'Lower height').hover()
        await expectTooltip(page, 'Lower height')
        await button(page, 'Raise height').hover()
        await expectTooltip(page, 'Raise height')
    })

    test('undo and redo show their shortcuts once there is something to undo or redo', async ({
        page,
    }) => {
        const map = await openMap(page, MAP)
        await button(page, 'Undo').hover()
        await expectTooltip(page, 'Nothing to undo')
        await button(page, 'Redo').hover()
        await expectTooltip(page, 'Nothing to redo')

        await map.click()
        await button(page, 'Undo').hover()
        await expectTooltip(page, 'Undo (Ctrl + Z)')
        await button(page, 'Undo').click()
        await expectNoTooltip(page)
        await button(page, 'Redo').hover()
        await expectTooltip(page, 'Redo (Ctrl + Shift + Z)')
    })

    test('a tooltip lets clicks through to whatever is under it', async ({
        page,
    }) => {
        await openMap(page, MAP)
        const select = tool(page, 'Select')
        await select.hover()
        const tooltip = page.locator('[data-slot="tooltip-content"]')
        await expect(tooltip).toBeVisible()
        const under = await tooltip.evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            const at = document.elementFromPoint(x + width / 2, y + height / 2)
            return at?.closest('[data-radix-popper-content-wrapper]') === null
        })
        expect(under).toBe(true)
    })

    test('clicking a control hides its tooltip until the mouse comes back', async ({
        page,
    }) => {
        const map = await openMap(page, MAP)
        await map.click()
        await map.click({ position: { x: 5, y: 5 }, force: true })
        const undo = button(page, 'Undo')
        await undo.hover()
        await expectTooltip(page, 'Undo (Ctrl + Z)')
        // Until it locks, which gives it another tooltip
        while ((await undo.getAttribute('aria-disabled')) !== 'true') {
            await undo.click()
        }
        await expectNoTooltip(page)
        const box = await undo.boundingBox()
        if (!box) throw new Error('Not on the page')
        await page.mouse.move(box.x + 5, box.y + 5, { steps: 3 })
        await page.mouse.move(box.x + 20, box.y + 20, { steps: 3 })
        await expectNoTooltip(page)

        await page.mouse.move(0, 0, { steps: 10 })
        await undo.hover()
        await expectTooltip(page, 'Nothing to undo')
    })

    test('Escape right after a click closes the dialog, not the hidden tooltip', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await button(page, 'Export').click()
        const dialog = page.getByRole('dialog', { name: 'Export' })
        const option = dialog.getByRole('switch', { name: 'Grid lines' })
        await option.hover()
        await expect(page.getByRole('tooltip')).toBeVisible()
        // No wait in between, which would let the tooltip finish fading
        await page.mouse.down()
        await page.mouse.up()
        await page.keyboard.press('Escape')
        await expect(dialog).toHaveCount(0)

        // A click on one that's already fading doesn't leave it behind
        await button(page, 'Export').click()
        await option.hover()
        await expect(page.getByRole('tooltip')).toBeVisible()
        await page.mouse.move(0, 0)
        await option.dispatchEvent('click')
        await expectNoTooltip(page)

        // While a tooltip shows, the first Escape is for it
        await option.hover()
        await expect(page.getByRole('tooltip')).toBeVisible()
        await page.keyboard.press('Escape')
        await expectNoTooltip(page)
        await expect(dialog).toBeVisible()
    })

    test('a press that locks a control doesn’t bring up the reason until later', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await page.getByRole('button', { name: /colors and size$/ }).click()
        const mapWindow = page.getByRole('dialog', { name: 'Map', exact: true })
        await mapWindow.getByRole('button', { name: /, background$/ }).click()
        const hex = page.getByRole('textbox', { name: 'Hex' })
        await hex.fill('#ffffff')
        await hex.press('Enter')
        await hex.press('Escape')
        const reset = mapWindow.getByRole('button', {
            name: 'Reset to default',
        })
        await expect(reset).toHaveAttribute('aria-disabled', 'false')
        // Focus from the keyboard brings up a tooltip right away, and a mouse only after a moment
        await expect(hex).toHaveCount(0)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Tab')
        await expect(reset).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(reset).toHaveAttribute('aria-disabled', 'true')
        await expectNoTooltip(page)

        await mapWindow.getByText('Exports at').hover()
        await reset.hover()
        await expectTooltip(page, 'Already the default colors')
    })

    test('a key press hides a control’s tooltip until focus comes back', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await tool(page, 'Stamp').focus()
        await page.keyboard.press('Tab')
        await expectTooltip(page, 'Paint while you drag')
        await page.keyboard.press('Enter')
        await expect(tool(page, 'Draw')).toHaveAttribute('aria-pressed', 'true')
        await expectNoTooltip(page)
        await page.keyboard.press('Tab')
        await page.keyboard.press('Shift+Tab')
        await expectTooltip(page, 'Paint while you drag')
    })

    test('ruler numbers say whether a click draws a line or removes it', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await rulerNumber(page, 'Draw a line at column 4').hover()
        await expectTooltip(page, 'Draw a line from here')
        await rulerNumber(page, 'Draw a line at column 4').click()
        await expectNoTooltip(page)

        const lit = rulerNumber(page, 'Remove the line at column 4')
        await expect(lit).toHaveAttribute('aria-pressed', 'true')
        await rulerNumber(page, 'Draw a line at row 4').hover()
        await expectTooltip(page, 'Draw a line from here')
        await lit.hover()
        await expectTooltip(page, 'Remove this line')

        await rulerNumber(page, 'Draw a line at row 3').focus()
        await page.keyboard.press('ArrowDown')
        await expect(rulerNumber(page, 'Draw a line at row 4')).toBeFocused()
        await expectTooltip(page, 'Draw a line from here')
    })

    test('the export switches explain themselves from their labels too', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await button(page, 'Export').click()
        const dialog = page.getByRole('dialog', { name: 'Export' })
        const names = dialog.getByRole('switch', { name: 'Object names' })
        for (const [label, says] of [
            ['Grid lines', "Turn off to use Foundry's grid instead"],
            ['Borders', 'Lines between objects and object borders'],
            [
                'Transparent background',
                'Leaves the background out of the export',
            ],
            ['Labels', 'Height numbers and zone names'],
            ['Object names', "Names you've typed for object types"],
        ]) {
            const row = await dialog
                .getByText(label, { exact: true })
                .boundingBox()
            if (!row) throw new Error('Not on the page')
            await page.mouse.move(row.x + 5, row.y + row.height / 2)
            await expectTooltip(page, says)
        }
        // It doesn't cover the switch above
        await names.hover()
        await expectTooltip(page, "Names you've typed for object types")
        await dialog.getByRole('switch', { name: 'Labels' }).click()
        await expect(
            dialog.getByRole('switch', { name: 'Labels' }),
        ).toBeChecked()

        // Clicking a label still works its switch
        await dialog
            .getByText('Object names', { exact: true })
            .hover({ force: true })
        await expect(names).not.toBeChecked()
        await page.mouse.down()
        await page.mouse.up()
        await expect(names).toBeChecked()

        await dialog.getByRole('switch', { name: 'Zones' }).focus()
        await page.keyboard.press('Tab')
        await expectTooltip(page, 'Height numbers and zone names')
    })
})

test('touch screens show no tooltips on the tools', async ({
    page,
    isMobile,
}) => {
    test.skip(!isMobile, 'needs a touch screen')
    await openMap(page, MAP)
    await tool(page, 'Draw').tap()
    await expect(tool(page, 'Draw')).toHaveAttribute('aria-pressed', 'true')
    await expectNoTooltip(page)
    await pickMapAction(page, 'Export')
    const labels = page.getByRole('switch', { name: 'Labels' })
    await labels.tap()
    await expect(labels).toBeChecked()
    await expectNoTooltip(page)
})
