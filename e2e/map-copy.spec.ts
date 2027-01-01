import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectSays,
    expectTiles,
    expectZone,
    hexSpot,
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

// Squares, so where each tile is on screen is simple to work out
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
    legend: [
        { id: 'a', ...CRATES, footprint: 1, flipped: false },
        { id: 'b', ...HAB, footprint: 1, flipped: false },
    ],
    customZoneTypes: [],
    zoneStampSizes: {},
}
const HAB_TILES = ['1,1', '2,1', '3,1']

const panelTitle = (page: Page, name: string): Locator =>
    page.getByRole('heading', { name, exact: true })
const copyButton = (page: Page): Locator =>
    page.getByRole('button', { name: 'Copy', exact: true })
const cutButton = (page: Page): Locator =>
    page.getByRole('button', { name: 'Cut', exact: true })
const ghost = (page: Page): Locator =>
    page.getByTestId('paste-preview').getByTestId('ghost')

async function click(
    page: Page,
    area: Locator,
    col: number,
    row: number,
): Promise<void> {
    await page.mouse.click(...(await spot(area, col, row)))
}

/** Copies the Hab block, held by its middle tile */
async function copyHab(page: Page, area: Locator): Promise<void> {
    await tool(page, 'Select').click()
    await click(page, area, 1, 1)
    await expectSays(page, 'Selected Hab block')
    await page.keyboard.press('ControlOrMeta+c')
    await expectSays(page, 'Copied Hab block')
}

