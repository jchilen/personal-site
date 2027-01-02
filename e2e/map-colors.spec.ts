import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    COLS,
    expectNoAxeViolations,
    expectSays,
    openMap,
    pickMapAction,
    ROWS,
    savedMap,
    spot,
    tool,
} from './map-helpers'

const DEFAULTS = { background: '#000000', grid: '#5b5f66' }
const PAPER = { background: '#f5f0e6', grid: '#c8bfa9' }

function mapWith(colors = DEFAULTS) {
    return {
        version: 6,
        name: 'Paper',
        grid: { kind: 'square', cols: COLS, rows: ROWS },
        colors,
        tiles: [['10,8', { color: '#137ece80', height: 2, lastNumber: 2 }]],
        zones: [],
        legend: [],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

const label = (page: Page): Locator =>
    page.getByRole('button', { name: '12 × 10 square map' })
const mapWindow = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Map', exact: true })
const colorButton = (page: Page, name: 'background' | 'grid'): Locator =>
    mapWindow(page).getByRole('button', { name: new RegExp(`, ${name}$`) })
const picker = (page: Page, name: 'Background' | 'Grid'): Locator =>
    page.getByRole('dialog', { name, exact: true })
const reset = (page: Page): Locator =>
    mapWindow(page).getByRole('button', { name: 'Reset to default' })
const undo = (page: Page): Locator =>
    page.getByRole('button', { name: 'Undo', exact: true })

async function typeColor(
    page: Page,
    name: 'Background' | 'Grid',
    hex: string,
): Promise<void> {
    const field = picker(page, name).getByRole('textbox', { name: 'Hex' })
    await field.fill(hex)
    await field.press('Enter')
}

async function closePicker(page: Page): Promise<void> {
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(1)
}

async function closeWindow(page: Page): Promise<void> {
    await page.keyboard.press('Escape')
    await expect(mapWindow(page)).toHaveCount(0)
}

async function expectColors(
    page: Page,
    colors: typeof DEFAULTS,
): Promise<void> {
    await expect.poll(async () => (await savedMap(page)).colors).toEqual(colors)
}

test('the size label opens a window with the image size and both colors', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith())
    await expect(label(page)).toHaveText('12 × 10 square map')
    if (!isMobile) {
        await label(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            '12 × 10 square map, colors and size',
        )
    }
    await label(page).click()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await expect(mapWindow(page)).toContainText('Exports at 1,200 × 1,000 px')
    await expect(colorButton(page, 'background')).toHaveText('#000000')
    await expect(colorButton(page, 'grid')).toHaveText('#5b5f66')
    // Everything fits inside it, and nothing covers the map
    const overflow = await mapWindow(page).evaluate(
        (element) => element.scrollWidth - element.clientWidth,
    )
    expect(overflow).toBe(0)
    await expect(page.locator('[data-slot$="-overlay"]')).toHaveCount(0)
    await expectNoAxeViolations(page)

    await closeWindow(page)
    await expect(label(page)).toBeFocused()
})

// Each side of where it changes, then phones held sideways
for (const [width, height, shown] of [
    [320, 568, '50 × 50'],
    [375, 667, '50 × 50'],
    [389, 844, '50 × 50'],
    [390, 844, '50 × 50 square map'],
    [1199, 800, '50 × 50 square map'],
    [1200, 800, '50 × 50'],
    [1399, 800, '50 × 50'],
    [1400, 800, '50 × 50 square map'],
    [568, 320, '50 × 50'],
    [667, 375, '50 × 50'],
    [844, 390, '50 × 50 square map'],
] as const) {
    test(`the size label is one line reading ${shown} at ${width} × ${height}`, async ({
        page,
        isMobile,
    }) => {
        await page.setViewportSize({ width, height })
        await openMap(page, {
            ...mapWith(),
            // The widest there is
            grid: { kind: 'square', cols: 50, rows: 50 },
            tiles: [],
        })
        const size = page.getByRole('button', {
            name: '50 × 50 square map, colors and size',
            exact: true,
        })
        await expect(size).toHaveText(shown, {
            useInnerText: true,
            ignoreCase: true,
        })
        const text = size.getByText('50 × 50')
        await page.evaluate(() => document.fonts.ready)
        expect((await text.boundingBox())?.height).toBeLessThan(20)
        const cutOff = await size.evaluate(
            (element) => element.scrollWidth - element.clientWidth,
        )
        expect(cutOff).toBeLessThanOrEqual(0)
        const last = page.getByRole('button', {
            name: width < 1200 ? 'More' : 'Settings',
        })
        await expect(last).toBeInViewport({ ratio: 1 })
        if (isMobile) return
        await size.hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            '50 × 50 square map, colors and size',
        )
    })
}

