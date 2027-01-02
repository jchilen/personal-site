import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectSays,
    expectTiles,
    nameField,
    openMap,
    ROWS,
    spot,
    tool,
} from './map-helpers'

const CRATES = { color: '#137ece', height: 1, name: 'Crates' }
const TOWER = { color: '#e66e6a', height: 4, name: 'Tower' }

const MAP = {
    version: 5,
    name: '',
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [],
    zones: [],
    legend: [CRATES, TOWER].map((type, i) => ({
        ...type,
        id: String(i),
        lastNumber: type.height,
        footprint: 1,
        flipped: false,
    })),
    customZoneTypes: [
        { id: 'f', name: 'Fire', color: '#ff880033', stampSize: 1 },
    ],
    zoneStampSizes: {},
}

const button = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })
const height = (page: Page): Locator =>
    page.getByRole('textbox', { name: 'Height' })
const colorButton = (page: Page): Locator =>
    page.getByRole('button', { name: /, color$/ })
const footprint = (page: Page, name: string): Locator =>
    page
        .getByRole('radiogroup', { name: 'Footprint' })
        .getByRole('radio', { name, exact: true })
const objects = (page: Page): Locator =>
    page.getByRole('radiogroup', { name: 'Objects' }).getByRole('radio')

async function undo(page: Page, says: string): Promise<void> {
    await button(page, 'Undo').click()
    await expectSays(page, `Undid ${says}`)
}

async function redo(page: Page, says: string): Promise<void> {
    await button(page, 'Redo').click()
    await expectSays(page, `Redid ${says}`)
}

async function tryColors(page: Page, ...colors: string[]): Promise<void> {
    await colorButton(page).click()
    const field = page
        .getByRole('dialog', { name: 'Color' })
        .getByRole('textbox', { name: 'Hex' })
    for (const color of colors) {
        await field.fill(color)
        await field.press('Enter')
        await expect(colorButton(page)).toContainText(color)
    }
    await page.keyboard.press('Escape')
    await expect(field).toHaveCount(0)
}

async function rename(page: Page, name: string): Promise<void> {
    await nameField(page).fill(name)
    await nameField(page).press('Enter')
}

