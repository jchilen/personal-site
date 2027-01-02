import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
    brush,
    COLS,
    expectNoAxeViolations,
    expectObjects,
    expectSays,
    hexSpot,
    openMap,
    ROWS,
    savedMap,
    spot,
    tool,
} from './map-helpers'

// Footprints of someone's own, and where they end up

const WALL = { color: '#137ece', height: 33, lastNumber: 33, name: 'Wall' }

function mapWith(type: object = {}, kind = 'hex') {
    return {
        version: 8,
        name: '',
        grid: { kind, cols: COLS, rows: ROWS },
        colors: { background: '#000000', grid: '#5b5f66' },
        tiles: [],
        zones: [],
        legend: [{ id: 'a', ...WALL, footprint: 1, ...type }],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

const button = (page: Page, name: string): Locator =>
    page.getByRole('button', { name, exact: true })
const footprint = (page: Page, name: string): Locator =>
    page
        .getByRole('radiogroup', { name: 'Footprint' })
        .getByRole('radio', { name, exact: true })
const editor = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Custom footprint' })
const tile = (page: Page, name: string): Locator =>
    editor(page).getByRole('checkbox', { name })
const use = (page: Page): Locator => button(page, 'Use this shape')

/** On a phone, the panel is in the drawer */
async function openSelected(page: Page, isMobile: boolean): Promise<void> {
    if (!isMobile) return
    await button(page, 'Wall Objects').click()
    await page.getByRole('tab', { name: 'Selected' }).click()
}

async function closeDrawer(page: Page, isMobile: boolean): Promise<void> {
    if (!isMobile) return
    await button(page, 'Close').click()
    await expect(
        page.getByRole('dialog', { name: 'Brush and selection' }),
    ).toHaveCount(0)
}

test('a shape of your own can be drawn, stamped, and changed', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, mapWith())
    await openSelected(page, isMobile)
    await footprint(page, 'Draw your own shape').click()
    await expect(editor(page)).toHaveAccessibleDescription(
        'Click hexes to add or remove them. The dot is where Stamp places the shape.',
    )
    await expect(editor(page).getByRole('checkbox')).toHaveCount(37)
    await expect(editor(page)).toContainText('1 hex')
    await expect(
        tile(page, 'Row 4, hex 4, where Stamp places it'),
    ).toBeChecked()

    // The two to the right, and one below
    await tile(page, 'Row 4, hex 5').click()
    await tile(page, 'Row 4, hex 6').click()
    await tile(page, 'Row 5, hex 4').click()
    await expect(editor(page)).toContainText('4 hexes')
    await expectNoAxeViolations(page)
    await use(page).click()
    await expect(editor(page)).toHaveCount(0)
    await expect(footprint(page, 'Edit custom shape')).toBeChecked()
    await expect(footprint(page, 'Edit custom shape')).toBeFocused()

    await closeDrawer(page, isMobile)
    await page.mouse.click(...(await hexSpot(area, 4, 4)))
    await expectObjects(page, [['4,4', '5,4', '6,4', '4,5']])
    // Its number is on the anchor, not on the thickest part
    const number = area
        .locator('text:not([data-testid="ghost"] text)')
        .filter({ hasText: /^33$/ })
    const box = await number.boundingBox()
    const [x, y] = await hexSpot(area, 4, 4)
    expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo(x, -0.5)
    expect((box?.y ?? 0) + (box?.height ?? 0) / 2).toBeCloseTo(y, -0.5)

    // Drawing it was one step, and so was the stamp
    await page.reload()
    await expect(number).toHaveCount(1)
    await openSelected(page, isMobile)
    await footprint(page, 'Edit custom shape').click()
    await expect(editor(page)).toContainText('4 hexes')
    await tile(page, 'Row 4, hex 6').click()
    await use(page).click()
    await expect
        .poll(async () => (await savedMap(page)).legend)
        .toEqual([
            {
                id: 'a',
                ...WALL,
                footprint: 'custom',
                shape: { kind: 'hex', cells: ['0,0', '1,0', '0,1'] },
            },
        ])
})

