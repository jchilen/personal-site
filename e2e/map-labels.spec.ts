import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { brush, openMap, savedMap, tool } from './map-helpers'

const ZONES = ['DZ', 'OZ', 'IZ', 'EZ', 'CZ', 'softCover']

function block(col: number, row: number, cols: number, rows: number): string[] {
    return Array.from(
        { length: cols * rows },
        (_, i) => `${col + (i % cols)},${row + Math.floor(i / cols)}`,
    )
}

async function showNames(page: Page): Promise<void> {
    await page.addInitScript(() =>
        localStorage.setItem(
            'map-maker-settings',
            JSON.stringify({ objectNames: true }),
        ),
    )
}

type Text = { text: string; x: number; y: number; size: number; width: number }

/** All the text in the map, or in an SVG file on the page, with its real width in the map's font */
function textIn(page: Page, inside: string): Promise<Text[]> {
    return page.locator(`${inside} text`).evaluateAll((texts) =>
        texts
            .flatMap((element) => {
                if (!(element instanceof SVGTextElement)) return []
                // The brush's own preview, which waits at the middle of the map
                if (element.closest('[data-testid=ghost]')) return []
                const { width } = element.getBBox()
                return {
                    text: element.textContent,
                    x: Number(element.getAttribute('x')),
                    y: Number(element.getAttribute('y')),
                    size: parseFloat(getComputedStyle(element).fontSize),
                    width,
                }
            })
            .sort((a, b) => (a.text < b.text ? -1 : 1)),
    )
}

test('Soft Cover covers no other text, on the map or in an SVG', async ({
    page,
    isMobile,
}) => {
    const cells = block(4, 3, 3, 3)
    const tile = { color: '#e66e6a', height: 3, name: 'Cool name' }
    await showNames(page)
    const area = await openMap(page, {
        version: 1,
        grid: { kind: 'square', cols: 11, rows: 9 },
        tiles: cells.map((id) => [id, tile]),
        zones: ZONES.map((zone) => [zone, cells]),
        legend: [],
        customZoneTypes: [],
        zoneStampSizes: {},
    })
    await expect(area.getByText('SOFT COVER')).toBeVisible()
    const onMap = await textIn(page, '[role=application]')
    expect(onMap.map(({ text }) => text)).toEqual([
        '3',
        'CZ',
        'Cool name',
        'DZ',
        'EZ',
        'IZ',
        'OZ',
        'SOFT COVER',
    ])
    for (const [i, a] of onMap.entries()) {
        for (const b of onMap.slice(i + 1)) {
            const apart =
                Math.abs(a.x - b.x) >= (a.width + b.width) / 2 ||
                Math.abs(a.y - b.y) >= ((a.size + b.size) * 0.7) / 2
            expect(apart, `${a.text} and ${b.text}`).toBe(true)
        }
    }

    if (isMobile) await page.getByRole('button', { name: 'More' }).click()
    await page
        .getByRole(isMobile ? 'menuitem' : 'button', {
            name: 'Export',
            exact: true,
        })
        .click()
    const dialog = page.getByRole('dialog', { name: 'Export' })
    await dialog.getByRole('radio', { name: 'SVG' }).click()
    await dialog.getByRole('switch', { name: 'Labels' }).click()
    await dialog.getByRole('switch', { name: 'Object names' }).click()
    const file = page.waitForEvent('download')
    await dialog.getByRole('button', { name: 'Export SVG' }).click()
    const svg = await readFile(await (await file).path(), 'utf8')
    await page.setContent(`<div id="file">${svg}</div>`)
    const inFile = await textIn(page, '#file')
    expect(inFile).toHaveLength(onMap.length)
    for (const [i, { text, x, size }] of inFile.entries()) {
        expect(text).toBe(onMap[i].text)
        expect(x).toBeCloseTo(onMap[i].x, 1)
        expect(size).toBeCloseTo(onMap[i].size, 1)
    }
})

test('painting stays smooth on a 50 × 50 map full of zones', async ({
    page,
    isMobile,
}) => {
    test.skip(isMobile, 'needs a mouse')
    const inPatches = block(0, 0, 50, 50).filter((id) => {
        const [col, row] = id.split(',').map(Number)
        return col % 4 < 3 && row % 4 < 3
    })
    await showNames(page)
    const tile = { color: '#e66e6a', height: 2, name: 'Hab block' }
    const area = await openMap(page, {
        version: 1,
        grid: { kind: 'square', cols: 50, rows: 50 },
        tiles: inPatches.filter((_, i) => i % 3 === 0).map((id) => [id, tile]),
        zones: ZONES.map((zone) => [zone, inPatches]),
        legend: [],
        customZoneTypes: [],
        zoneStampSizes: {},
    })
    await brush(page, 'EZ, Extraction Zone').click()
    await tool(page, 'Draw').click()
    const { x, y, width, height } = await area.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return { x, y, width, height }
    })
    const middle = { x: x + width / 2, y: y + height / 2 }
    const frames = page.evaluate(async () => {
        const times: number[] = []
        let last = performance.now()
        const end = last + 1500
        while (last < end) {
            await new Promise(requestAnimationFrame)
            const now = performance.now()
            times.push(now - last)
            last = now
        }
        return times.sort((a, b) => a - b)
    })
    await page.mouse.move(middle.x - 100, middle.y)
    await page.mouse.down()
    for (let i = 1; i <= 50; i++) {
        await page.mouse.move(middle.x - 100 + 4 * i, middle.y + (i % 5) * 6)
    }
    await page.mouse.up()
    const times = await frames
    // Loose, since other tests can be running at the same time
    expect(times[Math.floor(times.length / 2)]).toBeLessThan(50)
    expect(times.at(-1)).toBeLessThan(500)
    await expect
        .poll(async () => {
            const zones = new Map((await savedMap(page)).zones)
            return zones.get('EZ')?.length
        })
        .toBeGreaterThan(inPatches.length)
})
