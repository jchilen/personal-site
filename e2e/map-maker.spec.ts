import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { PAINTED_MAP, seedMap } from './seed-map'

const PAGE = '/lancer/map-maker'

/** Picks an action from the desktop Map menu, or wherever the phone layout keeps it */
async function pickMapAction(page: Page, name: string): Promise<void> {
    const mapMenu = page.getByRole('button', { name: 'Map', exact: true })
    const more = page.getByRole('button', { name: 'More' })
    await expect(mapMenu.or(more)).toBeVisible()
    if (await mapMenu.isVisible()) await mapMenu.click()
    else if (name === 'New map')
        return page.getByRole('button', { name }).click()
    else await more.click()
    await page.getByRole('menuitem', { name }).click()
}

async function createMap(page: Page, grid: 'Hex' | 'Square'): Promise<void> {
    await page.getByRole('radio', { name: grid }).click()
    await page.getByRole('button', { name: 'Create map' }).click()
}

async function expectNoScrolling(page: Page): Promise<void> {
    const overflow = await page.evaluate(() => {
        const { scrollWidth, scrollHeight } = document.documentElement
        return [scrollWidth - innerWidth, scrollHeight - innerHeight]
    })
    expect(Math.max(...overflow)).toBeLessThanOrEqual(0)
}

async function expectNoAxeViolations(page: Page): Promise<void> {
    // Contrast isn't audited on this site
    const { violations } = await new AxeBuilder({ page })
        .disableRules('color-contrast')
        .analyze()
    expect(violations).toEqual([])
}

test('starts with the new map form, and needs a grid type', async ({
    page,
}) => {
    await page.goto(PAGE)
    await expect(
        page.getByRole('heading', { name: 'Map Maker', level: 1 }),
    ).toBeAttached()

    const create = page.getByRole('button', { name: 'Create map' })
    await expect(create).toHaveAttribute('aria-disabled', 'true')
    await create.focus()
    await expect(page.getByRole('tooltip')).toHaveText('Pick hex or square')
    await create.press('Enter')
    await expect(create).toBeVisible()
    await expect(page.getByRole('application', { name: /map$/ })).toHaveCount(0)
})

test('creates a hex map, and remembers its size for the next one', async ({
    page,
}) => {
    await page.goto(PAGE)
    await page.getByRole('radio', { name: 'Hex' }).click()
    await expect(page.getByText('Export size: 3,050 × 2,627 px')).toBeVisible()
    await page.getByRole('textbox', { name: 'Height' }).fill('20')
    await page.getByRole('button', { name: 'Create map' }).click()

    await expect(
        page.getByRole('application', { name: '30 × 20 hex map' }),
    ).toBeVisible()

    // Nothing is painted yet, so there's nothing to warn about
    await pickMapAction(page, 'New map')
    const dialog = page.getByRole('dialog', { name: 'New map' })
    await expect(dialog.getByRole('radio', { name: 'Hex' })).toBeChecked()
    await expect(dialog.getByRole('textbox', { name: 'Height' })).toHaveValue(
        '20',
    )
})

test('keeps a size between 1 and 50', async ({ page }) => {
    await page.goto(PAGE)
    const width = page.getByRole('textbox', { name: 'Width' })
    await width.fill('99')
    await width.blur()
    await expect(width).toHaveValue('50')
    await width.fill('0')
    await width.blur()
    await expect(width).toHaveValue('1')
})

test('keeps the map after a reload, even one right after a change', async ({
    page,
}) => {
    await page.goto(PAGE)
    await createMap(page, 'Square')
    await page.reload()
    await expect(
        page.getByRole('application', { name: '30 × 30 square map' }),
    ).toBeVisible()
})

test('keeps the map after closing the page right after a change', async ({
    page,
    context,
}) => {
    await page.goto(PAGE)
    await createMap(page, 'Square')
    await page.close({ runBeforeUnload: true })
    const reopened = await context.newPage()
    await reopened.goto(PAGE)
    await expect(
        reopened.getByRole('application', { name: '30 × 30 square map' }),
    ).toBeVisible()
})

test('warns before replacing a painted map', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    const map = page.getByRole('application', { name: '6 × 5 hex map' })
    await expect(map).toBeVisible()

    await pickMapAction(page, 'New map')
    const warning = page.getByRole('alertdialog', {
        name: 'Discard current map?',
    })
    await warning.getByRole('button', { name: 'Cancel' }).click()
    await expect(warning).toBeHidden()
    await expect(map).toBeVisible()

    // Discard leads to the form, and backing out of that still keeps the map
    await pickMapAction(page, 'New map')
    await warning.getByRole('button', { name: 'Discard' }).click()
    const form = page.getByRole('dialog', { name: 'New map' })
    await expect(form).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(form).toBeHidden()
    await expect(map).toBeVisible()

    await pickMapAction(page, 'New map')
    await warning.getByRole('button', { name: 'Discard' }).click()
    await createMap(page, 'Square')
    await expect(
        page.getByRole('application', { name: '30 × 30 square map' }),
    ).toBeVisible()
})

