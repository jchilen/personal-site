import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    expectNoAxeViolations,
    expectSays,
    expectTiles,
    expectZone,
    openMap,
    savedMap,
    spot,
    tool,
} from './map-helpers'

const HAB = { color: '#137ece', height: 2, name: 'Hab block' }
const CRATES = { color: '#e66e6a', height: 1, name: 'Crates' }

function mapOf(
    kind: 'hex' | 'square',
    tiles: [string, object][],
    zones: [string, string[]][] = [],
    size = { cols: 12, rows: 10 },
): unknown {
    return {
        version: 1,
        grid: { kind, ...size },
        tiles,
        zones,
        legend: [],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

// An up triangle, and the half hex at the right end of the top row
const TRIANGLE: [string, object][] = [
    ['1,0', HAB],
    ['0,1', HAB],
    ['1,1', HAB],
]
const HEXES = mapOf('hex', [...TRIANGLE, ['12,0', CRATES]], [['EZ', ['3,3']]])

const dialog = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Resize' })
const box = (page: Page, side: string): Locator =>
    dialog(page).getByRole('textbox', { name: side, exact: true })
const apply = (page: Page): Locator =>
    dialog(page).getByRole('button', {
        name: /^(Resize|Pick left or right first)$/,
    })
const shiftChoice = (page: Page): Locator => page.getByTestId('shift-choice')
const direction = (page: Page, name: string): Locator =>
    dialog(page).getByRole('radio', { name })

const sizeLabel = (page: Page): Locator =>
    page.getByRole('button', { name: /map, colors and size$/ })

async function openResize(page: Page): Promise<void> {
    await sizeLabel(page).click()
    const mapWindow = page.getByRole('dialog', { name: 'Map', exact: true })
    await mapWindow.getByRole('button', { name: 'Resize' }).click()
    await expect(dialog(page)).toBeVisible()
    await expect(mapWindow).toHaveCount(0)
    // It zooms open, so nothing is in its place until that's done
    await dialog(page).evaluate((element) =>
        Promise.all(element.getAnimations().map(({ finished }) => finished)),
    )
}

/** Types numbers into the boxes and leaves the last one */
async function change(
    page: Page,
    sides: Record<string, string>,
): Promise<void> {
    for (const [side, value] of Object.entries(sides)) {
        await box(page, side).fill(value)
        await box(page, side).blur()
        await expect(box(page, side)).toHaveValue(value)
    }
}

async function expectSize(
    page: Page,
    cols: number,
    rows: number,
    kind = 'hex',
): Promise<void> {
    await expect(page.getByRole('application')).toHaveAccessibleName(
        `${cols} × ${rows} ${kind} map`,
    )
}

/** Tooltips only show for focus that comes from the keyboard, so this steps off the button and back */
async function focusWithKeys(page: Page, button: Locator): Promise<void> {
    await button.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(button).not.toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button).toBeFocused()
}

async function expectLocked(page: Page, reason: string): Promise<void> {
    await expect(apply(page)).toHaveAttribute('aria-disabled', 'true')
    await focusWithKeys(page, apply(page))
    // Any other one may still be fading out
    await expect(apply(page)).toHaveAccessibleDescription(reason)
    await apply(page).press('Enter')
    await expect(dialog(page)).toBeVisible()
}

async function expectReason(
    page: Page,
    name: string,
    reason: string,
): Promise<void> {
    const button = dialog(page).getByRole('button', { name })
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    // The browser reports earlier scrolling with its next frame, and that would close the tooltip
    await page.evaluate(
        () =>
            new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(done)),
            ),
    )
    await focusWithKeys(page, button)
    // The tooltip describes its button, and any other one may still be fading out
    await expect(button).toHaveAccessibleDescription(reason)
}

