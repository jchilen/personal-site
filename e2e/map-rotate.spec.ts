import { expect, test, type Locator, type Page } from '@playwright/test'
import {
    COLS,
    expectNoAxeViolations,
    expectObjects,
    expectSays,
    hexSpot,
    openMap,
    ROWS,
    savedMap,
    tool,
} from './map-helpers'

// Turning an object that's already on the map, which shows a preview first

const WALL = { color: '#137ece', height: 33, lastNumber: 33, name: 'Wall' }
const BUNKER = { color: '#58c472', height: 2, lastNumber: 2, name: 'Bunker' }

const piece = (
    object: number,
    look: object,
    ids: string[],
    anchor?: string,
): [string, object][] =>
    ids.map((id) => [
        id,
        {
            ...look,
            object,
            stamped: true,
            ...(id === anchor && { anchor: true }),
        },
    ])

const mapWith = (
    tiles: [string, object][],
    zones: [string, string[]][] = [],
): object => ({
    version: 8,
    name: '',
    grid: { kind: 'hex', cols: COLS, rows: ROWS },
    colors: { background: '#000000', grid: '#5b5f66' },
    tiles,
    zones,
    legend: [{ id: 'a', ...WALL, footprint: 1 }],
    customZoneTypes: [],
    zoneStampSizes: {},
})

const LINE = ['4,4', '5,4', '6,4']
const TURNED = ['4,4', '4,5', '5,6']
const wall = piece(1, WALL, LINE, '4,4')
const MID = mapWith(wall, [['EZ', LINE]])
/** Turned, it covers two of the three */
const CROWDED = mapWith([...wall, ...piece(2, BUNKER, ['4,5', '5,5', '5,6'])])
const TOP = ['4,1', '4,2', '4,3', '4,4']
/** Turned halfway, two of its hexes are above the map */
const EDGE = mapWith(piece(1, WALL, TOP, '4,1'))

const button = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })
const preview = (page: Page): Locator => page.getByTestId('rotate-preview')
/** In the panel. Screen readers get more than one of these at once */
const shown = (page: Page, text: string): Locator =>
    page.getByText(text, { exact: true })

/** Selects the object at a hex, and on a phone, opens the drawer with the panel in it */
async function select(
    page: Page,
    area: Locator,
    at: [number, number],
    isMobile: boolean,
): Promise<void> {
    await tool(page, 'Select').click()
    await page.mouse.click(...(await hexSpot(area, ...at)))
    await expectSays(page, 'Selected Wall')
    if (isMobile) await button(page, 'Wall Selected').click()
    await expect(shown(page, '0°')).toBeVisible()
}

test('turning shows a preview, and Apply makes it one undo step', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, MID)
    await select(page, area, [5, 4], isMobile)
    const before = await savedMap(page)
    await button(page, 'Rotate right').click()
    await expect(preview(page)).toBeVisible()
    await expect(shown(page, '60°')).toBeVisible()
    await expect(button(page, 'Copy')).toHaveCount(0)
    await expect(button(page, 'Cut')).toHaveCount(0)
    await expect(page.getByTestId('replaced-edge')).toHaveCount(0)
    await expect(page.getByTestId('beyond-the-map')).toHaveCount(0)
    await expectNoAxeViolations(page)

    // Nothing's changed yet
    await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true')
    expect(await savedMap(page)).toEqual(before)
    await button(page, 'Apply').click()
    await expectSays(page, 'Rotated Wall')
    await expect(preview(page)).toHaveCount(0)
    await expect(shown(page, '0°')).toBeVisible()
    await expect(button(page, 'Copy')).toBeVisible()
    await expectObjects(page, [TURNED])
    const after = await savedMap(page)
    expect(after.zones).toEqual(before.zones)

    if (isMobile) await button(page, 'Close').click()
    await button(page, 'Undo').click()
    await expectSays(page, 'Undid rotate')
    await expectObjects(page, [LINE])
    await button(page, 'Redo').click()
    await expectObjects(page, [TURNED])
})

test('Cancel drops it, and so does turning all the way around', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, MID)
    await select(page, area, [5, 4], isMobile)
    await button(page, 'Rotate left').click()
    await expect(shown(page, '300°')).toBeVisible()
    await button(page, 'Cancel').click()
    await expect(preview(page)).toHaveCount(0)
    await expect(shown(page, '0°')).toBeVisible()
    await expectSays(page, 'Stopped rotating')

    await button(page, 'Rotate left').click()
    await button(page, 'Rotate right').click()
    await expect(preview(page)).toHaveCount(0)
    await expect(button(page, 'Copy')).toBeVisible()
    await expectObjects(page, [LINE])
})

