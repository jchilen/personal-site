import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    COLS,
    expectSays,
    expectTiles,
    expectZone,
    hexSpot,
    openMap,
    ROWS,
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
        ['3,1', HAB],
        ['8,1', CRATES],
    ],
    zones: [['EZ', ['2,2']]],
    legend: [{ id: 'a', ...CRATES, footprint: 1, flipped: false }],
    customZoneTypes: [],
    zoneStampSizes: {},
}
const HAB_TILES = ['1,1', '2,1', '3,1']

type Point = [number, number]

const ghost = (page: Page): Locator =>
    page.getByTestId('paste-preview').getByTestId('ghost')
const landing = (page: Page): Locator => page.getByTestId('landing')
const selection = (page: Page): Locator => page.getByTestId('selection')
const undoButton = (page: Page): Locator =>
    page.getByRole('button', { name: 'Undo', exact: true })

async function selectHab(page: Page): Promise<Locator> {
    const area = await openMap(page, MAP)
    await tool(page, 'Select').click()
    await page.mouse.click(...(await spot(area, 1, 1)))
    await expectSays(page, 'Selected Hab block')
    return area
}

/** Drags with the mouse, and leaves the button down */
async function drag(
    page: Page,
    from: Point,
    to: Point,
    button: 'left' | 'right' | 'middle' = 'left',
): Promise<void> {
    await page.mouse.move(...from)
    await page.mouse.down({ button })
    await page.mouse.move(...to, { steps: 5 })
}