test('rows on top keep shapes whole, and undo brings the old size back', async ({
    page,
}) => {
    await openMap(page, HEXES)
    await openResize(page)
    await expectLocked(page, 'Adjust a value to resize')
    await change(page, { Top: '2', Right: '1' })
    await expect(dialog(page)).toContainText('New size: 13 × 12 hex map')
    await expect(dialog(page)).toContainText('Export size: 1,350 ×')
    await expect(shiftChoice(page)).toHaveCount(0)
    await apply(page).click()

    await expect(dialog(page)).toHaveCount(0)
    await expectSize(page, 13, 12)
    await expectSays(page, 'Resized to 13 × 12 hex map')
    await expect(sizeLabel(page)).toBeFocused()
    await expectTiles(page, 'Hab block', ['1,2', '0,3', '1,3'])
    await expectZone(page, 'EZ', ['3,5'])

    await page.getByRole('button', { name: 'Undo' }).click()
    await expectSize(page, 12, 10)
    await expectSays(page, 'Undid resize')
    await expectTiles(page, 'Hab block', ['1,0', '0,1', '1,1'])
    await page.getByRole('button', { name: 'Redo' }).click()
    await expectSize(page, 13, 12)
    await expectSays(page, 'Redid resize')
})

for (const [name, hab] of [
    ['Right', ['1,1', '1,2', '2,2']],
    ['Left', ['0,1', '0,2', '1,2']],
] as const) {
    test(`one row on top, shifted ${name.toLowerCase()}, keeps shapes whole`, async ({
        page,
    }) => {
        await openMap(page, HEXES)
        await openResize(page)
        await change(page, { Top: '1' })
        await expect(dialog(page)).toContainText(
            'An odd number of top rows shifts the map half a hex. Pick a direction to continue.',
        )
        await expect(apply(page)).toHaveText('Pick left or right first')
        await expectLocked(page, 'Pick a shift direction before resizing')
        await direction(page, name).click()
        await expect(apply(page)).toHaveAttribute('aria-disabled', 'false')
        await expect(apply(page)).toHaveText('Resize')
        await apply(page).click()
        await expectSize(page, 12, 11)
        await expectTiles(page, 'Hab block', [...hab])
    })
}

test('the shift choice is gold and marked required until one is picked', async ({
    page,
}) => {
    const borderOf = (at: Locator): Promise<string> =>
        at.evaluate((element) => getComputedStyle(element).borderTopColor)
    const tintOf = (at: Locator): Promise<string> =>
        at.evaluate((element) => getComputedStyle(element).backgroundColor)
    const required = shiftChoice(page).getByText('Required')
    await openMap(page, HEXES)
    await openResize(page)
    // Removing an odd number of top rows shifts it too
    for (const top of ['-1', '3']) {
        await change(page, { Top: top })
        await expect(
            dialog(page).getByRole('radiogroup', {
                name: 'Shift existing map',
            }),
        ).toBeVisible()
    }
    const left = direction(page, 'Left')
    const right = direction(page, 'Right')
    const gold = await borderOf(shiftChoice(page))
    const normal = await borderOf(left)
    expect(gold).not.toBe(normal)
    expect(await borderOf(right)).toBe(normal)
    expect(await tintOf(shiftChoice(page))).not.toBe('rgba(0, 0, 0, 0)')
    await expect(required).toBeVisible()

    // The tint is behind the buttons, and the tag is beside the caption
    expect(await tintOf(left)).toBe(await tintOf(dialog(page)))
    const caption = shiftChoice(page).getByText('Shift existing map')
    expect((await centerOf(required))[1]).toBeCloseTo(
        (await centerOf(caption))[1],
        -1,
    )

    // Within the box, since a click can scroll the dialog on a phone
    const placeInBox = async (): Promise<number[]> => {
        const [at, box] = await Promise.all(
            [left, shiftChoice(page)].map((part) => part.boundingBox()),
        )
        return [
            Math.round((at?.x ?? 0) - (box?.x ?? 0)),
            Math.round((at?.y ?? 0) - (box?.y ?? 0)),
        ]
    }
    const before = await placeInBox()
    await left.click()
    await expect(left).toBeChecked()
    await expect(required).toBeHidden()
    await expect.poll(() => tintOf(shiftChoice(page))).toBe('rgba(0, 0, 0, 0)')
    expect(await placeInBox()).toEqual(before)
    await expect.poll(() => borderOf(left)).toBe(gold)
    await expect.poll(() => borderOf(shiftChoice(page))).toBe(normal)
    await right.click()
    await expect.poll(() => borderOf(right)).toBe(gold)
    await expect.poll(() => borderOf(left)).toBe(normal)

    // One is always picked from here on
    await right.click()
    await expect(right).toBeChecked()
})

