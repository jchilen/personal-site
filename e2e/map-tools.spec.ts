import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectSays,
    expectTiles,
    expectZone,
    hexSpot,
    openMap as openSeededMap,
    placedNote,
    ROWS,
    spot,
    tool,
} from './map-helpers'

type Box = { x: number; y: number; width: number; height: number }

const HAB = { color: '#e66e6a', height: 2, name: 'Hab block' }
const CRATES = { color: '#137ece', height: 1, name: 'Crates' }

// Squares, so where each tile is on screen is simple to work out
const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    // A 3 × 2 object, with zones over its left column and off to the right
    tiles: ['2,2', '3,2', '4,2', '2,3', '3,3', '4,3'].map((id) => [id, HAB]),
    zones: [
        ['EZ', ['2,2', '2,3', '8,2', '9,2']],
        ['DZ', ['2,2', '9,2', '10,2']],
    ],
    legend: [
        { id: 'a', ...CRATES, footprint: 1, flipped: false },
        { id: 'b', ...HAB, footprint: 3, flipped: false },
    ],
    customZoneTypes: [],
    zoneStampSizes: {},
}

const HEX_MAP = {
    ...MAP,
    grid: { ...MAP.grid, kind: 'hex' },
    tiles: [],
    zones: [],
}
/** What seven hexes cover going from 3,4 to 6,4 */
const SEVEN_HEX_STROKE = [
    ...[2, 3, 4, 5, 6].flatMap((col) => [`${col},3`, `${col},5`]),
    ...[2, 3, 4, 5, 6, 7].map((col) => `${col},4`),
]

const HAB_TILES = MAP.tiles.map(([id]) => String(id))

const openMap = (page: Page, map: unknown = MAP): Promise<Locator> =>
    openSeededMap(page, map)

