import { expect, test, type Locator, type Page } from '@playwright/test'
import { PAINTED_MAP, seedMap } from './seed-map'

const PAGE = '/lancer/map-maker'

// Big enough to have somewhere to go at 100%, on any screen
const LARGE_MAP = {
    ...PAINTED_MAP,
    grid: { kind: 'hex', cols: 40, rows: 40 },
    tiles: [
        ['20,20', { color: '#e66e6a', height: 2, name: 'Hab block' }],
        ['21,20', { color: '#e66e6a', height: 2, name: 'Hab block' }],
    ],
    zones: [['EZ', ['20,20']]],
}

async function openMap(page: Page, map: unknown = LARGE_MAP): Promise<Locator> {
    await seedMap(page, map)
    await page.goto(PAGE)
    const area = page.getByRole('application')
    await expect(area).toBeVisible()
    return area
}

/** The button showing the zoom level, like "44%" */
function zoomReadout(page: Page): Locator {
    return page.getByRole('button', { name: /^\d+%, zoom$/ })
}

/** Zooms to a preset, from the desktop menu or the phone layout's popover */
async function pickZoom(page: Page, level: string): Promise<void> {
    await zoomReadout(page).click()
    const item = page.getByRole('menuitem', { name: level })
    const button = page
        .getByRole('dialog', { name: 'Zoom and move' })
        .getByRole('button', { name: level, exact: true })
    await item.or(button).click()
    if (level !== 'Fit') {
        await expect(zoomReadout(page).or(button).first()).toBeVisible()
        await expect(page.getByLabel(/, zoom$/)).toHaveText(level)
    }
}

function rulerNumber(
    page: Page,
    ruler: 'Columns' | 'Rows',
    number: number,
): Locator {
    return page
        .getByRole('toolbar', { name: ruler })
        .getByRole('button', { name: String(number), exact: true })
}

/** Where something's middle is on screen */
async function middleOf(locator: Locator): Promise<{ x: number; y: number }> {
    const box = await locator.boundingBox()
    if (!box) throw new Error('Not on the page')
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** How far the map has moved, going by the numbers on its rulers */
async function expectMoved(
    page: Page,
    before: { x: number; y: number },
    [dx, dy]: [number, number],
): Promise<void> {
    await expect
        .poll(async () => {
            const after = await rulerSpot(page)
            // Adding 0 turns -0 into 0, which toEqual tells apart
            return [
                Math.round(after.x - before.x) + 0,
                Math.round(after.y - before.y) + 0,
            ]
        })
        .toEqual([dx, dy])
}

/** Starts noting whether the page stops the browser's own response to an event on the map */
async function watchEvent(
    map: Locator,
    type: 'contextmenu' | 'keydown',
): Promise<() => Promise<unknown>> {
    await map.evaluate((element, name) => {
        element.addEventListener(name, (event) =>
            // After the page's own listeners have had their say
            setTimeout(() =>
                Object.assign(element, { stopped: event.defaultPrevented }),
            ),
        )
    }, type)
    return () => map.evaluate((element) => Reflect.get(element, 'stopped'))
}

async function rulerSpot(page: Page): Promise<{ x: number; y: number }> {
    const { x } = await middleOf(rulerNumber(page, 'Columns', 20))
    const { y } = await middleOf(rulerNumber(page, 'Rows', 20))
    return { x, y }
}

test('zoom buttons and presets change the zoom level', async ({
    page,
    isMobile,
}) => {
    await openMap(page)
    const level = page.getByLabel(/, zoom$/)
    await pickZoom(page, '100%')
    if (!isMobile) await expect(level).toBeFocused()
    await page.getByRole('button', { name: 'Zoom in' }).click()
    await expect(level).toHaveText('125%')
    await page.getByRole('button', { name: 'Zoom out' }).click()
    await expect(level).toHaveText('100%')
    // A second click before the first has finished gliding still counts in full
    await page
        .getByRole('button', { name: 'Zoom in' })
        .evaluate((button: HTMLElement) => {
            button.click()
            button.click()
        })
    await expect(level).toHaveText('150%')
})

test('zooming stops at the limits, and says why', async ({ page }) => {
    await openMap(page)
    await pickZoom(page, '100%')
    const zoomIn = page.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) await zoomIn.click()
    await expect(page.getByLabel(/, zoom$/)).toHaveText('200%')
    await expect(zoomIn).toHaveAttribute('aria-disabled', 'true')
    await zoomIn.focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(
        page.getByRole('tooltip', { name: "Can't go higher than 200%" }),
    ).toBeVisible()
})