test('says what a shift cuts, once a direction is picked, and how to keep it', async ({
    page,
}) => {
    await openMap(page, HEXES)
    await openResize(page)
    await change(page, { Top: '1' })
    const warning = dialog(page).getByRole('status')
    await expect(warning).not.toContainText(/lose tiles|Add 1 column/)
    await direction(page, 'Right').click()
    await expect(warning).toHaveText(
        '1 object will lose tiles.Add 1 column on the right to keep the tiles the shift cuts.',
    )
    // The left side has nothing on its half hexes
    await direction(page, 'Left').click()
    await expect(warning).toBeEmpty()

    await direction(page, 'Right').click()
    await dialog(page).getByRole('button', { name: 'Increase right' }).click()
    await expect(warning).toBeEmpty()
    await apply(page).click()
    await expectTiles(page, 'Crates', ['12,1'])
})

test('a map at the column limit gets no advice to add one', async ({
    page,
}) => {
    await openMap(
        page,
        mapOf('hex', [['50,0', CRATES]], [], { cols: 50, rows: 10 }),
    )
    await openResize(page)
    await change(page, { Top: '1' })
    await direction(page, 'Right').click()
    await expect(dialog(page).getByRole('status')).toHaveText(
        '1 object will lose tiles.',
    )
})

test('changing several boxes quickly keeps every number', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await openMap(page, HEXES)
    await openResize(page)
    // Not waiting in between, while the shift choice is still sliding open
    await box(page, 'Top').fill('3')
    await box(page, 'Bottom').fill('-2')
    await box(page, 'Left').fill('4')
    await direction(page, 'Left').click()
    await expect(dialog(page)).toContainText('New size: 16 × 11 hex map')
    await expect(box(page, 'Top')).toHaveValue('3')
    await expect(box(page, 'Bottom')).toHaveValue('-2')
    await box(page, 'Top').fill('4')
    await expect(direction(page, 'Left')).toHaveCount(0)
    await box(page, 'Top').fill('-1')
    // It remembers the direction
    await expect(direction(page, 'Left')).toHaveAttribute(
        'aria-checked',
        'true',
    )
    expect(errors).toEqual([])
})

test('removing rows through an object splits it', async ({ page }) => {
    // A U shape, whose legs only meet in the last row
    const legs: [string, object][] = ['2,7', '2,8', '2,9', '3,9', '4,9']
        .concat(['4,8', '4,7'])
        .map((id) => [id, HAB])
    const area = await openMap(
        page,
        mapOf('square', legs, [['EZ', ['8,9', '8,8']]]),
    )
    await openResize(page)
    await change(page, { Bottom: '-1' })
    await expect(dialog(page).getByRole('status')).toHaveText(
        '1 object and 1 zone will lose tiles.',
    )
    await expect(dialog(page).getByTestId('losing')).toHaveCount(2)
    await apply(page).click()
    await expectSize(page, 12, 9, 'square')
    await expectTiles(page, 'Hab block', ['2,7', '2,8', '4,7', '4,8'])

    // Each leg is an object of its own now
    await tool(page, 'Select').click()
    const map = await area.boundingBox()
    if (!map) throw new Error('Not on the page')
    const size = Math.min(map.width / 12, map.height / 9)
    await page.mouse.click(
        map.x + (map.width - 12 * size) / 2 + 2.5 * size,
        map.y + (map.height - 9 * size) / 2 + 7.5 * size,
    )
    await expectSays(page, 'Selected Hab block')
    await page.getByRole('application').press('Delete')
    await expectTiles(page, 'Hab block', ['4,7', '4,8'])
})