test.describe('with a mouse', () => {
    test.skip(({ isMobile }) => isMobile, 'needs a mouse')

    test('stamps the brush once per press, then undoes and redoes it', async ({
        page,
    }) => {
        const area = await openMap(page)
        await expect(tool(page, 'Stamp')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await brush(page, 'Hab block').click()
        await page.mouse.move(...(await spot(area, 7, 7)))
        await page.mouse.down()
        await expectSays(page, 'Placed Hab block')
        const placed = ['6', '7', '8'].flatMap((col) =>
            ['6', '7', '8'].map((row) => `${col},${row}`),
        )
        // Dragging on doesn't stamp again
        await page.mouse.move(...(await spot(area, 2, 7)), { steps: 5 })
        await page.mouse.up()
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...placed])

        await page.getByRole('button', { name: 'Undo' }).click()
        await expectSays(page, 'Undid stamp')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await page.getByRole('button', { name: 'Redo' }).click()
        await expectSays(page, 'Redid stamp')
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...placed])

        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await page.keyboard.press('Control+Shift+Z')
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...placed])
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+y')
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...placed])
    })

    test('a fast stroke has no gaps, and is one undo step', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Draw').click()
        await page.mouse.move(...(await spot(area, 1, 6)))
        await page.mouse.down()
        // One jump each way, as a fast mouse reports it
        await page.mouse.move(...(await spot(area, 8, 6)))
        await page.mouse.move(...(await spot(area, 8, 9)))
        await page.mouse.up()
        await expectSays(page, 'Drew 11 tiles')
        await expectTiles(page, 'Crates', [
            ...[1, 2, 3, 4, 5, 6, 7, 8].map((col) => `${col},6`),
            '8,7',
            '8,8',
            '8,9',
        ])
        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid draw')
        await expectTiles(page, 'Crates', [])
        await expect(
            page.getByRole('button', { name: 'Undo' }),
        ).toHaveAttribute('aria-disabled', 'true')
    })

    test('Draw paints the whole footprint, in one piece and one undo step', async ({
        page,
    }) => {
        const area = await openMap(page, HEX_MAP)
        await tool(page, 'Draw').click()
        const ghost = page.getByTestId('ghost')
        const from = await hexSpot(area, 3, 4)
        const to = await hexSpot(area, 6, 4)
        await page.mouse.move(...from)
        const oneHex = await ghost.boundingBox()
        const sevenHexes = page
            .getByRole('radiogroup', { name: 'Footprint' })
            .getByRole('radio', { name: '7 hexes', exact: true })
        await sevenHexes.click()
        await page.mouse.move(...from)
        await expect
            .poll(async () => (await ghost.boundingBox())?.width)
            .toBeGreaterThan((oneHex?.width ?? 0) * 2.5)
        await page.mouse.down()
        // One jump, as a fast mouse reports it
        await page.mouse.move(...to)
        await page.mouse.up()
        await expectSays(page, 'Drew 16 tiles')
        await expectTiles(page, 'Crates', SEVEN_HEX_STROKE)

        // All one piece
        await tool(page, 'Select').click()
        await page.mouse.click(...from)
        await expectSays(page, 'Selected Crates')
        await page.keyboard.press('Delete')
        await expectTiles(page, 'Crates', [])
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Crates', SEVEN_HEX_STROKE)
        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid draw')
        await expectTiles(page, 'Crates', [])

        // A zone has its own
        await brush(page, 'EZ, Extraction Zone').click()
        await sevenHexes.click()
        await tool(page, 'Draw').click()
        await page.mouse.move(...from)
        await page.mouse.down()
        await page.mouse.move(...to)
        await page.mouse.up()
        await expectSays(page, 'Drew 16 tiles')
        await expectZone(page, 'EZ', SEVEN_HEX_STROKE)
    })

    test('with a zone as the brush, erasing leaves everything else', async ({
        page,
    }) => {
        const area = await openMap(page)
        await brush(page, 'EZ, Extraction Zone').click()
        await tool(page, 'Erase').hover()
        await expect(
            page.getByRole('tooltip', { name: 'Erase EZ only' }),
        ).toBeVisible()
        await tool(page, 'Erase').click()
        await page.mouse.move(...(await spot(area, 1, 2)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 10, 2)))
        await page.mouse.up()
        await expectSays(page, 'Erased 3 tiles')
        await expectZone(page, 'EZ', ['2,3'])
        await expectZone(page, 'DZ', ['2,2', '9,2', '10,2'])
        await expectTiles(page, 'Hab block', HAB_TILES)
    })

    test('with an object type as the brush, erasing removes everything, in one undo step', async ({
        page,
    }) => {
        const area = await openMap(page)
        await brush(page, 'Crates').click()
        await tool(page, 'Erase').click()
        // Over two zones and an object, then two zones on their own
        await page.mouse.move(...(await spot(area, 1, 2)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 9, 2)))
        await page.mouse.up()
        await expectSays(page, 'Erased 5 tiles')
        await expectTiles(page, 'Hab block', ['2,3', '3,3', '4,3'])
        await expectZone(page, 'EZ', ['2,3'])
        await expectZone(page, 'DZ', ['10,2'])
        await page.mouse.click(...(await spot(area, 9, 2)))
        await expectSays(page, 'Nothing to erase')

        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid erase')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expectZone(page, 'EZ', ['2,2', '2,3', '8,2', '9,2'])
        await expectZone(page, 'DZ', ['2,2', '9,2', '10,2'])
    })

    test('[ and ] change the eraser size, but only while erasing', async ({
        page,
    }) => {
        const area = await openMap(page)
        const sizes = page.getByRole('radiogroup', { name: 'Eraser size' })
        await page.keyboard.press(']')
        await expect(sizes).toHaveCount(0)
        await tool(page, 'Erase').click()
        const size = (name: string) => sizes.getByRole('radio', { name })
        await expect(size('Erase 1 square')).toBeChecked()
        await page.keyboard.press(']')
        await page.keyboard.press(']')
        await page.keyboard.press(']')
        await expect(size('Erase 9 squares')).toBeChecked()
        // The same words as its name and its tooltip
        for (const [i, name] of [
            'Erase 1 square',
            'Erase 4 squares',
            'Erase 9 squares',
        ].entries()) {
            const button = sizes.getByRole('radio').nth(i)
            await expect(button).toHaveAccessibleName(name)
            await button.hover()
            await expect(page.getByRole('tooltip')).toHaveText([name])
        }
        await expectSays(page, 'Erase 9 squares')
        await page.mouse.click(...(await spot(area, 5, 2)))
        await expectTiles(page, 'Hab block', ['2,2', '2,3', '3,2', '3,3'])
        await page.keyboard.press('[')
        await expect(size('Erase 4 squares')).toBeChecked()
    })

    test('shortcuts wait while a dialog is open', async ({ page }) => {
        const area = await openMap(page)
        await page.mouse.click(...(await spot(area, 7, 7)))
        await expectTiles(page, 'Crates', ['7,7'])
        await tool(page, 'Erase').click()
        await page.getByRole('button', { name: 'Settings' }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await page.keyboard.press('Control+z')
        await page.keyboard.press(']')
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(
            page
                .getByRole('radiogroup', { name: 'Eraser size' })
                .getByRole('radio', { name: 'Erase 1 square' }),
        ).toBeChecked()
        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid stamp')
        await expectTiles(page, 'Crates', [])
    })

    test('clicking selects an object first, or a zone while one is the brush', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 2, 2)))
        await expectSays(page, 'Selected Hab block')
        await expect(placedNote(page)).toBeVisible()
        await expect(page.getByTestId('selection')).toBeVisible()

        // With no object there, the topmost zone
        await page.mouse.click(...(await spot(area, 9, 2)))
        await expectSays(page, 'Selected DZ')
        await expect(
            page.getByRole('heading', { name: 'Deployment Zone' }),
        ).toBeVisible()

        await brush(page, 'EZ, Extraction Zone').click()
        await page.mouse.click(...(await spot(area, 2, 3)))
        await expectSays(page, 'Selected EZ')

        await page.mouse.click(...(await spot(area, 6, 8)))
        await expectSays(page, 'Nothing selected')
        await expect(page.getByTestId('selection')).toHaveCount(0)
    })

    test('deletes a selection with the key or the button, keeping focus on the map', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 3, 3)))
        await page.keyboard.press('Delete')
        await expectSays(page, 'Deleted Hab block')
        await expectTiles(page, 'Hab block', [])
        await expectZone(page, 'EZ', ['2,2', '2,3', '8,2', '9,2'])
        await expect(area).toBeFocused()

        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await page.mouse.click(...(await spot(area, 10, 2)))
        await page.getByRole('button', { name: 'Delete zone' }).click()
        await expectSays(page, 'Deleted DZ')
        await expect(area).toBeFocused()
        // The other DZ area is still there
        await expectZone(page, 'DZ', ['2,2'])
    })

    test('double-click and Shift pick single tiles', async ({ page }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        await page.mouse.dblclick(...(await spot(area, 3, 2)))
        await expectSays(page, 'Selected 1 tile of Hab block')

        await page.keyboard.down('Shift')
        await page.mouse.click(...(await spot(area, 4, 2)))
        await expectSays(page, 'Selected 2 tiles of Hab block')
        await page.mouse.move(...(await spot(area, 4, 3)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 2, 3)))
        await page.mouse.up()
        await expect(
            page.getByRole('heading', { name: '5 tiles selected' }),
        ).toBeVisible()
        await page.mouse.click(...(await spot(area, 3, 2)))
        await page.keyboard.up('Shift')
        await expectSays(page, 'Selected 4 tiles of Hab block')

        await page.keyboard.press('Backspace')
        await expectSays(page, 'Deleted 4 tiles of Hab block')
        await expectTiles(page, 'Hab block', ['2,2', '3,2'])
    })

    test('Esc and switching tools clear the selection', async ({ page }) => {
        const area = await openMap(page)
        for (const clear of [
            () => page.keyboard.press('Escape'),
            () => tool(page, 'Draw').click(),
        ]) {
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 3, 3)))
            await expect(page.getByTestId('selection')).toBeVisible()
            await clear()
            await expect(page.getByTestId('selection')).toHaveCount(0)
        }
    })

    test('right-click lists everything there, and a right-drag only pans', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        const [x, y] = await spot(area, 2, 2)
        await page.mouse.click(x, y, { button: 'right' })
        const menu = page.getByRole('menu', { name: 'Select' })
        await expect(menu.getByRole('menuitem')).toHaveText([
            'Hab block',
            'DZ, Deployment Zone',
            'EZ, Extraction Zone',
            'Just this tile of Hab block',
            'Just this tile of EZ',
        ])
        // Radix hides the page behind an open menu, which axe can't tell from a mistake
        await expectNoAxeViolations(page, '[role="menu"]')
        await menu
            .getByRole('menuitem', { name: 'Just this tile of EZ' })
            .click()
        await expectSays(page, 'Selected 1 tile of EZ')
        await expect(area).toBeFocused()

        await page.mouse.move(x, y)
        await page.mouse.down({ button: 'right' })
        await page.mouse.move(x + 30, y + 30, { steps: 3 })
        // Back where it started, which still wasn't a click
        await page.mouse.move(x, y, { steps: 3 })
        await page.mouse.up({ button: 'right' })
        await page.mouse.click(...(await spot(area, 6, 8)), {
            button: 'right',
        })
        await expect(menu).toHaveCount(0)
        await expectSays(page, 'Selected 1 tile of EZ')
    })

    for (const name of ['Stamp', 'Draw', 'Erase', 'Guide']) {
        test(`right-click with ${name} opens the menu, and picking switches to Select`, async ({
            page,
        }) => {
            const area = await openMap(page)
            await tool(page, name).click()
            const [x, y] = await spot(area, 3, 3)
            const menu = page.getByRole('menu', { name: 'Select' })
            await page.mouse.move(x, y)
            await page.mouse.down({ button: 'right' })
            await page.mouse.move(x + 30, y + 30, { steps: 3 })
            await page.mouse.up({ button: 'right' })
            await expect(menu).toHaveCount(0)
            await expect(tool(page, name)).toHaveAttribute(
                'aria-pressed',
                'true',
            )

            await page.mouse.click(x, y, { button: 'right' })
            await menu
                .getByRole('menuitem', { name: 'Hab block', exact: true })
                .click()
            await expectSays(page, 'Selected Hab block')
            await expect(tool(page, 'Select')).toHaveAttribute(
                'aria-pressed',
                'true',
            )
            await expect(tool(page, name)).toHaveAttribute(
                'aria-pressed',
                'false',
            )
            await expect(page.getByTestId('selection')).toBeVisible()
            await expectTiles(page, 'Hab block', HAB_TILES)
        })
    }

    test('each row of the menu can delete what it names', async ({ page }) => {
        const area = await openMap(page)
        await tool(page, 'Draw').click()
        const [x, y] = await spot(area, 2, 2)
        const menu = page.getByRole('menu', { name: 'Select' })
        const trash = (name: string) =>
            menu.getByRole('button', { name, exact: true })
        const preview = page.getByTestId('delete-preview')
        const deleteWith = async (name: string): Promise<void> => {
            await page.mouse.click(x, y, { button: 'right' })
            await trash(name).click()
            await expect(menu).toHaveCount(0)
            await expect(preview).toHaveCount(0)
        }

        await page.mouse.click(x, y, { button: 'right' })
        await expect(menu.getByRole('button')).toHaveCount(5)
        await expect(preview).toHaveCount(0)
        const name = 'Delete just this tile of Hab block'
        await trash(name).hover()
        await expect(page.getByRole('tooltip', { name })).toBeVisible()
        const oneTile = await preview.boundingBox()
        await trash('Delete Hab block').hover()
        await expect
            .poll(async () => (await preview.boundingBox())?.width)
            .toBeGreaterThan((oneTile?.width ?? 0) * 2.5)
        const box = await trash('Delete Hab block').boundingBox()
        expect(box?.width).toBeGreaterThanOrEqual(24)
        expect(box?.height).toBeGreaterThanOrEqual(24)
        // Onto the row's text. A real mouse gets there in several movements, not one
        await page.mouse.move((box?.x ?? 0) - 60, box?.y ?? 0, { steps: 5 })
        await expect(preview).toHaveCount(0)
        // While a tooltip shows, Esc closes that first
        await expect(page.getByRole('tooltip')).toHaveCount(0)
        await page.keyboard.press('Escape')
        await expect(menu).toHaveCount(0)

        await deleteWith('Delete DZ, Deployment Zone')
        await expectSays(page, 'Deleted DZ')
        await expect(area).toBeFocused()
        // The other DZ area stays
        await expectZone(page, 'DZ', ['9,2', '10,2'])
        await expect(tool(page, 'Draw')).toHaveAttribute('aria-pressed', 'true')
        await expect(page.getByTestId('selection')).toHaveCount(0)

        await deleteWith('Delete just this tile of Hab block')
        await expectSays(page, 'Deleted 1 tile of Hab block')
        await expectTiles(page, 'Hab block', HAB_TILES.slice(1))
        await expectZone(page, 'EZ', ['2,2', '2,3', '8,2', '9,2'])
        // One undo step each
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expectZone(page, 'DZ', ['9,2', '10,2'])
        await page.keyboard.press('Control+z')
        await expectZone(page, 'DZ', ['2,2', '9,2', '10,2'])
    })

    test('the tooltip follows the pointer from one delete button to the next', async ({
        page,
    }) => {
        const area = await openMap(page)
        await page.mouse.click(...(await spot(area, 2, 2)), { button: 'right' })
        const trashes = page
            .getByRole('menu', { name: 'Select' })
            .getByRole('button')
        await expect(trashes).toHaveCount(5)
        // Down the list and back up, straight from one to the next
        for (const i of [0, 1, 2, 3, 4, 3, 2, 1, 0]) {
            const box = await trashes.nth(i).boundingBox()
            if (!box) throw new Error('Not on the page')
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
            const name = await trashes.nth(i).getAttribute('aria-label')
            await expect(page.getByRole('tooltip')).toHaveText([name ?? ''])
        }
    })

    test('right-click works in the order Windows reports it', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        const [clientX, clientY] = await spot(area, 3, 3)
        // Playwright only gives this system's own order, where the menu event comes with the press.
        // On Windows it comes after the button is let go
        const press = async (movedBy: number): Promise<void> => {
            const at = { clientX, clientY, button: 2, pointerType: 'mouse' }
            const end = { ...at, clientX: clientX + movedBy }
            await area.dispatchEvent('pointerdown', { ...at, buttons: 2 })
            await area.dispatchEvent('pointermove', { ...end, buttons: 2 })
            await area.dispatchEvent('pointerup', end)
            await area.dispatchEvent('contextmenu', end)
        }
        const menu = page.getByRole('menu', { name: 'Select' })
        await press(40)
        await expect(menu).toHaveCount(0)
        await press(2)
        await expect(menu).toBeVisible()
    })

    test('a guide is placed, then removed by the same button', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Draw').click()
        const guideButton = tool(page, 'Guide')
        await guideButton.click()
        await expect(guideButton).toHaveAttribute('aria-pressed', 'true')
        await expect(tool(page, 'Draw')).toHaveAttribute(
            'aria-pressed',
            'false',
        )
        // Snaps to the corner between four tiles
        await page.mouse.move(...(await spot(area, 6.45, 5.55)))
        await expect(page.getByTestId('guide-label')).toHaveText('(7.5, 6.5)')
        await page.mouse.down()
        await page.mouse.up()
        await expectSays(page, 'Placed guide at (7.5, 6.5)')
        await expect(page.getByTestId('guide-label')).toHaveCount(0)
        await expect(page.getByTestId('guide')).toHaveCount(1)
        // Back to the tool from before, and nothing was drawn
        await expect(tool(page, 'Draw')).toHaveAttribute('aria-pressed', 'true')
        await expectTiles(page, 'Crates', [])

        await expect(guideButton).toHaveAttribute('aria-pressed', 'true')
        await guideButton.hover()
        await expect(
            page.getByRole('tooltip', { name: 'Remove guide' }),
        ).toBeVisible()
        await guideButton.click()
        await expectSays(page, 'Removed guide')
        await expect(page.getByTestId('guide')).toHaveCount(0)
        await expect(guideButton).toHaveAttribute('aria-pressed', 'false')
    })

    test('the guide snaps to the exact center of the map', async ({ page }) => {
        // On this one the center isn't on a tile's center, corner, or edge
        const area = await openMap(page, {
            ...HEX_MAP,
            grid: { kind: 'hex', cols: 25, rows: 25 },
        })
        await tool(page, 'Guide').click()
        const label = page.getByTestId('guide-label')
        const box = await area.boundingBox()
        if (!box) throw new Error('Not on the page')
        const x = box.x + box.width / 2
        const y = box.y + box.height / 2
        // The whole map fits, at 25.5 tiles across and 38 / √3 down
        const tile = Math.min(
            box.width / 25.5,
            (box.height * Math.sqrt(3)) / 38,
        )
        await page.mouse.move(x, y)
        await expect(label).toHaveText('(13.25, 13) DEAD CENTER')
        // The middle of tile 13, 13 is a quarter of a tile to the left
        await page.mouse.move(x - tile / 4, y)
        await expect(label).toHaveText('(13, 13)')
        await page.mouse.click(x, y)
        await expectSays(page, 'Placed guide at (13.25, 13) DEAD CENTER')
    })

    test('the center of the map is marked while a guide is waiting for its click', async ({
        page,
    }) => {
        // A 12 × 10 map, so its center is the corner where these four meet
        const covered = ['5,4', '6,4', '5,5', '6,5']
        const area = await openMap(page, {
            ...MAP,
            tiles: covered.map((id) => [id, HAB]),
            zones: [['EZ', covered]],
        })
        const marker = page.getByTestId('center-marker')
        await expect(marker).toHaveCount(0)
        await tool(page, 'Guide').click()
        await expect(marker).toBeVisible()

        const middle = (box: Box | null) =>
            box && [box.x + box.width / 2, box.y + box.height / 2]
        const [x, y] = middle(await marker.boundingBox()) ?? [0, 0]
        const [mapX, mapY] = middle(await area.boundingBox()) ?? [0, 0]
        expect(Math.abs(x - mapX)).toBeLessThan(1)
        expect(Math.abs(y - mapY)).toBeLessThan(1)
        // Drawn after every object and zone, which is what puts it on top
        expect(
            await marker.evaluate((cross) =>
                [...(cross.parentElement?.querySelectorAll('path') ?? [])]
                    .filter((path) => path.getAttribute('fill') !== 'none')
                    .every(
                        (path) =>
                            cross.contains(path) ||
                            cross.compareDocumentPosition(path) &
                                Node.DOCUMENT_POSITION_PRECEDING,
                    ),
            ),
        ).toBe(true)

        // Clicking right on it still places the guide
        await page.mouse.click(x, y)
        await expectSays(page, /DEAD CENTER$/)
        await expect(marker).toHaveCount(0)
        await tool(page, 'Guide').click()
        await expect(marker).toHaveCount(0)
        await tool(page, 'Guide').click()
        await expect(marker).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(marker).toHaveCount(0)
    })

    test('Esc stops placing a guide', async ({ page }) => {
        const area = await openMap(page)
        await tool(page, 'Guide').click()
        await page.mouse.move(...(await spot(area, 6, 5)))
        await expect(page.getByTestId('guide')).toHaveCount(1)
        await page.keyboard.press('Escape')
        await expect(page.getByTestId('guide')).toHaveCount(0)
        await expect(tool(page, 'Guide')).toHaveAttribute(
            'aria-pressed',
            'false',
        )
        await expect(tool(page, 'Stamp')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
    })

    test('the ghost follows the pointer, and goes when it leaves', async ({
        page,
    }) => {
        const area = await openMap(page)
        const ghost = page.getByTestId('ghost')
        const landing = page.getByTestId('landing')
        await expect(ghost).toBeHidden()
        await page.mouse.move(...(await spot(area, 7, 7)))
        await expect(ghost).toBeVisible()
        const before = await ghost.boundingBox()
        const outline = await landing.boundingBox()
        // Within the same tile, it glides while the landing outline stays put
        await page.mouse.move(...(await spot(area, 7.3, 7)))
        await expect
            .poll(async () => (await ghost.boundingBox())?.x)
            .toBeGreaterThan(before?.x ?? 0)
        expect(await landing.boundingBox()).toEqual(outline)
        await expect(landing).not.toHaveAttribute('data-replaces')

        // Over an object it would partly replace
        await page.mouse.move(...(await spot(area, 3, 3)))
        await expect(landing).toHaveAttribute('data-replaces', 'true')
        // Beside the map, which is narrower than the space it's in
        for (const name of ['Stamp', 'Draw', 'Erase']) {
            await tool(page, name).click()
            await page.mouse.move(...(await spot(area, 0, 5)))
            await expect(ghost).toBeVisible()
            await expect(landing).toHaveCount(1)
            await page.mouse.move(...(await spot(area, -1, 5)))
            await expect(ghost).toBeHidden()
            await expect(landing).toHaveCount(0)
        }
        await page.mouse.move(5, 5)
        await expect(ghost).toBeHidden()

        await tool(page, 'Select').click()
        await page.mouse.move(...(await spot(area, 7, 7)))
        await expect(ghost).toHaveCount(0)
    })

    test('the selection only moves if motion is welcome', async ({ page }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 3, 3)))
        const running = () =>
            page
                .getByTestId('selection')
                .evaluate(
                    (outline) =>
                        outline.getAnimations({ subtree: true }).length,
                )
        await expect.poll(running).toBe(1)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect.poll(running).toBe(0)
        await expect(page.getByTestId('selection')).toBeVisible()
    })
})