test.describe('with a mouse and keyboard', () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(isMobile, 'needs a mouse')
    })

    test('a box over an object and a zone copies both', async ({ page }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await page.mouse.move(...(await spot(area, 1, 1)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 2, 2)), { steps: 4 })
        await page.mouse.up()
        await expect(
            panelTitle(page, '1 object and 1 zone selected'),
        ).toBeVisible()
        await page.keyboard.press('ControlOrMeta+c')
        await expectSays(page, 'Copied 1 object and 1 zone')
        // Held by the object's middle tile, so everything lands 4 to the right and 4 down
        await click(page, area, 6, 5)
        await expectSays(page, 'Placed 1 object and 1 zone')
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            '5,5',
            '6,5',
            '7,5',
        ])
        await expectZone(page, 'EZ', ['2,2', '6,6'])
    })

    test('Ctrl + C switches to Stamp, and each click places a copy until Esc', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await copyHab(page, area)
        await expect(tool(page, 'Stamp')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await expect(panelTitle(page, 'Pasting Hab block')).toBeVisible()
        await expect(
            page.getByRole('group', { name: 'Brush' }).getByRole('radio', {
                checked: true,
            }),
        ).toHaveCount(0)
        await expect(page.getByTestId('selection')).toHaveCount(0)

        await page.mouse.move(...(await spot(area, 5, 5)))
        await expect(ghost(page)).toBeVisible()
        await click(page, area, 5, 5)
        await expectSays(page, 'Placed Hab block')
        await click(page, area, 5, 8)
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...['4,5', '5,5', '6,5'],
            ...['4,8', '5,8', '6,8'],
        ])

        // One step for each
        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid paste')
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...['4,5', '5,5', '6,5'],
        ])

        await page.keyboard.press('Escape')
        await expectSays(page, 'Stopped pasting')
        await expect(tool(page, 'Select')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await expect(ghost(page)).toHaveCount(0)
        await click(page, area, 9, 8)
        await expectSays(page, 'Nothing selected')
    })

    test('Ctrl + X takes it off the map, and each paste is a step of its own', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await click(page, area, 1, 1)
        await expectSays(page, 'Selected Hab block')
        await page.keyboard.press('ControlOrMeta+x')
        await expectSays(page, 'Cut Hab block')
        await expectTiles(page, 'Hab block', [])
        await expect(tool(page, 'Stamp')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await expect(panelTitle(page, 'Pasting Hab block')).toBeVisible()
        await click(page, area, 5, 5)
        await click(page, area, 5, 8)
        const first = ['4,5', '5,5', '6,5']
        await expectTiles(page, 'Hab block', [...first, '4,8', '5,8', '6,8'])

        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', first)
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', [])
        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid cut')
        await expectTiles(page, 'Hab block', HAB_TILES)
    })

    test('Esc after cutting leaves it cut, and one undo brings all of it back', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await click(page, area, 1, 1)
        await page.keyboard.down('Shift')
        await click(page, area, 2, 2)
        await page.keyboard.up('Shift')
        await cutButton(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            /^Cut, then place with Stamp \((Ctrl|Cmd) \+ X\)$/,
        )
        await cutButton(page).click()
        await expectSays(page, 'Cut 1 object and 1 zone')
        await expect(area).toBeFocused()
        await page.keyboard.press('Escape')
        await expectSays(page, 'Stopped pasting')
        await expectTiles(page, 'Hab block', [])
        await expectZone(page, 'EZ', [])
        await page.keyboard.press('Control+z')
        await expectTiles(page, 'Hab block', HAB_TILES)
        await expectZone(page, 'EZ', ['2,2'])
    })

    test('cutting text in a field, or with nothing selected, leaves the map alone', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await page.keyboard.press('Control+x')
        await expect(tool(page, 'Select')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await click(page, area, 1, 1)
        await expectSays(page, 'Selected Hab block')
        const name = nameField(page)
        await name.focus()
        await page.keyboard.press('Control+x')
        await expect(name).toHaveValue('')
        await expect(name).toBeFocused()
        await expect(placedNote(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expectTiles(page, 'Hab block', HAB_TILES)
    })

    test('several things keep their places, and zones go on top', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await click(page, area, 1, 1)
        await page.keyboard.down('Shift')
        await click(page, area, 2, 2)
        await page.keyboard.up('Shift')
        await expectSays(page, 'Selected 1 object and 1 zone')
        await page.keyboard.press('Control+c')
        await expect(
            panelTitle(page, 'Pasting 1 object and 1 zone'),
        ).toBeVisible()
        // Over the crates, which lose only the tile it covers
        await click(page, area, 8, 1)
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...['7,1', '8,1', '9,1'],
        ])
        await expectTiles(page, 'Crates', [])
        await expectZone(page, 'EZ', ['2,2', '8,2'])
    })

    for (const [row, tiles] of [
        // Three in a row, and one below the first two. Its column changes when the rows do
        [6, ['5,6', '6,6', '7,6', '5,7']],
        [5, ['5,5', '6,5', '7,5', '6,6']],
    ] as const) {
        test(`hexes keep their shape when they move from row 2 to row ${row}`, async ({
            page,
        }) => {
            const shape = ['2,2', '3,2', '4,2', '2,3']
            const area = await openMap(page, {
                ...MAP,
                grid: { ...MAP.grid, kind: 'hex' },
                tiles: shape.map((id) => [id, HAB]),
                zones: [],
            })
            await tool(page, 'Select').click()
            await page.mouse.click(...(await hexSpot(area, 2, 2)))
            await expectSays(page, 'Selected Hab block')
            await page.keyboard.press('Control+c')
            // Held by 3,2
            await page.mouse.click(...(await hexSpot(area, 6, row)))
            await expectTiles(page, 'Hab block', [...shape, ...tiles])
        })
    }

    test('tiles that would be off the map show in red, and are left out', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await copyHab(page, area)
        const offTheMap = page.getByTestId('off-the-map')
        await page.mouse.move(...(await spot(area, 5, 5)))
        await expect(ghost(page)).toBeVisible()
        await expect(offTheMap).toHaveCount(0)
        await page.mouse.move(...(await spot(area, 0, 5)))
        await expect(
            offTheMap.locator('path[stroke-dasharray]'),
        ).toHaveAttribute('stroke', '#ff4d4d')
        await click(page, area, 0, 5)
        await expectTiles(page, 'Hab block', [...HAB_TILES, '0,5', '1,5'])
    })

    test('Ctrl + V brings the copy back in any tool, until the page reloads', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        // Nothing to paste yet
        await area.focus()
        await tool(page, 'Draw').click()
        await page.keyboard.press('Control+v')
        await expect(tool(page, 'Draw')).toHaveAttribute('aria-pressed', 'true')

        await copyHab(page, area)
        await tool(page, 'Draw').click()
        await expect(typeNote(page)).toBeVisible()
        await page.keyboard.press('Control+v')
        await expectSays(page, 'Pasting Hab block')
        await expect(tool(page, 'Stamp')).toHaveAttribute(
            'aria-pressed',
            'true',
        )

        // Picking a type stops it, even the one from before
        await brush(page, 'Crates').click()
        await expect(brush(page, 'Crates')).toBeChecked()
        await expect(typeNote(page)).toBeVisible()
        await click(page, area, 5, 5)
        await expectTiles(page, 'Crates', ['8,1', '5,5'])

        await page.reload()
        await expect(area).toBeVisible()
        await page.keyboard.press('Control+v')
        await expect(page.getByRole('status')).toHaveText('')
        await expect(typeNote(page)).toBeVisible()
    })

    test('a zone the map has no room for is skipped, and the rest is placed', async ({
        page,
    }) => {
        // With EZ, as many different zones as a map can have
        const others = Array.from({ length: 31 }, (_, i) => [
            `custom:#ff8800:Zone ${i}`,
            ['11,8'],
        ])
        const area = await openMap(page, {
            ...MAP,
            zones: [...MAP.zones, ...others],
        })
        await tool(page, 'Select').click()
        await click(page, area, 2, 2)
        await page.keyboard.down('Shift')
        await click(page, area, 1, 1)
        await page.keyboard.up('Shift')
        await expectSays(page, 'Selected 1 object and 1 zone')
        await page.keyboard.press('Control+c')
        await expectSays(page, 'Copied 1 object and 1 zone')

        // Another zone takes EZ's place
        await page.keyboard.press('Escape')
        await click(page, area, 2, 2)
        await expectSays(page, 'Selected EZ')
        await page.keyboard.press('Delete')
        await expectZone(page, 'EZ', [])
        await brush(page, 'DZ, Deployment Zone').click()
        await tool(page, 'Stamp').click()
        await click(page, area, 9, 8)
        await expectZone(page, 'DZ', ['9,8'])

        const reason = "The map can't have more than 32 different zones"
        await page.keyboard.press('Control+v')
        await expect(page.getByText(`${reason}.`)).toBeVisible()
        await click(page, area, 5, 5)
        await expectSays(page, `Placed what fits. ${reason}`)
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...['4,5', '5,5', '6,5'],
        ])
        await expectZone(page, 'EZ', [])
    })

    test('a copy from squares can’t be pasted on hexes', async ({ page }) => {
        const area = await openMap(page, MAP)
        await copyHab(page, area)
        await page.getByRole('button', { name: 'Maps', exact: true }).click()
        await page.getByRole('menuitem', { name: 'New map' }).click()
        await page.getByRole('button', { name: 'Discard' }).click()
        const form = page.getByRole('dialog', { name: 'New map' })
        await form.getByRole('radio', { name: 'Hex' }).click()
        await form.getByRole('button', { name: 'Create map' }).click()
        await expect(
            page.getByRole('application', { name: '25 × 25 hex map' }),
        ).toBeFocused()
        await expect(typeNote(page)).toBeVisible()
        await page.keyboard.press('Control+v')
        await expect(typeNote(page)).toBeVisible()
    })

    test('copying text in a field, or with nothing selected, leaves the map alone', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await page.keyboard.press('Control+c')
        await expect(tool(page, 'Select')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await click(page, area, 1, 1)
        await expectSays(page, 'Selected Hab block')
        const name = nameField(page)
        await name.focus()
        await page.keyboard.press('Control+c')
        await expect(placedNote(page)).toBeVisible()
        await expect(name).toBeFocused()
        await expect(tool(page, 'Select')).toHaveAttribute(
            'aria-pressed',
            'true',
        )
    })

    test('the arrow keys and Enter place a copy too', async ({ page }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await click(page, area, 1, 1)
        await expectSays(page, 'Selected Hab block')
        await copyButton(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            /^Copy, then place with Stamp \((Ctrl|Cmd) \+ C\)$/,
        )
        await copyButton(page).focus()
        await page.keyboard.press('Enter')
        // The button is gone, so focus moves to the map
        await expect(area).toBeFocused()
        for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown')
        await expectSays(page, /^\d+, \d+, empty$/)
        const text = (await page.getByRole('status').textContent()) ?? ''
        // Tiles are read out counting from 1
        const [col, row] = text.split(', ').map((spoken) => Number(spoken) - 1)
        await expect(ghost(page)).toBeVisible()
        await page.keyboard.press('Enter')
        await expectSays(page, 'Placed Hab block')
        await expectTiles(page, 'Hab block', [
            ...HAB_TILES,
            ...[col - 1, col, col + 1].map((c) => `${c},${row}`),
        ])
    })

    test('picking from the right-click menu stops pasting', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await copyHab(page, area)
        await page.mouse.click(...(await spot(area, 8, 1)), {
            button: 'right',
        })
        await page.getByRole('menuitem', { name: 'Crates' }).click()
        await expectSays(page, 'Selected Crates')
        await expect(placedNote(page)).toBeVisible()
        await expect(ghost(page)).toHaveCount(0)
    })
})