test('the boxes stop where the map would pass its limits', async ({ page }) => {
    await openMap(page, HEXES)
    await openResize(page)
    // On a phone, so moving focus never has to scroll, which would close the tooltip
    await dialog(page).evaluate((element) => {
        element.scrollTop = element.scrollHeight
    })
    await box(page, 'Top').fill('99')
    await box(page, 'Top').blur()
    await expect(box(page, 'Top')).toHaveValue('40')
    await expectReason(
        page,
        'Increase top',
        "The map can't be taller than 50 rows",
    )
    // The other side counts too
    await box(page, 'Bottom').fill('5')
    await box(page, 'Bottom').blur()
    await expect(box(page, 'Bottom')).toHaveValue('0')
    await box(page, 'Bottom').fill('-60')
    await box(page, 'Bottom').blur()
    await expect(box(page, 'Bottom')).toHaveValue('-49')
    await expect(dialog(page)).toContainText('New size: 12 × 1 hex map')
    await expectReason(page, 'Decrease bottom', 'The map needs at least 1 row')
    await change(page, { Left: '-11' })
    await expectReason(page, 'Decrease left', 'The map needs at least 1 column')
    await expectReason(
        page,
        'Decrease right',
        'The map needs at least 1 column',
    )
    await change(page, { Left: '38' })
    await expectReason(
        page,
        'Increase right',
        "The map can't be wider than 50 columns",
    )

    // Emptied, a box goes back to 0
    await box(page, 'Bottom').fill('')
    await box(page, 'Bottom').blur()
    await expect(box(page, 'Bottom')).toHaveValue('0')
})

test('a number past the limit is never applied by pressing Enter', async ({
    page,
}) => {
    await openMap(page, HEXES)
    await openResize(page)
    await box(page, 'Right').fill('')
    await box(page, 'Right').pressSequentially('99')
    // It waits, with the preview still at the 9 typed first
    await expect(box(page, 'Right')).toHaveValue('99')
    await expect(dialog(page)).toContainText('New size: 21 × 10 hex map')
    await box(page, 'Right').press('Enter')
    await expect(box(page, 'Right')).toHaveValue('38')
    await expect(dialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    await expectSize(page, 12, 10)
})

test('clears the selection, guide and ruler numbers, on undo too', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'the rulers start off on phones')
    const area = await openMap(page, HEXES)
    const guide = page.getByTestId('guide')
    const lit = page
        .getByRole('toolbar', { name: 'Columns' })
        .getByRole('button', { name: /column 4$/ })
    const selection = page.getByTestId('selection')
    async function mark(): Promise<void> {
        await tool(page, 'Guide').click()
        await page.mouse.click(...(await spot(area, 5, 5)))
        await expect(guide).toBeVisible()
        await lit.click()
        await expect(lit).toHaveAttribute('aria-pressed', 'true')
        await tool(page, 'Select').click()
        await page.mouse.click(...(await spot(area, 1, 1)))
        await expect(selection).toHaveCount(1)
    }
    async function expectCleared(): Promise<void> {
        await expect(selection).toHaveCount(0)
        await expect(guide).toHaveCount(0)
        await expect(lit).toHaveAttribute('aria-pressed', 'false')
    }
    await mark()
    await openResize(page)
    // The same size afterwards, but everything has moved down
    await change(page, { Top: '2', Bottom: '-2' })
    await apply(page).click()
    await expect(dialog(page)).toHaveCount(0)
    await expectSays(page, 'Resized to 12 × 10 hex map')
    await expectCleared()

    await tool(page, 'Guide').click()
    await page.mouse.click(...(await spot(area, 5, 5)))
    await expect(guide).toBeVisible()
    await lit.click()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expectSays(page, 'Undid resize')
    await expectCleared()
})