test.describe('with only the keyboard', () => {
    test.skip(({ isMobile }) => isMobile, 'needs a keyboard')

    test('the cursor tile shows that the map has focus, and starts from the last click', async ({
        page,
    }) => {
        const area = await openMap(page)
        const cursor = page.getByTestId('map-cursor')
        await tool(page, 'Guide').focus()
        await expect(cursor).toHaveCount(0)
        // Past the brush, which is one stop in the tab order
        for (let i = 0; i < 20; i++) {
            if (await area.evaluate((map) => map === document.activeElement))
                break
            await page.keyboard.press('Tab')
        }
        await expect(area).toBeFocused()
        await expect(cursor).toBeVisible()
        await expect(area).toHaveCSS('outline-style', 'none')

        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 3, 3)))
        await page.keyboard.press('Delete')
        await expectSays(page, 'Deleted Hab block')
        // Still using the mouse
        await expect(cursor).toHaveCount(0)
        await expect(area).toHaveCSS('outline-style', 'none')
        await page.keyboard.press('ArrowRight')
        await expect(cursor).toBeVisible()
        await expectSays(page, '5, 4, empty')
    })

    test('Delete removes what a row of the menu names', async ({ page }) => {
        const area = await openMap(page)
        await goToCorner(page, area)
        await pressTimes(page, 'ArrowRight', 2)
        await pressTimes(page, 'ArrowDown', 2)
        await expectSays(page, '3, 3, Hab block, height 2, EZ, DZ')
        await page.keyboard.press('ContextMenu')
        const items = page
            .getByRole('menu', { name: 'Select' })
            .getByRole('menuitem')
        // One stop per row, with the delete buttons skipped
        for (let i = 0; i < 5; i++) {
            await expect(items.nth(i)).toBeFocused()
            if (i < 4) await page.keyboard.press('ArrowDown')
        }
        await expect(items.nth(4)).toHaveAccessibleName('Just this tile of EZ')
        await page.keyboard.press('Delete')
        await expect(items).toHaveCount(0)
        await expectSays(page, 'Deleted 1 tile of EZ')
        await expectZone(page, 'EZ', ['2,3', '8,2', '9,2'])
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expect(area).toBeFocused()
        await expect(page.getByTestId('map-cursor')).toBeVisible()
    })

    /** Moves the cursor to the top left tile. It starts in the middle */
    async function goToCorner(page: Page, area: Locator): Promise<void> {
        await area.focus()
        for (let i = 0; i < COLS; i++) await page.keyboard.press('ArrowLeft')
        for (let i = 0; i < ROWS; i++) await page.keyboard.press('ArrowUp')
        await expectSays(page, '1, 1, empty')
    }

    async function pressTimes(
        page: Page,
        key: string,
        times: number,
    ): Promise<void> {
        for (let i = 0; i < times; i++) await page.keyboard.press(key)
    }

    test('paints a map', async ({ page }) => {
        const area = await openMap(page)
        // From the brush to the map, with nothing but keys
        await brush(page, 'Crates').focus()
        await page.keyboard.press('ArrowDown')
        await expect(brush(page, 'Hab block')).toBeFocused()
        await page.keyboard.press('Space')
        await expect(brush(page, 'Hab block')).toBeChecked()
        await goToCorner(page, area)
        await expect(page.getByTestId('ghost')).toBeVisible()

        await pressTimes(page, 'ArrowDown', 7)
        await pressTimes(page, 'ArrowRight', 1)
        await page.keyboard.press('Enter')
        await expectSays(page, 'Placed Hab block')
        const stamped = ['0', '1', '2'].flatMap((col) =>
            ['6', '7', '8'].map((row) => `${col},${row}`),
        )
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...stamped])

        await tool(page, 'Draw').focus()
        await page.keyboard.press('Enter')
        await area.focus()
        await pressTimes(page, 'ArrowRight', 5)
        await page.keyboard.press('Enter')
        await expectSays(page, 'Drew 9 tiles')
        const drawn = ['5', '6', '7'].flatMap((col) =>
            ['6', '7', '8'].map((row) => `${col},${row}`),
        )
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...stamped,
            ...drawn,
        ])

        await tool(page, 'Erase').focus()
        await page.keyboard.press('Enter')
        await page.keyboard.press(']')
        await page.keyboard.press(']')
        await area.focus()
        await page.keyboard.press('Enter')
        await expectSays(page, 'Erased 9 tiles')
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...stamped])
        // Each was its own undo step
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...stamped,
            ...drawn,
        ])
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', [...HAB_TILES, ...stamped])
    })

    for (const key of ['Shift+F10', 'ContextMenu']) {
        test(`selects, and opens the menu with ${key}`, async ({ page }) => {
            const area = await openMap(page)
            await tool(page, 'Select').focus()
            await page.keyboard.press('Enter')
            await goToCorner(page, area)
            await pressTimes(page, 'ArrowRight', 2)
            await pressTimes(page, 'ArrowDown', 2)
            await page.keyboard.press('Enter')
            await expectSays(page, 'Selected Hab block')

            await page.keyboard.press(key)
            const menu = page.getByRole('menu', { name: 'Select' })
            const item = (name: string) =>
                menu.getByRole('menuitem', { name, exact: true })
            await expect(item('Hab block')).toBeFocused()
            await page.keyboard.press('ArrowDown')
            await expect(item('DZ, Deployment Zone')).toBeFocused()
            await page.keyboard.press('Enter')
            await expect(menu).toHaveCount(0)
            await expectSays(page, 'Selected DZ')
            await expect(area).toBeFocused()
            // The cursor didn't move while the menu had the arrow keys
            await page.keyboard.press('ArrowUp')
            await expectSays(page, '3, 2, empty')
        })
    }

    test('places a guide in half-tile steps', async ({ page }) => {
        const area = await openMap(page)
        await goToCorner(page, area)
        await tool(page, 'Guide').focus()
        await page.keyboard.press('Enter')
        await area.focus()
        await pressTimes(page, 'ArrowRight', 3)
        await page.keyboard.press('ArrowDown')
        await expect(page.getByTestId('guide-label')).toHaveText('(2.5, 1.5)')
        await expectSays(page, '(2.5, 1.5)')
        await page.keyboard.press('Enter')
        await expectSays(page, 'Placed guide at (2.5, 1.5)')
        await expect(tool(page, 'Stamp')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
    })
})