test('a shape has to have a tile, and be in one piece', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapWith({}, 'square'))
    await openSelected(page, isMobile)
    await footprint(page, 'Draw your own shape').click()
    await expect(editor(page).getByRole('checkbox')).toHaveCount(49)
    await tile(page, 'Row 4, square 4').click()
    await expect(editor(page)).toContainText('0 squares')
    await expect(use(page)).toHaveAttribute('aria-disabled', 'true')
    await use(page).click({ force: true })
    await expect(editor(page)).toBeVisible()
    if (!isMobile) {
        await page.mouse.move(0, 0)
        await use(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            'Pick at least one square',
        )
    }

    // These only touch at a corner
    await tile(page, 'Row 4, square 5').click()
    await tile(page, 'Row 5, square 4').click()
    await expect(use(page)).toHaveAttribute('aria-disabled', 'true')
    if (!isMobile) {
        await use(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            'All squares must connect',
        )
    }
    await tile(page, 'Row 5, square 5').click()
    await expect(use(page)).toHaveAttribute('aria-disabled', 'false')
    await use(page).click()
    await expect(footprint(page, 'Edit custom shape')).toBeChecked()
})

test('the editor works from the keyboard, and Escape changes nothing', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have no keys')
    await openMap(page, mapWith())
    await footprint(page, 'Draw your own shape').press('Enter')
    await expect(tile(page, 'Row 4, hex 4')).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Space')
    await expect(tile(page, 'Row 4, hex 5')).toBeChecked()
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Enter')
    await expect(editor(page)).toContainText('3 hexes')
    await page.keyboard.press('Escape')
    await expect(editor(page)).toHaveCount(0)
    await expect(footprint(page, 'Draw your own shape')).toBeFocused()
    await expect(footprint(page, '1 hex')).toBeChecked()
    await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true')
})

test('picking another footprint keeps the shape for later', async ({
    page,
    isMobile,
}) => {
    const shape = { kind: 'hex', cells: ['0,0', '1,0'] }
    await openMap(page, mapWith({ footprint: 'custom', shape }))
    await openSelected(page, isMobile)
    await expect(footprint(page, 'Edit custom shape')).toBeChecked()
    await footprint(page, '7 hexes').click()
    await expect(footprint(page, '7 hexes')).toBeChecked()
    await footprint(page, 'Edit custom shape').click()
    await expect(editor(page)).toContainText('2 hexes')
    await use(page).click()
    await expect(footprint(page, 'Edit custom shape')).toBeChecked()
    await closeDrawer(page, isMobile)
    await button(page, 'Undo').click()
    await expectSays(page, /^Undid object type change/)
    await openSelected(page, isMobile)
    await expect(footprint(page, '7 hexes')).toBeChecked()
})

test('a hex shape on a square map is one square, until one is drawn', async ({
    page,
    isMobile,
}) => {
    const shape = { kind: 'hex', cells: ['0,0', '1,0'] }
    const area = await openMap(
        page,
        mapWith({ footprint: 'custom', shape }, 'square'),
    )
    await page.mouse.click(...(await spot(area, 3, 3)))
    await expectObjects(page, [['3,3']])
    await openSelected(page, isMobile)
    await expect(footprint(page, '1 square')).toBeChecked()
    await expect(footprint(page, 'Draw your own shape')).toBeVisible()
})

test('a shape goes along in an object types file', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'The same file as on desktop')
    const shape = { kind: 'hex', cells: ['0,0', '1,0'] }
    await openMap(page, mapWith({ footprint: 'custom', shape }))
    const download = page.waitForEvent('download')
    await button(page, 'Download object types').click()
    const path = await (await download).path()
    const text = (await readFile(path)).toString()
    expect(JSON.parse(text)).toEqual({
        kind: 'object-types',
        version: 4,
        types: [{ ...WALL, footprint: 'custom', shape }],
    })
    await page.getByRole('radio', { name: 'Wall' }).press('Delete')
    await expect(page.getByRole('radio', { name: 'Wall' })).toHaveCount(0)
    const chooser = page.waitForEvent('filechooser')
    await button(page, 'Upload object types').click()
    await (await chooser).setFiles(path)
    await expect(
        page.getByRole('radio', { name: 'Wall', exact: false }),
    ).toContainText('2 hexes')
})

