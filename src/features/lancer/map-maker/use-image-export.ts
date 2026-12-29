import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { imageFileName } from './file-name'
import { downloadFile } from './map-file'
import { mapImage } from './map-image'
import { gridFor, type MapDoc } from './map-state'
import type { ExportSettings } from './page-settings'

// Small maps are done sooner than this, and would only flash
const SHOW_BUSY_AFTER_MS = 150

// About where an image starts taking longer than that in Safari, which can freeze the page until it's
// done. From here on the busy look has to be on screen before the work starts
const LARGE_IMAGE_PIXELS = 4_000_000

function isLargeImage(
    { grid }: MapDoc,
    { format }: ExportSettings,
    tileSize: number,
): boolean {
    const { width, height } = gridFor(grid).pixelSize(tileSize)
    return format !== 'svg' && width * height > LARGE_IMAGE_PIXELS
}

/** Done once the browser has painted. The first frame is about to paint, and the second is after it */
function nextPaint(): Promise<void> {
    return new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })
}

type ImageExport = {
    /** True once an export has taken long enough to say so */
    isBusy: boolean
    hasFailed: boolean
    clearFailure: () => void
    /** Makes the image and downloads it. Does nothing while another one is being made */
    start: (doc: MapDoc, settings: ExportSettings, tileSize: number) => void
}

/** Exports images while its dialog is open. Closing the dialog drops one that isn't done yet */
export function useImageExport({
    isOpen,
    onDone,
}: {
    isOpen: boolean
    onDone: () => void
}): ImageExport {
    const [isBusy, setIsBusy] = useState(false)
    const [hasFailed, setHasFailed] = useState(false)
    const running = useRef<AbortController | null>(null)

    const cancel = useEffectEvent(() => running.current?.abort())
    useEffect(() => {
        if (isOpen) return () => cancel()
    }, [isOpen])

    async function start(
        doc: MapDoc,
        settings: ExportSettings,
        tileSize: number,
    ): Promise<void> {
        if (running.current) return
        const controller = new AbortController()
        const { signal } = controller
        running.current = controller
        setHasFailed(false)
        let timer: ReturnType<typeof setTimeout> | undefined
        if (isLargeImage(doc, settings, tileSize)) {
            setIsBusy(true)
            await nextPaint()
        } else {
            timer = setTimeout(() => setIsBusy(true), SHOW_BUSY_AFTER_MS)
        }
        const image = await mapImage(doc, settings, tileSize, signal).catch(
            () => null,
        )
        clearTimeout(timer)
        running.current = null
        setIsBusy(false)
        if (signal.aborted) return
        if (!image) return setHasFailed(true)
        downloadFile(image, imageFileName(doc, settings.format, tileSize))
        onDone()
    }

    return {
        isBusy,
        hasFailed,
        clearFailure: () => setHasFailed(false),
        start: (...options) => void start(...options),
    }
}
