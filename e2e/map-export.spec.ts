import { readFile } from 'node:fs/promises'
import {
    expect,
    test,
    type Download,
    type Locator,
    type Page,
} from '@playwright/test'
import { expectNoAxeViolations, openMap, savedMap } from './map-helpers'

const BLUE = '#137ece'

function mapOf(kind: 'hex' | 'square', cols = 6, rows = 5) {
    return {
        version: 2,
        grid: { kind, cols, rows },
        tiles: [['1,1', { color: BLUE, height: 'infinite', lastNumber: 1 }]],
        zones: [['EZ', ['3,3', '4,3']]],
        legend: [],
        customZoneTypes: [],
        zoneStampSizes: {},
    }
}

const dialog = (page: Page): Locator =>
    page.getByRole('dialog', { name: 'Export' })
const format = (page: Page, name: string): Locator =>
    dialog(page).getByRole('radio', { name })
const layer = (page: Page, name: string): Locator =>
    dialog(page).getByRole('switch', { name })
const exportButton = (page: Page): Locator =>
    dialog(page).getByRole('button', { name: /^Export (PNG|WebP|SVG)$/ })

async function openExport(page: Page, isMobile: boolean): Promise<void> {
    if (isMobile) await page.getByRole('button', { name: 'More' }).click()
    await page
        .getByRole(isMobile ? 'menuitem' : 'button', {
            name: 'Export',
            exact: true,
        })
        .click()
    await expect(dialog(page)).toBeVisible()
}

async function save(page: Page, isMobile: boolean): Promise<Download> {
    const file = page.waitForEvent('download')
    await page
        .getByRole('button', { name: isMobile ? 'More' : 'Maps', exact: true })
        .click()
    await page.getByRole('menuitem', { name: 'Download' }).click()
    return file
}

async function download(page: Page): Promise<{ name: string; bytes: Buffer }> {
    const file = page.waitForEvent('download')
    await exportButton(page).click()
    const done = await file
    await expect(dialog(page)).toHaveCount(0)
    return {
        name: done.suggestedFilename(),
        bytes: await readFile(await done.path()),
    }
}

function pngSize(bytes: Buffer): { width: number; height: number } {
    expect(bytes.subarray(1, 4).toString()).toBe('PNG')
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

/** The colors of some pixels, like "19,126,206" */
async function pixels(
    page: Page,
    bytes: Buffer,
    type: string,
    points: [number, number][],
): Promise<string[]> {
    const colors = await pixelsWithOpacity(page, bytes, type, points)
    return colors.map((color) => color.split(',').slice(0, 3).join())
}

/** The same, with the opacity from 0 to 255 at the end */
async function pixelsWithOpacity(
    page: Page,
    bytes: Buffer,
    type: string,
    points: [number, number][],
): Promise<string[]> {
    return page.evaluate(
        async ({ url, spots }) => {
            const image = new Image()
            image.src = url
            await image.decode()
            const canvas = document.createElement('canvas')
            canvas.width = image.naturalWidth
            canvas.height = image.naturalHeight
            const context = canvas.getContext('2d')
            context?.drawImage(image, 0, 0)
            return spots.map(([x, y]) =>
                context?.getImageData(x, y, 1, 1).data.join(),
            )
        },
        {
            url: `data:${type};base64,${bytes.toString('base64')}`,
            spots: points,
        },
    ) as Promise<string[]>
}

/** Makes a large canvas stay blank, like Safari's does past its limit */
async function limitCanvas(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const read = CanvasRenderingContext2D.prototype.getImageData
        CanvasRenderingContext2D.prototype.getImageData = function (
            x: number,
            y: number,
            width: number,
            height: number,
        ) {
            return this.canvas.width * this.canvas.height > 16_777_216
                ? new ImageData(width, height)
                : read.call(this, x, y, width, height)
        }
    })
}

