import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectSays,
    nameField,
    openMap,
    placedNote,
    ROWS,
    savedMap,
    spot,
    tool,
    typeNote,
} from './map-helpers'

const HAB = { color: '#e66e6a', height: 2, name: 'Hab block' }
const CRATES = { color: '#137ece', height: 1, name: 'Crates' }

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [
        ['1,1', HAB],
        ['2,1', HAB],
        ['3,1', HAB],
        ['3,2', HAB],
        ['8,1', CRATES],
    ],
    zones: [],
    legend: [
        { id: 'a', ...CRATES, footprint: 1, flipped: false },
        { id: 'b', ...HAB, footprint: 1, flipped: false },
    ],
    customZoneTypes: [],
    zoneStampSizes: {},
}

const PHONE = { width: 375, height: 667 }

const drawer = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Brush and selection' })
const tab = (page: Page, name: string): Locator =>
    drawer(page).getByRole('tab', { name })
const button = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })
/** The bar along the bottom, by what it shows and the tab it opens */
const bar = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })
const addToggle = (page: Page): Locator => button(page, 'Add to selection')

/** Checks where the drawer's top edge is, in shares of the window from the bottom */
async function expectHeight(page: Page, share: number): Promise<void> {
    await expect
        .poll(async () => {
            const box = await drawer(page).boundingBox()
            const { height } = page.viewportSize() ?? { height: 0 }
            return Math.round((1 - (box?.y ?? 0) / height) * 100)
        })
        .toBe(share * 100)
}

/** Turns on "Add to selection" and closes the drawer again */
async function startAdding(page: Page, barName: string): Promise<void> {
    await bar(page, barName).click()
    await addToggle(page).click()
    await button(page, 'Close').click()
    await expect(drawer(page)).toHaveCount(0)
}

/** What the zoom button says once the whole map fits */
async function fittedZoom(area: Locator): Promise<string> {
    const box = await area.boundingBox()
    if (!box) throw new Error('Not on the page')
    const zoom = Math.min(box.width / COLS, box.height / ROWS)
    return `${Math.round(zoom)}%`
}

/** It's still on the page while it slides away, so being visible isn't enough */
async function expectStaysOpen(page: Page): Promise<void> {
    await expect(drawer(page)).toHaveAttribute('data-state', 'open')
}

async function selectHab(page: Page, area: Locator): Promise<void> {
    await tool(page, 'Select').click()
    await page.mouse.click(...(await spot(area, 1, 1)))
    await expectSays(page, 'Selected Hab block')
}