test('the map and the swatch follow along, and each picker is one undo step', async ({
    page,
}) => {
    await openMap(page, mapWith())
    const background = page.getByTestId('map-background')
    const swatch = page.getByTestId('map-swatch')
    await label(page).click()
    await colorButton(page, 'background').click()
    await typeColor(page, 'Background', '#112233')
    await expect(background).toHaveAttribute('fill', '#112233')
    await typeColor(page, 'Background', PAPER.background)
    await expect(background).toHaveAttribute('fill', PAPER.background)
    await expect(swatch).toHaveCSS('background-image', /rgb\(245, 240, 230\)/)
    // The opacity slider sends many small changes
    const opacity = picker(page, 'Background').getByRole('slider', {
        name: 'Opacity',
    })
    await opacity.focus()
    for (let i = 0; i < 5; i++) await opacity.press('ArrowLeft')
    await expect(background).toHaveAttribute('fill-opacity', '0.95')
    await closePicker(page)

    await colorButton(page, 'grid').click()
    await typeColor(page, 'Grid', PAPER.grid)
    await expect(page.getByTestId('grid-lines')).toHaveAttribute(
        'stroke',
        PAPER.grid,
    )
    await expect(swatch).toHaveCSS('background-image', /rgb\(200, 191, 169\)/)
    await closePicker(page)
    await closeWindow(page)

    // Opened again, it's a new step
    await label(page).click()
    await colorButton(page, 'grid').click()
    await typeColor(page, 'Grid', '#ff0000')
    await closePicker(page)
    await closeWindow(page)
    await expectColors(page, { background: '#f5f0e6f2', grid: '#ff0000' })

    await undo(page).click()
    await expectSays(page, 'Undid map colors')
    await expectColors(page, { background: '#f5f0e6f2', grid: PAPER.grid })
    await undo(page).click()
    await expectColors(page, { ...DEFAULTS, background: '#f5f0e6f2' })
    await undo(page).click()
    await expectColors(page, DEFAULTS)
    await expect(undo(page)).toHaveAttribute('aria-disabled', 'true')
})

test('Reset to default is locked until there is something to reset', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith(PAPER))
    await label(page).click()
    await expect(reset(page)).toHaveAttribute('aria-disabled', 'false')
    await reset(page).click()
    await expectColors(page, DEFAULTS)
    await expectSays(page, 'Reset map colors')
    await expect(reset(page)).toHaveAttribute('aria-disabled', 'true')
    if (!isMobile) {
        await colorButton(page, 'grid').hover()
        await reset(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            'Already the default colors',
        )
        // While it's open, Esc closes only the tooltip
        await page.mouse.move(700, 600, { steps: 10 })
        await expect(page.getByRole('tooltip')).toHaveCount(0)
    }
    await closeWindow(page)
    await undo(page).click()
    await expectColors(page, PAPER)
})

test('colors come back from a file, and an older file gets the usual ones', async ({
    page,
}) => {
    const area = await openMap(page, mapWith(PAPER))
    const download = page.waitForEvent('download')
    await pickMapAction(page, 'Download')
    const bytes = await readFile(await (await download).path())
    expect(JSON.parse(bytes.toString())).toMatchObject({
        version: 8,
        colors: PAPER,
    })

    async function load(text: string): Promise<void> {
        const chooser = page.waitForEvent('filechooser')
        await pickMapAction(page, 'Upload')
        await (
            await chooser
        ).setFiles({
            name: 'map.json',
            mimeType: 'application/json',
            buffer: Buffer.from(text),
        })
        // Both maps have names of their own, so they're saved and it doesn't ask
        await expect(area).toBeFocused()
    }
    const { colors, ...older } = JSON.parse(bytes.toString())
    expect(colors).toEqual(PAPER)
    await load(JSON.stringify({ ...older, name: 'Older', version: 5 }))
    await expectColors(page, DEFAULTS)
    await expect(page.getByTestId('map-background')).toHaveAttribute(
        'fill',
        DEFAULTS.background,
    )
    await load(bytes.toString())
    await expectColors(page, PAPER)
    await page.reload()
    await expect(page.getByTestId('map-background')).toHaveAttribute(
        'fill',
        PAPER.background,
    )
})