for (const [kind, size, tile] of [
    // Row 1 is shifted half a hex, so tile (1, 1) is centered 200px in
    ['hex', { width: 650, height: 462 }, [200, 144]],
    ['square', { width: 600, height: 500 }, [150, 150]],
] as const) {
    test(`a ${kind} map exports as a PNG at 100px per tile`, async ({
        page,
        isMobile,
    }) => {
        await openMap(page, mapOf(kind))
        await openExport(page, isMobile)
        await expect(dialog(page)).toContainText(
            `Export size: ${size.width} × ${size.height} px`,
        )
        const { name, bytes } = await download(page)
        expect(name).toBe(`Untitled map-${kind}-6x5.png`)
        expect(pngSize(bytes)).toEqual(size)
        const [x, y] = tile
        expect(
            await pixels(page, bytes, 'image/png', [
                [x, y],
                [x + 45, y],
                // The empty tile beside it, then the last pixel
                [x + 80, y],
                [size.width - 1, size.height - 1],
            ]),
        ).toEqual(
            // The square map's last pixel is on its border line
            ['19,126,206', '19,126,206', '0,0,0', expect.any(String)],
        )
        await expect(
            page.getByRole('button', {
                name: isMobile ? 'More' : 'Export',
                exact: true,
            }),
        ).toBeFocused()
    })
}

test('WebP comes out as WebP, at the same size', async ({ page, isMobile }) => {
    await openMap(page, mapOf('square'))
    await openExport(page, isMobile)
    await format(page, 'WebP').click()
    const { name, bytes } = await download(page)
    expect(name).toBe('Untitled map-square-6x5.webp')
    expect(bytes.subarray(8, 12).toString()).toBe('WEBP')
    // Smaller files, at the cost of colors being a shade off
    const [color] = await pixels(page, bytes, 'image/webp', [[150, 150]])
    const wanted = [19, 126, 206]
    for (const [i, channel] of color.split(',').entries())
        expect(Math.abs(Number(channel) - wanted[i])).toBeLessThanOrEqual(4)
})

test("WebP isn't offered where the browser would make a PNG instead", async ({
    page,
    isMobile,
}) => {
    await page.addInitScript(() => {
        localStorage.setItem(
            'map-maker-export',
            JSON.stringify({ format: 'webp' }),
        )
        HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,'
    })
    await openMap(page, mapOf('hex'))
    await openExport(page, isMobile)
    await expect(dialog(page).getByRole('radio')).toHaveText(['PNG', 'SVG'])
    await expect(format(page, 'PNG')).toBeChecked()
})

test('an SVG has the layers that are on, and its own fonts', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapOf('hex'))
    async function exportSvg(changes: string[]): Promise<string> {
        await openExport(page, isMobile)
        await format(page, 'SVG').click()
        for (const name of changes) await layer(page, name).click()
        const { name, bytes } = await download(page)
        expect(name).toBe('Untitled map-hex-6x5.svg')
        return bytes.toString()
    }
    const plain = await exportSvg([])
    expect(plain).toContain('width="650" height="462"')
    expect(plain).toContain('stroke="#5b5f66"')
    expect(plain).toContain('<clipPath')
    expect(plain).not.toContain('<text')
    expect(plain).not.toContain('@font-face')

    const labeled = await exportSvg(['Labels'])
    expect(labeled).toContain('>∞</text>')
    expect(labeled).toContain('>EZ</text>')
    expect(labeled.match(/url\(data:[^)]{500,}\)/g)).toHaveLength(2)
    expect(labeled).toContain("font-family:'Site Infinity'")

    // The choices so far are remembered
    const fewer = await exportSvg(['Zones', 'Grid lines'])
    expect(fewer).toContain('>∞</text>')
    expect(fewer).not.toContain('>EZ</text>')
    expect(fewer).not.toContain('<clipPath')
    expect(fewer).not.toContain('stroke="#5b5f66"')

    await page.reload()
    await openExport(page, isMobile)
    await expect(format(page, 'SVG')).toBeChecked()
    await expect(layer(page, 'Labels')).toBeChecked()
    await expect(layer(page, 'Zones')).not.toBeChecked()
    await expect(layer(page, 'Grid lines')).not.toBeChecked()
})