test('Save first downloads the map, which loads back in', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    await pickMapAction(page, 'New map')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Save first' }).click()
    const file = await download
    expect(file.suggestedFilename()).toBe('map-hex-6x5.json')
    await createMap(page, 'Square')
    await expect(
        page.getByRole('application', { name: '30 × 30 square map' }),
    ).toBeVisible()

    const picker = page.waitForEvent('filechooser')
    await pickMapAction(page, 'Load')
    await (await picker).setFiles(await file.path())
    // The painted object's height is back too
    await expect(
        page.getByRole('application', { name: '6 × 5 hex map' }).getByText('2'),
    ).toBeVisible()
})

test('loads a saved map from the empty page', async ({ page }) => {
    await page.goto(PAGE)
    const picker = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Load a saved map' }).click()
    await (await picker).setFiles('e2e/fixtures/square-map.json')
    await expect(
        page.getByRole('application', { name: '8 × 4 square map' }),
    ).toBeVisible()
})

test('warns before loading over a painted map', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    const picker = page.waitForEvent('filechooser')
    await pickMapAction(page, 'Load')
    await (await picker).setFiles('e2e/fixtures/square-map.json')
    await page
        .getByRole('alertdialog', { name: 'Discard current map?' })
        .getByRole('button', { name: 'Discard' })
        .click()
    await expect(
        page.getByRole('application', { name: '8 × 4 square map' }),
    ).toBeVisible()
})

test('a broken file changes nothing on the map', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    const map = page.getByRole('application', { name: '6 × 5 hex map' })
    await expect(map.getByText('2')).toBeVisible()
    const picker = page.waitForEvent('filechooser')
    await pickMapAction(page, 'Load')
    await (await picker).setFiles('e2e/fixtures/not-a-map.txt')
    const error = page.getByRole('alertdialog', {
        name: "That file isn't a map from this page.",
    })
    await expect(error).toBeVisible()
    await error.getByRole('button', { name: 'Close' }).click()
    await expect(error).toHaveCount(0)
    await expect(map.getByText('2')).toBeVisible()
    // Nor was anything saved over it
    await page.reload()
    await expect(map.getByText('2')).toBeVisible()
})

test("says so when a file isn't a map", async ({ page }) => {
    await page.goto(PAGE)
    const picker = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Load a saved map' }).click()
    await (await picker).setFiles('e2e/fixtures/not-a-map.txt')
    const error = page.getByRole('alertdialog', {
        name: "That file isn't a map from this page.",
    })
    await expect(error).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Create map' })).toBeVisible()
})

test('settings open without a map, and are remembered', async ({
    page,
    isMobile,
}) => {
    await page.goto(PAGE)
    const openSettings = async (): Promise<void> => {
        if (isMobile) return pickMapAction(page, 'Settings')
        await page.getByRole('button', { name: 'Settings' }).click()
    }
    await openSettings()
    const rulers = page.getByRole('switch', { name: 'Rulers' })
    await expect(rulers).toBeChecked({ checked: !isMobile })
    await rulers.click()
    await page.reload()
    await openSettings()
    await expect(rulers).toBeChecked({ checked: isMobile })
})

test('the phone layout switches between light and dark from its menu', async ({
    page,
}) => {
    await page.emulateMedia({ colorScheme: 'light' })
    // The footer's button is the one a phone shows on the site's other pages
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto(PAGE)
    const more = page.getByRole('button', { name: 'More' })
    await more.click()
    await page.getByRole('menuitem', { name: 'Dark Mode' }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(more).toBeFocused()

    await more.click()
    await expect(
        page.getByRole('menuitem', { name: 'Light Mode' }),
    ).toBeVisible()

    // The rest of the site follows
    await page.goto('/')
    await expect(page.locator('html')).toHaveClass(/dark/)
    await expect(
        page
            .getByRole('contentinfo')
            .getByRole('button', { name: 'Light Mode' }),
    ).toBeVisible()
})

test('a locked menu item says why, and keeps the menu open', async ({
    page,
    isMobile,
}) => {
    await page.goto(PAGE)
    const menuButton = page.getByRole('button', {
        name: isMobile ? 'More' : 'Map',
        exact: true,
        // An open menu hides the rest of the page from screen readers
        includeHidden: true,
    })
    await menuButton.click()
    const save = page.getByRole('menuitem', { name: 'Save' })
    await expect(save).toHaveAttribute('aria-disabled', 'true')
    await save.focus()
    await expect(page.getByRole('tooltip')).toHaveText('Make a map first')
    await save.press('Enter')
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
})

test('the phone layout shows tooltips to a mouse', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'needs a mouse')
    await page.setViewportSize({ width: 960, height: 1000 })
    await page.goto(PAGE)
    await page.getByRole('button', { name: 'New map' }).hover()
    await expect(page.getByRole('tooltip')).toHaveText('New map')
})

