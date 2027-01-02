import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoBlankSpace } from './chapter-helpers'
import { expectNoAxeViolations, openMap } from './map-helpers'
import { PAINTED_MAP } from './seed-map'

const PAGE = '/lancer/map-maker'

/** The toolbar's button on desktop, or the menu that has it on phones */
function helpOpener(page: Page, isMobile: boolean): Locator {
    return page.getByRole('button', { name: isMobile ? 'More' : 'Help' })
}

async function openHelp(page: Page, isMobile: boolean): Promise<Locator> {
    await helpOpener(page, isMobile).click()
    if (isMobile) await page.getByRole('menuitem', { name: 'Help' }).click()
    const help = page.getByRole('dialog', { name: 'Map Maker' })
    await expect(help).toBeVisible()
    return help
}

test('Help opens before there’s a map, and gives focus back', async ({
    page,
    isMobile,
}) => {
    await page.goto(PAGE)
    await expect(page.getByRole('button', { name: 'Create map' })).toBeVisible()
    const help = await openHelp(page, isMobile)
    await expect(help.getByText('Help', { exact: true })).toBeVisible()
    await expect(
        help.getByRole('heading', { name: 'Getting started' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(help).toBeHidden()
    await expect(helpOpener(page, isMobile)).toBeFocused()
})

test('Help opens over a map, and closing it goes back to the map', async ({
    page,
    isMobile,
}) => {
    const map = await openMap(page, PAINTED_MAP)
    const help = await openHelp(page, isMobile)
    await help.getByRole('button', { name: 'Close' }).click()
    await expect(help).toBeHidden()
    await expect(map.getByText('2')).toBeVisible()
})

test('Help reopens on the chapter you left, until the page reloads', async ({
    page,
    isMobile,
}) => {
    await page.goto(PAGE)
    const help = await openHelp(page, isMobile)
    await help.getByRole('tab', { name: 'Resize' }).click()
    await help.getByRole('button', { name: 'Next' }).click()
    const chapter = (name: string): Locator =>
        page.getByRole('tabpanel', { name })
    await expect(chapter('Export and Foundry')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(help).toBeHidden()

    await openHelp(page, isMobile)
    await expect(chapter('Export and Foundry')).toBeVisible()

    await page.reload()
    await openHelp(page, isMobile)
    await expect(chapter('Getting started')).toBeVisible()
})

// The first two have the button, and the others have it in the menu
for (const [width, height] of [
    [1280, 760],
    [1200, 560],
    [700, 600],
    [320, 568],
]) {
    test(`Help chapters don't scroll into blank space at ${width} × ${height}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height })
        await page.goto(PAGE)
        await openHelp(page, width < 1200)
        await expectNoBlankSpace(page)
    })
}

test('Back, the chapter count and Next fit the narrowest phone', async ({
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(PAGE)
    const help = await openHelp(page, true)
    // The last chapter with both buttons
    await help.getByRole('tab', { name: 'Saving maps' }).click()
    const [dialog, back, count, next] = await Promise.all(
        [
            help,
            help.getByRole('button', { name: 'Back' }),
            help.getByText('9 of 10'),
            help.getByRole('button', { name: 'Next' }),
        ].map(async (part) => {
            const box = await part.boundingBox()
            if (!box) throw new Error('Not on the page')
            return { ...box, right: box.x + box.width }
        }),
    )
    expect(back.x).toBeGreaterThanOrEqual(dialog.x + 24)
    expect(count.x).toBeGreaterThan(back.right)
    expect(next.x).toBeGreaterThan(count.right)
    expect(next.right).toBeLessThanOrEqual(dialog.right - 24)
    // On one line
    expect(count.height).toBeLessThan(20)
})

for (const width of [1280, 375, 320]) {
    test(`Help lists the shortcuts in two columns at ${width}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 760 })
        await page.goto(PAGE)
        const help = await openHelp(page, width < 1200)
        await help.getByRole('tab', { name: 'Shortcuts' }).click()
        const table = help.getByRole('table')
        await expect(table.getByRole('row')).toHaveText([
            /^Keys\s*What it does$/,
            /^Ctrl \+ Z\s*Undo$/,
            /^Ctrl \+ Shift \+ Z\s*Redo$/,
            /^Ctrl \+ C\s*Copies what's selected$/,
            /^Ctrl \+ X\s*Cuts what's selected$/,
            /^Ctrl \+ V\s*Pastes the last copy$/,
            /^\[ or \]\s*Smaller or bigger eraser$/,
            /^R\s*Rotates the footprint or the selected object right$/,
            /^Shift \+ R\s*Rotates it left$/,
            /^Esc\s*Clears the selection, or stops pasting$/,
            /^Ctrl \+ Wheel\s*Zooms$/,
            /^Alt \+ Wheel\s*Scrolls up and down$/,
            /^Shift \+ Wheel\s*Scrolls sideways$/,
            'After clicking the map',
            /^\+ or −\s*Zoom in or out$/,
            /^0\s*Fit the whole map$/,
            /^Delete\s*Delete what's selected$/,
        ])

        // Nothing is cut off, and no row's keys wrap onto a second line
        const panel = help.getByRole('tabpanel')
        expect(
            await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBe(0)
        const tops = await table
            .getByRole('row', { name: 'Redo' })
            .locator('kbd')
            .evaluateAll((keys) =>
                keys.map((key) => key.getBoundingClientRect().top),
            )
        expect(new Set(tops).size).toBe(1)
    })
}

for (const width of [1280, 320]) {
    test(`Help lists the ways to select in the same kind of table at ${width}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 760 })
        await page.goto(PAGE)
        const help = await openHelp(page, width < 1200)
        await help.getByRole('tab', { name: 'Selecting and editing' }).click()
        const table = help.getByRole('table')
        await expect(table.getByRole('row')).toHaveText([
            /^Action\s*What it does$/,
            /^Double-click\s*Selects just that tile$/,
            /^Drag\s*Selects every object and zone the box touches$/,
            /^Drag a selected object\s*Moves everything selected$/,
            /^Ctrl or Shift \+ click\s*Adds an object, or takes it out$/,
            /^Ctrl or Shift \+ drag\s*Adds every object and zone the box touches$/,
            /^Right-click\s*Lists everything on that tile, whichever tool is on$/,
            /^R\s*Rotates the footprint or the selected object right$/,
            /^Shift \+ R\s*Rotates it left$/,
        ])
        // Only the keys are key caps
        await expect(table.locator('kbd')).toHaveText([
            'Ctrl',
            'Shift',
            'Ctrl',
            'Shift',
            'R',
            'Shift',
            'R',
        ])
        const panel = help.getByRole('tabpanel')
        expect(
            await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
        ).toBe(0)
    })
}

for (const colorScheme of ['light', 'dark'] as const) {
    test(`Help has no accessibility problems in ${colorScheme} mode`, async ({
        page,
        isMobile,
    }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await page.goto(PAGE)
        const help = await openHelp(page, isMobile)
        for (const name of [
            'Getting started',
            'Selecting and editing',
            'Shortcuts',
        ]) {
            await help.getByRole('tab', { name }).click()
            await expectNoAxeViolations(page)
        }
    })
}

test('the Help button is just its icon where the toolbar is tight', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'needs a mouse')
    const button = page.getByRole('button', { name: 'Help' })
    await page.setViewportSize({ width: 1299, height: 800 })
    await page.goto(PAGE)
    await expect(button).toHaveText('')
    await button.hover()
    await expect(page.getByRole('tooltip')).toHaveText('Help')

    await page.setViewportSize({ width: 1300, height: 800 })
    await expect(button).toHaveText('Help')
})

test('the phone layout has Help in its menu, right above Export', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto(PAGE)
    await page.getByRole('button', { name: 'More' }).click()
    await expect(page.getByRole('menuitem')).toHaveText([
        'Saved maps…',
        'Download',
        'Upload',
        'Help',
        'Export',
        'Settings',
        /(Light|Dark) Mode/,
    ])
})