test('a see-through background has a checkerboard under it', async ({
    page,
}) => {
    await openMap(page, mapWith())
    const checkerboard = page.getByTestId('map-checkerboard')
    await expect(page.getByTestId('map-background')).toBeAttached()
    await expect(checkerboard).toHaveCount(0)
    await label(page).click()
    await colorButton(page, 'background').click()
    await typeColor(page, 'Background', '#ffffff80')
    await expect(checkerboard).toHaveCount(1)
    await typeColor(page, 'Background', '#ffffffff')
    await expect(checkerboard).toHaveCount(0)
})

test('the eyedropper takes only the color, and both windows stay open', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(
        page,
        mapWith({ ...DEFAULTS, background: '#ffffffcc' }),
    )
    await label(page).click()
    await colorButton(page, 'background').click()
    await picker(page, 'Background')
        .getByRole('button', { name: 'Pick a color from the map' })
        .click()
    // On phones they'd cover the map
    if (isMobile) await expect(mapWindow(page)).toBeHidden()
    const [x, y] = await spot(area, 10, 8)
    if (isMobile) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    // The object is half see-through, but the background stays as it was
    await expectColors(page, { ...DEFAULTS, background: '#137ececc' })
    await expect(picker(page, 'Background')).toBeInViewport()
    await expect(mapWindow(page)).toBeInViewport()
    expect((await savedMap(page)).tiles).toHaveLength(1)
})

const WHITE = 'rgb(255, 255, 255)'
const BLACK = 'rgb(0, 0, 0)'

for (const [what, background, line, edge] of [
    ['black on a light background', '#f5f0e6', BLACK, WHITE],
    ['white on a dark one', '#1a2b3c', WHITE, BLACK],
    ['black on 90% white', '#ffffffe6', BLACK, WHITE],
    ['white on 20% white', '#ffffff33', WHITE, BLACK],
] as const) {
    test(`lines over the map are ${what}`, async ({ page, isMobile }) => {
        test.skip(isMobile, 'needs a mouse')
        const area = await openMap(page, mapWith({ ...DEFAULTS, background }))
        async function expectLines(
            name: string,
            color: string = line,
            under: string = edge,
        ) {
            const paths = page.getByTestId(name).first().locator('path')
            await expect(paths.first()).toHaveCSS('stroke', under)
            await expect(paths.last()).toHaveCSS('stroke', color)
        }

        await test.step('where a stamp will land', async () => {
            await page.mouse.move(...(await spot(area, 5, 5)))
            await expectLines('landing')
        })
        await test.step('the center marker and the guide', async () => {
            await page.getByRole('button', { name: 'Guide' }).click()
            await page.mouse.move(...(await spot(area, 5, 5)))
            await expectLines('center-marker')
            await expectLines('guide')
            await page.mouse.click(...(await spot(area, 5, 5)))
            await expect(page.getByTestId('center-marker')).toHaveCount(0)
            await expectLines('guide')
        })
        await test.step('a selection', async () => {
            await tool(page, 'Select').click()
            await page.mouse.click(...(await spot(area, 10, 8)))
            await expectLines('selection')
        })
        await test.step('a ruler line, which stays gold while pointed at', async () => {
            const gold = await page.evaluate(() => {
                const sample = document.createElement('i')
                sample.style.color = 'var(--primary)'
                document.body.append(sample)
                const { color } = getComputedStyle(sample)
                sample.remove()
                return color
            })
            const number = page.getByRole('button', {
                name: 'Draw a line at column 3',
            })
            await number.hover()
            await expectLines('ruler-preview', gold, BLACK)
            await number.click()
            await expectLines('ruler-line', gold, BLACK)
            await page.mouse.move(...(await spot(area, 5, 5)), { steps: 5 })
            await expectLines('ruler-line')
        })
    })
}

test('lines switch as soon as the background does', async ({ page }) => {
    await openMap(page, mapWith(PAPER))
    // The keyboard's own tile
    await page.getByRole('application').focus()
    await page.keyboard.press('ArrowRight')
    const line = page.getByTestId('map-cursor').locator('path').last()
    await expect(line).toHaveCSS('stroke', BLACK)
    await label(page).click()
    await reset(page).click()
    await closeWindow(page)
    await page.getByRole('application').focus()
    await page.keyboard.press('ArrowRight')
    await expect(line).toHaveCSS('stroke', WHITE)
})
