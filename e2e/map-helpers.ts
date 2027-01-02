import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page } from '@playwright/test'
import { seedMap } from './seed-map'

const PAGE = '/lancer/map-maker'
/** How many tiles across and down the maps these work on are */
export const COLS = 12
export const ROWS = 10

export async function openMap(page: Page, map: unknown): Promise<Locator> {
    await seedMap(page, map)
    await page.goto(PAGE)
    const area = page.getByRole('application')
    await expect(area).toBeVisible()
    return area
}

/** Where a tile is on screen while the whole map fits. Fractions are parts of a tile */
export async function spot(
    area: Locator,
    col: number,
    row: number,
): Promise<[number, number]> {
    const box = await area.boundingBox()
    if (!box) throw new Error('Not on the page')
    const size = Math.min(box.width / COLS, box.height / ROWS)
    return [
        box.x + (box.width - COLS * size) / 2 + (col + 0.5) * size,
        box.y + (box.height - ROWS * size) / 2 + (row + 0.5) * size,
    ]
}

/** Like spot, for the middle of a hex */
export async function hexSpot(
    area: Locator,
    col: number,
    row: number,
): Promise<[number, number]> {
    const box = await area.boundingBox()
    if (!box) throw new Error('Not on the page')
    // In half hex widths across, and thirds of a row down
    const across = 2 * COLS + 1
    const down = 3 * ROWS + 1
    const unit = Math.min(
        box.width / across,
        (box.height / down) * Math.sqrt(3),
    )
    const x = 2 * col + 1 + (row % 2) - across / 2
    const y = 3 * row + 2 - down / 2
    return [
        box.x + box.width / 2 + x * unit,
        box.y + box.height / 2 + (y * unit) / Math.sqrt(3),
    ]
}

/** Picks an action from the desktop Maps menu, or wherever the phone layout keeps it */
export async function pickMapAction(page: Page, name: string): Promise<void> {
    const mapsMenu = page.getByRole('button', { name: 'Maps', exact: true })
    const more = page.getByRole('button', { name: 'More' })
    await expect(mapsMenu.or(more)).toBeVisible()
    if (await mapsMenu.isVisible()) await mapsMenu.click()
    else if (name === 'New map')
        return page.getByRole('button', { name }).click()
    else await more.click()
    await page.getByRole('menuitem', { name }).click()
}

export function tool(page: Page, name: string): Locator {
    return page
        .getByRole('group', { name: 'Tools' })
        .getByRole('button', { name, exact: true })
}

/** Something to paint with, by how its name starts. After that, objects say their size and height */
export function brush(page: Page, name: string): Locator {
    return page
        .getByRole('group', { name: 'Brush' })
        .getByRole('radio', { name: new RegExp(`^${name}`) })
}

export async function expectSays(
    page: Page,
    text: string | RegExp,
): Promise<void> {
    await expect(page.getByRole('status')).toHaveText(text)
}

type Saved = {
    colors: { background: string; grid: string }
    tiles: [
        string,
        {
            name?: string
            color: string
            height: number | string
            object: number
            border?: object
        },
    ][]
    zones: [string, string[]][]
    legend: { color: string; border?: object; rotation?: number }[]
    customZoneTypes: { color: string }[]
}

export async function savedMap(page: Page): Promise<Saved> {
    return page.evaluate(() =>
        JSON.parse(localStorage.getItem('map-maker-map') ?? 'null'),
    )
}

/** The panel's title when it's one that can be changed */
export const nameField = (page: Page): Locator =>
    page.getByRole('textbox', { name: 'Name', exact: true })

/** Checks that the title shows an automatic name, with nothing typed */
export async function expectAutoName(page: Page, name: string): Promise<void> {
    await expect(nameField(page)).toHaveValue('')
    await expect(nameField(page)).toHaveAttribute('placeholder', name)
}

export const typeNote = (page: Page): Locator =>
    page.getByText('Changes apply to new objects only.')
export const placedNote = (page: Page): Locator =>
    page.getByText('Placed object', { exact: true })

/** Checks which tiles hold an object with this name, once the page has saved */
export async function expectTiles(
    page: Page,
    name: string,
    ids: string[],
): Promise<void> {
    await expect
        .poll(async () =>
            (await savedMap(page)).tiles
                .filter(([, tile]) => tile.name === name)
                .map(([id]) => id)
                .sort(),
        )
        .toEqual([...ids].sort())
}

/** Checks which tiles each object has, once the page has saved */
export async function expectObjects(
    page: Page,
    objects: string[][],
): Promise<void> {
    await expect
        .poll(async () => {
            const { tiles } = await savedMap(page)
            const numbers = [...new Set(tiles.map(([, tile]) => tile.object))]
            return numbers
                .map((number) =>
                    tiles
                        .filter(([, tile]) => tile.object === number)
                        .map(([id]) => id)
                        .sort(),
                )
                .sort()
        })
        .toEqual(objects.map((ids) => [...ids].sort()).sort())
}

export async function expectZone(
    page: Page,
    zone: string,
    ids: string[],
): Promise<void> {
    await expect
        .poll(async () =>
            (await savedMap(page)).zones
                .filter(([key]) => key === zone)
                .flatMap(([, cells]) => cells)
                .sort(),
        )
        .toEqual([...ids].sort())
}

export async function expectNoAxeViolations(
    page: Page,
    part = 'html',
): Promise<void> {
    // The site's palette is a deliberate exception, so contrast isn't checked
    const { violations } = await new AxeBuilder({ page })
        .include(part)
        .disableRules(['color-contrast'])
        .analyze()
    expect(violations).toEqual([])
}

/** The open map's name. On a phone it's in the drawer */
export const mapName = (page: Page): Locator =>
    page.getByRole('textbox', { name: 'Map name' })

export async function showMapName(
    page: Page,
    isMobile: boolean,
): Promise<void> {
    if (isMobile)
        await page.getByRole('button', { name: /(Objects|Zones)$/ }).click()
    await expect(mapName(page)).toBeVisible()
}

/** Gives the open map a name, and closes the drawer again */
export async function renameMap(
    page: Page,
    isMobile: boolean,
    name: string,
): Promise<void> {
    await showMapName(page, isMobile)
    await mapName(page).fill(name)
    await mapName(page).press('Enter')
    if (!isMobile) return
    const drawer = page.getByRole('dialog', { name: 'Brush and selection' })
    await drawer.getByRole('button', { name: 'Close' }).click()
    await expect(drawer).toHaveCount(0)
}
