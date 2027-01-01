import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectAutoName,
    expectNoAxeViolations,
    expectSays,
    expectTiles,
    nameField,
    openMap,
    placedNote,
    ROWS,
    savedMap,
    spot,
    tool,
    typeNote,
} from './map-helpers'
import { DEFAULT_LEGEND } from './seed-map'

const HAB = { color: '#e66e6a', height: 2, name: 'Hab block' }
const CRATES = { color: '#137ece', height: 1, name: 'Crates' }
const FIRE = 'custom:#ff8800:Fire'

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    // Two crates side by side with a hab block on their right, and another one further off
    tiles: [
        ['1,1', CRATES],
        ['2,1', CRATES],
        ['3,1', HAB],
        ['4,1', HAB],
        ['8,6', HAB],
    ],
    zones: [
        ['EZ', ['1,1', '1,2']],
        [FIRE, ['8,3', '9,3']],
    ],
    legend: [
        { id: 'a', ...CRATES, footprint: 1, flipped: false },
        { id: 'b', ...HAB, footprint: 3, flipped: false },
        {
            id: 'c',
            color: '#bbea7a',
            height: 4,
            footprint: 1,
            flipped: false,
        },
    ],
    customZoneTypes: [],
    zoneStampSizes: {},
}

const DEFAULT_MAP = {
    ...MAP,
    grid: { ...MAP.grid, kind: 'hex' },
    legend: DEFAULT_LEGEND,
}

const button = (page: Page, name: string | RegExp): Locator =>
    page.getByRole('button', { name, exact: true })
const heading = (page: Page, name: string): Locator =>
    page.getByRole('heading', { name, exact: true })
const heightField = (page: Page): Locator =>
    page.getByRole('textbox', { name: 'Height' })
const infinite = (page: Page): Locator => button(page, 'Infinite height')
const footprint = (page: Page, name: string): Locator =>
    page
        .getByRole('radiogroup', { name: 'Footprint' })
        .getByRole('radio', { name, exact: true })
const colorButton = (page: Page): Locator =>
    page.getByRole('button', { name: /, color$/ })

async function dragBox(
    page: Page,
    area: Locator,
    from: [number, number],
    to: [number, number],
): Promise<void> {
    await page.mouse.move(...(await spot(area, ...from)))
    await page.mouse.down()
    await page.mouse.move(...(await spot(area, ...to)), { steps: 4 })
    await page.mouse.up()
}

/** Checks a tile's height, once the page has saved */
async function expectHeights(
    page: Page,
    heights: Record<string, number | string>,
): Promise<void> {
    await expect
        .poll(async () => {
            const { tiles } = await savedMap(page)
            const found = new Map(tiles.map(([id, tile]) => [id, tile.height]))
            return Object.fromEntries(
                Object.keys(heights).map((id) => [id, found.get(id)]),
            )
        })
        .toEqual(heights)
}