test.describe('the phone drawer', () => {
    // On a phone, and in a small window with a mouse
    test.beforeEach(async ({ page, isMobile }) => {
        if (!isMobile) await page.setViewportSize(PHONE)
    })

    test('opens from the bar, switches tabs, and closes with Esc', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await bar(page, 'Crates Objects').click()
        await expectHeight(page, 0.4)
        await expect(tab(page, 'Objects')).toBeFocused()
        await expect(brush(page, 'Crates')).toBeChecked()
        await expectNoAxeViolations(page)

        await tab(page, 'Zones').click()
        await expect(brush(page, 'EZ')).toBeVisible()
        await expectNoAxeViolations(page)
        await tab(page, 'Selected').click()
        await expect(typeNote(page)).toBeVisible()
        await expectNoAxeViolations(page)

        await page.keyboard.press('Escape')
        await expect(drawer(page)).toHaveCount(0)
        await expect(bar(page, 'Crates Objects')).toBeFocused()
    })

    test('nothing behind it can take focus', async ({ page }) => {
        const area = await openMap(page, MAP)
        const stamp = tool(page, 'Stamp')
        await bar(page, 'Crates Objects').click()
        await expect(tab(page, 'Objects')).toBeFocused()
        await stamp.focus()
        await expect(stamp).not.toBeFocused()
        // The part of the map above it still can
        await area.focus()
        await expect(area).toBeFocused()

        await button(page, 'Make taller').click()
        await expectHeight(page, 0.85)
        await area.focus()
        await expect(area).not.toBeFocused()
        await button(page, 'Make shorter').click()
        await expectHeight(page, 0.4)
        await button(page, 'Close').click()
        await expect(drawer(page)).toHaveCount(0)
        await stamp.focus()
        await expect(stamp).toBeFocused()
    })

    test('a picked brush paints on the map above it', async ({ page }) => {
        const area = await openMap(page, { ...MAP, tiles: [] })
        await bar(page, 'Crates Objects').click()
        await brush(page, 'Hab block').click()
        await expectHeight(page, 0.4)
        const box = await area.boundingBox()
        await page.mouse.click(180, (box?.y ?? 0) + 100)
        await expectSays(page, 'Placed Hab block')
        await expect(drawer(page)).toBeVisible()
        await button(page, 'Close').click()
        await expect(bar(page, 'Hab block Objects')).toBeVisible()
    })

    test('the lit row can be deleted, and focus goes to the next one', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await bar(page, 'Crates Objects').click()
        const trash = drawer(page).getByRole('button', { name: /^Delete / })
        await expect(trash).toHaveCount(1)
        await button(page, 'Delete Crates').click()
        await expect(brush(page, 'Hab block')).toBeFocused()
        await expect(button(page, 'Delete Hab block')).toBeVisible()
    })

    test('a new custom zone goes to its name', async ({ page }) => {
        await openMap(page, MAP)
        await bar(page, 'Crates Objects').click()
        await tab(page, 'Zones').click()
        await button(page, 'Add custom zone').click()
        const name = nameField(page)
        await expect(name).toBeFocused()
        await name.fill('Lava')
        await button(page, 'Close').click()
        await bar(page, 'Lava Zones').click()
        await expect(brush(page, 'Lava')).toBeChecked()
    })

    test('the pencil renames an object, and Esc leaves only the field', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await bar(page, 'Hab block Selected').click()
        await button(page, 'Rename Hab block').click()
        await expect(nameField(page)).toBeFocused()
        await page.keyboard.type('Tower')
        await page.keyboard.press('Escape')
        await expect(drawer(page)).toBeVisible()
        await expect(nameField(page)).toHaveValue('Hab block')
        await nameField(page).fill('Tower')
        await button(page, 'Close').click()
        await expect(bar(page, 'Tower Selected')).toBeVisible()
    })

    test('selecting shows in the bar, which opens the Selected tab', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await expect(drawer(page)).toHaveCount(0)
        await bar(page, 'Hab block Selected').click()
        await expect(tab(page, 'Selected')).toHaveAttribute(
            'aria-selected',
            'true',
        )
        await button(page, 'Raise height').click()
        await expect(page.getByRole('textbox', { name: 'Height' })).toHaveValue(
            '3',
        )
        await expectNoAxeViolations(page)
        await button(page, 'Delete object').click()
        await expect(tab(page, 'Selected')).toBeFocused()
        await expect(drawer(page)).toContainText('Nothing selected')
    })

    test('with "Add to selection", taps add things and take them out', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        const tap = async (col: number, row: number): Promise<void> =>
            page.mouse.click(...(await spot(area, col, row)))
        await selectHab(page, area)
        await startAdding(page, 'Hab block Selected')

        await tap(8, 1)
        await expectSays(page, 'Selected 2 objects')
        await expect(
            bar(page, '2 objects Adding to selection Selected'),
        ).toBeVisible()
        // Empty tiles leave the selection alone
        await tap(5, 5)
        await bar(page, '2 objects Adding to selection Selected').click()
        await expect(
            page.getByRole('heading', { name: '2 objects selected' }),
        ).toBeVisible()
        await button(page, 'Close').click()
        await expect(drawer(page)).toHaveCount(0)

        await tap(2, 1)
        await expectSays(page, 'Selected Crates')
        await tap(8, 1)
        await expectSays(page, 'Nothing selected')

        // It turned off, so each tap replaces the last one again
        await tap(1, 1)
        await expect(bar(page, 'Hab block Selected')).toBeVisible()
        await tap(8, 1)
        await expect(bar(page, 'Crates Selected')).toBeVisible()
    })

    test('with one tile selected, "Add to selection" works tile by tile', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        const tap = async (col: number, row: number): Promise<void> =>
            page.mouse.click(...(await spot(area, col, row)))
        await tool(page, 'Select').click()
        await page.mouse.dblclick(...(await spot(area, 1, 1)))
        await startAdding(page, '1 tile of Hab block Selected')
        await tap(3, 1)
        await expect(
            bar(page, '2 tiles of Hab block Adding to selection Selected'),
        ).toBeVisible()
        await tap(3, 1)
        await expectSays(page, 'Selected 1 tile of Hab block')
    })

    test('"Add to selection" turns off with another tool', async ({ page }) => {
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await bar(page, 'Hab block Selected').click()
        await addToggle(page).click()
        await expect(addToggle(page)).toHaveAttribute('aria-pressed', 'true')
        await button(page, 'Close').click()
        await expect(drawer(page)).toHaveCount(0)
        await tool(page, 'Draw').click()
        await selectHab(page, area)
        await bar(page, 'Hab block Selected').click()
        await expect(addToggle(page)).toHaveAttribute('aria-pressed', 'false')
    })
})

