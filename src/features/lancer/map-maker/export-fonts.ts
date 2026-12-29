import latinUrl from '@fontsource-variable/oxanium/files/oxanium-latin-wght-normal.woff2?url'
import latinExtUrl from '@fontsource-variable/oxanium/files/oxanium-latin-ext-wght-normal.woff2?url'
import infinityUrl from '@/assets/fonts/infinity-700.woff2?url'

function readAsDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error ?? new Error('Not readable'))
        reader.readAsDataURL(blob)
    })
}

async function embedded(url: string): Promise<string> {
    // A very small file is already part of the code
    if (url.startsWith('data:')) return url
    const response = await fetch(url)
    if (!response.ok) throw new Error(`No font at ${url}`)
    return readAsDataUrl(await response.blob())
}

async function fontFace(
    family: string,
    weights: string,
    url: string,
    // Two files of one family need this to tell which characters each has
    range?: string,
): Promise<string> {
    const lines = [
        `font-family:'${family}'`,
        `font-weight:${weights}`,
        `src:url(${await embedded(url)}) format('woff2')`,
        ...(range ? [`unicode-range:${range}`] : []),
    ]
    return `@font-face{${lines.join(';')}}`
}

/** The map's fonts as CSS with the files inside it: only the ones this text uses */
export async function exportFontCss(text: string): Promise<string> {
    if (text === '') return ''
    const usesExtended = /[\u0100-\u024f\u1e00-\u1eff]/.test(text)
    const faces = await Promise.all([
        fontFace('Oxanium Variable', '200 800', latinUrl),
        ...(usesExtended
            ? [
                  fontFace(
                      'Oxanium Variable',
                      '200 800',
                      latinExtUrl,
                      'U+0100-024F,U+1E00-1EFF',
                  ),
              ]
            : []),
        ...(text.includes('∞')
            ? [fontFace('Site Infinity', '550 900', infinityUrl)]
            : []),
    ])
    return faces.join('')
}
