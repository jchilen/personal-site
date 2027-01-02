import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
    COLS,
    expectNoAxeViolations,
    expectObjects,
    expectSays,
    hexSpot,
    openMap,
    pickMapAction,
    ROWS,
    savedMap,
    spot,
    tool,
} from './map-helpers'

// Objects that touch and look the same, and are still separate

const CRATES = { color: '#137ece', height: 33, name: 'Crates' }

function mapWith(tiles: string[] = [], kind = 'square') {
    return {
        version: 1,
        grid: { kind, cols: COLS, rows: ROWS },
        tiles: tiles.map((id) => [id, CRATES]),
        zones: [],
        legend: [{ id: 'a', ...CRATES, footprint: 1, flipped: false }],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

/** Two rows that touch, one tile longer on the right each time */
const TWO = {
    ...mapWith(),
    version: 8,
    name: '',
    colors: { background: '#000000', grid: '#5b5f66' },
    tiles: [
        ['2,2', 1],
        ['3,2', 1],
        ['4,2', 2],
        ['5,2', 2],
        ['6,2', 2],
    ].map(([id, object]) => [id, { ...CRATES, lastNumber: 33, object }]),
    legend: [{ id: 'a', ...CRATES, lastNumber: 33, footprint: 1 }],
}
const LEFT = ['2,2', '3,2']
const RIGHT = ['4,2', '5,2', '6,2']

// Not the one on the brush's ghost. The height isn't a number on the rulers
const numbers = (area: Locator): Locator =>
    area
        .locator('text:not([data-testid="ghost"] text)')
        .filter({ hasText: /^33$/ })

async function tap(
    area: Locator,
    ...[col, row]: [number, number]
): Promise<void> {
    await area.click({ position: await within(area, col, row) })
}

async function openSettings(page: Page): Promise<void> {
    const settings = page.getByRole('button', { name: 'Settings' })
    const more = page.getByRole('button', { name: 'More' })
    await expect(settings.or(more)).toBeVisible()
    if (await settings.isVisible()) await settings.click()
    else await pickMapAction(page, 'Settings')
}

async function within(
    area: Locator,
    col: number,
    row: number,
): Promise<{ x: number; y: number }> {
    const [x, y] = await spot(area, col, row)
    const box = await area.boundingBox()
    return { x: x - (box?.x ?? 0), y: y - (box?.y ?? 0) }
}

test('an old map’s touching tiles that look the same are one object', async ({
    page,
}) => {
    const area = await openMap(page, mapWith(['2,2', '3,2', '4,2', '7,2']))
    await expect(numbers(area)).toHaveCount(2)
    await tool(page, 'Select').click()
    await tap(area, 2, 2)
    await expectSays(page, 'Selected Crates')
})

test('stamps side by side are separate objects, and come back that way', async ({
    page,
}) => {
    const area = await openMap(page, mapWith())
    for (const col of [2, 3, 4]) {
        await tap(area, col, 2)
        await expectSays(page, /^Placed Crates/)
    }
    await expectObjects(page, [['2,2'], ['3,2'], ['4,2']])
    await expect(numbers(area)).toHaveCount(3)

    const download = page.waitForEvent('download')
    await pickMapAction(page, 'Download')
    const file = await readFile(await (await download).path())
    expect(JSON.parse(file.toString()).tiles).toHaveLength(3)
    await page.reload()
    await expect(numbers(area)).toHaveCount(3)
    await expectObjects(page, [['2,2'], ['3,2'], ['4,2']])
})

test('erasing the middle of one leaves two, each with its number', async ({
    page,
}) => {
    const area = await openMap(page, TWO)
    await tool(page, 'Erase').click()
    await expect(
        page.getByRole('radiogroup', { name: 'Eraser size' }),
    ).toBeVisible()
    // The right one's number is on its middle tile. On a phone, the sizes move the whole map up
    const number = await numbers(area).nth(1).boundingBox()
    if (!number) throw new Error('Not on the page')
    await page.mouse.click(
        number.x + number.width / 2,
        number.y + number.height / 2,
    )
    await expectObjects(page, [LEFT, ['4,2'], ['6,2']])
    await expect(numbers(area)).toHaveCount(3)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expectObjects(page, [LEFT, RIGHT])
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await expectObjects(page, [LEFT, ['4,2'], ['6,2']])
})

test('two that touch have a line between them, until one is erased', async ({
    page,
}) => {
    const area = await openMap(page, TWO)
    const line = area.getByTestId('touching-lines')
    // The left side of tile (4, 2)
    await expect(line).toHaveAttribute('d', /^M400 [23]00L400 [23]00$/)
    await tool(page, 'Erase').click()
    await expect(
        page.getByRole('radiogroup', { name: 'Eraser size' }),
    ).toBeVisible()
    const number = await numbers(area).first().boundingBox()
    if (!number) throw new Error('Not on the page')
    // Its number is on its left tile, so this leaves the one beside the line
    const [x, y] = [number.x + number.width / 2, number.y + number.height / 2]
    await page.mouse.click(x, y)
    await expectObjects(page, [['3,2'], RIGHT])
    await expect(line).toHaveAttribute('d', /^M400/)
    const other = await numbers(area).first().boundingBox()
    if (!other) throw new Error('Not on the page')
    await page.mouse.click(other.x + other.width / 2, y)
    await expectObjects(page, [RIGHT])
    await expect(line).toHaveAttribute('d', '')
})

test('the merge setting is remembered, and changes nothing that’s already there', async ({
    page,
}) => {
    const area = await openMap(page, TWO)
    const choices = page.getByRole('radiogroup', {
        name: 'Merge touching objects',
    })
    await openSettings(page)
    await expect(choices).toHaveAccessibleDescription(
        "Default: Draw merges, Stamp doesn't.",
    )
    await expect(choices.getByRole('radio', { name: 'Default' })).toBeChecked()
    for (const name of ['On everywhere', 'Off everywhere', 'On everywhere']) {
        await choices.getByRole('radio', { name }).click()
        await expect(choices.getByRole('radio', { name })).toBeChecked()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(numbers(area)).toHaveCount(2)
        await openSettings(page)
    }
    await page.reload()
    await expect(numbers(area)).toHaveCount(2)
    await openSettings(page)
    await expect(
        choices.getByRole('radio', { name: 'On everywhere' }),
    ).toBeChecked()
})

test.describe('with a mouse and keyboard', () => {
    test.beforeEach(({ isMobile }) => {
        test.skip(isMobile, 'needs a mouse')
    })

    test('each one is selected and deleted on its own', async ({ page }) => {
        const area = await openMap(page, TWO)
        await expect(numbers(area)).toHaveCount(2)
        await tool(page, 'Select').click()
        await tap(area, 3, 2)
        await page.keyboard.press('Delete')
        await expectObjects(page, [RIGHT])
        await expect(numbers(area)).toHaveCount(1)
        await page.keyboard.press('Control+z')
        await expectObjects(page, [LEFT, RIGHT])
        await expect(numbers(area)).toHaveCount(2)
    })

    test('one Draw stroke joins both, and undo separates them again', async ({
        page,
    }) => {
        const area = await openMap(page, TWO)
        await tool(page, 'Draw').click()
        await page.mouse.move(...(await spot(area, 3, 3)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 4, 3)), { steps: 4 })
        await page.mouse.up()
        await expectObjects(page, [[...LEFT, ...RIGHT, '3,3', '4,3']])
        await expect(numbers(area)).toHaveCount(1)
        await page.keyboard.press('Control+z')
        await expectObjects(page, [LEFT, RIGHT])
    })

    test('copying one copies only its tiles, and the copy stays separate', async ({
        page,
    }) => {
        const area = await openMap(page, TWO)
        await tool(page, 'Select').click()
        await tap(area, 2, 2)
        await page.keyboard.press('ControlOrMeta+c')
        // Right under both
        await tap(area, 3, 3)
        await expect
            .poll(async () => (await savedMap(page)).tiles.length)
            .toBe(7)
        await expect(numbers(area)).toHaveCount(3)
        await page.keyboard.press('Control+z')
        await expectObjects(page, [LEFT, RIGHT])
    })

    test('dragging one next to another keeps them apart, and only it moves', async ({
        page,
    }) => {
        const area = await openMap(page, TWO)
        await tool(page, 'Select').click()
        await tap(area, 2, 2)
        await page.mouse.move(...(await spot(area, 2, 2)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 4, 3)), { steps: 5 })
        await page.mouse.up()
        await expectObjects(page, [['4,3', '5,3'], RIGHT])
        // It's still one thing that can be moved again
        await page.mouse.move(...(await spot(area, 4, 3)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 4, 6)), { steps: 5 })
        await page.mouse.up()
        await expectObjects(page, [['4,6', '5,6'], RIGHT])
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+z')
        await expectObjects(page, [LEFT, RIGHT])
    })

    test('a box selects each, and the right-click list has only the one there', async ({
        page,
    }) => {
        const area = await openMap(page, TWO)
        await tool(page, 'Select').click()
        await page.mouse.move(...(await spot(area, 3, 1)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 4, 2)), { steps: 5 })
        await page.mouse.up()
        await expectSays(page, 'Selected 2 objects')
        await page.keyboard.press('Escape')
        await page.mouse.click(...(await spot(area, 6, 2)), { button: 'right' })
        await expect(
            page.getByRole('menuitem', { name: 'Crates', exact: true }),
        ).toHaveCount(1)
    })

    test('the landing outline warns before taking tiles from one', async ({
        page,
    }) => {
        const area = await openMap(page, TWO)
        const landing = page.getByTestId('landing')
        await page.mouse.move(...(await spot(area, 2, 2)))
        await expect(landing).toHaveAttribute('data-replaces', 'true')
        await page.mouse.move(...(await spot(area, 2, 3)))
        await expect(landing).not.toHaveAttribute('data-replaces')
        // Draw joins it instead
        await tool(page, 'Draw').click()
        await page.mouse.move(...(await spot(area, 2, 2)))
        await expect(landing).toBeVisible()
        await expect(landing).not.toHaveAttribute('data-replaces')
    })

    test('Draw joins drawn objects, and stays out of stamped and moved ones', async ({
        page,
    }) => {
        const area = await openMap(page, mapWith())
        async function draw(
            from: [number, number],
            to: [number, number],
        ): Promise<void> {
            await tool(page, 'Draw').click()
            await page.mouse.move(...(await spot(area, ...from)))
            await page.mouse.down()
            await page.mouse.move(...(await spot(area, ...to)), { steps: 4 })
            await page.mouse.up()
        }
        // Between two stamps
        await tap(area, 2, 2)
        await tap(area, 5, 2)
        await draw([3, 2], [4, 2])
        const row = [['2,2'], ['3,2', '4,2'], ['5,2']]
        await expectObjects(page, row)
        await expect(numbers(area)).toHaveCount(3)
        await expect(area.getByTestId('touching-lines')).toHaveAttribute(
            'd',
            /M.*M/,
        )
        // Under all three, it joins the one that was drawn. That's the same after loading it
        await page.reload()
        await draw([2, 3], [5, 3])
        await expectObjects(page, [
            ['2,2'],
            ['3,2', '4,2', '2,3', '3,3', '4,3', '5,3'],
            ['5,2'],
        ])
        await page.keyboard.press('Control+z')
        await expectObjects(page, row)

        // Once the drawn one is moved, it's left alone too
        await tool(page, 'Select').click()
        await tap(area, 3, 2)
        await page.mouse.move(...(await spot(area, 3, 2)))
        await page.mouse.down()
        await page.mouse.move(...(await spot(area, 3, 5)), { steps: 5 })
        await page.mouse.up()
        await expectSays(page, 'Moved Crates')
        await draw([3, 6], [4, 6])
        await expectObjects(page, [
            ['2,2'],
            ['5,2'],
            ['3,5', '4,5'],
            ['3,6', '4,6'],
        ])
    })

    for (const [choice, { draw, stamp, paste, move }] of [
        ['Default', { draw: 1, stamp: 2, paste: 2, move: 2 }],
        ['On everywhere', { draw: 1, stamp: 1, paste: 1, move: 1 }],
        ['Off everywhere', { draw: 2, stamp: 2, paste: 2, move: 2 }],
    ] as const) {
        test(`Merge touching objects, ${choice}`, async ({ page }) => {
            const area = await openMap(page, mapWith(['2,2', '3,2', '8,8']))
            await page.getByRole('button', { name: 'Settings' }).click()
            await page
                .getByRole('radiogroup', { name: 'Merge touching objects' })
                .getByRole('radio', { name: choice })
                .click()
            await page.keyboard.press('Escape')
            await expect(page.getByRole('dialog')).toHaveCount(0)
            // Counts the objects in the corner, then takes the last change back
            async function expectCount(count: number): Promise<void> {
                await expect(numbers(area)).toHaveCount(count)
                await page.keyboard.press('Control+z')
                await expect(numbers(area)).toHaveCount(2)
            }

            await tool(page, 'Draw').click()
            await page.mouse.move(...(await spot(area, 2, 3)))
            await page.mouse.down()
            await page.mouse.move(...(await spot(area, 3, 3)), { steps: 4 })
            await page.mouse.up()
            await expectSays(page, 'Drew 2 tiles')
            await expectCount(1 + draw)

            await tool(page, 'Stamp').click()
            await tap(area, 4, 2)
            await expectSays(page, 'Placed Crates')
            await expectCount(1 + stamp)

            await tool(page, 'Select').click()
            await tap(area, 8, 8)
            await page.keyboard.press('ControlOrMeta+c')
            await tap(area, 2, 1)
            await expectSays(page, 'Placed Crates')
            await expectCount(1 + paste)

            await page.keyboard.press('Escape')
            await tap(area, 8, 8)
            await page.mouse.move(...(await spot(area, 8, 8)))
            await page.mouse.down()
            await page.mouse.move(...(await spot(area, 1, 2)), { steps: 5 })
            await page.mouse.up()
            await expectSays(page, 'Moved Crates')
            await expectCount(move)
        })
    }

    test('hexes work the same way', async ({ page }) => {
        const area = await openMap(page, mapWith([], 'hex'))
        for (const [col, row] of [
            [3, 3],
            [4, 3],
            [3, 4],
        ]) {
            await page.mouse.click(...(await hexSpot(area, col, row)))
        }
        await expectObjects(page, [['3,3'], ['4,3'], ['3,4']])
        await expect(numbers(area)).toHaveCount(3)
    })
})