/** One bent object, with its number on its second tile */
const BENT_IDS = ['4,4', '5,4', '6,4', '6,5']
const BUNKER = {
    color: '#e66e6a80',
    height: 33,
    lastNumber: 33,
    name: 'Bunker',
    border: { style: 'solid', thickness: 'L' },
}
const withBunker = (type: object = {}): object => ({
    ...mapWith(type),
    tiles: BENT_IDS.map((id) => [
        id,
        {
            ...BUNKER,
            object: 1,
            stamped: true,
            ...(id === '5,4' && { anchor: true }),
        },
    ]),
})
const ADDED = {
    id: expect.any(String),
    ...BUNKER,
    name: 'Custom 1',
    footprint: 'custom',
    shape: { kind: 'hex', cells: ['-1,0', '0,0', '1,0', '1,1'] },
}
const addButton = (page: Page): Locator => button(page, 'Add custom object')

async function selectBunker(page: Page, area: Locator): Promise<void> {
    await tool(page, 'Select').click()
    await page.mouse.click(...(await hexSpot(area, 5, 4)))
    await expectSays(page, 'Selected Bunker')
}

test('an object on the map can become a type, ready to stamp', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, withBunker())
    await selectBunker(page, area)
    if (isMobile) await button(page, 'Bunker Selected').click()
    else {
        await addButton(page).hover()
        await expect(page.getByRole('tooltip')).toHaveText(
            'Add this shape to Objects',
        )
    }
    await addButton(page).click()
    await expectSays(page, 'Added Custom 1')
    await expect(
        page.getByRole('textbox', { name: 'Name', exact: true }),
    ).toHaveValue('Custom 1')
    await expect(footprint(page, 'Edit custom shape')).toBeChecked()
    await expect
        .poll(async () => (await savedMap(page)).legend.at(-1))
        .toEqual(ADDED)
    await closeDrawer(page, isMobile)
    await expect(tool(page, 'Stamp')).toHaveAttribute('aria-pressed', 'true')
    await page.mouse.click(...(await hexSpot(area, 3, 8)))
    await expectObjects(page, [BENT_IDS, ['2,8', '3,8', '4,8', '4,9']])

    // Now it's like a type that's there
    await selectBunker(page, area)
    if (isMobile) await button(page, 'Bunker Selected').click()
    await expect(page.getByText('Matches Custom 1')).toBeVisible()
    await expect(addButton(page)).toHaveCount(0)
    await closeDrawer(page, isMobile)

    await button(page, 'Undo').click()
    await expectSays(page, 'Undid stamp')
    await button(page, 'Undo').click()
    await expectSays(page, 'Undid object type change')
    await expect.poll(async () => (await savedMap(page)).legend.length).toBe(1)
})

test('only one whole object can become a type', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The same panel as on desktop')
    const area = await openMap(page, withBunker())
    await selectBunker(page, area)
    await expect(addButton(page)).toBeVisible()
    await page.mouse.dblclick(...(await hexSpot(area, 6, 4)))
    await expect(page.getByText('1 tile selected')).toBeVisible()
    await expect(addButton(page)).toHaveCount(0)
})