test('focus returns to the button that opened a dialog', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    await pickMapAction(page, 'New map')
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(
        page.getByRole('button', { name: /^(Map|New map)$/ }),
    ).toBeFocused()
})

test('has no accessibility problems, empty or with a map', async ({ page }) => {
    await page.goto(PAGE)
    await expect(page.getByRole('button', { name: 'Create map' })).toBeVisible()
    await expectNoAxeViolations(page)
    await createMap(page, 'Hex')
    await expect(
        page.getByRole('application', { name: '30 × 30 hex map' }),
    ).toBeVisible()
    await expectNoAxeViolations(page)
})

test('normal pages keep their footer, and opening the page focuses its heading', async ({
    page,
}) => {
    await page.goto('/')
    await expect(page.getByRole('contentinfo')).toBeVisible()
    // Nothing links to the Map Maker until its card is added, so this follows the router's own
    // history event, as the browser's Back button does
    await page.evaluate((path) => {
        history.pushState(null, '', path)
        dispatchEvent(new PopStateEvent('popstate'))
    }, PAGE)
    await expect(
        page.getByRole('heading', { name: 'Map Maker', level: 1 }),
    ).toBeFocused()
    await expect(page.getByRole('contentinfo')).toHaveCount(0)
})

test('the toolbar fits the narrowest desktop window with Erase active', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1200, height: 800 })
    // The widest size label there is
    await seedMap(page, {
        ...PAINTED_MAP,
        grid: { kind: 'square', cols: 50, rows: 50 },
    })
    await page.goto(PAGE)
    await expect(page.getByText('50 × 50 square map')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)

    await page.getByRole('button', { name: 'Erase' }).click()
    await expect(
        page.getByRole('radiogroup', { name: 'Eraser size' }),
    ).toBeVisible()

    const guide = await page
        .getByRole('button', { name: 'Guide' })
        .boundingBox()
    const exportButton = await page
        .getByRole('button', { name: 'Export' })
        .boundingBox()
    const settings = await page
        .getByRole('button', { name: 'Settings' })
        .boundingBox()
    if (!guide || !exportButton || !settings) throw new Error('Not on the page')

    // Everything stays inside the page's 24px margin, with the usual 8px before Export
    expect(settings.x + settings.width).toBeLessThanOrEqual(1200 - 24)
    expect(exportButton.x - (guide.x + guide.width)).toBeGreaterThanOrEqual(8)
    // Still one row
    expect(settings.y).toBe(guide.y)
})

// The screens planned for: a 1080p monitor at 100%, 125% and 150% scaling, the smallest desktop
// layout, a landscape iPad, half of a 1080p monitor, and phones
const SCREENS = [
    [1920, 950],
    [1536, 760],
    [1280, 620],
    [1200, 800],
    [1180, 820],
    [960, 1000],
    [375, 667],
    [320, 568],
]

for (const [width, height] of SCREENS) {
    test(`fits a ${width} × ${height} window without scrolling`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height })
        await page.goto(PAGE)
        await expect(
            page.getByRole('button', { name: 'Create map' }),
        ).toBeVisible()
        await expectNoScrolling(page)
        await createMap(page, 'Square')
        const map = page.getByRole('application', {
            name: '30 × 30 square map',
        })
        await expect(map).toBeInViewport({ ratio: 1 })
        await expectNoScrolling(page)

        // One row: every control is level with the first, and inside the window
        const names =
            width >= 1200
                ? ['Map', 'Undo', 'Stamp', 'Guide', 'Export', 'Settings']
                : ['New map', 'Undo', 'Redo', 'More']
        const boxes = await Promise.all(
            names.map((name) =>
                page.getByRole('button', { name, exact: true }).boundingBox(),
            ),
        )
        for (const box of boxes) {
            expect(box?.y).toBe(boxes[0]?.y)
            expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width)
        }
        for (const name of ['Stamp', 'Guide']) {
            await expect(page.getByRole('button', { name })).toBeInViewport({
                ratio: 1,
            })
        }
    })
}