test.describe('in the desktop layout', () => {
    test.skip(({ isMobile }) => isMobile, 'phones get these in a drawer')

    test.describe('the legend', () => {
        test('starts with four sizes', async ({ page }) => {
            await openMap(page, DEFAULT_MAP)
            const rows = page
                .getByRole('radiogroup', { name: 'Objects' })
                .getByRole('radio')
            await expect(rows).toHaveText([
                /Size ½.*1 hex/,
                /Size 1.*1 hex/,
                /Size 2.*3 hexes/,
                /Size 3.*7 hexes/,
            ])
            await expect(button(page, 'Reset object types')).toHaveAttribute(
                'aria-disabled',
                'true',
            )
        })

        test('new types take the palette in order, and become the brush', async ({
            page,
        }) => {
            await openMap(page, DEFAULT_MAP)
            for (const color of ['#1ab6a7', '#a855a7', '#d2a408']) {
                await button(page, 'Add type').click()
                await expect(colorButton(page)).toHaveText(color)
                await expectAutoName(page, 'Size 1')
            }
            await expect(brush(page, 'Size 1').last()).toBeChecked()
        })

        test('a name follows the height and footprint until one is typed', async ({
            page,
        }) => {
            await openMap(page, DEFAULT_MAP)
            await brush(page, 'Size 2').click()
            const name = nameField(page)
            await button(page, 'Raise height').click()
            await expectAutoName(page, 'Height 3')
            await expect(brush(page, 'Height 3')).toBeChecked()
            await footprint(page, '7 hexes').click()
            await expectAutoName(page, 'Size 3')

            await name.fill('Tower')
            await button(page, 'Raise height').click()
            await expect(name).toHaveValue('Tower')
            await expect(brush(page, 'Tower')).toBeChecked()

            await name.fill('')
            await name.press('Enter')
            await expect(brush(page, 'Height 4')).toBeChecked()
            await expectAutoName(page, 'Height 4')
            await name.fill('x'.repeat(40))
            await expect(name).toHaveValue('x'.repeat(30))
        })

        test('½ works with any footprint, and only the triangle flips', async ({
            page,
        }) => {
            const area = await openMap(page, DEFAULT_MAP)
            const flip = button(page, 'Flip')
            await brush(page, 'Size ½').click()
            await footprint(page, '3 hexes').click()
            await expect(footprint(page, '3 hexes')).toBeChecked()
            await expectAutoName(page, 'Height ½')
            await expect(brush(page, 'Height ½')).toBeChecked()
            await flip.click()
            await expect(flip).toHaveAttribute('aria-pressed', 'true')
            await page.mouse.click(...(await spot(area, 5, 5)))
            await expectSays(page, 'Placed height ½')

            await footprint(page, '1 hex').click()
            await expectAutoName(page, 'Size ½')
            await flip.hover()
            await expect(page.getByRole('tooltip')).toHaveText(
                'Flip (Only the 3-hex triangle flips)',
            )
        })

        test('a stamped piece keeps its type’s name, and a drawn one doesn’t get a size', async ({
            page,
        }) => {
            const area = await openMap(page, { ...DEFAULT_MAP, tiles: [] })
            await brush(page, 'Size 1').click()
            await page.mouse.click(...(await spot(area, 3, 2)))
            await expectSays(page, 'Placed size 1')
            await nameField(page).fill('Crate')
            await tool(page, 'Draw').click()
            await nameField(page).fill('')
            await nameField(page).blur()
            await page.mouse.click(...(await spot(area, 7, 7)))
            await expectSays(page, 'Drew 1 tile')

            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 3, 2)))
            await expectAutoName(page, 'Size 1')
            // It isn't size 1 at another height
            await button(page, 'Raise height').click()
            await expectAutoName(page, 'Height 2')
            await page.mouse.click(...(await spot(area, 7, 7)))
            await expectAutoName(page, 'Height 1')
        })

        test('changing a type leaves what’s on the map alone', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await brush(page, 'Crates').click()
            await button(page, 'Raise height').click()
            await button(page, 'Raise height').click()
            await page.mouse.click(...(await spot(area, 5, 8)))
            await expectHeights(page, { '1,1': 1, '5,8': 3 })
        })

        test('the trash can deletes a row, and the brush moves to the next', async ({
            page,
        }) => {
            await openMap(page, MAP)
            await brush(page, 'Hab block').click()
            const trash = button(page, 'Delete Hab block')
            await brush(page, 'Crates').hover()
            await expect(trash).toBeHidden()
            await expect(button(page, 'Delete Crates')).toBeVisible()
            await brush(page, 'Hab block').hover()
            await trash.click()
            await expectSays(page, 'Deleted Hab block')
            await expect(brush(page, 'Hab block')).toHaveCount(0)
            await expect(brush(page, 'Height 4')).toBeChecked()
            await expect(brush(page, 'Height 4')).toBeFocused()

            // The last row has none after it, so the brush moves up
            await button(page, 'Delete type').click()
            await expect(brush(page, 'Crates')).toBeChecked()
            await expect(button(page, 'Delete type')).toBeFocused()
            await button(page, 'Delete type').click()
            await expect(brush(page, 'OZ, Objective Zone')).toBeFocused()
            // Placed pieces stay
            await expectTiles(page, 'Hab block', ['3,1', '4,1', '8,6'])
        })

        test('the Delete key does the same on a row', async ({ page }) => {
            await openMap(page, MAP)
            await brush(page, 'Crates').focus()
            await page.keyboard.press('ArrowDown')
            await expect(brush(page, 'Hab block')).toBeFocused()
            await expect(button(page, 'Delete Hab block')).toBeVisible()
            await page.keyboard.press('Delete')
            await expect(brush(page, 'Hab block')).toHaveCount(0)
            await expect(brush(page, 'Height 4')).toBeFocused()
            // It wasn't the brush
            await expect(brush(page, 'Crates')).toBeChecked()
        })

        test('Reset object types asks first, and leaves the map alone', async ({
            page,
        }) => {
            await openMap(page, MAP)
            const reset = button(page, 'Reset object types')
            await reset.click()
            const dialog = page.getByRole('alertdialog', {
                name: 'Reset object types?',
            })
            await dialog.getByRole('button', { name: 'Cancel' }).click()
            await expect(brush(page, 'Crates')).toBeVisible()
            await reset.click()
            await dialog.getByRole('button', { name: 'Reset' }).click()
            await expect(brush(page, 'Crates')).toHaveCount(0)
            await expect(brush(page, 'Size ½')).toBeChecked()
            await expect(reset).toBeFocused()
            await expect(reset).toHaveAttribute('aria-disabled', 'true')
            await expectTiles(page, 'Crates', ['1,1', '2,1'])
        })
    })

    test('a stamped triangle is size 2 only at height 2', async ({ page }) => {
        const area = await openMap(page, {
            ...DEFAULT_MAP,
            tiles: [],
            legend: [{ ...MAP.legend[2], height: 1, footprint: 2 }],
        })
        await page.mouse.click(...(await spot(area, 5, 5)))
        await expectSays(page, 'Placed height 1')
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 5, 5)))
        await button(page, 'Raise height').click()
        await expectAutoName(page, 'Size 2')
        await button(page, 'Lower height').click()
        await expectAutoName(page, 'Height 1')
    })

    test('Draw copies a name you typed', async ({ page }) => {
        const area = await openMap(page, MAP)
        await brush(page, 'Hab block').click()
        await tool(page, 'Draw').click()
        await footprint(page, '1 square').click()
        await page.mouse.click(...(await spot(area, 5, 8)))
        await expectTiles(page, 'Hab block', ['3,1', '4,1', '5,8', '8,6'])
    })

    test('a button that turns off softens on hover, and a choice that stays on doesn’t', async ({
        page,
    }) => {
        await openMap(page, DEFAULT_MAP)
        // Colors change right away, so they can be compared
        await page.addStyleTag({ content: '* { transition: none !important }' })
        const border = (control: Locator): Promise<string> =>
            control.evaluate((node) => getComputedStyle(node).borderTopColor)
        await infinite(page).click()
        await tool(page, 'Guide').click()
        const turnOff = [infinite(page), tool(page, 'Guide')]
        const stayOn = [footprint(page, '1 hex'), tool(page, 'Stamp')]
        for (const control of turnOff) {
            await page.mouse.move(5, 5)
            const on = await border(control)
            await control.hover()
            expect(await border(control)).not.toBe(on)
        }
        await tool(page, 'Guide').click()
        for (const control of stayOn) {
            await page.mouse.move(5, 5)
            const on = await border(control)
            await control.hover()
            expect(await border(control)).toBe(on)
        }
    })

    test('∞ comes from the site’s own font, in both weights', async ({
        page,
    }) => {
        await openMap(page, {
            ...DEFAULT_MAP,
            legend: [{ ...MAP.legend[2], height: 'infinite' }],
        })
        await expect(brush(page, 'Height ∞')).toBeVisible()
        // The browser only downloads a font once something on the page uses it. The badge is bold, and
        // the right-click menu is regular
        const area = page.getByRole('application')
        await page.mouse.click(...(await spot(area, 5, 5)))
        await page.mouse.click(...(await spot(area, 5, 5)), { button: 'right' })
        await expect(
            page.getByRole('menuitem', { name: 'Height ∞', exact: true }),
        ).toBeVisible()
        await expect
            .poll(() =>
                page.evaluate(() =>
                    [...document.fonts]
                        .filter(({ unicodeRange }) => unicodeRange === 'U+221E')
                        .map(({ weight, status }) => `${weight} ${status}`),
                ),
            )
            .toEqual(['100 549 loaded', '550 900 loaded'])
    })

    test.describe('the height field', () => {
        test('takes a typed height, and puts the old one back for anything else', async ({
            page,
        }) => {
            await openMap(page, DEFAULT_MAP)
            await brush(page, 'Size 2').click()
            const field = heightField(page)
            await expect(field).toHaveValue('2')
            await field.fill('42')
            // Nothing changes until it's applied
            await expect(brush(page, 'Size 2')).toBeChecked()
            await field.press('Enter')
            await expect(brush(page, 'Height 42')).toBeChecked()

            await field.fill('.5')
            await field.blur()
            await expect(field).toHaveValue('½')
            await expect(brush(page, 'Height ½')).toBeChecked()

            await field.fill('7')
            await field.press('Escape')
            await expect(field).toHaveValue('½')
            for (const typed of ['0', '100', '1.5', 'tall', '']) {
                await field.fill(typed)
                await field.press('Enter')
                await expect(field).toHaveValue('½')
            }
        })

        test('stops at −99 and 99', async ({ page }) => {
            await openMap(page, DEFAULT_MAP)
            const field = heightField(page)
            const raise = button(page, 'Raise height')
            await field.fill('98')
            await field.press('Enter')
            await raise.click()
            await expect(field).toHaveValue('99')
            await expect(raise).toHaveAttribute('aria-disabled', 'true')
            await page.mouse.move(5, 5, { steps: 5 })
            await expect(page.getByRole('tooltip')).toHaveCount(0)
            await raise.hover()
            await expect(page.getByRole('tooltip')).toHaveText(
                '99 is the highest number',
            )
            await field.fill('-98')
            await field.press('Enter')
            const lower = button(page, 'Lower height')
            await lower.click()
            await expect(field).toHaveValue('−99')
            await expect(lower).toHaveAttribute('aria-disabled', 'true')
            await page.mouse.move(5, 5, { steps: 5 })
            await expect(page.getByRole('tooltip')).toHaveCount(0)
            await lower.hover()
            await expect(page.getByRole('tooltip')).toHaveText(
                "Can't go lower than −99",
            )
        })

        test('goes below zero, on the map, in the panels and after a reload', async ({
            page,
        }) => {
            const area = await openMap(page, { ...DEFAULT_MAP, tiles: [] })
            await brush(page, 'Size 2').click()
            const field = heightField(page)
            for (const height of ['1', '½', '−½', '−1', '−2']) {
                await button(page, 'Lower height').click()
                await expect(field).toHaveValue(height)
            }
            await expect(brush(page, 'Height −2')).toBeChecked()
            await expectAutoName(page, 'Height −2')
            await page.mouse.click(...(await spot(area, 5, 5)))
            await expectSays(page, 'Placed height −2')
            const onMap = area.getByText('−2', { exact: true }).first()
            await expect(onMap).toBeVisible()

            for (const [typed, shown] of [
                ['−7', '−7'],
                ['-.5', '−½'],
                ['-0', '−½'],
                ['-100', '−½'],
                ['-99', '−99'],
            ]) {
                await field.fill(typed)
                await field.press('Enter')
                await expect(field).toHaveValue(shown)
            }
            await page.reload()
            await expect(onMap).toBeVisible()
            await expect(brush(page, 'Height −99')).toBeVisible()
        })

        test('the widest range fits the field', async ({ page }) => {
            const tile = { color: '#e66e6a' }
            const area = await openMap(page, {
                ...DEFAULT_MAP,
                tiles: [
                    ['1,1', { ...tile, height: -99, lastNumber: -99 }],
                    ['3,1', { ...tile, height: -88, lastNumber: -88 }],
                ],
            })
            await tool(page, 'Select').click()
            await dragBox(page, area, [1, 1], [3, 1])
            const field = heightField(page)
            await expect(field).toHaveValue('−99 to −88')
            const [text, room] = await field.evaluate((input) => [
                input.scrollWidth,
                input.clientWidth,
            ])
            expect(text).toBeLessThanOrEqual(room)
        })

        test('∞ turns on and off, and goes back to the last number', async ({
            page,
        }) => {
            await openMap(page, DEFAULT_MAP)
            await brush(page, 'Size 3').click()
            const field = heightField(page)
            const raise = button(page, 'Raise height')
            await infinite(page).click()
            await expect(infinite(page)).toHaveAttribute('aria-pressed', 'true')
            await expect(field).toHaveValue('∞')
            await expect(raise).toHaveAttribute('aria-disabled', 'true')
            await raise.hover()
            await expect(page.getByRole('tooltip')).toHaveText('Already ∞')

            // It's remembered while another type is picked
            await brush(page, 'Size 1').click()
            await brush(page, 'Height ∞').click()
            await infinite(page).click()
            await expect(field).toHaveValue('3')
            await expect(infinite(page)).toHaveAttribute(
                'aria-pressed',
                'false',
            )
            await infinite(page).click()
            await button(page, 'Lower height').click()
            await expect(field).toHaveValue('3')
        })

        test('∞ goes back to its number after a reload, and stamps pass it on', async ({
            page,
        }) => {
            const area = await openMap(page, { ...DEFAULT_MAP, tiles: [] })
            await brush(page, 'Size 3').click()
            await infinite(page).click()
            await page.mouse.click(...(await spot(area, 5, 5)))
            await expectHeights(page, { '5,5': 'infinite' })
            await page.reload()

            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 5, 5)))
            await infinite(page).click()
            await expect(heightField(page)).toHaveValue('3')
            await expectAutoName(page, 'Size 3')
            await brush(page, 'Height ∞').click()
            await button(page, 'Lower height').click()
            await expect(brush(page, 'Size 3')).toBeChecked()
        })

        test('∞ goes back to the latest number, not the first', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 8, 6)))
            const field = heightField(page)
            for (const last of ['2', '5']) {
                await field.fill(last)
                await field.press('Enter')
                await infinite(page).click()
                await expect(field).toHaveValue('∞')
                await infinite(page).click()
                await expect(field).toHaveValue(last)
            }
        })

        test('clicking the map right after typing uses what was typed', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await brush(page, 'Crates').click()
            await heightField(page).fill('8')
            await page.mouse.click(...(await spot(area, 5, 8)))
            await expectHeights(page, { '5,8': 8 })
        })
    })

    test.describe('zones', () => {
        test('a custom zone is named right away, then paints and erases', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await button(page, 'Add custom zone').click()
            await expect(nameField(page)).toBeFocused()
            await page.keyboard.type('Smoke')
            await page.keyboard.press('Enter')
            await expect(brush(page, 'Smoke')).toBeChecked()
            await footprint(page, '4 squares').click()
            await page.mouse.click(...(await spot(area, 5, 7)))
            await expectSays(page, 'Placed Smoke')
            const smoke = async (): Promise<number | undefined> =>
                (await savedMap(page)).zones.find(([key]) =>
                    key.endsWith(':Smoke'),
                )?.[1].length
            await expect.poll(smoke).toBe(4)
            await tool(page, 'Erase').click()
            await page.mouse.click(...(await spot(area, 5, 7)))
            await expect.poll(smoke).toBe(3)

            // It can't be left without a name
            await nameField(page).fill('')
            await nameField(page).blur()
            await expect(nameField(page)).toHaveValue('Smoke')

            await button(page, 'Delete type').click()
            await expect(brush(page, 'Smoke')).toHaveCount(0)
            await expect(brush(page, 'Hard Cover')).toBeFocused()
            await expect.poll(smoke).toBe(3)
        })

        test('a placed custom zone is edited on its own, and can go back to the zones', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 8, 3)))
            await expect(nameField(page)).toHaveValue('Fire')
            await nameField(page).fill('Lava')
            await nameField(page).press('Enter')
            await expect(nameField(page)).toHaveValue('Lava')
            await expect(page.getByTestId('selection')).toBeVisible()

            const add = button(page, 'Add to zones')
            await add.click()
            await expect(brush(page, 'Lava')).toBeVisible()
            await expect(add).toHaveAttribute('aria-disabled', 'true')

            // Adding it is one step and typing a whole name is another, and the zone stays selected
            await add.press('Control+z')
            await expect(brush(page, 'Lava')).toHaveCount(0)
            await expect(nameField(page)).toHaveValue('Lava')
            await add.press('Control+z')
            await expect(nameField(page)).toHaveValue('Fire')
            await add.press('Control+Shift+Z')
            await expect(nameField(page)).toHaveValue('Lava')
            await button(page, 'Delete zone').click()
            await expectSays(page, 'Deleted Lava')
        })

        test('built-in zones only have a footprint', async ({ page }) => {
            await openMap(page, MAP)
            await brush(page, 'EZ, Extraction Zone').click()
            const title = heading(page, 'Extraction Zone').getByRole('button')
            await expect(title).toHaveAttribute('aria-disabled', 'true')
            await title.hover()
            await expect(page.getByRole('tooltip')).toHaveText(
                'Only custom zones can be renamed',
            )
            await expect(footprint(page, '1 square')).toBeChecked()
            await expect(nameField(page)).toHaveCount(0)
            await expect(button(page, /^Rename /)).toHaveCount(0)
            await expect(button(page, 'Delete type')).toHaveCount(0)
        })
    })

    test.describe('what’s selected', () => {
        test('the panel follows the brush, except with Select', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await expect(typeNote(page)).toBeVisible()
            await tool(page, 'Select').click()
            await expect(page.getByText('Nothing selected')).toBeVisible()
            await page.mouse.click(...(await spot(area, 8, 6)))
            await expect(placedNote(page)).toBeVisible()
            await button(page, 'Delete object').click()
            await expect(button(page, 'Delete type')).toHaveCount(0)
            // Even the row that's already lit brings up its type
            await brush(page, 'Crates').click()
            await expect(typeNote(page)).toBeVisible()
            await expect(nameField(page)).toHaveValue('Crates')
        })

        test('raising an object past its neighbor’s height leaves the neighbor alone', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 1, 1)))
            const raise = button(page, 'Raise height')
            await colorButton(page).click()
            // The hab block's color, so height 2 matches it exactly
            await page.getByRole('textbox', { name: 'Hex' }).fill('#e66e6a')
            await page.keyboard.press('Enter')
            await page.keyboard.press('Escape')
            await expect(colorButton(page)).toHaveText('#e66e6a')

            await raise.click()
            await expect(placedNote(page)).toBeVisible()
            await expect(nameField(page)).toHaveValue('Crates')
            await raise.click()
            await expectHeights(page, { '1,1': 3, '2,1': 3, '3,1': 2 })
            // Both clicks are one step
            await raise.press('Control+z')
            await expectHeights(page, { '1,1': 1, '3,1': 2 })
            await expect(placedNote(page)).toBeVisible()
        })

        test('Ctrl + click and Shift + click pick several things', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 1, 1)))
            await page.keyboard.down('Control')
            await page.mouse.click(...(await spot(area, 3, 1)))
            // Nothing's there, and nothing changes
            await page.mouse.click(...(await spot(area, 6, 9)))
            await page.keyboard.up('Control')
            await expectSays(page, 'Selected 2 objects')
            await page.keyboard.down('Shift')
            await page.mouse.click(...(await spot(area, 8, 6)))
            await expect(heading(page, '3 objects selected')).toBeVisible()
            await page.mouse.click(...(await spot(area, 4, 1)))
            await expect(heading(page, '2 objects selected')).toBeVisible()
            await page.mouse.click(...(await spot(area, 8, 3)))
            await page.keyboard.up('Shift')
            await expect(
                heading(page, '2 objects and 1 zone selected'),
            ).toBeVisible()
            await button(page, 'Delete all').click()
            await expectTiles(page, 'Crates', [])
            await expectTiles(page, 'Hab block', ['3,1', '4,1'])
            await area.press('Control+z')
            await expectSays(page, 'Undid delete')
            await expectTiles(page, 'Hab block', ['3,1', '4,1', '8,6'])
        })

        test('dragging selects every object and zone the box touches', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            // From on top of an object
            await dragBox(page, area, [2, 1], [3, 2])
            await expect(heading(page, '2 objects selected')).toBeVisible()
            await page.keyboard.down('Shift')
            await dragBox(page, area, [7, 5], [8, 6])
            await page.keyboard.up('Shift')
            await expect(heading(page, '3 objects selected')).toBeVisible()

            const raise = button(page, 'Raise height')
            await expect(heightField(page)).toHaveValue('1–2')
            await expect(colorButton(page)).toHaveText('Mixed')
            // Each one goes up by one
            await raise.click()
            await expectHeights(page, { '1,1': 2, '3,1': 3, '8,6': 3 })
            await infinite(page).click()
            await expect(heightField(page)).toHaveValue('∞')
            await expectHeights(page, {
                '1,1': 'infinite',
                '3,1': 'infinite',
                '8,6': 'infinite',
            })
            await button(page, 'Lower height').click()
            await expect(heightField(page)).toHaveValue('2–3')
            await heightField(page).fill('12')
            await heightField(page).press('Enter')
            await expectHeights(page, { '1,1': 12, '3,1': 12, '8,6': 12 })
            // All of it is one step
            await raise.press('Control+z')
            await expectHeights(page, { '1,1': 1, '3,1': 2, '8,6': 2 })

            await dragBox(page, area, [6, 8], [7, 9])
            await expectSays(page, 'Nothing selected')

            // The same things, whether an object or a zone was picked last
            for (const name of ['Crates', 'EZ, Extraction Zone']) {
                await brush(page, name).click()
                await tool(page, 'Select').click()
                await dragBox(page, area, [0, 0], [9, 4])
                await expect(
                    heading(page, '2 objects and 2 zones selected'),
                ).toBeVisible()
            }
        })

        test('height and color change only the objects in a mixed selection', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            const { zones } = await savedMap(page)
            await tool(page, 'Select').click()
            await dragBox(page, area, [0, 0], [9, 4])
            await expect(heightField(page)).toHaveValue('1–2')
            await button(page, 'Raise height').click()
            await expectHeights(page, { '1,1': 2, '3,1': 3, '8,6': 2 })
            await colorButton(page).click()
            await page.getByRole('textbox', { name: 'Hex' }).fill('#bbea7a')
            await page.keyboard.press('Enter')
            await page.keyboard.press('Escape')
            await expect(colorButton(page)).toHaveText('#bbea7a')
            await expect
                .poll(async () =>
                    (await savedMap(page)).tiles.map(([id, tile]) => [
                        id,
                        tile.color,
                    ]),
                )
                .toEqual([
                    ['1,1', '#bbea7a'],
                    ['2,1', '#bbea7a'],
                    ['3,1', '#bbea7a'],
                    ['4,1', '#bbea7a'],
                    ['8,6', HAB.color],
                ])
            // An older map's zones are saved with how faint they are
            expect((await savedMap(page)).zones).toEqual(
                zones.map(([key, cells]) => [
                    key === FIRE ? 'custom:#ff88001a:Fire' : key,
                    cells,
                ]),
            )
            // Everything is still selected
            await expect(
                heading(page, '2 objects and 2 zones selected'),
            ).toBeVisible()
            await area.press('Delete')
            await expectTiles(page, 'Hab block', ['8,6'])
            await expect
                .poll(async () => (await savedMap(page)).zones)
                .toEqual([])
        })

        test('Esc drops the box', async ({ page }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.move(...(await spot(area, 0, 0)))
            await page.mouse.down()
            await page.mouse.move(...(await spot(area, 5, 5)), { steps: 3 })
            const box = page.getByTestId('selection-box')
            await expect(box).toBeVisible()
            await page.keyboard.press('Escape')
            await expect(box).toHaveCount(0)
            await page.mouse.up()
            await expect(page.getByText('Nothing selected')).toBeVisible()
        })

        test('on a Mac, Cmd + click adds and Ctrl + click is a right-click', async ({
            page,
        }) => {
            await page.addInitScript(() =>
                Object.defineProperty(navigator, 'platform', {
                    value: 'MacIntel',
                }),
            )
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 1, 1)))
            await page.keyboard.down('Meta')
            await page.mouse.click(...(await spot(area, 8, 6)))
            await page.keyboard.up('Meta')
            await expectSays(page, 'Selected 2 objects')

            // The browser reports a right-click right after the press
            const at = await spot(area, 3, 1)
            await page.mouse.move(...at)
            await page.keyboard.down('Control')
            await page.mouse.down()
            await area.dispatchEvent('contextmenu', {
                clientX: at[0],
                clientY: at[1],
            })
            await page.mouse.up()
            await page.keyboard.up('Control')
            await expect(
                page
                    .getByRole('menu', { name: 'Select' })
                    .getByRole('menuitem', { name: 'Hab block', exact: true }),
            ).toBeVisible()
        })

        test('the menu adds with Shift + Enter, and so does the map', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 1, 1)))
            await page.keyboard.press('Shift+F10')
            await expect(page.getByTestId('map-cursor')).toBeVisible()
            await page.keyboard.press('Shift+F10')
            const menu = page.getByRole('menu', { name: 'Select' })
            await expect(menu).toBeVisible()
            await page.keyboard.press('ArrowDown')
            await expect(
                menu.getByRole('menuitem', { name: 'EZ, Extraction Zone' }),
            ).toBeFocused()
            await page.keyboard.press('Shift+Enter')
            await expect(menu).toHaveCount(0)
            await expectSays(page, 'Selected 1 object and 1 zone')
            await expect(area).toBeFocused()
            await page.keyboard.press('ArrowRight')
            await page.keyboard.press('ArrowRight')
            await page.keyboard.press('Shift+Enter')
            await expectSays(page, 'Selected 2 objects and 1 zone')
        })
    })

    test.describe('the name in the title', () => {
        const pencil = (page: Page): Locator => button(page, /^Rename /)

        test('Enter and clicking away save it, and Esc puts it back', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 8, 6)))
            const name = nameField(page)
            await name.click()
            await name.fill('Tower')
            // Nothing changes until it's saved
            await expectTiles(page, 'Hab block', ['3,1', '4,1', '8,6'])
            await name.press('Enter')
            await expect(name).not.toBeFocused()
            await expectTiles(page, 'Tower', ['8,6'])

            await name.click()
            await page.keyboard.type('Oops')
            await page.keyboard.press('Escape')
            await expect(name).toHaveValue('Tower')
            await expect(name).not.toBeFocused()
            // Esc only left the field
            await expect(placedNote(page)).toBeVisible()
            await expectTiles(page, 'Tower', ['8,6'])

            // Clicking away saves it to what was selected, not to what the click selects
            await pencil(page).click()
            await expect(name).toBeFocused()
            await page.keyboard.type('Keep')
            await page.mouse.click(...(await spot(area, 1, 1)))
            await expect(name).toHaveValue('Crates')
            await expectTiles(page, 'Keep', ['8,6'])
            await expectTiles(page, 'Crates', ['1,1', '2,1'])
            // Each name is one step
            await area.press('Control+z')
            await expectTiles(page, 'Tower', ['8,6'])
            await area.press('Control+z')
            await expectTiles(page, 'Hab block', ['3,1', '4,1', '8,6'])
        })

        test('an empty one goes back to the automatic name', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 8, 6)))
            const name = nameField(page)
            await expect(pencil(page)).toHaveAccessibleName('Rename Hab block')
            await name.fill('  ')
            await name.press('Enter')
            await expectAutoName(page, 'Height 2')
            await expect(pencil(page)).toHaveAccessibleName('Rename Height 2')
            await expectTiles(page, 'Hab block', ['3,1', '4,1'])
            // Typing the automatic name isn't a name of its own
            await name.fill('Height 2')
            await name.press('Enter')
            await button(page, 'Raise height').click()
            await expectAutoName(page, 'Height 3')
        })

        test('a type paints with a name that was still being typed', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await brush(page, 'Crates').click()
            await pencil(page).click()
            await page.keyboard.type('Barrels')
            await page.mouse.click(...(await spot(area, 5, 8)))
            await expectTiles(page, 'Barrels', ['5,8'])
            await expect(brush(page, 'Barrels')).toBeChecked()
        })

        test('a long one wraps inside the panel, and counts keep their title', async ({
            page,
        }) => {
            const area = await openMap(page, MAP)
            await brush(page, 'Crates').click()
            const name = nameField(page)
            const oneLine = await name.evaluate((e) => e.clientHeight)
            await name.fill('W'.repeat(40))
            await name.press('Enter')
            await expect(name).toHaveValue('W'.repeat(30))
            const fits = await name.evaluate((element) => {
                const panel = element.closest('.overflow-y-auto')
                return {
                    height: element.clientHeight,
                    isWhole:
                        element.scrollHeight <= element.clientHeight &&
                        element.scrollWidth <= element.clientWidth,
                    panelFits:
                        panel !== null &&
                        panel.scrollWidth <= panel.clientWidth,
                }
            })
            expect(fits.height).toBeGreaterThan(oneLine)
            expect(fits).toMatchObject({ isWhole: true, panelFits: true })

            await tool(page, 'Select').click()
            await dragBox(page, area, [1, 1], [3, 1])
            await expect(
                heading(page, '2 objects and 1 zone selected'),
            ).toBeVisible()
            await expect(name).toHaveCount(0)
            await expect(pencil(page)).toHaveCount(0)
        })
    })

    test.describe('the color picker', () => {
        test('works with the keyboard, as one undo step', async ({ page }) => {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 8, 6)))
            const trigger = colorButton(page)
            await trigger.press('Enter')
            const picker = page.getByRole('dialog', { name: 'Color' })
            await expect(picker).toBeVisible()
            const hue = picker.getByRole('slider', { name: 'Hue' })
            await hue.focus()
            for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight')
            await expect(trigger).not.toHaveText('#e66e6a')
            await page.keyboard.press('Escape')
            await expect(picker).toHaveCount(0)
            await expect(trigger).toBeFocused()
            const color = await trigger.innerText()

            await trigger.press('Enter')
            await expect(
                picker
                    .getByRole('listbox', { name: 'Recent' })
                    .getByRole('option'),
            ).toHaveCount(1)
            await picker
                .getByRole('listbox', { name: 'Palette' })
                .getByRole('option')
                .first()
                .click()
            await page.keyboard.press('Escape')
            await expect(trigger).toHaveText('#137ece')

            // Each time it was open is a step
            await trigger.press('Control+z')
            await expect(trigger).toHaveText(color)
            await trigger.press('Control+z')
            await expect(trigger).toHaveText('#e66e6a')
        })

        // It opens on the first object's color, which the others don't have
        async function openMixed(page: Page): Promise<Locator> {
            const area = await openMap(page, MAP)
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 1, 1)))
            await page.keyboard.down('Control')
            await page.mouse.click(...(await spot(area, 8, 6)))
            await page.keyboard.up('Control')
            await expect(colorButton(page)).toHaveText('Mixed')
            await colorButton(page).click()
            const picker = page.getByRole('dialog', { name: 'Color' })
            await expect(hexField(picker)).toHaveValue('#137ECE')
            return picker
        }
        const hexField = (picker: Locator): Locator =>
            picker.getByRole('textbox', { name: 'Hex' })
        const firstSwatch = (picker: Locator): Locator =>
            picker
                .getByRole('listbox', { name: 'Palette' })
                .getByRole('option')
                .first()

        for (const [how, pick] of [
            ['clicking its swatch', (picker) => firstSwatch(picker).click()],
            [
                'Enter on its swatch',
                (picker) => firstSwatch(picker).press('Enter'),
            ],
            [
                'Enter in the Hex field',
                (picker) => hexField(picker).press('Enter'),
            ],
            [
                'typing it and leaving the field',
                async (picker) => {
                    await hexField(picker).fill('137ece')
                    await hexField(picker).press('Shift+Tab')
                },
            ],
            [
                'pressing where the color already is',
                // The round handle around the slider
                (picker) =>
                    picker
                        .getByRole('slider', { name: 'Hue' })
                        .locator('..')
                        .click(),
            ],
        ] satisfies [string, (picker: Locator) => Promise<void>][]) {
            test(`${how} gives every selected object the color it opened on`, async ({
                page,
            }) => {
                const picker = await openMixed(page)
                await pick(picker)
                await expect(colorButton(page)).toHaveText('#137ece')
                await expect
                    .poll(async () =>
                        (await savedMap(page)).tiles
                            .filter(([id]) => ['1,1', '8,6'].includes(id))
                            .map(([, { color }]) => color),
                    )
                    .toEqual(['#137ece', '#137ece'])
                await page.keyboard.press('Escape')
                await expect(picker).toHaveCount(0)
                // All of it is one undo step
                await colorButton(page).press('Control+z')
                await expect(colorButton(page)).toHaveText('Mixed')
            })
        }

        test('only looking at it leaves mixed colors alone', async ({
            page,
        }) => {
            const picker = await openMixed(page)
            for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
            await hexField(picker).focus()
            await hexField(picker).blur()
            // The eyedropper's, from when Tab went past it. It would take the Escape
            await expect(page.getByRole('tooltip')).toHaveCount(0)
            await page.keyboard.press('Escape')
            await expect(picker).toHaveCount(0)
            await expect(colorButton(page)).toHaveText('Mixed')
        })
    })

    test('Tab reaches everything in the left panel, also after a click there', async ({
        page,
    }) => {
        await openMap(page, MAP)
        const stops = [
            button(page, 'Reset object types'),
            button(page, 'Save object types'),
            button(page, 'Load object types'),
            brush(page, 'Crates'),
            button(page, 'Add type'),
            button(page, 'Save custom zones'),
            button(page, 'Load custom zones'),
            brush(page, 'EZ'),
            button(page, 'Add custom zone'),
        ]
        await brush(page, 'EZ').click()
        await button(page, 'Settings').focus()
        for (const stop of stops) {
            await page.keyboard.press('Tab')
            await expect(stop).toBeFocused()
        }
        for (const stop of stops.toReversed().slice(1)) {
            await page.keyboard.press('Shift+Tab')
            await expect(stop).toBeFocused()
        }
    })

    test('a tooltip stays open when moving focus scrolls its panel', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 520 })
        await openMap(page, {
            ...MAP,
            customZoneTypes: Array.from({ length: 24 }, (_, i) => ({
                id: `${i}`,
                name: `Zone ${i}`,
                color: '#ff8800',
                stampSize: 1,
            })),
        })
        const addZone = button(page, 'Add custom zone')
        await expect(addZone).not.toBeInViewport()
        await brush(page, 'OZ').focus()
        await page.keyboard.press('Tab')
        await expect(addZone).toBeFocused()
        await expect(addZone).toBeInViewport()
        // Browsers report scrolling with the next frame
        await page.evaluate(
            () =>
                new Promise((done) => {
                    requestAnimationFrame(() => requestAnimationFrame(done))
                }),
        )
        await expect(addZone).toHaveAccessibleDescription(
            "There can't be more than 24 custom zones",
        )
        await page.keyboard.press('Escape')
        await expect(page.getByRole('tooltip')).toHaveCount(0)
    })

    test('a legend type fits a 1280 × 620 window, and only it scrolls in a shorter one', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 620 })
        await openMap(page, DEFAULT_MAP)
        const remove = button(page, 'Delete type')
        await expect(remove).toBeInViewport({ ratio: 1 })
        await expect(button(page, 'Zoom in')).toBeInViewport({ ratio: 1 })
        await page.setViewportSize({ width: 1280, height: 520 })
        await expect(remove).not.toBeInViewport({ ratio: 1 })
        await remove.scrollIntoViewIfNeeded()
        await expect(remove).toBeInViewport({ ratio: 1 })
        await expect(button(page, 'Zoom in')).toBeInViewport({ ratio: 1 })
        await expect(button(page, 'Go to the top edge')).toBeInViewport({
            ratio: 1,
        })
    })

    test('passes an accessibility check in every state', async ({ page }) => {
        const area = await openMap(page, MAP)
        await expect(typeNote(page)).toBeVisible()
        await expectNoAxeViolations(page)
        await colorButton(page).click()
        await expect(page.getByRole('dialog', { name: 'Color' })).toBeVisible()
        await expectNoAxeViolations(page)
        await page.keyboard.press('Escape')
        await button(page, 'Add custom zone').click()
        await expectNoAxeViolations(page)
        await brush(page, 'Crates').click()
        await tool(page, 'Select').click()
        await dragBox(page, area, [0, 0], [9, 7])
        await expect(
            heading(page, '3 objects and 2 zones selected'),
        ).toBeVisible()
        await expectNoAxeViolations(page)
    })
})

test.describe('with one finger', () => {
    test.use({ hasTouch: true })
    test.skip(
        ({ browserName }) => browserName !== 'chromium',
        'only Chromium can emulate dragging fingers',
    )

    test('a drag with Select draws the box', async ({ page }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        const client = await page.context().newCDPSession(page)
        const touch = async (
            type: 'touchStart' | 'touchMove' | 'touchEnd',
            at?: [number, number],
        ): Promise<void> => {
            await client.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: at ? [{ x: at[0], y: at[1] }] : [],
            })
        }
        await touch('touchStart', await spot(area, 0, 0))
        await touch('touchMove', await spot(area, 2, 1))
        await touch('touchMove', await spot(area, 4, 2))
        await expect(page.getByTestId('selection-box')).toBeVisible()
        await touch('touchEnd')
        await expectSays(page, 'Selected 2 objects and 1 zone')
    })
})
