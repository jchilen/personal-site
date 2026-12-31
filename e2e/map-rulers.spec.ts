import { readFile } from 'node:fs/promises'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { COLS, openMap, ROWS, savedMap, spot } from './map-helpers'
import { DEFAULT_LEGEND } from './seed-map'

const MAP = {
    version: 1,
    grid: { kind: 'square', cols: COLS, rows: ROWS },
    tiles: [['4,4', { color: '#e66e6a', height: 2, name: 'Hab block' }]],
    zones: [['EZ', ['4,4', '5,4']]],
    legend: DEFAULT_LEGEND,
    customZoneTypes: [],
    zoneStampSizes: {},
}

const number = (page: Page, line: string): Locator =>
    page
        .getByRole('toolbar', { name: /^(Columns|Rows)$/ })
        .getByRole('button', { name: new RegExp(`line at ${line}$`) })

const preview = (page: Page): Locator => page.getByTestId('ruler-preview')
const lines = (page: Page): Locator => page.getByTestId('ruler-line')
/** The colored part of a line, over its dark outline */
const dashes = (line: Locator): Locator =>
    line.locator('path[stroke-dasharray]')

/** What the site's primary color comes out as, in the theme that's on */
const primaryColor = (page: Page): Promise<string> =>
    page.evaluate(() => {
        const swatch = document.createElement('i')
        swatch.style.color = 'var(--primary)'
        document.body.append(swatch)
        const { color } = getComputedStyle(swatch)
        swatch.remove()
        return color
    })

/** Off the ruler, to the middle of the map */
async function leave(page: Page, map: Locator): Promise<void> {
    await page.mouse.move(...(await spot(map, 8, 8)))
}

/** The line crosses the whole map, through the middle of that column or row */
async function expectLineAt(
    line: Locator,
    map: Locator,
    axis: 'column' | 'row',
    index: number,
): Promise<void> {
    // The numbers on the rulers count from 1
    const [x, y] = await spot(map, index - 1, index - 1)
    const [left, top] = await spot(map, 0, 0)
    const [right, bottom] = await spot(map, COLS - 1, ROWS - 1)
    const box = await dashes(line).boundingBox()
    if (!box) throw new Error('Not on the page')
    if (axis === 'column') {
        expect(Math.abs(box.x + box.width / 2 - x)).toBeLessThan(1.5)
        expect(box.y).toBeLessThan(top)
        expect(box.y + box.height).toBeGreaterThan(bottom)
    } else {
        expect(Math.abs(box.y + box.height / 2 - y)).toBeLessThan(1.5)
        expect(box.x).toBeLessThan(left)
        expect(box.x + box.width).toBeGreaterThan(right)
    }
}