test('a selected object dragged into Objects becomes a type, and stays put', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have the button')
    const area = await openMap(page, withBunker())
    await selectBunker(page, area)
    const drop = page.getByTestId('drop-area')
    const wall = await page.getByRole('radio', { name: 'Wall' }).boundingBox()
    if (!wall) throw new Error('Not on the page')
    const overObjects = [wall.x + wall.width / 2, wall.y + 5] as const

    // Escape stops it
    await page.mouse.move(...(await hexSpot(area, 5, 4)))
    await page.mouse.down()
    await page.mouse.move(...overObjects, { steps: 5 })
    await expect(drop).toContainText('Drop to add as an object type')
    await expect(drop).toContainText('4 hexes')
    await page.keyboard.press('Escape')
    await expect(drop).toHaveCount(0)
    await page.mouse.up()
    expect((await savedMap(page)).legend).toHaveLength(1)

    // So does going back to the map, where it's an ordinary move again
    await page.mouse.move(...(await hexSpot(area, 5, 4)))
    await page.mouse.down()
    await page.mouse.move(...overObjects, { steps: 5 })
    await expect(drop).toBeVisible()
    await page.mouse.move(...(await hexSpot(area, 5, 4)), { steps: 5 })
    await expect(drop).toHaveCount(0)
    await page.mouse.move(...overObjects, { steps: 5 })
    await page.mouse.up()
    await expectSays(page, 'Added Custom 1')
    await expect(drop).toHaveCount(0)
    await expect
        .poll(async () => (await savedMap(page)).legend.at(-1))
        .toEqual(ADDED)
    await expectObjects(page, [BENT_IDS])
    await expect(tool(page, 'Stamp')).toHaveAttribute('aria-pressed', 'true')
    await button(page, 'Undo').click()
    await expect.poll(async () => (await savedMap(page)).legend.length).toBe(1)
    await expect(button(page, 'Undo')).toHaveAttribute('aria-disabled', 'true')
})

test('an object that’s a type already can’t be dropped as another', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have the button')
    // The same bend, turned halfway around
    const shape = { kind: 'hex', cells: ['0,0', '0,1', '1,1', '2,1'] }
    const area = await openMap(
        page,
        withBunker({ ...BUNKER, name: 'Hook', footprint: 'custom', shape }),
    )
    await selectBunker(page, area)
    await expect(page.getByText('Matches Hook')).toBeVisible()
    const hook = await page.getByRole('radio', { name: 'Hook' }).boundingBox()
    if (!hook) throw new Error('Not on the page')
    await page.mouse.move(...(await hexSpot(area, 5, 4)))
    await page.mouse.down()
    await page.mouse.move(hook.x + 30, hook.y + 5, { steps: 5 })
    await expect(page.getByTestId('drop-area')).toContainText('Matches Hook')
    await page.mouse.up()
    await expect(page.getByTestId('drop-area')).toHaveCount(0)
    expect((await savedMap(page)).legend).toHaveLength(1)
})

const HOOK = { kind: 'hex', cells: ['0,0', '1,0', '2,0', '0,1'] }
const withHook = (type: object = {}, kind = 'hex'): object =>
    mapWith({ footprint: 'custom', shape: HOOK, ...type }, kind)
const rotation = async (page: Page): Promise<number | undefined> =>
    (await savedMap(page)).legend[0].rotation

test('Rotate turns the footprint, one undo step at a time', async ({
    page,
    isMobile,
}) => {
    const area = await openMap(page, withHook())
    await openSelected(page, isMobile)
    await expect(page.getByText('0°', { exact: true })).toBeVisible()
    await button(page, 'Rotate right').click()
    await button(page, 'Rotate right').click()
    await expect(page.getByText('120°', { exact: true })).toBeVisible()
    await expectSays(page, 'Rotated to 120°')
    await button(page, 'Rotate left').click()
    await expect(page.getByText('60°', { exact: true })).toBeVisible()
    await expectNoAxeViolations(page)
    await closeDrawer(page, isMobile)
    await page.mouse.click(...(await hexSpot(area, 5, 4)))
    await expectObjects(page, [['5,4', '5,5', '6,6', '4,5']])

    // It's still turned after a reload
    await page.reload()
    await expect.poll(() => rotation(page)).toBe(60)
    await openSelected(page, isMobile)
    await expect(page.getByText('60°', { exact: true })).toBeVisible()
    await button(page, 'Rotate left').click()
    await button(page, 'Rotate left').click()
    await expect(page.getByText('300°', { exact: true })).toBeVisible()
    await closeDrawer(page, isMobile)
    for (const angle of [undefined, 60]) {
        await button(page, 'Undo').click()
        await expect.poll(() => rotation(page)).toBe(angle)
    }
})