test('fits the whole map again, on undo too', async ({ page }) => {
    const area = await openMap(page, HEXES)
    const zoom = page.getByRole('button', { name: /^\d+%, zoom$/ })
    const fitted = await zoom.innerText()
    await area.focus()
    await page.keyboard.press('+')
    await expect(zoom).not.toHaveText(fitted)
    await openResize(page)
    await change(page, { Bottom: '20' })
    await apply(page).click()
    await expectSize(page, 12, 30)
    const taller = await zoom.innerText()
    expect(parseInt(taller)).toBeLessThan(parseInt(fitted))
    await area.focus()
    await page.keyboard.press('+')
    await expect(zoom).not.toHaveText(taller)
    await page.keyboard.press('ControlOrMeta+z')
    await expectSize(page, 12, 10)
    await expect(zoom).toHaveText(fitted)
})

test('the keyboard cursor stays on a map that got smaller', async ({
    page,
}) => {
    const area = await openMap(page, mapOf('square', TRIANGLE))
    await openResize(page)
    await change(page, { Right: '10' })
    await apply(page).click()
    await expectSize(page, 22, 10, 'square')
    await area.focus()
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight')
    await expectSays(page, /^2\d, \d, empty$/)
    await page.keyboard.press('ControlOrMeta+z')
    await expectSize(page, 12, 10, 'square')
    await page.keyboard.press('ArrowLeft')
    await expectSays(page, /^11, \d, empty$/)
})

test('fits a phone, with the boxes in two rows under the preview', async ({
    page,
}) => {
    for (const width of [390, 320]) {
        await page.setViewportSize({ width, height: 664 })
        await openMap(page, HEXES)
        await openResize(page)
        const picture = await dialog(page)
            .getByTestId('resize-picture')
            .boundingBox()
        const boxes = await Promise.all(
            ['Top', 'Bottom', 'Left', 'Right'].map((side) =>
                box(page, side).boundingBox(),
            ),
        )
        const [top, bottom, left, right] = boxes.map((at) => at?.y ?? 0)
        expect(top).toBeGreaterThan((picture?.y ?? 0) + (picture?.height ?? 0))
        expect(bottom).toBe(top)
        expect(left).toBeGreaterThan(top)
        expect(right).toBe(left)
        const inside = await dialog(page).evaluate(
            (element) => element.scrollWidth <= element.clientWidth,
        )
        expect(inside).toBe(true)
    }
})

for (const [name, viewport] of [
    ['the wide layout', { width: 1280, height: 800 }],
    // Tall enough that the dialog grows instead of scrolling
    ['a tablet', { width: 820, height: 1180 }],
    ['a tall phone', { width: 390, height: 900 }],
] as const) {
    test(`nothing moves when the warnings and the shift choice come and go: ${name}`, async ({
        page,
    }) => {
        await page.setViewportSize(viewport)
        await openMap(page, HEXES)
        await openResize(page)
        // Clicking further down can scroll the dialog on a phone, which isn't the layout moving
        const topOf = async (): Promise<number> => {
            const scrolled = await dialog(page).evaluate((el) => el.scrollTop)
            const at = await box(page, 'Top').boundingBox()
            return Math.round((at?.y ?? 0) + scrolled)
        }
        const warning = dialog(page).getByRole('status')
        const before = await topOf()
        await box(page, 'Right').fill('-1')
        await expect(warning).toHaveText('1 object will lose tiles.')
        expect(await topOf()).toBe(before)

        await box(page, 'Right').fill('0')
        await expect(warning).toBeEmpty()
        expect(await topOf()).toBe(before)

        await box(page, 'Top').fill('1')
        await direction(page, 'Right').click()
        await expect(warning).toContainText('Add 1 column')
        expect(await topOf()).toBe(before)
    })
}