test.describe('on a phone', () => {
    test.beforeEach(async ({ page, isMobile }) => {
        if (!isMobile) await page.setViewportSize({ width: 375, height: 667 })
    })

    test('the Copy button starts pasting, and the bar says what', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await click(page, area, 1, 1)
        await page
            .getByRole('button', { name: 'Hab block Selected', exact: true })
            .click()
        await copyButton(page).click()
        await expectSays(page, 'Copied Hab block')
        await expect(panelTitle(page, 'Pasting Hab block')).toBeVisible()
        await expect(page.getByRole('tab', { name: 'Selected' })).toBeFocused()
        await expectNoAxeViolations(page)
        await page.getByRole('button', { name: 'Close', exact: true }).click()

        const bar = page.getByRole('button', {
            name: 'Pasting Hab block Selected',
            exact: true,
        })
        await expect(bar).toBeVisible()
        // The map is still sliding back down, so exactly where this lands doesn't matter
        await click(page, area, 5, 6)
        await expectSays(page, 'Placed Hab block')
        await expect
            .poll(async () => (await savedMap(page)).tiles.length)
            .toBe(MAP.tiles.length + HAB_TILES.length)
        await expect(bar).toBeVisible()

        await tool(page, 'Draw').click()
        await expect(
            page.getByRole('button', { name: 'Crates Objects', exact: true }),
        ).toBeVisible()
    })

    test('the Cut button takes it off the map, and a tap puts it back', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await tool(page, 'Select').click()
        await click(page, area, 1, 1)
        await page
            .getByRole('button', { name: 'Hab block Selected', exact: true })
            .click()
        await cutButton(page).click()
        await expectSays(page, 'Cut Hab block')
        await expectTiles(page, 'Hab block', [])
        await expect(page.getByRole('tab', { name: 'Selected' })).toBeFocused()
        await page.getByRole('button', { name: 'Close', exact: true }).click()
        await click(page, area, 5, 6)
        await expectSays(page, 'Placed Hab block')
        await expect
            .poll(async () => (await savedMap(page)).tiles.length)
            .toBe(MAP.tiles.length)
    })
})