test('R and Shift + R turn it while stamping or drawing', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have no keys')
    const area = await openMap(page, withHook())
    await page.mouse.move(...(await hexSpot(area, 5, 4)))
    const ghost = page.getByTestId('ghost').locator('path').first()
    const before = (await ghost.getAttribute('d')) ?? ''
    await page.keyboard.press('r')
    await expect(ghost).not.toHaveAttribute('d', before)
    await page.keyboard.press('Shift+R')
    await expect(ghost).toHaveAttribute('d', before)
    await page.keyboard.press('Shift+R')
    await expectSays(page, 'Rotated to 300°')
    await tool(page, 'Draw').click()
    await page.keyboard.press('r')
    await page.keyboard.press('r')
    await expectSays(page, 'Rotated to 60°')
    await page.mouse.click(...(await hexSpot(area, 5, 4)))
    await expectObjects(page, [['5,4', '5,5', '6,6', '4,5']])

    // Other tools leave it alone, and so does typing an R
    await tool(page, 'Erase').click()
    await page.keyboard.press('r')
    await tool(page, 'Stamp').click()
    await page.getByRole('textbox', { name: 'Name', exact: true }).press('r')
    await expect(page.getByText('60°', { exact: true })).toBeVisible()
})

test('the tooltips show the keys, or why a shape can’t turn', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'Phones have no tooltips')
    await openMap(page, mapWith({ footprint: 3 }))
    const tooltip = page.getByRole('tooltip')
    const left = button(page, 'Rotate left')
    const right = button(page, 'Rotate right')
    for (const name of ['1 hex', '7 hexes', '19 hexes', '37 hexes']) {
        await footprint(page, name).click()
        await expect(right).toHaveAttribute('aria-disabled', 'true')
        await expect(left).toHaveAttribute('aria-disabled', 'true')
    }
    await right.hover()
    await expect(tooltip).toHaveText('This shape looks the same at every angle')
    await right.click({ force: true })
    await page.keyboard.press('r')
    expect(await rotation(page)).toBeUndefined()
    await footprint(page, '3 hexes').click()
    await expect(right).toHaveAttribute('aria-disabled', 'false')
    await right.hover()
    await expect(
        page.getByRole('tooltip', { name: 'Rotate right R' }),
    ).toBeVisible()
    await left.hover()
    await expect(
        page.getByRole('tooltip', { name: 'Rotate left Shift + R' }),
    ).toBeVisible()
})

test('square maps turn by 90°', async ({ page, isMobile }) => {
    const shape = { ...HOOK, kind: 'square' }
    const area = await openMap(page, withHook({ shape }, 'square'))
    await openSelected(page, isMobile)
    await button(page, 'Rotate right').click()
    await expect(page.getByText('90°', { exact: true })).toBeVisible()
    await closeDrawer(page, isMobile)
    await page.mouse.click(...(await spot(area, 5, 4)))
    await expectObjects(page, [['5,4', '5,5', '5,6', '4,4']])
})