async function centerOf(at: Locator): Promise<[number, number]> {
    const { x, y, width, height } = (await at.boundingBox()) ?? {}
    if (!x || !y || !width || !height) throw new Error('Not on the page')
    return [x + width / 2, y + height / 2]
}

for (const [name, viewport] of [
    ['desktop', { width: 1280, height: 620 }],
    // A window this narrow scrolls, and has a scrollbar that takes up room
    ['a narrow window', { width: 700, height: 600 }],
    ['a phone', { width: 375, height: 667 }],
    ['a small phone', { width: 320, height: 568 }],
] as const) {
    test(`+ and − stay under the pointer, click after click: ${name}`, async ({
        page,
        isMobile,
    }) => {
        await page.setViewportSize(viewport)
        await openMap(page, HEXES)
        await openResize(page)
        const press = (x: number, y: number): Promise<void> =>
            isMobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
        // Scrolled to the end is where a dialog that got shorter would move them
        for (const end of ['start', 'end']) {
            for (const side of ['Top', 'Bottom', 'Left', 'Right']) {
                const button = (verb: string): Locator =>
                    dialog(page).getByRole('button', {
                        name: `${verb} ${side.toLowerCase()}`,
                    })
                await dialog(page).evaluate((element, to) => {
                    element.scrollTop =
                        to === 'start' ? 0 : element.scrollHeight
                }, end)
                await button('Increase').scrollIntoViewIfNeeded()
                const plus = await centerOf(button('Increase'))
                const minus = await centerOf(button('Decrease'))
                for (const value of ['1', '2', '3']) {
                    await press(...plus)
                    await expect(box(page, side)).toHaveValue(value)
                }
                // Through 0 to where the warning shows up
                for (const value of ['2', '1', '0', '-1', '-2']) {
                    await press(...minus)
                    await expect(box(page, side)).toHaveValue(value)
                }
                expect(await centerOf(button('Increase'))).toEqual(plus)
                await change(page, { [side]: '0' })
            }
        }
    })
}

test('+ stays put on a phone when it makes the column line go away', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await openMap(page, HEXES)
    await openResize(page)
    await change(page, { Top: '1' })
    await direction(page, 'Right').click()
    const warning = dialog(page).getByRole('status')
    await expect(warning).toContainText('Add 1 column')
    await dialog(page).evaluate((element) => {
        element.scrollTop = element.scrollHeight
    })
    const plus = dialog(page).getByRole('button', { name: 'Increase right' })
    const before = await centerOf(plus)
    await page.mouse.click(...before)
    await expect(warning).toBeEmpty()
    expect(await centerOf(plus)).toEqual(before)
})

