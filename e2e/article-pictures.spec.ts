import { expect, test } from '@playwright/test'

test('zooming a picture always makes it bigger, and keeps it centered when it fits', async ({
    page,
}, { project }) => {
    test.skip(project.name === 'phone', 'It sets its own sizes')
    for (const [width, height] of [
        [2560, 1440],
        [1280, 800],
        [375, 812],
    ]) {
        await page.setViewportSize({ width, height })
        await page.goto('/articles/the-article')
        const pictures = page.getByRole('button', { name: 'Enlarge image' })
        await expect(pictures).toHaveCount(7)
        for (const picture of await pictures.all()) {
            await picture.click()
            const dialog = page.getByRole('dialog')
            const image = dialog
                .getByRole('button', { name: /Zoom (in|out)$/ })
                .getByRole('img')
            const place = () =>
                image.evaluate((element: HTMLImageElement) => {
                    const { left, right } = element.getBoundingClientRect()
                    const window = element.closest('button')?.parentElement
                    const sides = window?.getBoundingClientRect()
                    if (!window || !sides) throw new Error('No window')
                    return {
                        width: Math.round(element.offsetWidth),
                        original: element.naturalWidth,
                        room: window.clientWidth,
                        leftGap: left - sides.left,
                        rightGap: sides.left + window.clientWidth - right,
                    }
                })
            await expect.poll(async () => (await place()).original).not.toBe(0)
            const fitted = await place()
            await dialog.getByRole('button', { name: 'Zoom in' }).click()
            await expect(
                dialog.getByRole('button', { name: 'Zoom out' }),
            ).toBeVisible()
            const zoomed = await place()
            const wanted = Math.max(fitted.original, fitted.width * 2)
            expect(Math.abs(zoomed.width - wanted)).toBeLessThanOrEqual(1)
            if (zoomed.width < zoomed.room) {
                expect(zoomed.leftGap).toBeCloseTo(zoomed.rightGap, 0)
            }
            await page.keyboard.press('Escape')
            await expect(dialog).toHaveCount(0)
        }
    }
})