test.describe('with a mouse', () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(isMobile, 'needs a mouse')
    })

    test('dragging a selected object moves it, as one step that stays selected', async ({
        page,
    }) => {
        const area = await selectHab(page)
        await drag(page, await spot(area, 1, 1), await spot(area, 4, 5))
        await expect(ghost(page)).toBeVisible()
        await expect(page.getByTestId('move-start')).toBeVisible()
        await expect(landing(page)).toBeVisible()
        await expect(landing(page)).not.toHaveAttribute('data-replaces')
        await expect(selection(page)).toHaveCount(0)
        // Nothing changes until it's dropped
        await expectTiles(page, 'Hab block', HAB_TILES)
        await page.mouse.up()
        await expectSays(page, 'Moved Hab block')
        await expectTiles(page, 'Hab block', ['4,5', '5,5', '6,5'])
        await expect(ghost(page)).toHaveCount(0)
        await expect(page.getByTestId('move-start')).toHaveCount(0)
        await expect(selection(page)).toHaveCount(1)
        await expect(tool(page, 'Select')).toHaveAttribute(
            'aria-pressed',
            'true',
        )

        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid move')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expect(undoButton(page)).toHaveAttribute('aria-disabled', 'true')
        // Still selected, back where it was
        await drag(page, await spot(area, 3, 1), await spot(area, 3, 7))
        await page.mouse.up()
        await expectTiles(page, 'Hab block', ['1,7', '2,7', '3,7'])
    })

    test('everything selected moves together, zones too', async ({ page }) => {
        const area = await selectHab(page)
        await page.keyboard.down('Shift')
        await page.mouse.click(...(await spot(area, 2, 2)))
        await page.keyboard.up('Shift')
        await expectSays(page, 'Selected 1 object and 1 zone')
        // Held by the zone, over the crates
        await drag(page, await spot(area, 2, 2), await spot(area, 8, 2))
        await expect(landing(page)).toHaveAttribute('data-replaces', 'true')
        await page.mouse.up()
        await expectSays(page, 'Moved 1 object and 1 zone')
        await expectTiles(page, 'Hab block', ['7,1', '8,1', '9,1'])
        await expectTiles(page, 'Crates', [])
        await expectZone(page, 'EZ', ['8,2'])
        await expect(selection(page)).toHaveCount(2)
    })

    test('it can land on tiles it came from', async ({ page }) => {
        const area = await selectHab(page)
        await drag(page, await spot(area, 1, 1), await spot(area, 2, 1))
        await expect(landing(page)).toBeVisible()
        await expect(landing(page)).not.toHaveAttribute('data-replaces')
        await page.mouse.up()
        await expectTiles(page, 'Hab block', ['2,1', '3,1', '4,1'])
    })

    for (const [row, tiles] of [
        [6, ['5,6', '6,6', '7,6', '5,7']],
        [5, ['5,5', '6,5', '7,5', '6,6']],
    ] as const) {
        test(`hexes keep their shape when dragged from row 2 to row ${row}`, async ({
            page,
        }) => {
            const area = await openMap(page, {
                ...MAP,
                grid: { ...MAP.grid, kind: 'hex' },
                tiles: ['2,2', '3,2', '4,2', '2,3'].map((id) => [id, HAB]),
                zones: [],
            })
            await tool(page, 'Select').click()
            await page.mouse.click(...(await hexSpot(area, 2, 2)))
            await expectSays(page, 'Selected Hab block')
            await drag(
                page,
                await hexSpot(area, 3, 2),
                await hexSpot(area, 6, row),
            )
            await page.mouse.up()
            await expectTiles(page, 'Hab block', [...tiles])
        })
    }

    test('tiles that end up off the map show in red, and are left out', async ({
        page,
    }) => {
        const area = await selectHab(page)
        await drag(page, await spot(area, 2, 1), await spot(area, 0, 5))
        await expect(
            page.getByTestId('off-the-map').locator('path[stroke-dasharray]'),
        ).toHaveAttribute('stroke', '#ff4d4d')
        await page.mouse.up()
        await expectTiles(page, 'Hab block', ['0,5', '1,5'])
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', HAB_TILES)
    })

    test('Esc cancels it, and it stays selected', async ({ page }) => {
        const area = await selectHab(page)
        await drag(page, await spot(area, 1, 1), await spot(area, 4, 5))
        await expect(ghost(page)).toBeVisible()
        // Neither does anything partway through
        await page.keyboard.press('Delete')
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Escape')
        await expectSays(page, 'Stopped moving')
        await expect(ghost(page)).toHaveCount(0)
        await page.mouse.move(...(await spot(area, 6, 6)))
        await page.mouse.up()
        await expect(selection(page)).toHaveCount(1)
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expect(undoButton(page)).toHaveAttribute('aria-disabled', 'true')
    })

    test('dropping it where it started, or off the map, adds no undo step', async ({
        page,
    }) => {
        const area = await selectHab(page)
        const start = await spot(area, 1, 1)
        await drag(page, start, await spot(area, 4, 5))
        await expect(ghost(page)).toBeVisible()
        await page.mouse.move(...(await spot(area, 1.2, 1.2)))
        await page.mouse.up()
        await expect(ghost(page)).toHaveCount(0)
        await expect(undoButton(page)).toHaveAttribute('aria-disabled', 'true')

        await drag(page, start, await spot(area, -0.7, 1))
        await expect(page.getByTestId('move-start')).toBeVisible()
        await page.mouse.up()
        await expect(page.getByTestId('move-start')).toHaveCount(0)
        await expect(undoButton(page)).toHaveAttribute('aria-disabled', 'true')
        await expect(selection(page)).toHaveCount(1)
        await expectTiles(page, 'Hab block', HAB_TILES)
    })

    test('it lands where it shows after the wheel moves the map under it', async ({
        page,
    }) => {
        const area = await selectHab(page)
        const left = async (part: Locator): Promise<number> =>
            (await part.boundingBox())?.x ?? NaN
        const before = await left(selection(page))
        for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100)
        await expect.poll(() => left(selection(page))).toBeLessThan(before - 40)
        const [x, y] = await spot(area, 1, 1)
        await drag(page, [x, y], [x + 200, y + 100])
        const shown = await left(landing(page))
        await page.keyboard.down('Shift')
        await page.mouse.wheel(0, 300)
        await page.keyboard.up('Shift')
        await expect.poll(() => left(landing(page))).not.toBe(shown)
        const target = await left(landing(page))
        await page.mouse.up()
        await expectSays(page, 'Moved Hab block')
        // Its outline is a pixel thicker
        await expect
            .poll(async () => Math.abs((await left(selection(page))) - target))
            .toBeLessThan(3)
    })

    test('a press that barely moves is still a click', async ({ page }) => {
        const area = await selectHab(page)
        await page.keyboard.down('Shift')
        await page.mouse.click(...(await spot(area, 8, 1)))
        await page.keyboard.up('Shift')
        await expectSays(page, 'Selected 2 objects')
        const [x, y] = await spot(area, 3, 1)
        await drag(page, [x, y], [x + 3, y])
        await page.mouse.up()
        await expectSays(page, 'Selected Hab block')
    })

    test('dragging from anywhere else, or with Ctrl or Shift, draws a box', async ({
        page,
    }) => {
        const area = await selectHab(page)
        const box = page.getByTestId('selection-box')
        for (const key of ['Control', 'Shift']) {
            await page.keyboard.down(key)
            await drag(page, await spot(area, 1, 1), await spot(area, 8, 0.7))
            await expect(box).toBeVisible()
            await page.mouse.up()
            await page.keyboard.up(key)
            await expectSays(page, /^Selected 2 objects/)
            await page.mouse.click(...(await spot(area, 1, 1)))
            await expectSays(page, 'Selected Hab block')
        }
        // Crates aren't selected
        await drag(page, await spot(area, 8, 1), await spot(area, 9, 3))
        await expect(box).toBeVisible()
        await page.mouse.up()
        await expectSays(page, 'Selected Crates')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expectTiles(page, 'Crates', ['8,1'])
    })

    for (const button of ['right', 'middle'] as const) {
        test(`dragging a selected object with the ${button} button moves the map`, async ({
            page,
        }) => {
            const area = await selectHab(page)
            const outline = selection(page)
            const left = async (): Promise<number> =>
                (await outline.boundingBox())?.x ?? NaN
            // Zoomed in around the pointer, so there's somewhere to pan to
            const before = await left()
            for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100)
            await expect.poll(left).toBeLessThan(before - 40)
            const zoomed = await left()
            const [x, y] = await spot(area, 1, 1)
            await drag(page, [x, y], [x - 60, y], button)
            await expect(ghost(page)).toHaveCount(0)
            await page.mouse.up({ button })
            await expect.poll(left).toBeLessThan(zoomed - 40)
            await expectSays(page, 'Selected Hab block')
            await expectTiles(page, 'Hab block', HAB_TILES)
        })
    }
})