test.describe('with fingers', () => {
    test.use({ hasTouch: true })
    test.skip(
        ({ browserName }) => browserName !== 'chromium',
        'only Chromium can emulate dragging fingers',
    )

    type Points = [number, number][]
    type Touch = (
        type: 'touchStart' | 'touchMove' | 'touchEnd',
        points: Points,
    ) => Promise<void>

    async function fingers(page: Page): Promise<Touch> {
        const client = await page.context().newCDPSession(page)
        return async (type, points) => {
            await client.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: points.map(([x, y], id) => ({ x, y, id })),
            })
        }
    }

    test('a stamp lands when the finger lifts', async ({ page }) => {
        const area = await openMap(page)
        const touch = await fingers(page)
        await touch('touchStart', [await spot(area, 6, 6)])
        await expect(page.getByTestId('ghost')).toBeVisible()
        await touch('touchMove', [await spot(area, 8, 7)])
        await touch('touchEnd', [])
        await expectSays(page, 'Placed Crates')
        await expectTiles(page, 'Crates', ['8,7'])
        await expect(page.getByTestId('ghost')).toBeHidden()
    })

    test('a quick tap with Draw paints one tile', async ({ page }) => {
        const area = await openMap(page)
        await tool(page, 'Draw').click()
        await page.touchscreen.tap(...(await spot(area, 7, 7)))
        await expectSays(page, 'Drew 1 tile')
        await expectTiles(page, 'Crates', ['7,7'])
    })

    test('a finger draws with the whole footprint', async ({ page }) => {
        const [crates] = HEX_MAP.legend
        const area = await openMap(page, {
            ...HEX_MAP,
            legend: [{ ...crates, footprint: 3 }],
        })
        await tool(page, 'Draw').click()
        const touch = await fingers(page)
        await touch('touchStart', [await hexSpot(area, 3, 4)])
        await touch('touchMove', [await hexSpot(area, 6, 4)])
        await touch('touchEnd', [])
        await expectSays(page, 'Drew 16 tiles')
        await expectTiles(page, 'Crates', SEVEN_HEX_STROKE)
    })

    test('a second finger within a tenth of a second paints nothing', async ({
        page,
    }) => {
        await page.clock.install()
        const area = await openMap(page)
        await tool(page, 'Draw').click()
        const touch = await fingers(page)
        const one = await spot(area, 5, 6)
        const two = await spot(area, 8, 6)

        // Time only passes when told to, so the gap between the fingers is exact
        await page.clock.pauseAt(Date.now() + 60_000)
        await touch('touchStart', [one])
        await expect(page.getByTestId('ghost')).toBeVisible()
        await page.clock.runFor(90)
        await touch('touchStart', [one, two])
        await expect(page.getByTestId('ghost')).toBeHidden()
        await page.clock.runFor(500)
        await touch('touchMove', [
            await spot(area, 5, 8),
            await spot(area, 8, 8),
        ])
        await touch('touchEnd', [])
        await page.clock.resume()
        await expect(
            page.getByRole('button', { name: 'Undo' }),
        ).toHaveAttribute('aria-disabled', 'true')
    })

    test('once a stroke is under way, a second finger changes nothing', async ({
        page,
    }) => {
        const area = await openMap(page)
        await tool(page, 'Draw').click()
        const zoom = page.getByRole('button', { name: /^\d+%, zoom$/ })
        const level = await zoom.innerText()
        const touch = await fingers(page)
        await touch('touchStart', [await spot(area, 1, 6)])
        await touch('touchMove', [await spot(area, 3, 6)])
        const other = await spot(area, 9, 8)
        await touch('touchStart', [await spot(area, 3, 6), other])
        await touch('touchMove', [await spot(area, 6, 6), other])
        await touch('touchEnd', [])
        await expectSays(page, 'Drew 6 tiles')
        await expectTiles(
            page,
            'Crates',
            [1, 2, 3, 4, 5, 6].map((col) => `${col},6`),
        )
        // Bringing the fingers together would have zoomed out
        await expect(zoom).toHaveText(level)
    })

    test('tap, double-tap and long-press select', async ({ page }) => {
        const area = await openMap(page)
        await tool(page, 'Select').click()
        const at = await spot(area, 2, 2)
        await page.touchscreen.tap(...at)
        await expectSays(page, 'Selected Hab block')
        await page.touchscreen.tap(...at)
        await expectSays(page, 'Selected 1 tile of Hab block')

        const touch = await fingers(page)
        await touch('touchStart', [at])
        const menu = page.getByRole('menu', { name: 'Select' })
        await expect(menu).toBeVisible()
        await touch('touchEnd', [])
        await menu
            .getByRole('menuitem', { name: 'EZ, Extraction Zone' })
            .click()
        await expectSays(page, 'Selected EZ')
    })
})

