import { describe, expect, it } from 'vitest'
import artSizes from './art-sizes.json'
import { GALLERY, largeSrc, smallSrc } from './gallery-art'

// Every image file in public/gallery. import.meta.glob is a Vite feature that lists the files
// matching a pattern. Without eager: true it only lists them, rather than loading them
const madeImages = Object.keys(import.meta.glob('/public/gallery/*.webp'))

// Every piece listed on the page needs its images made, or the page would show broken images
describe('GALLERY', () => {
    it('has a banner piece and at least one piece for the grid', () => {
        expect(GALLERY.length).toBeGreaterThanOrEqual(2)
    })

    it('gives every piece its own slug', () => {
        const slugs = GALLERY.map((art) => art.slug)
        expect(new Set(slugs).size).toBe(slugs.length)
    })

    it.each(GALLERY)('has both images made for $slug', (art) => {
        // The page loads them from public/, so that's where they need to be
        expect(madeImages).toContain(`/public${smallSrc(art)}`)
        expect(madeImages).toContain(`/public${largeSrc(art)}`)
    })

    it.each(GALLERY)('has the size of $slug recorded', (art) => {
        expect(artSizes).toHaveProperty(art.slug)
    })

    it.each(GALLERY)('describes $slug for screen readers', (art) => {
        expect(art.alt.trim()).not.toBe('')
    })
})