test('every kind of file has the map’s colors, or no background', async ({
    page,
    isMobile,
}) => {
    await openMap(page, {
        ...mapOf('square', 3, 2),
        version: 6,
        name: '',
        colors: { background: '#f5f0e6', grid: '#ff0000' },
        tiles: [['0,0', { color: BLUE, height: 1, lastNumber: 1 }]],
        zones: [],
    })
    const background = layer(page, 'Transparent background')
    // An object, the bare map, and the grid line above the last row
    const points: [number, number][] = [
        [50, 50],
        [150, 50],
        [250, 99],
    ]
    const channelsOf = async (name: string): Promise<number[][]> => {
        const { bytes } = await download(page)
        const type = name === 'SVG' ? 'svg+xml' : name.toLowerCase()
        const seen = await pixelsWithOpacity(
            page,
            bytes,
            `image/${type}`,
            points,
        )
        return seen.map((color) => color.split(',').map(Number))
    }
    function expectNear(seen: number[], wanted: number[]): void {
        for (const [i, channel] of seen.entries())
            expect(Math.abs(channel - wanted[i])).toBeLessThanOrEqual(4)
    }

    for (const name of isMobile ? ['PNG', 'SVG'] : ['PNG', 'WebP', 'SVG']) {
        await test.step(name, async () => {
            await openExport(page, isMobile)
            await format(page, name).click()
            await expect(background).not.toBeChecked()
            const [object, bare, line] = await channelsOf(name)
            expectNear(object, [19, 126, 206, 255])
            expectNear(bare, [245, 240, 230, 255])
            // Red, over half of the pixel
            expect(line[0]).toBeGreaterThan(line[1] + 60)

            await openExport(page, isMobile)
            await background.click()
            const [stays, gone, lineStays] = await channelsOf(name)
            expectNear(stays, [19, 126, 206, 255])
            expect(gone[3]).toBe(0)
            expect(lineStays[3]).toBeGreaterThan(60)

            // Remembered, like the other switches
            await openExport(page, isMobile)
            await expect(background).toBeChecked()
            await background.click()
            await page.keyboard.press('Escape')
        })
    }
})

test('the line between two objects is in every kind of file, until Borders is off', async ({
    page,
    isMobile,
}) => {
    const look = { color: BLUE, height: 1, lastNumber: 1 }
    await openMap(page, {
        ...mapOf('square', 3, 2),
        version: 8,
        name: '',
        colors: { background: '#f5f0e6', grid: '#ffffff00' },
        tiles: [
            ['0,0', { ...look, object: 1 }],
            ['1,0', { ...look, object: 2 }],
            ['2,0', { ...look, object: 2 }],
        ],
        zones: [],
    })
    const borders = layer(page, 'Borders')
    for (const name of isMobile ? ['PNG', 'SVG'] : ['PNG', 'WebP', 'SVG']) {
        await test.step(name, async () => {
            // Between the two objects, and between two tiles of one
            const darkness = async (): Promise<number[]> => {
                const { bytes } = await download(page)
                const type = name === 'SVG' ? 'svg+xml' : name.toLowerCase()
                const seen = await pixels(page, bytes, `image/${type}`, [
                    [100, 50],
                    [200, 50],
                ])
                return seen.map((color) => Number(color.split(',')[2]))
            }
            await openExport(page, isMobile)
            await format(page, name).click()
            await expect(borders).toBeChecked()
            const [line, inside] = await darkness()
            expect(line).toBeLessThan(100)
            expect(inside).toBeGreaterThan(200)

            await openExport(page, isMobile)
            await borders.click()
            const [gone] = await darkness()
            expect(gone).toBeGreaterThan(200)

            // Remembered, like the other switches
            await openExport(page, isMobile)
            await expect(borders).not.toBeChecked()
            await borders.click()
            await page.keyboard.press('Escape')
        })
    }
})