test('the pan pad moves the map, and locks at its edges', async ({ page }) => {
    await openMap(page)
    await pickZoom(page, '100%')
    const up = page.getByRole('button', { name: 'Move up' })
    const top = page.getByRole('button', { name: 'Go to the top edge' })
    const bottom = page.getByRole('button', { name: 'Go to the bottom edge' })
    await expect(up).toHaveAttribute('aria-disabled', 'false')

    await top.click()
    await expect(up).toHaveAttribute('aria-disabled', 'true')
    await expect(top).toHaveAttribute('aria-disabled', 'true')
    await expect(bottom).toHaveAttribute('aria-disabled', 'false')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    await expect(
        page.getByRole('tooltip', { name: 'Already at the top edge' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Move down' }).click()
    await expect(up).toHaveAttribute('aria-disabled', 'false')
    await page.getByRole('button', { name: 'Fit the whole map' }).click()
    await expect(bottom).toHaveAttribute('aria-disabled', 'true')
    await expect(up).toHaveAttribute('aria-disabled', 'true')
})

test('a fitted map stays fitted when the window changes size', async ({
    page,
}) => {
    await page.setViewportSize({ width: 960, height: 1000 })
    await openMap(page)
    const large = await zoomReadout(page).textContent()
    await page.setViewportSize({ width: 960, height: 600 })
    await expect(zoomReadout(page)).not.toHaveText(large ?? '')
    await page.setViewportSize({ width: 960, height: 1000 })
    await expect(zoomReadout(page)).toHaveText(large ?? '')
})

test('hides text that would be too small to read', async ({ page }) => {
    const map = await openMap(page)
    await pickZoom(page, '100%')
    await expect(map.getByText('EZ')).toBeVisible()
    // Fitting 40 columns on a small window leaves each one a few pixels wide
    await page.setViewportSize({ width: 375, height: 667 })
    await page.reload()
    await expect(map).toBeVisible()
    await expect(map.getByText('EZ')).toBeAttached()
    await expect(map.getByText('EZ')).toBeHidden()
})

test.describe('with a mouse', () => {
    test.skip(({ isMobile }) => isMobile, 'needs a mouse and rulers')

    test('ruler numbers light up, several at once, and clear with a new map', async ({
        page,
    }) => {
        const map = await openMap(page, PAINTED_MAP)
        const dashes = map.locator('path[stroke-dasharray]')
        const column = rulerNumber(page, 'Columns', 3)
        const row = rulerNumber(page, 'Rows', 2)
        await column.click()
        await row.click()
        await expect(column).toHaveAttribute('aria-pressed', 'true')
        await expect(row).toHaveAttribute('aria-pressed', 'true')
        await expect(dashes).toHaveCount(2)
        await column.click()
        await expect(column).toHaveAttribute('aria-pressed', 'false')
        await expect(dashes).toHaveCount(1)

        await page
            .locator('input[type=file]')
            .setInputFiles('e2e/fixtures/square-map.json')
        await page.getByRole('button', { name: 'Discard' }).click()
        await expect(map).toHaveAccessibleName('8 × 4 square map')
        await expect(dashes).toHaveCount(0)
        await expect(rulerNumber(page, 'Rows', 2)).toHaveAttribute(
            'aria-pressed',
            'false',
        )
    })

    test('two quick clicks on the pan pad go twice as far', async ({
        page,
    }) => {
        await openMap(page)
        // Just under two views tall, so two half-view moves reach the bottom and one doesn't
        const zoomIn = page.getByRole('button', { name: 'Zoom in' })
        for (let i = 0; i < 3; i++) await zoomIn.click()
        await page.getByRole('button', { name: 'Go to the top edge' }).click()
        await expect(
            page.getByRole('button', { name: 'Move up' }),
        ).toHaveAttribute('aria-disabled', 'true')

        const down = page.getByRole('button', { name: 'Move down' })
        await down.evaluate((button: HTMLElement) => {
            button.click()
            button.click()
        })
        await expect(down).toHaveAttribute('aria-disabled', 'true')
    })

    test('each ruler is one Tab stop, with arrow keys along it', async ({
        page,
    }) => {
        const map = await openMap(page, PAINTED_MAP)
        await rulerNumber(page, 'Columns', 0).focus()
        await page.keyboard.press('ArrowRight')
        await expect(rulerNumber(page, 'Columns', 1)).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(rulerNumber(page, 'Rows', 0)).toBeFocused()
        await page.keyboard.press('ArrowDown')
        await expect(rulerNumber(page, 'Rows', 1)).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(rulerNumber(page, 'Rows', 1)).toHaveAttribute(
            'aria-pressed',
            'true',
        )
        await page.keyboard.press('Tab')
        await expect(map).toBeFocused()
    })

    test('the wheel zooms toward the pointer, only over the map', async ({
        page,
    }) => {
        await openMap(page)
        await pickZoom(page, '50%')
        // Over a panel first. The next click does change the zoom, which shows that the wheel's turn
        // had come and gone
        await page
            .getByRole('heading', { name: 'Objects', exact: true })
            .hover()
        await page.mouse.wheel(0, -100)
        await page.getByRole('button', { name: 'Zoom in' }).click()
        await expect(zoomReadout(page)).toHaveText('60%')

        const before = await rulerSpot(page)
        await page.mouse.move(before.x, before.y)
        await page.mouse.wheel(0, -100)
        await expect(zoomReadout(page)).toHaveText('70%')
        await expectMoved(page, before, [0, 0])
    })

    test('each wheel notch is one step, however large, and small turns add up', async ({
        page,
    }) => {
        const map = await openMap(page)
        await pickZoom(page, '50%')
        await map.hover()
        for (const level of ['60%', '70%', '80%', '90%', '100%', '125%']) {
            await page.mouse.wheel(0, -500)
            await expect(zoomReadout(page)).toHaveText(level)
        }

        // An eighth of a notch at a time, as smooth-scrolling wheels send it
        const turnSlightly = (): Promise<void> =>
            map.evaluate((element) => {
                const wheel = { deltaY: 33, wheelDeltaY: -15, bubbles: true }
                element.dispatchEvent(
                    new WheelEvent('wheel', { ...wheel, cancelable: true }),
                )
            })
        for (let i = 0; i < 16; i++) await turnSlightly()
        await expect(zoomReadout(page)).toHaveText('90%')
    })

    // Recorded from a real mouse: one event per notch, set to scroll 4 lines at a time
    const NOTCH = { deltaY: -400 / 3, wheelDeltaY: 120 }

    /** Turns the wheel with real pauses, and returns every zoom level shown, up to well after it stops */
    async function levelsShown(
        page: Page,
        map: Locator,
        pauses: number[],
    ): Promise<string[]> {
        const readout = await zoomReadout(page).elementHandle()
        return map.evaluate(
            async (area, { readout, pauses, notch }) => {
                const wait = (ms: number): Promise<void> =>
                    new Promise((resolve) => setTimeout(resolve, ms))
                const levels: string[] = []
                const watcher = new MutationObserver(() =>
                    levels.push(readout?.textContent ?? ''),
                )
                if (readout) {
                    watcher.observe(readout, {
                        subtree: true,
                        characterData: true,
                        childList: true,
                    })
                }
                for (const pause of pauses) {
                    area.dispatchEvent(
                        new WheelEvent('wheel', {
                            ...notch,
                            bubbles: true,
                            cancelable: true,
                        }),
                    )
                    await wait(pause)
                }
                await wait(400)
                watcher.disconnect()
                return levels
            },
            { readout, pauses, notch: NOTCH },
        )
    }

    test('one notch never skips a level, turned slowly or quickly', async ({
        page,
    }) => {
        const map = await openMap(page)
        await pickZoom(page, '50%')
        expect(await levelsShown(page, map, [900, 900, 900])).toEqual([
            '60%',
            '70%',
            '80%',
        ])
        expect(await levelsShown(page, map, [53, 67, 68, 510, 76])).toEqual([
            '90%',
            '100%',
            '125%',
            '150%',
            '175%',
        ])
    })

    test('one notch scrolls once', async ({ page }) => {
        const map = await openMap(page)
        await page.getByRole('button', { name: 'Settings' }).click()
        await page
            .getByRole('switch', { name: 'Swap wheel zoom and scroll' })
            .click()
        await page.keyboard.press('Escape')
        await pickZoom(page, '100%')
        const before = await rulerSpot(page)
        await levelsShown(page, map, [0])
        await expectMoved(page, before, [0, 133])
    })

    test('the wheel goes from Fit to the nearest level', async ({ page }) => {
        const map = await openMap(page)
        await page.setViewportSize({ width: 1536, height: 760 })
        await expect(zoomReadout(page)).toHaveText('16%')
        await map.hover()
        await page.mouse.wheel(0, -100)
        await expect(zoomReadout(page)).toHaveText('20%')
        await page.mouse.wheel(0, 100)
        await expect(zoomReadout(page)).toHaveText('15%')
    })

    for (const [keys, moved] of [
        ['Alt', [0, -100]],
        ['Shift', [-100, 0]],
    ] as const) {
        test(`${keys} and the wheel scroll`, async ({ page }) => {
            const map = await openMap(page)
            await pickZoom(page, '100%')
            const before = await rulerSpot(page)
            await map.hover()
            await page.keyboard.down(keys)
            await page.mouse.wheel(0, 100)
            await page.keyboard.up(keys)
            await expectMoved(page, before, [...moved])
            await expect(zoomReadout(page)).toHaveText('100%')
        })
    }

    for (const key of ['Control', 'Meta']) {
        test(`${key} and the wheel zoom one step per notch`, async ({
            page,
        }) => {
            const map = await openMap(page)
            await pickZoom(page, '50%')
            await map.hover()
            await page.keyboard.down(key)
            for (const level of ['40%', '30%', '25%']) {
                await page.mouse.wheel(0, 100)
                await expect(zoomReadout(page)).toHaveText(level)
            }
            await page.keyboard.up(key)
        })
    }

    test('Ctrl and the wheel zoom one step even if the page never saw the key', async ({
        page,
    }) => {
        const map = await openMap(page)
        await pickZoom(page, '50%')
        // As when Ctrl was pressed while another window had focus
        await map.dispatchEvent('wheel', {
            deltaY: 100,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        })
        await expect(zoomReadout(page)).toHaveText('40%')
    })

    test('the setting swaps what the wheel does, but not a trackpad pinch', async ({
        page,
    }) => {
        const map = await openMap(page)
        await page.getByRole('button', { name: 'Settings' }).click()
        await page
            .getByRole('switch', { name: 'Swap wheel zoom and scroll' })
            .click()
        await page.keyboard.press('Escape')
        await pickZoom(page, '100%')
        const before = await rulerSpot(page)
        await map.hover()
        await page.mouse.wheel(0, 100)
        await expectMoved(page, before, [0, -100])

        await page.keyboard.down('Control')
        await page.mouse.wheel(0, -100)
        await page.keyboard.up('Control')
        await expect(zoomReadout(page)).toHaveText('125%')

        // What browsers send for a pinch: Ctrl on the event, with no key pressed
        await map.dispatchEvent('wheel', {
            deltaY: -10,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
        })
        await expect(zoomReadout(page)).toHaveText('138%')
    })

    for (const button of ['middle', 'right'] as const) {
        test(`dragging with the ${button} button pans`, async ({ page }) => {
            const map = await openMap(page)
            await pickZoom(page, '100%')
            const before = await rulerSpot(page)
            await map.hover()
            await page.mouse.down({ button })
            const { x, y } = await middleOf(map)
            await page.mouse.move(x + 60, y + 40, { steps: 5 })
            await page.mouse.up({ button })
            await expectMoved(page, before, [60, 40])
        })
    }

    test('a pan slides the rulers and the map, and changes nothing else', async ({
        page,
    }) => {
        const map = await openMap(page)
        await pickZoom(page, '100%')
        const before = await rulerSpot(page)
        const { x, y } = await middleOf(map)
        await page.mouse.move(x, y)
        await page.mouse.down({ button: 'middle' })
        // Away from the edges, whose buttons lock and unlock
        await page.mouse.move(x - 60, y - 60)
        await expectMoved(page, before, [-60, -60])
        await page.evaluate(() => {
            const changed = new Set<string>()
            new MutationObserver((changes) => {
                for (const { target } of changes) {
                    if (!(target instanceof Element)) continue
                    const slides = target.matches('[role="toolbar"], svg > g')
                    // The ghost and the landing outline follow the pointer
                    const follows = target.closest(
                        '[data-testid="placement-preview"]',
                    )
                    if (!slides && !follows) changed.add(target.outerHTML)
                }
                document.body.dataset.changed = String(changed.size)
            }).observe(document.querySelector('main') ?? document.body, {
                attributes: true,
                childList: true,
                characterData: true,
                subtree: true,
            })
        })
        for (let step = 1; step <= 10; step++) {
            await page.mouse.move(x - 60 - step, y - 60 - step)
        }
        await expectMoved(page, before, [-70, -70])
        await expect(page.locator('body')).toHaveAttribute('data-changed', '0')
        await page.mouse.up({ button: 'middle' })
    })

    test('Space and a drag pan, without pressing the last button again', async ({
        page,
    }) => {
        const map = await openMap(page)
        await pickZoom(page, '100%')
        await page.getByRole('button', { name: 'Zoom in' }).click()
        await expect(zoomReadout(page)).toHaveText('125%')
        await page.getByRole('button', { name: 'Zoom out' }).click()
        await expect(zoomReadout(page)).toHaveText('100%')
        const before = await rulerSpot(page)
        await map.hover()
        const { x, y } = await middleOf(map)

        // A plain drag is left for the tools
        await page.mouse.down()
        await page.mouse.move(x - 50, y, { steps: 3 })
        await page.mouse.up()
        await expectMoved(page, before, [0, 0])

        await page.getByRole('button', { name: 'Zoom in' }).click()
        await page.getByRole('button', { name: 'Zoom out' }).click()
        await expect(zoomReadout(page)).toHaveText('100%')
        await map.hover()
        // Focus is still on Zoom out, which Space would normally press
        await page.keyboard.press('Space')
        await expect(zoomReadout(page)).toHaveText('100%')
        await page.keyboard.down('Space')
        await page.mouse.down()
        await page.mouse.move(x - 50, y + 30, { steps: 5 })
        await page.mouse.up()
        await page.keyboard.up('Space')
        await expectMoved(page, before, [-50, 30])
        await expect(zoomReadout(page)).toHaveText('100%')
    })

    test('the browser’s own right-click menu never opens', async ({ page }) => {
        const map = await openMap(page)
        const wasStopped = await watchEvent(map, 'contextmenu')
        // Where the map is empty, so its own menu doesn't open either
        const { width } = (await map.boundingBox()) ?? { width: 0 }
        await map.click({ button: 'right', position: { x: width / 2, y: 40 } })
        await expect.poll(wasStopped).toBe(true)
    })
})

test.describe('with the keyboard', () => {
    test('+, − and 0 zoom, and leave Ctrl with them to the browser', async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, 'needs a keyboard')
        const map = await openMap(page)
        await pickZoom(page, '100%')
        await map.press('+')
        await expect(zoomReadout(page)).toHaveText('125%')
        await map.press('-')
        await expect(zoomReadout(page)).toHaveText('100%')
        const wasStopped = await watchEvent(map, 'keydown')
        await map.press('Control+0')
        await expect.poll(wasStopped).toBe(false)
        await expect(zoomReadout(page)).toHaveText('100%')
        await map.press('0')
        await expect(zoomReadout(page)).not.toHaveText('100%')
    })

    test('arrow keys move a cursor and announce where it stops', async ({
        page,
    }) => {
        const map = await openMap(page, {
            ...LARGE_MAP,
            grid: { kind: 'square', cols: 5, rows: 5 },
            tiles: [
                ['2,1', { color: '#e66e6a', height: 2, name: 'Hab block' }],
            ],
            zones: [['EZ', ['2,1']]],
        })
        const cursor = page.getByTestId('map-cursor')
        const spoken = page.getByRole('status')
        await page.evaluate(() => {
            const heard: string[] = []
            const status = document.querySelector('[role=status]')
            if (!status) return
            new MutationObserver(() =>
                heard.push(status.textContent ?? ''),
            ).observe(status, {
                childList: true,
                characterData: true,
                subtree: true,
            })
            Object.assign(window, { heard })
        })

        // It starts from the middle, (2, 2)
        await map.press('ArrowUp')
        await expect(cursor).toBeVisible()
        await expect(spoken).toHaveText('2, 1, Hab block, height 2, EZ')

        // Like a held key: only where it stops is announced
        for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) {
            await page.keyboard.press(key)
        }
        await expect(spoken).toHaveText('4, 2, empty')
        expect(await page.evaluate(() => Reflect.get(window, 'heard'))).toEqual(
            ['2, 1, Hab block, height 2, EZ', '4, 2, empty'],
        )
    })

    test('the view follows the cursor, which stays until the map is clicked', async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, 'needs a mouse')
        const map = await openMap(page)
        await pickZoom(page, '200%')
        await map.focus()
        const right = page.getByRole('button', { name: 'Go to the right edge' })
        await expect(right).toHaveAttribute('aria-disabled', 'false')
        for (let i = 0; i < 21; i++) await page.keyboard.press('ArrowRight')
        await expect(right).toHaveAttribute('aria-disabled', 'true')
        const cursor = page.getByTestId('map-cursor')
        await expect(cursor).toBeInViewport({ ratio: 0.9 })
        // It's how the map shows it has focus, so moving the mouse or zooming mustn't lose it
        await map.hover()
        await expect(cursor).toBeVisible()
        for (const key of ['-', '-', '-', '+', '+', '+']) {
            await page.keyboard.press(key)
        }
        await expect(zoomReadout(page)).toHaveText('200%')
        await expect(cursor).toBeInViewport({ ratio: 0.9 })
        await map.click()
        await expect(cursor).toBeHidden()
    })
})

