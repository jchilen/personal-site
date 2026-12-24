import { expect, test, type Locator, type Page } from '@playwright/test'
import { PAINTED_MAP, seedMap } from './seed-map'

// Playwright hides scrollbars by default, which would hide the very thing this looks for. It can
// only be changed for a whole file
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })
test.skip(({ isMobile }) => isMobile, 'phones have no scrollbars')

const LARGE_MAP = {
    ...PAINTED_MAP,
    grid: { kind: 'hex', cols: 50, rows: 50 },
}

// Every step of the zoom ladder, and one between two steps that used to flicker
const LEVELS = [
    10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 84, 90, 100, 125, 150, 175, 200,
]

// Far enough to reach a corner from anywhere. Shift scrolls sideways, and Alt up and down
const FAR = 20_000
const CORNERS = {
    'top left': [-FAR, -FAR],
    'top right': [FAR, -FAR],
    'bottom right': [FAR, FAR],
    'bottom left': [-FAR, FAR],
} as const

async function openMap(page: Page, map: unknown = LARGE_MAP): Promise<Locator> {
    await seedMap(page, map)
    await page.goto('/lancer/map-maker')
    const area = page.getByRole('application')
    await expect(area).toBeVisible()
    await area.hover()
    return area
}

/** Pinches to an exact level. Unlike the wheel, a pinch can stop anywhere */
async function pinchTo(page: Page, map: Locator, percent: number) {
    const readout = page.getByRole('button', { name: /^\d+%, zoom$/ })
    await readout.click()
    await page.getByRole('menuitem', { name: '100%' }).click()
    await expect(readout).toHaveText('100%')
    // In a few small pinches, since one event only goes so far
    for (let i = 0; i < 5; i++) {
        await map.dispatchEvent('wheel', {
            deltaY: -20 * Math.log(percent / 100),
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        })
    }
    await expect(readout).toHaveText(`${percent}%`)
    await map.hover()
}

async function scrollBy(page: Page, x: number, y: number): Promise<void> {
    await page.keyboard.down('Shift')
    await page.mouse.wheel(0, x)
    await page.keyboard.up('Shift')
    await page.keyboard.down('Alt')
    await page.mouse.wheel(0, y)
    await page.keyboard.up('Alt')
}

/** Watches every frame for a second: the map area's sizes, and any scrollbar in or around it */
async function watchStill(
    map: Locator,
): Promise<{ sizes: string[]; scrollbars: string[] }> {
    return map.evaluate(async (area) => {
        const watched = [area, ...area.querySelectorAll('div')]
        for (let e = area.parentElement; e; e = e.parentElement) watched.push(e)
        const sizes = new Set<string>()
        const scrollbars = new Set<string>()
        const end = performance.now() + 1000
        while (performance.now() < end) {
            const { x, y, width, height } = area.getBoundingClientRect()
            sizes.add(`${width} × ${height} at ${x}, ${y}`)
            for (const element of watched) {
                if (!(element instanceof HTMLElement)) continue
                const style = getComputedStyle(element)
                const across =
                    element.offsetWidth -
                    element.clientWidth -
                    parseFloat(style.borderLeftWidth) -
                    parseFloat(style.borderRightWidth)
                const down =
                    element.offsetHeight -
                    element.clientHeight -
                    parseFloat(style.borderTopWidth) -
                    parseFloat(style.borderBottomWidth)
                // Rounding can leave a fraction of a pixel
                if (across > 1 || down > 1) scrollbars.add(element.className)
            }
            await new Promise(requestAnimationFrame)
        }
        return { sizes: [...sizes], scrollbars: [...scrollbars] }
    })
}

async function expectStill(map: Locator, size: string[]): Promise<void> {
    expect(await watchStill(map)).toEqual({ sizes: size, scrollbars: [] })
}

for (const level of LEVELS) {
    test(`nothing scrolls or flickers at ${level}%`, async ({ page }) => {
        const map = await openMap(page)
        const { sizes } = await watchStill(map)
        expect(sizes).toHaveLength(1)
        await pinchTo(page, map, level)
        await expectStill(map, sizes)
        for (const [corner, [x, y]] of Object.entries(CORNERS)) {
            await test.step(corner, async () => {
                await scrollBy(page, x, y)
                await expectStill(map, sizes)
            })
        }
        await test.step('partway', async () => {
            await scrollBy(page, 333, -271)
            await expectStill(map, sizes)
        })
    })
}

test('nothing scrolls or flickers while dragging', async ({ page }) => {
    const map = await openMap(page)
    const { sizes } = await watchStill(map)
    await pinchTo(page, map, 84)
    const box = await map.boundingBox()
    if (!box) throw new Error('Not on the page')
    const watching = watchStill(map)
    await page.mouse.down({ button: 'right' })
    for (let i = 1; i <= 40; i++) {
        await page.mouse.move(
            box.x + box.width / 2 + 200 * Math.sin(i / 4),
            box.y + box.height / 2 + 150 * Math.sin(i / 6),
        )
    }
    await page.mouse.up({ button: 'right' })
    expect(await watching).toEqual({ sizes, scrollbars: [] })
})

test('nothing scrolls or flickers in the phone layout with rulers', async ({
    page,
}) => {
    await page.setViewportSize({ width: 960, height: 1000 })
    await page.addInitScript(() =>
        localStorage.setItem(
            'map-maker-settings',
            JSON.stringify({ rulers: true }),
        ),
    )
    const map = await openMap(page)
    await expect(page.getByRole('toolbar', { name: 'Rows' })).toBeVisible()
    const { sizes } = await watchStill(map)
    await expectStill(map, sizes)
    for (const [x, y] of Object.values(CORNERS)) {
        await page.mouse.wheel(0, -100)
        await scrollBy(page, x, y)
        await expectStill(map, sizes)
    }
})