for (const length of [12, 50]) {
    test(`removed tiles have about 3 stripes each, at least 4px apart: ${length} × ${length}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 375, height: 667 })
        await openMap(
            page,
            mapOf('hex', TRIANGLE, [], { cols: length, rows: length }),
        )
        await openResize(page)
        await change(page, { Right: '-4' })
        // Retried, since the dialog is slightly smaller while it opens
        await expect(async () => {
            const [stripes, tile] = await dialog(page)
                .getByTestId('removed')
                .evaluate((element) => {
                    const pattern = element.querySelector('pattern')
                    // Tiles are 100 wide in the drawing
                    const scale = element.closest('svg')?.getScreenCTM()?.a ?? 0
                    return [
                        (pattern?.width.baseVal.value ?? 0) * scale,
                        100 * scale,
                    ]
                })
            // Only the big map's tiles are too small for 3
            const threeAcross = (tile * 0.8) / 3
            expect(threeAcross < 4).toBe(length === 50)
            expect(stripes).toBeCloseTo(Math.max(threeAcross, 4), 1)
        }).toPass({ timeout: 5_000 })
    })
}

test('nothing in the right-hand column moves', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 620 })
    await openMap(page, HEXES)
    await openResize(page)
    const tops = (): Promise<number[]> =>
        Promise.all(
            [
                dialog(page).getByText('New size'),
                dialog(page).getByText('Export size'),
                dialog(page).getByRole('status'),
                apply(page),
            ].map(async (at) => (await at.boundingBox())?.y ?? 0),
        )
    const before = await tops()
    expect(before).toEqual(before.toSorted((a, b) => a - b))

    await change(page, { Top: '1' })
    await direction(page, 'Right').click()
    await expect(dialog(page).getByRole('status')).toContainText('Add 1 column')
    expect(await tops()).toEqual(before)
    // The shift choice sits between the sizes and the warning
    const shift = (await direction(page, 'Right').boundingBox())?.y ?? 0
    expect(shift).toBeGreaterThan(before[1])
    expect(shift).toBeLessThan(before[2])

    await change(page, { Top: '2' })
    await expect(direction(page, 'Right')).toHaveCount(0)
    await expect(dialog(page).getByRole('status')).toBeEmpty()
    expect(await tops()).toEqual(before)
})

test('on a phone, the size and the warnings stay in view with Resize', async ({
    page,
}) => {
    for (const viewport of [
        { width: 375, height: 667 },
        { width: 320, height: 568 },
    ]) {
        await page.setViewportSize(viewport)
        await openMap(page, HEXES)
        await openResize(page)
        await change(page, { Top: '1' })
        await direction(page, 'Right').click()
        const warning = dialog(page).getByRole('status')
        await expect(warning).toContainText('Add 1 column')
        await dialog(page).evaluate((element) => {
            element.scrollTop = 0
        })
        const newSize = dialog(page).getByText('New size: 12 × 11 hex map')
        await expect(newSize).toBeInViewport({ ratio: 1 })
        await expect(warning).toBeInViewport({ ratio: 1 })
        const [size, says, button] = await Promise.all(
            [newSize, warning, apply(page)].map((at) => centerOf(at)),
        )
        expect(size[1]).toBeLessThan(says[1])
        expect(says[1]).toBeLessThan(button[1])

        // The note at the end can still be scrolled clear of the pinned area
        await dialog(page).evaluate((element) => {
            element.scrollTop = element.scrollHeight
        })
        const note = await dialog(page).getByText('An odd number').boundingBox()
        const pinned = await newSize.boundingBox()
        expect((note?.y ?? 0) + (note?.height ?? 0)).toBeLessThan(
            pinned?.y ?? 0,
        )
    }
})

test('on a phone, only the locked button asks for a shift direction', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 667 })
    // Nothing on the half hexes, so the shift cuts nothing
    await openMap(page, mapOf('hex', TRIANGLE))
    await openResize(page)
    const newSize = dialog(page).getByText('New size')
    const before = await centerOf(newSize)
    await dialog(page).getByRole('button', { name: 'Increase top' }).click()
    await expect(apply(page)).toHaveText('Pick left or right first')
    await expect(
        dialog(page).getByRole('button', { name: /^Pick/ }),
    ).toHaveCount(1)
    await expect(dialog(page).getByRole('status')).toBeEmpty()
    expect((await centerOf(newSize))[1]).toBeCloseTo(before[1], 0)

    // The choice is out of view, and only a tap on the button goes to it
    const note = dialog(page).getByText('An odd number')
    const isClear = async (): Promise<boolean> => {
        const [end, pinned] = await Promise.all([
            note.boundingBox(),
            newSize.boundingBox(),
        ])
        return (end?.y ?? 0) + (end?.height ?? 0) < (pinned?.y ?? 0)
    }
    expect(await isClear()).toBe(false)
    const highlight = page.getByTestId('shift-highlight')
    await expect(highlight).toHaveCount(0)
    // At its spot on screen, since a locator's click can scroll the dialog itself
    await page.mouse.click(...(await centerOf(apply(page))))
    await expect(highlight).toHaveCSS('animation-name', 'highlight')
    await expect.poll(isClear).toBe(true)
    await expect(shiftChoice(page)).toBeInViewport({ ratio: 1 })
    await expect(apply(page)).toHaveText('Pick left or right first')

    // The highlight doesn't come back with the choice
    await change(page, { Top: '2' })
    await change(page, { Top: '3' })
    await expect(shiftChoice(page)).toBeVisible()
    await expect(highlight).toHaveCount(0)

    await direction(page, 'Right').click()
    await expect(apply(page)).toHaveText('Resize')
    await expect(dialog(page).getByRole('status')).toBeEmpty()
    await expect(apply(page)).toHaveAttribute('aria-disabled', 'false')
})

test('on a phone, nothing shows through the pinned area', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 600 })
    await openMap(page, HEXES)
    await openResize(page)
    await change(page, { Top: '1' })
    const right = direction(page, 'Right')
    await right.click()
    await right.focus()
    // Puts the focused button right behind Resize
    const [, y] = await centerOf(apply(page))
    const resize = await apply(page).boundingBox()
    const [, from] = await centerOf(right)
    await dialog(page).evaluate((element, by) => {
        element.scrollTop -= by
    }, y - from)
    const [behindX, behindY] = await centerOf(right)
    expect(Math.abs(behindY - y)).toBeLessThan(2)
    expect(behindX).toBeGreaterThan(resize?.x ?? Infinity)
    expect(behindX).toBeLessThan((resize?.x ?? 0) + (resize?.width ?? 0))
    const onTop = await page.evaluate(
        ([atX, atY]) => document.elementFromPoint(atX, atY)?.textContent,
        [behindX, behindY],
    )
    expect(onTop).toBe('Resize')
})

test('on a phone, Resize stays in view while the rest scrolls', async ({
    page,
}) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await openMap(page, HEXES)
    await openResize(page)
    await change(page, { Top: '1' })
    await direction(page, 'Right').click()
    await expect(dialog(page).getByRole('status')).toContainText('Add 1 column')
    for (const end of ['start', 'end']) {
        const gap = await dialog(page).evaluate((element, to) => {
            element.scrollTop = to === 'start' ? 0 : element.scrollHeight
            const last = [...element.querySelectorAll('button')].find(
                ({ textContent }) => textContent === 'Resize',
            )
            const { bottom } = element.getBoundingClientRect()
            return bottom - (last?.getBoundingClientRect().bottom ?? 0)
        }, end)
        expect(gap).toBeCloseTo(16, 0)
        await expect(apply(page)).toBeInViewport({ ratio: 1 })
    }
    await apply(page).click()
    await expectSize(page, 12, 11)
})

test('the preview fills the room it has', async ({ page, isMobile }) => {
    const map = mapOf('hex', [['29,0', CRATES]], [], { cols: 30, rows: 30 })
    const edge = dialog(page).getByTestId('new-edge')
    await page.setViewportSize({ width: 1280, height: 620 })
    await openMap(page, map)
    await openResize(page)
    await change(page, { Right: '-1' })
    await expect
        .poll(async () => (await edge.boundingBox())?.width)
        .toBeGreaterThan(380)
    const overflow = await dialog(page).evaluate(
        (element) => element.scrollHeight - element.clientHeight,
    )
    expect(overflow).toBe(0)

    // A phone's dialog is 295px wide inside. The column being removed takes 10 of them, and desktop
    // Chrome keeps 15 more for a scrollbar
    await page.setViewportSize({ width: 375, height: 667 })
    await expect
        .poll(async () => (await edge.boundingBox())?.width)
        .toBeGreaterThan(isMobile ? 275 : 260)
})

test('has no accessibility violations', async ({ page }) => {
    await openMap(page, HEXES)
    await openResize(page)
    await change(page, { Top: '1' })
    await direction(page, 'Right').click()
    await expect(dialog(page).getByRole('status')).not.toBeEmpty()
    await expectNoAxeViolations(page)
    expect((await savedMap(page)).tiles).toHaveLength(4)
})