for (const kind of ['hex', 'square'] as const)
    test(`borders on ${kind} tiles are in every kind of file, until Borders is off`, async ({
        page,
        isMobile,
    }) => {
        const white = { thickness: 'M', color: '#ffffff' }
        const tile = { color: BLUE, height: 1, lastNumber: 1 }
        await openMap(page, {
            ...mapOf(kind, 7, 2),
            version: 8,
            name: '',
            colors: { background: '#000000', grid: '#ffffff00' },
            tiles: ['solid', 'dashed', 'double'].map((style, i) => [
                `${1 + 2 * i},0`,
                { ...tile, object: i + 1, border: { ...white, style } },
            ]),
            zones: [],
        })
        const height = kind === 'hex' ? 58 : 50
        // From outside each object's left side into it, along its middle
        const across = [1, 2, 3].flatMap((i) =>
            Array.from({ length: 40 }, (_, x): [number, number] => [
                (2 * i - 1) * 100 - 8 + x,
                height,
            ]),
        )
        for (const name of isMobile ? ['PNG', 'SVG'] : ['PNG', 'WebP', 'SVG']) {
            await test.step(name, async () => {
                const redness = async (): Promise<number[][]> => {
                    const { bytes } = await download(page)
                    const type = name === 'SVG' ? 'svg+xml' : name.toLowerCase()
                    const seen = await pixels(
                        page,
                        bytes,
                        `image/${type}`,
                        across,
                    )
                    const red = seen.map((color) => Number(color.split(',')[0]))
                    return [0, 40, 80].map((at) => red.slice(at, at + 40))
                }
                // How many separate white lines there are
                const lines = (row: number[]): number =>
                    row.filter((red, i) => red > 140 && !(row[i - 1] > 140))
                        .length
                await openExport(page, isMobile)
                await format(page, name).click()
                const shown = await redness()
                expect(lines(shown[0])).toBe(1)
                expect(lines(shown[2])).toBe(2)
                // Nothing outside the object
                for (const row of shown)
                    expect(Math.max(...row.slice(0, 7))).toBeLessThan(30)

                await openExport(page, isMobile)
                await layer(page, 'Borders').click()
                expect((await redness()).map(lines)).toEqual([0, 0, 0])
                await openExport(page, isMobile)
                await layer(page, 'Borders').click()
                await page.keyboard.press('Escape')
            })
        }
    })

test('a see-through background is see-through in every kind of file', async ({
    page,
    isMobile,
}) => {
    await openMap(page, {
        ...mapOf('square', 3, 2),
        version: 6,
        name: '',
        colors: { background: '#ff000080', grid: '#00ff0000' },
        tiles: [],
        zones: [],
    })
    for (const name of isMobile ? ['PNG', 'SVG'] : ['PNG', 'WebP', 'SVG']) {
        await openExport(page, isMobile)
        await format(page, name).click()
        const { bytes } = await download(page)
        const type = name === 'SVG' ? 'svg+xml' : name.toLowerCase()
        // The bare map, and the last pixel
        const seen = await pixelsWithOpacity(page, bytes, `image/${type}`, [
            [150, 50],
            [299, 199],
        ])
        for (const color of seen) {
            const [red, green, blue, opacity] = color.split(',').map(Number)
            expect(red).toBeGreaterThan(245)
            expect(Math.max(green, blue)).toBeLessThan(8)
            expect(Math.abs(opacity - 128)).toBeLessThanOrEqual(2)
        }
    }
})

test('a height below zero is exported with a true minus sign', async ({
    page,
    isMobile,
}) => {
    const height = (value: number) => ({
        color: BLUE,
        height: value,
        lastNumber: value,
    })
    await openMap(page, {
        ...mapOf('hex'),
        tiles: [
            ['1,1', height(-2)],
            ['4,1', height(-99)],
        ],
    })
    await openExport(page, isMobile)
    await format(page, 'SVG').click()
    await layer(page, 'Labels').click()
    const svg = (await download(page)).bytes.toString()
    expect(svg).toContain('>−2</text>')
    expect(svg).toContain('>−99</text>')
})

test('object names have their own switch in Settings and in Export', async ({
    page,
    isMobile,
}) => {
    const tile = { color: BLUE, height: 2, lastNumber: 2 }
    const area = await openMap(page, {
        ...mapOf('hex'),
        tiles: [
            ['1,1', { ...tile, name: 'Hab <1>' }],
            ['4,1', { ...tile, footprint: 1 }],
        ],
    })
    const names = area.getByText('Hab <1>')
    const setting = page.getByRole('switch', { name: 'Show object names' })
    async function openSettings(): Promise<void> {
        await page
            .getByRole('button', { name: isMobile ? 'More' : 'Settings' })
            .click()
        if (isMobile)
            await page.getByRole('menuitem', { name: 'Settings' }).click()
    }
    async function exportSvg(changes: string[]): Promise<string> {
        await openExport(page, isMobile)
        await format(page, 'SVG').click()
        for (const name of changes) await layer(page, name).click()
        return (await download(page)).bytes.toString()
    }

    // Both start off
    await expect(area.getByText('2', { exact: true })).toHaveCount(2)
    await expect(names).toHaveCount(0)
    expect(await exportSvg([])).not.toContain('<text')

    // On in Export only: the name alone, in the page's font, and the one nobody typed stays out
    const named = await exportSvg(['Object names'])
    expect(named.match(/<text/g)).toHaveLength(1)
    expect(named).toContain('>Hab &lt;1&gt;</text>')
    expect(named).toContain("font-family:'Oxanium Variable'")
    await expect(names).toHaveCount(0)

    // On in Settings, then off in Export: the map keeps showing it
    await openSettings()
    await expect(setting).not.toBeChecked()
    await setting.click()
    await page.keyboard.press('Escape')
    await expect(names).toHaveCount(1)
    await expect(area.getByText(/^(Size|Height)/)).toHaveCount(0)
    expect(await exportSvg(['Object names'])).not.toContain('<text')
    await expect(names).toHaveCount(1)

    await page.reload()
    await expect(names).toHaveCount(1)
    await openExport(page, isMobile)
    await expect(layer(page, 'Object names')).not.toBeChecked()
})