test.describe('with a mouse', () => {
    test.skip(({ isMobile }) => isMobile, 'needs a mouse and rulers')

    for (const colorScheme of ['dark', 'light'] as const) {
        test(`hovering a number previews its line in ${colorScheme} mode`, async ({
            page,
        }) => {
            await page.emulateMedia({ colorScheme })
            const map = await openMap(page, MAP)
            const primary = await primaryColor(page)
            for (const axis of ['column', 'row'] as const) {
                await number(page, `${axis} 4`).hover()
                await expect(preview(page)).toHaveCount(1)
                await expect(preview(page)).toHaveCSS('opacity', '0.55')
                await expect(dashes(preview(page))).toHaveCSS('stroke', primary)
                await expect(number(page, `${axis} 4`)).toHaveCSS(
                    'color',
                    primary,
                )
                await expectLineAt(preview(page), map, axis, 4)
                await leave(page, map)
                await expect(preview(page)).toHaveCount(0)
            }
            await expect(lines(page)).toHaveCount(0)
        })
    }

    test('hovering a number that has a line picks out that line', async ({
        page,
    }) => {
        const map = await openMap(page, MAP)
        const primary = await primaryColor(page)
        const white = 'rgb(255, 255, 255)'
        await number(page, 'column 3').click()
        await number(page, 'row 6').click()
        await leave(page, map)
        await expect(lines(page)).toHaveCount(2)
        await expect(dashes(lines(page).first())).toHaveCSS('stroke', white)
        await expect(dashes(lines(page).last())).toHaveCSS('stroke', white)

        await number(page, 'column 3').hover()
        await expect(preview(page)).toHaveCount(0)
        const picked = lines(page).first()
        await expectLineAt(picked, map, 'column', 3)
        await expect(dashes(picked)).toHaveCSS('stroke', primary)
        await expect(picked).toHaveCSS('opacity', '1')
        await expect(dashes(lines(page).last())).toHaveCSS('stroke', white)
        await leave(page, map)
        await expect(dashes(picked)).toHaveCSS('stroke', white)

        // Removing it leaves the preview for as long as the mouse stays
        await number(page, 'column 3').click()
        await expect(lines(page)).toHaveCount(1)
        await expect(preview(page)).toHaveCount(1)
        await leave(page, map)
        await expect(preview(page)).toHaveCount(0)
    })

    test('keyboard focus does the same as hovering', async ({ page }) => {
        const map = await openMap(page, MAP)
        await number(page, 'column 1').focus()
        await page.keyboard.press('ArrowRight')
        await expect(number(page, 'column 2')).toBeFocused()
        await expect(preview(page)).toHaveCount(1)
        await expectLineAt(preview(page), map, 'column', 2)
        await page.keyboard.press('Enter')
        await expect(preview(page)).toHaveCount(0)
        await expect(dashes(lines(page))).toHaveCSS(
            'stroke',
            await primaryColor(page),
        )
        await page.keyboard.press('Tab')
        await expectLineAt(preview(page), map, 'row', 1)
        await page.keyboard.press('Tab')
        await expect(map).toBeFocused()
        await expect(preview(page)).toHaveCount(0)
        await expect(dashes(lines(page))).toHaveCSS(
            'stroke',
            'rgb(255, 255, 255)',
        )
    })

    test('zooming out takes the preview away along with its number', async ({
        page,
    }) => {
        const map = await openMap(page, {
            ...MAP,
            grid: { kind: 'square', cols: 50, rows: 50 },
        })
        await page.getByRole('button', { name: 'Zoom in' }).click()
        await page.getByRole('button', { name: 'Zoom in' }).click()
        await page.getByRole('button', { name: 'Zoom in' }).click()
        // Zoomed in far enough for every number
        await expect(number(page, 'column 26')).toBeVisible()
        await number(page, 'column 25').focus()
        await page.keyboard.press('ArrowRight')
        await expect(number(page, 'column 26')).toBeFocused()
        await expect(preview(page)).toHaveCount(1)

        await map.hover()
        await page.keyboard.down('Control')
        for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 100)
        await page.keyboard.up('Control')
        await expect(number(page, 'column 26')).toHaveCount(0)
        await expect(preview(page)).toHaveCount(0)
    })

    test('the preview line is not in an export or a saved map', async ({
        page,
    }) => {
        await openMap(page, MAP)
        async function exportSvg(): Promise<string> {
            const dialog = page.getByRole('dialog', { name: 'Export' })
            await dialog.getByRole('radio', { name: 'SVG' }).click()
            const file = page.waitForEvent('download')
            await dialog.getByRole('button', { name: 'Export SVG' }).click()
            const svg = await readFile(await (await file).path(), 'utf8')
            await expect(dialog).toHaveCount(0)
            return svg
        }
        const exportButton = page.getByRole('button', { name: 'Export' })
        await exportButton.click()
        const without = await exportSvg()
        const saved = await savedMap(page)

        await number(page, 'column 3').click()
        await number(page, 'column 4').hover()
        await expect(lines(page)).toHaveCount(1)
        await expect(preview(page)).toHaveCount(1)
        // Opened from the keyboard, so the mouse is still on the number
        await exportButton.focus()
        await page.keyboard.press('Enter')
        expect(await exportSvg()).toBe(without)
        expect(await savedMap(page)).toEqual(saved)
    })
})

for (const { kind, cols, rows } of [
    { kind: 'hex', cols: 25, rows: 25 },
    { kind: 'square', cols: 30, rows: 30 },
]) {
    test(`the rulers of a ${kind} map count from 1 to its size`, async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, 'the rulers start off on phones')
        await page.setViewportSize({ width: 1800, height: 1100 })
        await openMap(page, { ...MAP, grid: { kind, cols, rows } })
        for (const [ruler, line, count] of [
            ['Columns', 'column', cols],
            ['Rows', 'row', rows],
        ] as const) {
            const numbers = page
                .getByRole('toolbar', { name: ruler })
                .getByRole('button')
            await expect(numbers).toHaveText(
                Array.from({ length: count }, (_, i) => String(i + 1)),
            )
            await expect(numbers.first()).toHaveAccessibleName(
                `Draw a line at ${line} 1`,
            )
            await expect(numbers.last()).toHaveAccessibleName(
                `Draw a line at ${line} ${count}`,
            )
        }
    })
}

test('zoomed out, the rulers number 1 and then every fifth tile', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'the rulers start off on phones')
    await openMap(page, {
        ...MAP,
        grid: { kind: 'square', cols: 50, rows: 50 },
    })
    await expect(
        page.getByRole('toolbar', { name: 'Rows' }).getByRole('button'),
    ).toHaveText([
        '1',
        '5',
        ...[10, 15, 20, 25, 30, 35, 40, 45, 50].map(String),
    ])
})

test('tapping a number shows only its line', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'needs a touch screen')
    await openMap(page, MAP)
    await page.getByRole('button', { name: 'More' }).tap()
    await page.getByRole('menuitem', { name: 'Settings' }).tap()
    await page.getByRole('switch', { name: 'Rulers' }).tap()
    await page.getByRole('button', { name: 'Close' }).tap()
    await number(page, 'column 5').tap()
    await expect(lines(page)).toHaveCount(1)
    await expect(dashes(lines(page))).toHaveCSS('stroke', 'rgb(255, 255, 255)')
    await number(page, 'column 5').tap()
    await expect(lines(page)).toHaveCount(0)
    await expect(preview(page)).toHaveCount(0)
})