test.describe('borders', () => {
    const choice = (page: Page, group: string, name: string): Locator =>
        page
            .getByRole('radiogroup', { name: group, exact: true })
            .getByRole('radio', { name, exact: true })
    const borderColorButton = (page: Page): Locator =>
        page.getByRole('button', { name: /, border color$/ })
    const border = (area: Locator): Locator =>
        area.locator(
            '[data-testid="object-border"]:not([data-testid="ghost"] *)',
        )

    async function openSelected(page: Page, isMobile: boolean): Promise<void> {
        if (!isMobile) return
        await page.getByRole('button', { name: 'Crates Objects' }).click()
        await page.getByRole('tab', { name: 'Selected' }).click()
    }

    test('a type’s border goes on what it stamps, and is saved with both', async ({
        page,
        isMobile,
    }) => {
        const area = await openMap(page, mapWith())
        await openSelected(page, isMobile)
        await expect(choice(page, 'Border', 'No border')).toBeChecked()
        await expect(borderColorButton(page)).toHaveCount(0)
        const styles = page.getByRole('radiogroup', {
            name: 'Border',
            exact: true,
        })
        for (const [i, name] of [
            'No border',
            'Double',
            'Solid',
            'Dashed',
        ].entries())
            await expect(styles.getByRole('radio').nth(i)).toHaveAccessibleName(
                name,
            )
        await choice(page, 'Border', 'Double').click()
        await expect(choice(page, 'Border', 'Double')).toBeChecked()
        await expect(choice(page, 'Border thickness', 'Medium')).toBeChecked()
        // Half as bright as the object's #137ece
        await expect(borderColorButton(page)).toHaveAccessibleName(
            '#0a3f67, border color',
        )
        await choice(page, 'Border thickness', 'Large').click()
        await expect(choice(page, 'Border thickness', 'Large')).toBeChecked()
        await expectNoAxeViolations(page)
        if (isMobile) {
            await page.getByRole('button', { name: 'Close' }).click()
            await expect(page.getByRole('dialog')).toHaveCount(0)
        }
        await tap(area, 3, 2)
        await expect(border(area).locator('path')).toHaveCount(2)
        const look = { style: 'double', thickness: 'L' }
        await expect
            .poll(async () => (await savedMap(page)).tiles)
            .toMatchObject([['3,2', { border: look }]])
        expect((await savedMap(page)).legend).toMatchObject([{ border: look }])
        await page.reload()
        await expect(border(area).locator('path')).toHaveCount(2)
    })

    test('a selected object’s border changes only that one, a step at a time', async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, 'The same controls as above')
        const area = await openMap(page, TWO)
        await tool(page, 'Select').click()
        await tap(area, 2, 2)
        await choice(page, 'Border', 'Solid').click()
        await expect(border(area)).toHaveCount(1)
        await choice(page, 'Border', 'Dashed').click()
        await expect(border(area).locator('path')).toHaveAttribute(
            'stroke-dasharray',
            /\d/,
        )
        await borderColorButton(page).click()
        const hex = page
            .getByRole('dialog', { name: 'Border color' })
            .getByRole('textbox', { name: 'Hex' })
        await hex.fill('#ffffff')
        await hex.press('Enter')
        await page.keyboard.press('Escape')
        await expect(border(area)).toHaveAttribute('stroke', '#ffffff')
        // Still one object, with the other one beside it untouched
        await expectObjects(page, [LEFT, RIGHT])
        await expect(numbers(area)).toHaveCount(2)

        const undo = page.getByRole('button', { name: 'Undo', exact: true })
        await undo.click()
        await expect(border(area)).not.toHaveAttribute('stroke', '#ffffff')
        await undo.click()
        await expect(choice(page, 'Border', 'Solid')).toBeChecked()
        await undo.click()
        await expect(choice(page, 'Border', 'No border')).toBeChecked()
        await expect(border(area)).toHaveCount(0)
    })
})

