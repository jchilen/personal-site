import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations, pickMapAction } from './map-helpers'
import { PAINTED_MAP, seedMap } from './seed-map'

const PAGE = '/lancer/map-maker'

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
    await expect(page.getByText('Export size: 2,550 × 2,194 px')).toBeVisible()
    await page.getByRole('textbox', { name: 'Height' }).fill('20')
    await page.getByRole('button', { name: 'Create map' }).click()

    await expect(
        page.getByRole('application', { name: '25 × 20 hex map' }),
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
        page.getByRole('application', { name: '25 × 25 square map' }),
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
        reopened.getByRole('application', { name: '25 × 25 square map' }),
    ).toBeVisible()
})

test('warns before replacing a painted map', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    const map = page.getByRole('application', { name: '6 × 5 hex map' })
    await expect(map).toBeVisible()

    await pickMapAction(page, 'New map')
    const warning = page.getByRole('alertdialog', {
        name: '"Untitled map" isn\'t saved.',
    })
    await warning.getByRole('button', { name: 'Stay' }).click()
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
        page.getByRole('application', { name: '25 × 25 square map' }),
    ).toBeVisible()
})

test('a downloaded map uploads again', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    const download = page.waitForEvent('download')
    await pickMapAction(page, 'Download')
    const file = await download
    expect(file.suggestedFilename()).toBe('Untitled map-hex-6x5.json')
    await pickMapAction(page, 'New map')
    await page.getByRole('button', { name: 'Discard' }).click()
    await createMap(page, 'Square')
    await expect(
        page.getByRole('application', { name: '25 × 25 square map' }),
    ).toBeVisible()

    const picker = page.waitForEvent('filechooser')
    await pickMapAction(page, 'Upload')
    await (await picker).setFiles(await file.path())
    // The painted object's height is back too
    await expect(
        page.getByRole('application', { name: '6 × 5 hex map' }).getByText('2'),
    ).toBeVisible()
})

test('uploads a map from the empty page', async ({ page }) => {
    await page.goto(PAGE)
    const picker = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Upload a map' }).click()
    await (await picker).setFiles('e2e/fixtures/square-map.json')
    await expect(
        page.getByRole('application', { name: '8 × 4 square map' }),
    ).toBeVisible()
})

test('warns before uploading over a painted map', async ({ page }) => {
    await seedMap(page, PAINTED_MAP)
    await page.goto(PAGE)
    const picker = page.waitForEvent('filechooser')
    await pickMapAction(page, 'Upload')
    await (await picker).setFiles('e2e/fixtures/square-map.json')
    await page
        .getByRole('alertdialog', { name: '"Untitled map" isn\'t saved.' })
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
    await pickMapAction(page, 'Upload')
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
    await page.getByRole('button', { name: 'Upload a map' }).click()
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
        name: isMobile ? 'More' : 'Maps',
        exact: true,
        // An open menu hides the rest of the page from screen readers
        includeHidden: true,
    })
    await menuButton.click()
    const save = page.getByRole('menuitem', { name: 'Download' })
    await expect(save).toHaveAttribute('aria-disabled', 'true')
    await save.focus()
    await expect(page.getByRole('tooltip')).toHaveText('Make a map first')
    await save.press('Enter')
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
})

test('the Maps menu has New map, Saved maps, and files below them', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'the phone layout has its own menu')
    await page.goto(PAGE)
    await page.getByRole('button', { name: 'Maps', exact: true }).click()
    await expect(page.getByRole('menuitem')).toHaveText([
        'New map',
        'Saved maps…',
        'Download',
        'Upload',
    ])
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
        page.getByRole('button', { name: /^(Maps|New map)$/ }),
    ).toBeFocused()
})

test('has no accessibility problems, empty or with a map', async ({ page }) => {
    await page.goto(PAGE)
    await expect(page.getByRole('button', { name: 'Create map' })).toBeVisible()
    await expectNoAxeViolations(page)
    await createMap(page, 'Hex')
    await expect(
        page.getByRole('application', { name: '25 × 25 hex map' }),
    ).toBeVisible()
    await expectNoAxeViolations(page)
})

test('the home page links to it, and it opens without a footer, on its heading', async ({
    page,
}) => {
    await page.goto('/')
    await expect(page.getByRole('contentinfo')).toBeVisible()
    await page.getByRole('radio', { name: 'Lancer' }).click()
    await page.getByRole('link', { name: 'Map Maker' }).click()
    await expect(
        page.getByRole('heading', { name: 'Map Maker', level: 1 }),
    ).toBeFocused()
    await expect(page.getByRole('contentinfo')).toHaveCount(0)
})

// The narrowest desktop window, and the narrowest with the Help button's name
for (const width of [1200, 1300]) {
    test(`the toolbar fits a ${width}px window with Erase active`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height: 800 })
        // The widest size label there is
        await seedMap(page, {
            ...PAINTED_MAP,
            grid: { kind: 'square', cols: 50, rows: 50 },
        })
        await page.goto(PAGE)
        await expect(
            page.getByRole('button', { name: '50 × 50 square map' }),
        ).toBeVisible()
        await page.evaluate(() => document.fonts.ready)

        await page.getByRole('button', { name: 'Erase' }).click()
        await expect(
            page.getByRole('radiogroup', { name: 'Eraser size' }),
        ).toBeVisible()

        const [guide, help, exportButton, settings] = await Promise.all(
            ['Guide', 'Help', 'Export', 'Settings'].map(async (name) => {
                const box = await page
                    .getByRole('button', { name })
                    .boundingBox()
                if (!box) throw new Error(`No ${name} button`)
                return { ...box, right: box.x + box.width }
            }),
        )

        // Everything stays inside the page's 24px margin, with at least the usual 8px before Help
        expect(settings.right).toBeLessThanOrEqual(width - 24)
        expect(help.x - guide.right).toBeGreaterThanOrEqual(8)
        expect(exportButton.x).toBeGreaterThan(help.right)
        // Still one row
        expect(settings.y).toBe(guide.y)
        expect(help.y).toBe(guide.y)
    })
}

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
            name: '25 × 25 square map',
        })
        await expect(map).toBeInViewport({ ratio: 1 })
        await expectNoScrolling(page)

        // One row: every control is level with the first, and inside the window
        const names =
            width >= 1200
                ? [
                      'Maps',
                      'Undo',
                      'Stamp',
                      'Guide',
                      'Help',
                      'Export',
                      'Settings',
                  ]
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