test.describe('on a phone', () => {
    test.use({ hasTouch: true })
    test.skip(
        ({ browserName }) => browserName !== 'chromium',
        'only Chromium can emulate dragging fingers',
    )

    type Finger = (
        type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
        at?: Point,
    ) => Promise<void>

    async function openOnPhone(page: Page): Promise<[Locator, Finger]> {
        await page.setViewportSize({ width: 375, height: 667 })
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await page.touchscreen.tap(...(await spot(area, 1, 1)))
        await expectSays(page, 'Selected Hab block')
        const client = await page.context().newCDPSession(page)
        return [
            area,
            async (type, at) => {
                await client.send('Input.dispatchTouchEvent', {
                    type,
                    touchPoints: at ? [{ x: at[0], y: at[1] }] : [],
                })
            },
        ]
    }

    test('dragging a selected object moves it, and anywhere else draws a box', async ({
        page,
    }) => {
        const [area, finger] = await openOnPhone(page)
        await finger('touchStart', await spot(area, 1, 1))
        await finger('touchMove', await spot(area, 3, 3))
        await finger('touchMove', await spot(area, 4, 5))
        await expect(ghost(page)).toBeVisible()
        await expect(page.getByTestId('move-start')).toBeVisible()
        await finger('touchEnd')
        await expectSays(page, 'Moved Hab block')
        await expectTiles(page, 'Hab block', ['4,5', '5,5', '6,5'])

        await finger('touchStart', await spot(area, 9, 3))
        await finger('touchMove', await spot(area, 8, 2))
        await finger('touchMove', await spot(area, 8, 1))
        await expect(page.getByTestId('selection-box')).toBeVisible()
        await finger('touchEnd')
        await expectSays(page, 'Selected Crates')
    })

    test('a touch the browser takes away puts it back', async ({ page }) => {
        const [area, finger] = await openOnPhone(page)
        await finger('touchStart', await spot(area, 1, 1))
        await finger('touchMove', await spot(area, 4, 5))
        await expect(ghost(page)).toBeVisible()
        await finger('touchCancel')
        await expect(ghost(page)).toHaveCount(0)
        await expect(selection(page)).toHaveCount(1)
        await expect(undoButton(page)).toHaveAttribute('aria-disabled', 'true')
        await expectTiles(page, 'Hab block', HAB_TILES)
    })
})
