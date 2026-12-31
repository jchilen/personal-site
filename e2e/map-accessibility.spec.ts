import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectSays,
    nameField,
    openMap,
    pickMapAction,
    placedNote,
    ROWS,
    spot,
    tool,
} from './map-helpers'
import { DEFAULT_LEGEND } from './seed-map'

// The states that the other files don't already check for accessibility problems.

const HAB = { color: '#e66e6a', height: 2, name: 'Hab block' }

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [
        ['1,1', HAB],
        ['2,1', HAB],
        ['6,6', { color: '#137ece', height: 1 }],
    ],
    zones: [
        ['EZ', ['4,4', '5,4']],
        ['custom:#ff8800:Fire', ['8,3', '9,3']],
    ],
    legend: DEFAULT_LEGEND.slice(0, 3),
    customZoneTypes: [],
    zoneStampSizes: {},
}

type State = {
    name: string
    open: (page: Page, map: Locator, isMobile: boolean) => Promise<void>
    /** What to check. Radix hides the page behind an open menu, which axe can't tell from a mistake */
    part?: string
    onlyOn?: 'desktop' | 'phone'
}

const button = (page: Page, name: string | RegExp): Locator =>
    page.getByRole('button', { name, exact: true })

async function select(page: Page, map: Locator, tile: [number, number]) {
    await tool(page, 'Select').click()
    await page.mouse.click(...(await spot(map, ...tile)))
}

/** On phones, the drawer has the panels. The bar that opens it is named after what's in it */
async function openPanels(page: Page, barName: string): Promise<void> {
    await button(page, barName).click()
    await expect(page.getByRole('dialog')).toBeVisible()
}

async function expectTitle(page: Page, title: string): Promise<void> {
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
}

/** Keeps a list of the animations that start from now on */
async function noteAnimations(page: Page): Promise<void> {
    await page.evaluate(() => {
        document.body.dataset.animations = '[]'
        addEventListener('animationstart', ({ target, animationName }) => {
            if (!(target instanceof HTMLElement)) return
            // The dark layer behind a dialog fades in, which isn't movement
            const part = target.dataset.slot ?? target.tagName
            if (part.endsWith('-overlay')) return
            const { animations = '[]' } = document.body.dataset
            document.body.dataset.animations = JSON.stringify([
                ...JSON.parse(animations),
                `${animationName} on ${part}`,
            ])
        })
    })
}

async function animations(page: Page): Promise<unknown> {
    return page.evaluate(() =>
        JSON.parse(document.body.dataset.animations ?? 'null'),
    )
}

const STATES: State[] = [
    {
        name: 'the new map dialog',
        open: async (page) => {
            await pickMapAction(page, 'New map')
            await button(page, 'Discard').click()
            await expect(
                page.getByRole('dialog', { name: 'New map' }),
            ).toBeVisible()
        },
    },
    {
        name: 'the discard warning',
        open: async (page) => {
            await pickMapAction(page, 'New map')
            await expect(page.getByRole('alertdialog')).toBeVisible()
        },
    },
    {
        name: 'a file that isn’t a map',
        open: async (page) => {
            const picker = page.waitForEvent('filechooser')
            await pickMapAction(page, 'Load')
            await (
                await picker
            ).setFiles({
                name: 'a.json',
                mimeType: 'application/json',
                buffer: Buffer.from('{}'),
            })
            await expect(page.getByRole('alertdialog')).toBeVisible()
        },
    },
    {
        name: 'the settings',
        open: async (page, _map, isMobile) => {
            if (isMobile) await pickMapAction(page, 'Settings')
            else await button(page, 'Settings').click()
            await expect(page.getByRole('dialog')).toBeVisible()
        },
    },
    {
        name: 'the Reset object types warning',
        open: async (page, _map, isMobile) => {
            if (isMobile) await openPanels(page, 'Size ½ Objects')
            await button(page, 'Reset object types').click()
            await expect(page.getByRole('alertdialog')).toBeVisible()
        },
    },
    {
        name: 'a failed export',
        open: async (page, _map, isMobile) => {
            await page.evaluate(() => {
                HTMLCanvasElement.prototype.toBlob = (done) => done(null)
            })
            if (isMobile) await pickMapAction(page, 'Export')
            else await button(page, 'Export').click()
            await button(page, /^Export (PNG|WebP)$/).click()
            await expect(
                page.getByRole('dialog').getByRole('alert'),
            ).toBeVisible()
        },
    },
    {
        name: 'the menu with the map actions',
        open: async (page, _map, isMobile) => {
            await button(page, isMobile ? 'More' : 'Map').click()
            await expect(page.getByRole('menu')).toBeVisible()
        },
        part: '[role="menu"]',
    },
    {
        name: 'the zoom levels',
        open: async (page) => {
            await button(page, /zoom$/).click()
            await expect(page.getByRole('menu')).toBeVisible()
        },
        part: '[role="menu"]',
        onlyOn: 'desktop',
    },
    {
        name: 'the zoom and pan controls',
        open: async (page) => {
            await button(page, /zoom$/).click()
            await expect(
                page.getByRole('dialog', { name: 'Zoom and move' }),
            ).toBeVisible()
        },
        onlyOn: 'phone',
    },
    {
        name: 'the color picker in the drawer',
        open: async (page) => {
            await openPanels(page, 'Size ½ Objects')
            await page.getByRole('tab', { name: 'Selected' }).click()
            await button(page, /, color$/).click()
            await expect(
                page.getByRole('slider', { name: 'Hue' }),
            ).toBeVisible()
        },
        onlyOn: 'phone',
    },
    {
        name: 'a selected object',
        open: async (page, map, isMobile) => {
            await select(page, map, [1, 1])
            if (isMobile) await openPanels(page, 'Hab block Selected')
            await expect(placedNote(page)).toBeVisible()
        },
    },
    {
        name: 'a selected custom zone',
        open: async (page, map, isMobile) => {
            await select(page, map, [8, 3])
            if (isMobile) await openPanels(page, 'Fire Selected')
            await expect(nameField(page)).toHaveValue('Fire')
        },
    },
    {
        name: 'one tile of an object',
        open: async (page, map, isMobile) => {
            await tool(page, 'Select').click()
            await page.mouse.dblclick(...(await spot(map, 1, 1)))
            await expectSays(page, 'Selected 1 tile of Hab block')
            if (isMobile) await openPanels(page, '1 tile of Hab block Selected')
            await expectTitle(page, '1 tile selected')
        },
    },
    {
        name: 'a guide and lit ruler numbers',
        open: async (page, map) => {
            await page
                .getByRole('toolbar', { name: 'Columns' })
                .getByRole('button', { name: '5' })
                .click()
            await tool(page, 'Guide').click()
            await page.mouse.click(...(await spot(map, 3, 3)))
            await expectSays(page, 'Placed guide at (4, 4)')
        },
        onlyOn: 'desktop',
    },
]