test.describe('in the desktop layout', () => {
    test.skip(({ isMobile }) => isMobile, 'phones get these in a drawer')

    test('each change to an object type is a step, in order with the map', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await expect(button(page, 'Undo')).toHaveAttribute(
            'aria-disabled',
            'true',
        )
        // Clicks in a row are one step, like on a placed object
        await button(page, 'Raise height').click()
        await button(page, 'Raise height').click()
        await footprint(page, '4 squares').click()
        await footprint(page, '1 square').click()
        await page.mouse.click(...(await spot(area, 5, 5)))
        await expectTiles(page, 'Crates', ['5,5'])
        await tryColors(page, '#112233', '#445566')
        await rename(page, 'Hab')
        await expect(brush(page, 'Hab')).toBeChecked()

        await undo(page, 'object type change')
        await expect(brush(page, 'Crates')).toBeChecked()
        await expect(colorButton(page)).toContainText('#445566')
        await undo(page, 'object type change')
        await expect(colorButton(page)).toContainText('#137ece')
        await undo(page, 'stamp')
        await expectTiles(page, 'Crates', [])
        await undo(page, 'object type change')
        await expect(footprint(page, '4 squares')).toBeChecked()
        await undo(page, 'object type change')
        await expect(footprint(page, '1 square')).toBeChecked()
        await expect(height(page)).toHaveValue('3')
        await undo(page, 'object type change')
        await expect(height(page)).toHaveValue('1')
        await expect(button(page, 'Undo')).toHaveAttribute(
            'aria-disabled',
            'true',
        )
        await redo(page, 'object type change')
        await expect(height(page)).toHaveValue('3')
    })

    test('a custom zone stays picked while undo changes its name and color', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await brush(page, 'Fire').click()
        await rename(page, 'Smoke')
        await expect(brush(page, 'Smoke')).toBeChecked()
        await tryColors(page, '#aabbcc', '#bbccdd')
        await undo(page, 'custom zone change')
        await expect(colorButton(page)).toContainText('#ff880033')
        await expect(brush(page, 'Smoke')).toBeChecked()
        await undo(page, 'custom zone change')
        await expect(brush(page, 'Fire')).toBeChecked()
        await redo(page, 'custom zone change')
        await expect(brush(page, 'Smoke')).toBeChecked()
    })

    test('a built-in zone’s footprint is a step, and the zone stays picked', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await brush(page, 'EZ, Extraction Zone').click()
        await footprint(page, '9 squares').click()
        await footprint(page, '4 squares').click()
        await undo(page, 'zone change')
        await expect(footprint(page, '9 squares')).toBeChecked()
        await undo(page, 'zone change')
        await expect(footprint(page, '1 square')).toBeChecked()
        await expect(brush(page, 'EZ, Extraction Zone')).toBeChecked()
        await redo(page, 'zone change')
        await expect(footprint(page, '9 squares')).toBeChecked()
    })

    test('undo brings back deleted types, and the ones a reset removed', async ({
        page,
    }) => {
        await openMap(page, MAP)
        await brush(page, 'Tower').press('Delete')
        await expect(objects(page)).toHaveCount(1)
        await undo(page, 'object type change')
        await expect(objects(page)).toHaveText([/Crates/, /Tower/])

        await brush(page, 'Fire').press('Delete')
        await expect(brush(page, 'Fire')).toHaveCount(0)
        await undo(page, 'custom zone change')
        await expect(brush(page, 'Fire')).toBeVisible()

        await button(page, 'Reset object types').click()
        await page
            .getByRole('alertdialog')
            .getByRole('button', { name: 'Reset' })
            .click()
        await expect(objects(page)).toHaveCount(4)
        await expect(brush(page, 'Fire')).toHaveCount(0)
        await undo(page, 'reset')
        await expect(objects(page)).toHaveText([/Crates/, /Tower/])
        await expect(brush(page, 'Fire')).toBeVisible()
        await redo(page, 'reset')
        await expect(objects(page)).toHaveCount(4)
    })

    test('undoing a new type from its own row moves focus to the map', async ({
        page,
    }) => {
        const area = await openMap(page, MAP)
        await button(page, 'Add type').click()
        await expect(objects(page)).toHaveCount(3)
        await objects(page).last().focus()
        await page.keyboard.press('Control+z')
        await expectSays(page, 'Undid object type change')
        await expect(objects(page)).toHaveCount(2)
        await expect(area).toBeFocused()

        // With nothing taken away, it stays where it is
        await brush(page, 'Tower').focus()
        await page.keyboard.press('Control+Shift+z')
        await expect(objects(page)).toHaveCount(3)
        await expect(brush(page, 'Tower')).toBeFocused()
    })
})

test('uploading types is one step, and undoing it takes the message away', async ({
    page,
    isMobile,
}) => {
    await openMap(page, MAP)
    if (isMobile) await page.getByRole('button', { name: /Objects$/ }).click()
    for (const [kind, tab, says, file] of [
        [
            'object types',
            'Objects',
            'object type change',
            {
                kind: 'object-types',
                version: 1,
                types: ['Hab', 'Wall'].map((name) => ({
                    ...TOWER,
                    name,
                    lastNumber: 4,
                    footprint: 1,
                    flipped: false,
                })),
            },
        ],
        [
            'custom zones',
            'Zones',
            'custom zone change',
            {
                kind: 'custom-zones',
                version: 1,
                types: ['Hab', 'Wall'].map((name) => ({
                    name,
                    color: '#aabbcc33',
                    stampSize: 1,
                })),
            },
        ],
    ] as const) {
        if (isMobile) await page.getByRole('tab', { name: tab }).click()
        const chooser = page.waitForEvent('filechooser')
        await button(page, `Upload ${kind}`).click()
        await (
            await chooser
        ).setFiles({
            name: 'types.json',
            mimeType: 'application/json',
            buffer: Buffer.from(JSON.stringify(file)),
        })
        const notice = page.getByRole('alert')
        await expect(notice).toContainText('2')
        await expect(brush(page, 'Wall')).toHaveCount(1)
        // The drawer covers part of the page, and the keys work from inside it
        await button(page, 'Dismiss').focus()
        await page.keyboard.press('ControlOrMeta+z')
        await expectSays(page, `Undid ${says}`)
        await expect(brush(page, 'Wall')).toHaveCount(0)
        await expect(brush(page, 'Hab')).toHaveCount(0)
        await expect(notice).toHaveCount(0)
    }
    await expect(tool(page, 'Stamp')).toHaveAttribute('aria-pressed', 'true')
})