test('each object in the list shows its footprint and its height', async ({
    page,
    isMobile,
}) => {
    const look = { ...WALL, name: undefined }
    const heights = [
        ['Height 12', 12, '12'],
        ['Height −6', -6, '−6'],
        ['Height −99', -99, '−99'],
        ['Height −½', 'negativeHalf', '−½'],
        ['Height ∞', 'infinite', '∞'],
    ] as const
    await openMap(page, {
        ...mapWith(),
        legend: [
            { ...WALL, id: 'hook', footprint: 'custom', shape: HOOK },
            ...heights.map(([, height], i) => ({
                ...look,
                id: `${i}`,
                height,
                lastNumber: height === 'infinite' ? 1 : height,
                footprint: 3,
            })),
        ],
    })
    if (isMobile) await button(page, 'Wall Objects').click()
    const objects = page.getByRole('radiogroup', { name: 'Objects' })
    for (const [name, , shown] of heights) {
        const row = objects.getByRole('radio', { name: `${name} 7 hexes` })
        const box = row.getByText(shown, { exact: true })
        await expect(box).toBeVisible()
        // It fits, without being cut off or running into the edge of its box
        expect(
            await box.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true)
        await expect(row.getByText('Height', { exact: true })).toBeVisible()
    }

    const hook = objects.getByRole('radio', { name: 'Wall' })
    const icon = hook.getByTestId('shape-icon')
    const tiles = (): Promise<number> =>
        icon
            .locator('path')
            .evaluate(
                (el) => (el.getAttribute('d')?.split('Z').length ?? 0) - 1,
            )
    await expect.poll(tiles).toBe(4)
    // And no number in it
    await expect(icon.locator('text')).toHaveCount(0)
    await expectNoAxeViolations(page)
    if (isMobile) return

    // It turns along with the footprint, here and in the panel's title
    const before = (await icon.locator('path').getAttribute('d')) ?? ''
    await button(page, 'Rotate right').click()
    await expect(icon.locator('path')).not.toHaveAttribute('d', before)
    await expect.poll(tiles).toBe(4)
    await expect(page.getByTestId('shape-icon')).toHaveCount(7)

    await hook.getByText('33', { exact: true }).hover()
    await expect(page.getByRole('tooltip')).toHaveText('Height')
})

for (const kind of ['hex', 'square'] as const) {
    test(`${kind} shapes of any size fill their icons`, async ({
        page,
        isMobile,
    }) => {
        const line = ['0,0', '1,0', '2,0', '3,0', '4,0', '5,0']
        const shape = { kind, cells: line }
        const types = [
            { footprint: 1 },
            { footprint: 2 },
            { footprint: 4 },
            { footprint: 'custom', shape },
            { footprint: 'custom', shape, rotation: kind === 'hex' ? 60 : 90 },
        ]
        const map = mapWith()
        await openMap(page, {
            ...map,
            grid: { ...map.grid, kind },
            legend: types.map((type, i) => ({
                ...WALL,
                name: `Type ${i}`,
                id: `${i}`,
                ...type,
            })),
        })
        if (isMobile) await button(page, 'Type 0 Objects').click()
        // How much of an icon its shape takes up, and how far that is from its middle
        const fit = (icon: Locator): Promise<number[]> =>
            icon.evaluate((svg) => {
                const box = svg.getBoundingClientRect()
                const path = svg.querySelector('path')?.getBoundingClientRect()
                if (!path) return []
                const off = (a: DOMRect, b: DOMRect) => [
                    a.x + a.width / 2 - b.x - b.width / 2,
                    a.y + a.height / 2 - b.y - b.height / 2,
                ]
                return [
                    Math.max(path.width, path.height) / box.width,
                    ...off(path, box),
                ].map((value) => Math.round(value * 10) / 10 + 0)
            })
        const icons = page
            .getByRole('radiogroup', { name: 'Objects' })
            .getByTestId('shape-icon')
        await expect(icons).toHaveCount(types.length)
        for (const icon of await icons.all())
            await expect.poll(() => fit(icon)).toEqual([1, 0, 0])

        await brush(page, 'Type 3').click()
        if (isMobile) await page.getByRole('tab', { name: 'Selected' }).click()
        const chip = page.getByRole('radio', { name: 'Edit custom shape' })
        await expect
            .poll(() => fit(chip.getByTestId('custom-shape-icon')))
            .toEqual([1, 0, 0])
        if (!isMobile)
            await expect
                .poll(() => fit(page.getByTestId('shape-icon').last()))
                .toEqual([1, 0, 0])
    })
}