test.describe('the phone layout with a mouse and keyboard', () => {
    test.skip(({ isMobile }) => isMobile, 'needs a mouse and keyboard')
    test.use({ viewport: PHONE })

    test('the bottom row can be moved into view above the drawer', async ({
        page,
    }) => {
        const area = await openMap(page, { ...MAP, tiles: [] })
        await bar(page, 'Crates Objects').click()
        await expectHeight(page, 0.4)
        const top = (await area.boundingBox())?.y ?? 0
        await page.mouse.move(180, top + 200)
        await page.mouse.down({ button: 'right' })
        await page.mouse.move(180, top + 20, { steps: 5 })
        await page.mouse.up({ button: 'right' })
        await page.mouse.click(180, PHONE.height * 0.6 - 10)
        await expectSays(page, 'Placed Crates')
        await expect
            .poll(async () =>
                (await savedMap(page)).tiles.map(([id]) => id.split(',')[1]),
            )
            .toEqual([String(ROWS - 1)])
    })

    test('Esc does one thing at a time', async ({ page }) => {
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await bar(page, 'Hab block Selected').click()

        const height = page.getByRole('textbox', { name: 'Height' })
        await height.fill('7')
        await page.keyboard.press('Escape')
        await expect(height).toHaveValue('2')
        await expectStaysOpen(page)

        // From the map, it clears the selection before it closes the drawer
        await area.focus()
        await page.keyboard.press('Escape')
        await expectSays(page, 'Nothing selected')
        await expectStaysOpen(page)
        await page.keyboard.press('Escape')
        await expect(drawer(page)).toHaveCount(0)
        await expect(area).toBeFocused()
    })

    test('undo works from inside it', async ({ page }) => {
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await bar(page, 'Hab block Selected').click()
        await button(page, 'Raise height').click()
        const height = page.getByRole('textbox', { name: 'Height' })
        await expect(height).toHaveValue('3')
        await page.keyboard.press('Control+z')
        await expect(height).toHaveValue('2')
    })

    test('the desktop panel never has "Add to selection"', async ({ page }) => {
        await page.setViewportSize({ width: 1200, height: 800 })
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await expect(button(page, 'Delete object')).toBeVisible()
        await expect(addToggle(page)).toHaveCount(0)
        await page.keyboard.down('Control')
        await page.mouse.click(...(await spot(area, 8, 1)))
        await page.keyboard.up('Control')
        await expect(button(page, 'Delete objects')).toBeVisible()
        await expect(addToggle(page)).toHaveCount(0)
        await page.mouse.dblclick(...(await spot(area, 3, 2)))
        await expect(button(page, 'Delete tile')).toBeVisible()
        await expect(addToggle(page)).toHaveCount(0)
    })

    test('growing to the desktop layout turns "Add to selection" off', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await selectHab(page, area)
        await bar(page, 'Hab block Selected').click()
        await addToggle(page).click()
        await page.setViewportSize({ width: 1280, height: 800 })
        await expect(placedNote(page)).toBeVisible()
        await expect(addToggle(page)).toHaveCount(0)
        // Fits the map to the new window
        await area.focus()
        await page.keyboard.press('0')
        await expect
            .poll(() =>
                page.getByRole('button', { name: /^\d+%, zoom$/ }).innerText(),
            )
            .toBe(await fittedZoom(area))
        await page.mouse.click(...(await spot(area, 8, 1)))
        await expectSays(page, 'Selected Crates')
    })
})

