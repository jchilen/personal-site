// Turns the full-size art in art-originals/ into the two sizes the gallery page loads, and records
// each piece's shape for the page. Run it with `npm run gallery:images` after adding or changing art.
// The originals stay out of git (see .gitignore); only the web versions here get committed
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const SOURCE = 'art-originals'
const OUTPUT = 'public/gallery'
const SIZES_FILE = 'src/features/lancer/gallery/art-sizes.json'

// The longest side of each version, in pixels. small fills the grid, large fills the lightbox
const VERSIONS = { small: 800, large: 2000 }

// The name a piece goes by on the site, made from its file name, since the name ends up in web
// addresses: FF_Arminius_Art becomes arminius, and FF_Logo_Teal becomes logo-teal. Drops the FF_
// and _Art that every file has, then makes it lowercase with dashes between the words
function toSlug(fileName) {
    return fileName
        .replace(/^FF_/i, '')
        .replace(/_Art$/i, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
}

const files = (await readdir(SOURCE))
    .filter((file) => /\.(png|jpe?g|webp)$/i.test(file))
    .sort()
await mkdir(OUTPUT, { recursive: true })

const sizes = {}
for (const file of files) {
    const slug = toSlug(path.parse(file).name)
    if (!slug) throw new Error(`${file} needs letters or numbers in its name`)
    if (slug in sizes) {
        throw new Error(`Two files both turn into ${slug}. Rename one of them`)
    }

    for (const [version, longestSide] of Object.entries(VERSIONS)) {
        const output = path.join(OUTPUT, `${slug}-${version}.webp`)
        // fit: 'inside' shrinks it until both sides fit, keeping its shape. withoutEnlargement
        // leaves smaller art at its own size rather than blowing it up blurry. WebP keeps the
        // transparent background, at a fraction of a PNG's size
        const info = await sharp(path.join(SOURCE, file))
            .resize({
                width: longestSide,
                height: longestSide,
                fit: 'inside',
                withoutEnlargement: true,
            })
            .webp({ quality: 85, alphaQuality: 90, effort: 6 })
            .toFile(output)

        if (version === 'large') {
            sizes[slug] = { width: info.width, height: info.height }
        }
        console.log(
            `${output}  ${info.width}×${info.height}  ${Math.round(info.size / 1024)} KB`,
        )
    }
}

await writeFile(SIZES_FILE, `${JSON.stringify(sizes, null, 4)}\n`)
console.log(`Wrote the sizes of ${files.length} pieces to ${SIZES_FILE}`)