test.describe('passes an accessibility check, and keeps still for reduced motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })

    for (const { name, open, part, onlyOn } of STATES) {
        test(name, async ({ page, isMobile }) => {
            test.skip(onlyOn === (isMobile ? 'desktop' : 'phone'))
            const map = await openMap(page, MAP)
            await noteAnimations(page)
            await open(page, map, isMobile)
            await expectNoAxeViolations(page, part)
            expect(await animations(page)).toEqual([])
        })
    }
})

/** Presses Tab until something has the focus, like a person would */
async function tabTo(page: Page, target: Locator): Promise<void> {
    for (let i = 0; i < 60; i++) {
        if (await target.evaluate((node) => node === document.activeElement)) {
            return
        }
        await page.keyboard.press('Tab')
    }
    await expect(target).toBeFocused()
}

test('a map can be made, painted, resized and exported with only the keyboard', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'needs a keyboard')
    const { keyboard } = page
    await page.goto('/lancer/map-maker')
    const create = button(page, 'Create map')
    await expect(create).toBeVisible()
    await tabTo(page, page.getByRole('radio', { name: 'Hex' }))
    await keyboard.press('Space')
    await tabTo(page, create)
    await keyboard.press('Enter')
    const map = page.getByRole('application')
    await expect(map).toBeFocused()
    await keyboard.press('Enter')
    await expectSays(page, 'Placed size ½')

    // Another type from the legend, then a zone of its own
    await tabTo(page, brush(page, 'Size ½'))
    await keyboard.press('ArrowDown')
    await expect(brush(page, 'Size 1')).toBeFocused()
    await keyboard.press('Enter')
    await expect(brush(page, 'Size 1')).toBeChecked()
    await tabTo(page, map)
    await keyboard.press('ArrowRight')
    await keyboard.press('Enter')
    await expectSays(page, 'Placed size 1')
    await tabTo(page, button(page, 'Add custom zone'))
    await keyboard.press('Enter')
    await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await keyboard.type('Fire')
    await tabTo(page, map)
    await keyboard.press('Enter')
    await expectSays(page, 'Placed Fire')

    await tabTo(page, button(page, 'Map'))
    await keyboard.press('Enter')
    const resize = page.getByRole('menuitem', { name: 'Resize' })
    await expect(page.getByRole('menuitem', { name: 'New map' })).toBeFocused()
    await keyboard.press('ArrowDown')
    await expect(resize).toBeFocused()
    await keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    await expect(
        dialog.getByRole('button', { name: 'Decrease top' }),
    ).toBeFocused()
    await tabTo(page, dialog.getByRole('textbox', { name: 'Right' }))
    await keyboard.type('2')
    await expect(dialog).toContainText('New size: 27 × 25 hex map')
    await tabTo(page, dialog.getByRole('button', { name: 'Resize' }))
    await keyboard.press('Enter')
    await expect(dialog).toHaveCount(0)
    await expectSays(page, 'Resized to 27 × 25 hex map')
    await keyboard.press('Control+z')
    await expect(map).toHaveAccessibleName('25 × 25 hex map')

    await tabTo(page, tool(page, 'Select'))
    await keyboard.press('Enter')
    await tabTo(page, map)
    await keyboard.press('Enter')
    await expectSays(page, 'Selected Fire')
    await keyboard.press('Delete')
    await expectSays(page, 'Deleted Fire')

    await tabTo(page, button(page, 'Export'))
    await keyboard.press('Enter')
    const labels = dialog.getByRole('switch', { name: 'Labels' })
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused()
    await tabTo(page, labels)
    await keyboard.press('Space')
    await expect(labels).toBeChecked()
    await tabTo(page, dialog.getByRole('button', { name: /^Export/ }))
    const file = page.waitForEvent('download')
    await keyboard.press('Enter')
    expect((await file).suggestedFilename()).toBe('map-hex-25x25.png')
    await expect(button(page, 'Export')).toBeFocused()
})