for (const type of ['png', 'webp'] as const) {
    test(`an object's name is drawn in a ${type} image`, async ({
        page,
        isMobile,
    }) => {
        await openMap(page, {
            ...mapOf('square'),
            tiles: [
                [
                    '1,1',
                    { color: BLUE, height: 2, lastNumber: 2, name: 'MMMMMM' },
                ],
            ],
        })
        await openExport(page, isMobile)
        await format(page, type === 'png' ? 'PNG' : 'WebP').click()
        await layer(page, 'Object names').click()
        const { bytes } = await download(page)
        // Across the middle of the tile, where the number would be
        const colors = await pixels(
            page,
            bytes,
            `image/${type}`,
            Array.from({ length: 100 }, (_, x) => [100 + x, 150]),
        )
        const brightness = colors.map((color) =>
            color.split(',').reduce((sum, channel) => sum + Number(channel), 0),
        )
        // White letters with a black outline
        expect(Math.max(...brightness)).toBeGreaterThan(700)
        expect(Math.min(...brightness)).toBeLessThan(80)
    })
}

test('the name goes in every file name, and stays with the map', async ({
    page,
    isMobile,
}) => {
    await openMap(page, mapOf('hex'))
    await openExport(page, isMobile)
    const name = dialog(page).getByRole('textbox', {
        name: 'Name',
        exact: true,
    })
    await expect(name).toHaveValue('Untitled map')
    await name.fill('Frontiers: Ep. 3')
    expect((await download(page)).name).toBe('Frontiers Ep. 3-hex-6x5.png')

    const file = await save(page, isMobile)
    expect(file.suggestedFilename()).toBe('Frontiers Ep. 3-hex-6x5.json')
    const path = await file.path()

    await page.reload()
    await openExport(page, isMobile)
    await expect(name).toHaveValue('Frontiers: Ep. 3')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    // A new map is untitled
    await page
        .getByRole('button', {
            name: isMobile ? 'New map' : 'Maps',
            exact: true,
        })
        .click()
    if (!isMobile) await page.getByRole('menuitem', { name: 'New map' }).click()
    await page.getByRole('button', { name: 'Discard' }).click()
    await page.getByRole('radio', { name: 'Square' }).click()
    await page.getByRole('button', { name: 'Create map' }).click()
    await expect(
        page.getByRole('application', { name: '25 × 25 square map' }),
    ).toBeVisible()
    await openExport(page, isMobile)
    await expect(name).toHaveValue('Untitled map')
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)

    // Loading the file brings it back
    const picker = page.waitForEvent('filechooser')
    await page
        .getByRole('button', { name: isMobile ? 'More' : 'Maps', exact: true })
        .click()
    await page.getByRole('menuitem', { name: 'Upload' }).click()
    await (await picker).setFiles(path)
    await expect(
        page.getByRole('application', { name: '6 × 5 hex map' }),
    ).toBeVisible()
    await openExport(page, isMobile)
    await expect(name).toHaveValue('Frontiers: Ep. 3')
})