test.describe('with two fingers', () => {
    test.use({ hasTouch: true })
    test.skip(
        ({ browserName }) => browserName !== 'chromium',
        'only Chromium can emulate two fingers',
    )

    test('pinching zooms, dragging pans, and one finger does neither', async ({
        page,
    }) => {
        const map = await openMap(page)
        await pickZoom(page, '50%')
        const { x, y } = await middleOf(map)
        const client = await page.context().newCDPSession(page)
        const touch = async (
            type: 'touchStart' | 'touchMove' | 'touchEnd',
            points: [number, number][],
        ): Promise<void> => {
            await client.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: points.map(([px, py], id) => ({
                    x: px,
                    y: py,
                    id,
                })),
            })
        }

        const before = await rulerSpot(page)
        await touch('touchStart', [[x, y]])
        await touch('touchMove', [[x + 40, y + 40]])
        await touch('touchEnd', [])
        await expectMoved(page, before, [0, 0])

        await touch('touchStart', [
            [x - 50, y],
            [x + 50, y],
        ])
        for (const step of [10, 20, 30, 40]) {
            await touch('touchMove', [
                [x - 50 + step, y + step / 2],
                [x + 50 + step, y + step / 2],
            ])
        }
        await touch('touchEnd', [])
        await expectMoved(page, before, [40, 20])
        await expect(zoomReadout(page)).toHaveText('50%')

        await touch('touchStart', [
            [x - 50, y],
            [x + 50, y],
        ])
        for (const spread of [60, 75, 100]) {
            await touch('touchMove', [
                [x - spread, y],
                [x + spread, y],
            ])
        }
        await touch('touchEnd', [])
        await expect(zoomReadout(page)).toHaveText('100%')
    })
})