test('R turns it, Enter applies, and Escape or a click elsewhere drops it', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have no keys')
    const area = await openMap(page, MID)
    await select(page, area, [5, 4], isMobile)
    await page.keyboard.press('r')
    await page.keyboard.press('r')
    await expect(shown(page, '120°')).toBeVisible()
    await page.keyboard.press('Shift+R')
    await expect(shown(page, '60°')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(preview(page)).toHaveCount(0)
    await expect(button(page, 'Delete object')).toBeVisible()
    await page.keyboard.press('r')
    await expect(preview(page)).toBeVisible()
    await page.mouse.click(...(await hexSpot(area, 9, 9)))
    await expect(preview(page)).toHaveCount(0)
    await expectObjects(page, [LINE])

    // With focus on the map
    await page.keyboard.press('r')
    await page.keyboard.press('Enter')
    await expectObjects(page, [TURNED])
    // And still on the arrow after clicking it
    await button(page, 'Rotate left').click()
    await expect(preview(page)).toBeVisible()
    await page.keyboard.press('Enter')
    await expectObjects(page, [LINE])
})

test('with only the keyboard, Enter on an arrow turns it again', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have no keys')
    const area = await openMap(page, MID)
    await select(page, area, [5, 4], isMobile)
    await button(page, 'Rotate right').focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await expect(shown(page, '120°')).toBeVisible()
    await button(page, 'Cancel').press('Enter')
    await expect(preview(page)).toHaveCount(0)
    await expect(area).toBeFocused()
    await expectObjects(page, [LINE])
})

test('tiles it would replace have their own outline, and it says whose', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, CROWDED)
    await select(page, area, [5, 4], isMobile)
    await button(page, 'Rotate right').click()
    await expect(shown(page, 'Replaces 2 tiles of Bunker.')).toBeVisible()
    await expect(page.getByTestId('replaced-edge')).toHaveCount(1)
    // One loop around both, and the clear part has the rest of the edge
    const path = page.getByTestId('replaced-edge').locator('path').first()
    await expect(path).toHaveAttribute('d', /^M[^M]*Z$/)
    await expectNoAxeViolations(page)
    await button(page, 'Apply').click()
    await expectObjects(page, [['5,5'], TURNED])
    if (isMobile) await button(page, 'Close').click()
    await button(page, 'Undo').click()
    await expectObjects(page, [LINE, ['4,5', '5,5', '5,6']])
})

test('hexes past the edge come into view, and Apply removes them', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, EDGE)
    await select(page, area, [4, 2], isMobile)
    for (let i = 0; i < 3; i++) await button(page, 'Rotate right').click()
    await expect(
        shown(
            page,
            '2 hexes are off the map. Applying removes them, leaving a 2-hex Wall.',
        ),
    ).toBeVisible()
    const beyond = page.getByTestId('beyond-the-map')
    // Without the width of its dashes, which the locator's own box has too
    const top = (shape: Locator): Promise<number> =>
        shape.evaluate((element) => element.getBoundingClientRect().top)
    await expect
        .poll(async () => (await top(beyond)) >= (await top(area)))
        .toBe(true)
    await button(page, 'Apply').click()
    await expect(beyond).toHaveCount(0)
    await expect.poll(async () => (await savedMap(page)).tiles.length).toBe(2)
    if (isMobile) await button(page, 'Close').click()
    await button(page, 'Undo').click()
    await expectObjects(page, [TOP])
})

test('a round object can’t turn, and only one whole object has the row', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'The same panel as on desktop')
    const area = await openMap(
        page,
        mapWith([
            ...piece(1, { ...WALL, name: undefined }, ['2,2']),
            ...piece(2, BUNKER, ['6,6', '7,6']),
        ]),
    )
    await tool(page, 'Select').click()
    await page.mouse.click(...(await hexSpot(area, 2, 2)))
    const right = button(page, 'Rotate right')
    await expect(right).toHaveAttribute('aria-disabled', 'true')
    await right.hover()
    await expect(page.getByRole('tooltip')).toHaveText(
        'This shape looks the same at every angle',
    )
    await page.keyboard.press('r')
    await expect(preview(page)).toHaveCount(0)

    await page.mouse.click(...(await hexSpot(area, 6, 6)))
    await expect(right).toHaveAttribute('aria-disabled', 'false')
    await page.keyboard.down('Shift')
    await page.mouse.click(...(await hexSpot(area, 2, 2)))
    await page.keyboard.up('Shift')
    await expect(page.getByText('2 objects selected')).toBeVisible()
    await expect(right).toHaveCount(0)
    await page.keyboard.press('r')
    await expect(preview(page)).toHaveCount(0)
})