test.describe('in the phone layout', () => {
    test.skip(({ isMobile }) => !isMobile, 'the desktop layout is different')

    test('taps stamp and erase, with the eraser sizes over the map', async ({
        page,
    }) => {
        const area = await openMap(page)
        await page.touchscreen.tap(...(await spot(area, 8, 8)))
        await expectSays(page, 'Placed Crates')
        await expectTiles(page, 'Crates', ['8,8'])

        await tool(page, 'Erase').tap()
        const sizes = page.getByRole('radiogroup', { name: 'Eraser size' })
        await expect(sizes).toBeInViewport({ ratio: 1 })
        const largest = sizes.getByRole('radio', { name: 'Erase 9 squares' })
        await largest.tap()
        await expect(largest).toBeChecked()
        await expectNoAxeViolations(page)
        await page.touchscreen.tap(...(await spot(area, 9, 2)))
        await expectSays(page, 'Erased 3 tiles')
        await expectZone(page, 'EZ', ['2,2', '2,3'])
        await expectZone(page, 'DZ', ['2,2'])
        await tool(page, 'Stamp').tap()
        await expect(sizes).toHaveCount(0)
    })
})

test('passes an accessibility check with a selection and with Erase', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'covered by the phone layout’s own test')
    const area = await openMap(page)
    await tool(page, 'Select').click()
    await page.mouse.click(...(await spot(area, 3, 3)))
    await expectSays(page, 'Selected Hab block')
    await expectNoAxeViolations(page)
    await tool(page, 'Erase').click()
    await expect(
        page.getByRole('radiogroup', { name: 'Eraser size' }),
    ).toBeVisible()
    await expectNoAxeViolations(page)
})