for (const [kind, px, size, edge] of [
    // Just inside the left side of tile (1, 1), which would be empty at 100px per tile
    ['hex', 87, { width: 4394, height: 3793 }, [137, 125]],
    ['square', 81, { width: 4050, height: 4050 }, [88, 121]],
] as const) {
    test(`a ${kind} map too large for the browser comes out smaller, and says so`, async ({
        page,
        isMobile,
    }) => {
        await limitCanvas(page)
        await openMap(page, mapOf(kind, 50, 50))
        await openExport(page, isMobile)
        const note = `This browser can't make an image this large. This one is ${px} px per ${kind}, so set the Foundry grid size to ${px}, or export SVG for full size.`
        const width = (pixels: number): string => pixels.toLocaleString('en-US')
        await expect(dialog(page)).toContainText(note)
        await expect(dialog(page)).toContainText(
            `Export size: ${width(size.width)} × ${width(size.height)} px`,
        )
        await format(page, 'SVG').click()
        await expect(dialog(page)).not.toContainText("can't make")
        await expect(dialog(page)).toContainText(
            `Export size: ${width(kind === 'hex' ? 5050 : 5000)} ×`,
        )
        await format(page, 'PNG').click()
        const { name, bytes } = await download(page)
        expect(name).toBe(`Untitled map-${kind}-50x50-${px}px.png`)
        expect(pngSize(bytes)).toEqual(size)
        const [x, y] = edge
        expect(await pixels(page, bytes, 'image/png', [[x, y]])).toEqual([
            '19,126,206',
        ])
    })
}

test('a large map shows it’s busy before the drawing can freeze the page', async ({
    page,
    isMobile,
}) => {
    await page.addInitScript(() => {
        // How many frames showed "Exporting…" by the time drawing the image started
        let frames = 0
        const watch = (): void => {
            const button = document.querySelector('[role=dialog] [type=submit]')
            if (button?.textContent === 'Exporting…') frames++
            requestAnimationFrame(watch)
        }
        watch()
        const fill = CanvasRenderingContext2D.prototype.fillRect
        CanvasRenderingContext2D.prototype.fillRect = function (...box) {
            const [x, , width] = box
            if (x === 0 && width === 5050)
                document.documentElement.dataset.busyFrames ??= String(frames)
            fill.apply(this, box)
        }
    })
    await openMap(page, mapOf('hex', 50, 50))
    await openExport(page, isMobile)
    await download(page)
    const frames = await page.locator('html').getAttribute('data-busy-frames')
    expect(Number(frames)).toBeGreaterThanOrEqual(1)
})

test('password managers leave the text fields alone', async ({
    page,
    isMobile,
}) => {
    const legend = [
        {
            id: 'a',
            color: BLUE,
            height: 2,
            lastNumber: 2,
            footprint: 1,
            flipped: false,
        },
    ]
    await openMap(page, { ...Object(mapOf('hex')), legend })
    async function expectIgnored(field: Locator): Promise<void> {
        for (const [name, value] of [
            ['autocomplete', 'off'],
            ['data-1p-ignore', 'true'],
            ['data-lpignore', 'true'],
            ['data-bwignore', 'true'],
            ['data-form-type', 'other'],
        ])
            await expect(field).toHaveAttribute(name, value)
    }
    await openExport(page, isMobile)
    await expectIgnored(
        dialog(page).getByRole('textbox', { name: 'Name', exact: true }),
    )
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
    if (isMobile) return
    await page.getByRole('radio', { name: /Height 2|Size 1/ }).click()
    await expectIgnored(
        page.getByRole('textbox', { name: 'Name', exact: true }),
    )
    await expectIgnored(page.getByRole('textbox', { name: 'Height' }))
    await page.getByRole('button', { name: BLUE }).click()
    await expectIgnored(page.getByRole('textbox', { name: 'Hex' }))
})

test('a slow export says so and locks the dialog, and closing drops it', async ({
    page,
    isMobile,
}) => {
    // Holds each image until the test lets it go
    await page.addInitScript(() => {
        const make = HTMLCanvasElement.prototype.toBlob
        HTMLCanvasElement.prototype.toBlob = function (done, ...options) {
            make.call(
                this,
                (image) =>
                    addEventListener('let-go', () => done(image), {
                        once: true,
                    }),
                ...options,
            )
        }
    })
    const letGo = (): Promise<boolean> =>
        page.evaluate(() => dispatchEvent(new Event('let-go')))
    let downloads = 0
    page.on('download', () => downloads++)
    await openMap(page, mapOf('hex'))
    await openExport(page, isMobile)
    await exportButton(page).click()
    const busy = dialog(page).getByRole('button', { name: 'Exporting…' })
    await expect(busy).toHaveAttribute('aria-disabled', 'true')
    await expect(busy).toBeFocused()

    // Forced, since Playwright won't click a locked control by itself
    await format(page, 'SVG').click({ force: true })
    await expect(format(page, 'PNG')).toBeChecked()
    await layer(page, 'Labels').click({ force: true })
    await expect(layer(page, 'Labels')).not.toBeChecked()
    await expect(
        dialog(page).getByRole('textbox', { name: 'Name', exact: true }),
    ).not.toBeEditable()

    await dialog(page).getByRole('button', { name: 'Close' }).click()
    await expect(dialog(page)).toHaveCount(0)
    await letGo()

    // Opened again, it's ready, and only this one downloads
    await openExport(page, isMobile)
    const file = page.waitForEvent('download')
    await exportButton(page).click()
    await expect(busy).toBeVisible()
    await letGo()
    await file
    await expect(dialog(page)).toHaveCount(0)
    expect(downloads).toBe(1)
})