test.describe('the Merge button', () => {
    const merge = (page: Page): Locator =>
        page.getByRole('button', { name: 'Merge', exact: true })
    const undo = (page: Page): Locator =>
        page.getByRole('button', { name: 'Undo', exact: true })

    /** TWO, with a third object that touches nothing, and the right one changed */
    const withRight = (changes: object) => ({
        ...TWO,
        tiles: [
            ...TWO.tiles.map(([id, tile]) =>
                RIGHT.includes(String(id))
                    ? [id, Object.assign({}, tile, changes)]
                    : [id, tile],
            ),
            ['8,8', { ...CRATES, lastNumber: 33, object: 3 }],
        ],
        zones: [['EZ', ['2,2', '4,2']]],
    })

    /** Selects what's at each tile, with the Selected panel in view */
    async function select(
        page: Page,
        area: Locator,
        isMobile: boolean,
        ...spots: [number, number][]
    ): Promise<void> {
        await tool(page, 'Select').click()
        const [first, ...others] = spots
        await tap(area, ...first)
        if (!isMobile) {
            for (const [col, row] of others)
                await area.click({
                    position: await within(area, col, row),
                    modifiers: ['Shift'],
                })
            return
        }
        const drawer = page.getByRole('button', { name: / Selected$/ })
        await drawer.click()
        await page.getByRole('button', { name: 'Add to selection' }).click()
        await page.getByRole('button', { name: 'Close' }).click()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        for (const spot of others) await tap(area, ...spot)
        await drawer.click()
    }

    test('joins matching objects into one that’s stamped, and undo splits it', async ({
        page,
        isMobile,
    }) => {
        const area = await openMap(page, withRight({}))
        await select(page, area, isMobile, [3, 2], [5, 2])
        await expect(merge(page)).toBeVisible()
        await expectNoAxeViolations(page)
        if (!isMobile) {
            // They all fit in the panel at its narrowest
            await page.setViewportSize({ width: 1280, height: 800 })
            for (const name of ['Copy', 'Merge'])
                await expect(
                    page.getByRole('button', { name, exact: true }),
                ).toBeInViewport({ ratio: 1 })
        }
        await merge(page).click()
        const both = [...LEFT, ...RIGHT]
        await expectObjects(page, [both, ['8,8']])
        await expectSays(page, 'Merged 2 objects')
        await expect(merge(page)).toHaveCount(0)
        await expect(
            page.getByRole('button', { name: 'Delete object' }),
        ).toBeVisible()
        const { tiles, zones } = await savedMap(page)
        expect(
            tiles.filter(([, tile]) => 'stamped' in tile).map(([id]) => id),
        ).toHaveLength(both.length)
        expect(zones).toEqual([['EZ', ['2,2', '4,2']]])

        await undo(page).click()
        await expectObjects(page, [LEFT, RIGHT, ['8,8']])
        // Both are selected again
        await expect(merge(page)).toBeVisible()
    })

    for (const [changes, reason] of [
        [
            { border: { style: 'solid', thickness: 'S' } },
            'Objects must have the same color, opacity, height, and border',
        ],
        [{ name: 'Wall' }, 'Objects must have the same name'],
    ] as const)
        test(`is locked with "${reason}"`, async ({ page, isMobile }) => {
            const area = await openMap(page, withRight(changes))
            await select(page, area, isMobile, [3, 2], [5, 2])
            await expect(merge(page)).toHaveAttribute('aria-disabled', 'true')
            // Touch screens never show tooltips
            if (!isMobile) {
                await merge(page).hover()
                await expect(page.getByRole('tooltip')).toHaveText(reason)
            }
            await merge(page).scrollIntoViewIfNeeded()
            await merge(page).click({ force: true })
            await expect(page.getByText('2 objects selected')).toBeVisible()
            await expectObjects(page, [LEFT, RIGHT, ['8,8']])
        })

    test('is only there when the selected objects all touch', async ({
        page,
        isMobile,
    }) => {
        test.skip(isMobile, 'The same selection as above')
        const area = await openMap(page, withRight({}))
        await select(page, area, isMobile, [3, 2])
        await expect(page.getByRole('button', { name: 'Copy' })).toBeVisible()
        await expect(merge(page)).toHaveCount(0)
        const add = async (col: number, row: number): Promise<void> =>
            area.click({
                position: await within(area, col, row),
                modifiers: ['Shift'],
            })
        await add(8, 8)
        await expect(page.getByText('2 objects selected')).toBeVisible()
        await expect(merge(page)).toHaveCount(0)
        await add(5, 2)
        await expect(page.getByText('3 objects selected')).toBeVisible()
        await expect(merge(page)).toHaveCount(0)
        await add(8, 8)
        await merge(page).hover()
        await expect(
            page.getByRole('tooltip', { name: 'Merge into one object' }),
        ).toBeVisible()
    })
})