test.describe('the phone layout with fingers', () => {
    test.use({ viewport: PHONE, hasTouch: true })
    test.skip(
        ({ browserName }) => browserName !== 'chromium',
        'only Chromium can emulate dragging fingers',
    )

    async function swipe(
        page: Page,
        from: [number, number],
        ...to: [number, number][]
    ): Promise<void> {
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
        await touch('touchStart', from)
        for (const point of to) await touch('touchMove', point)
        await touch('touchEnd')
    }

    test('dragging up opens it, then makes it taller, and down closes it', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await swipe(page, [180, 640], [180, 620], [180, 580])
        await expectHeight(page, 0.4)
        // The drawer ignores drags while it's still sliding open
        await expect(async () => {
            await swipe(page, [180, 420], [180, 380], [180, 250], [180, 120])
            await expectHeight(page, 0.85)
        }).toPass()
        await expect(async () => {
            await swipe(page, [180, 120], [180, 200], [180, 450], [180, 660])
            await expect(drawer(page)).toHaveCount(0, { timeout: 1500 })
        }).toPass()
    })

    test('with "Add to selection", a drag adds the tiles it crosses', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').tap()
        const first = await spot(area, 1, 1)
        await page.touchscreen.tap(...first)
        await page.touchscreen.tap(...first)
        await expectSays(page, 'Selected 1 tile of Hab block')
        await bar(page, '1 tile of Hab block Selected').tap()
        await addToggle(page).tap()
        await button(page, 'Close').tap()
        await expect(drawer(page)).toHaveCount(0)

        // Around the corner, where a box would take the same tiles, then past the object's end
        await swipe(
            page,
            await spot(area, 2, 1),
            await spot(area, 3, 1),
            await spot(area, 5, 1),
        )
        await expectSays(page, 'Selected 3 tiles of Hab block')
        await expect(page.getByTestId('selection-box')).toHaveCount(0)
        await swipe(page, await spot(area, 3, 4), await spot(area, 3, 2))
        await expectSays(page, 'Selected Hab block')

        // With only whole objects selected, it adds the objects it crosses
        await swipe(page, await spot(area, 8, 4), await spot(area, 8, 0))
        await expectSays(page, 'Selected 2 objects')
    })
})

test.describe('a phone held sideways', () => {
    test('has no site menu, and one row of buttons above the map', async ({
        page,
        isMobile,
    }) => {
        await page.setViewportSize({ width: 390, height: 664 })
        const area = await openMap(page, MAP)
        const home = page.getByRole('link', { name: 'Home' })
        await expect(home.first()).toBeVisible()
        for (const [width, height] of [
            [844, 390],
            [667, 375],
            [568, 320],
        ]) {
            await page.setViewportSize({ width, height })
            await expect(home).toHaveCount(0)
            const row = [
                button(page, 'New map'),
                tool(page, 'Stamp'),
                tool(page, 'Guide'),
                page.getByRole('button', { name: /^\d+%, zoom$/ }),
                button(page, 'Undo'),
                button(page, 'More'),
            ]
            let right = 0
            for (const control of row) {
                await expect(control).toBeInViewport({ ratio: 1 })
                const box = await control.boundingBox()
                expect((box?.y ?? 99) + (box?.height ?? 0)).toBeLessThan(48)
                // One after the other, with nothing overlapping
                expect(box?.x).toBeGreaterThanOrEqual(right)
                right = (box?.x ?? 0) + (box?.width ?? 0)
            }
            const map = await area.boundingBox()
            expect(map?.height).toBeGreaterThan(height - 110)
            await expect(bar(page, 'Crates Objects')).toBeInViewport({
                ratio: 1,
            })
        }

        // The drawer doesn't cover that row, even at its tallest
        await bar(page, 'Crates Objects').click()
        await button(page, 'Make taller').click()
        await expectHeight(page, 0.85)
        await tool(page, 'Draw').click()
        await expect(tool(page, 'Draw')).toHaveAttribute('aria-pressed', 'true')
        if (!isMobile) await expectNoAxeViolations(page)
    })

    test('a short window that is taller than it is wide keeps both rows', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 400, height: 480 })
        await openMap(page, MAP)
        await expect(
            page.getByRole('link', { name: 'Home' }).first(),
        ).toBeVisible()
    })
})

test.describe('changing the window', () => {
    const zoom = (page: Page): Locator =>
        page.getByRole('button', { name: /^\d+%, zoom$/ })

    test('turning the phone fits the map again', async ({ page, isMobile }) => {
        test.skip(!isMobile, 'only a phone turns')
        await page.setViewportSize(PHONE)
        const area = await openMap(page, MAP)
        await area.focus()
        await page.keyboard.press('+')
        await expect(zoom(page)).toHaveText('40%')
        for (const size of [{ width: 667, height: 375 }, PHONE]) {
            await page.setViewportSize(size)
            await expect(async () => {
                expect((await area.boundingBox())?.width).toBe(size.width)
                expect(await zoom(page).innerText()).toBe(
                    await fittedZoom(area),
                )
            }).toPass()
        }
    })

    test('other resizes keep the zoom, even past a square', async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, 'a phone turns instead')
        await page.setViewportSize({ width: 900, height: 1000 })
        const area = await openMap(page, MAP)
        await area.focus()
        await page.keyboard.press('+')
        await expect(zoom(page)).toHaveText('80%')
        await page.setViewportSize({ width: 1000, height: 700 })
        await expect
            .poll(async () => (await area.boundingBox())?.width)
            .toBe(1000)
        await expect(zoom(page)).toHaveText('80%')
    })
})