test('when an image can’t be made, it says so and offers SVG', async ({
    page,
    isMobile,
}) => {
    await page.addInitScript(() => {
        HTMLCanvasElement.prototype.toBlob = (done) => done(null)
    })
    let downloads = 0
    page.on('download', () => downloads++)
    await openMap(page, mapOf('hex'))
    await openExport(page, isMobile)
    await exportButton(page).click()
    const message = dialog(page).getByRole('alert')
    await expect(message).toHaveText("This device couldn't make the image.")
    const instead = dialog(page).getByRole('button', {
        name: 'Export SVG instead',
    })
    // Just above the Export button
    const [above, below] = await Promise.all(
        [instead, exportButton(page)].map(
            async (at) => (await at.boundingBox())?.y ?? 0,
        ),
    )
    expect(above).toBeLessThan(below)

    await instead.click()
    await expect(message).toHaveCount(0)
    await expect(format(page, 'SVG')).toBeChecked()
    await expect(exportButton(page)).toHaveText('Export SVG')
    await expect(exportButton(page)).toBeFocused()
    expect(downloads).toBe(0)
    expect((await download(page)).name).toBe('Untitled map-hex-6x5.svg')
})

test('the dialog fits small screens and has no accessibility violations', async ({
    page,
    isMobile,
}) => {
    await limitCanvas(page)
    if (isMobile) await page.setViewportSize({ width: 320, height: 568 })
    await openMap(page, mapOf('hex', 50, 50))
    await openExport(page, isMobile)
    await expect(dialog(page)).toContainText('87 px per hex')
    const overflow = await dialog(page).evaluate(
        (element) => element.scrollWidth - element.clientWidth,
    )
    expect(overflow).toBe(0)
    await expectNoAxeViolations(page)
    expect((await savedMap(page)).tiles).toHaveLength(1)
})

test('opacity is in every kind of file', async ({ page, isMobile }) => {
    const color = '#ff000080'
    await openMap(page, {
        version: 5,
        name: '',
        grid: { kind: 'square', cols: 3, rows: 2 },
        tiles: [['0,0', { color, height: 1, lastNumber: 1 }]],
        zones: [['custom:#0000ff80:Smoke', ['0,0', '1,0']]],
        legend: [],
        customZoneTypes: [],
        zoneStampSizes: {},
    })
    // Between the number and the zone's glow, then the zone over the bare map
    const points: [number, number][] = [
        [30, 70],
        [150, 50],
    ]
    for (const name of ['PNG', 'WebP']) {
        if (name === 'WebP' && isMobile) continue
        await openExport(page, isMobile)
        await format(page, name).click()
        const { bytes } = await download(page)
        const seen = await pixels(
            page,
            bytes,
            `image/${name.toLowerCase()}`,
            points,
        )
        // Half red under half blue, then half blue, each to within a shade or two
        for (const [i, expected] of [
            [64, 0, 128],
            [0, 0, 128],
        ].entries()) {
            const channels = seen[i].split(',').map(Number)
            for (const [j, channel] of channels.entries())
                expect(Math.abs(channel - expected[j])).toBeLessThanOrEqual(4)
        }
    }

    await openExport(page, isMobile)
    await format(page, 'SVG').click()
    const svg = (await download(page)).bytes.toString()
    expect(svg).toMatch(/fill="#ff0000"[^>]* fill-opacity="0.5"/)
    expect(svg).toMatch(/fill="#0000ff"[^>]* fill-opacity="0.5"/)
})
