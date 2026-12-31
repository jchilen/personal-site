import { useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { cn } from 'cn'

import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import { reducedMotionClass } from '@/components/motion-styles'

type FigureProps = {
    src: string
    alt: string
    // The image file's own size in pixels. The browser keeps that much room before the image loads, so
    // the page doesn't grow as you read, and links to a heading land in the right place
    width: number
    height: number
    float?: 'left' | 'right'
}

export function Figure({ src, alt, width, height, float }: FigureProps) {
    // How wide the picture is while zoomed in, or null when it fits the window
    const [zoomedWidth, setZoomedWidth] = useState<number | null>(null)
    const isZoomed = zoomedWidth !== null

    function handleZoomClick(event: MouseEvent<HTMLButtonElement>) {
        if (isZoomed) {
            setZoomedWidth(null)
            return
        }

        const image = event.currentTarget.querySelector('img')
        const scroller = event.currentTarget.parentElement
        if (!image || !scroller) return

        // Where on the image was clicked, as a fraction of its width and height
        const rect = image.getBoundingClientRect()
        const x = (event.clientX - rect.left) / rect.width
        const y = (event.clientY - rect.top) / rect.height

        // A small picture can already be at full size, so zooming at least doubles it. Rendered right
        // away, to scroll that spot to the center
        flushSync(() => setZoomedWidth(Math.max(width, image.offsetWidth * 2)))
        scroller.scrollTo({
            left: x * scroller.scrollWidth - scroller.clientWidth / 2,
            top: y * scroller.scrollHeight - scroller.clientHeight / 2,
        })
    }

    return (
        <figure
            className={cn(
                'not-prose my-8',
                float
                    ? [
                          'max-sm:mx-auto max-sm:max-w-64 sm:mt-1 sm:mb-4 sm:w-56',
                          float === 'left'
                              ? 'sm:float-left sm:mr-6'
                              : 'sm:float-right sm:ml-6',
                      ]
                    : 'clear-both',
            )}
        >
            <Dialog onOpenChange={() => setZoomedWidth(null)}>
                <DialogTrigger asChild>
                    <button
                        type="button"
                        className="block w-full cursor-zoom-in border bg-card p-1 transition-colors hover:border-primary"
                    >
                        <img
                            src={src}
                            alt={alt}
                            width={width}
                            height={height}
                            loading="lazy"
                            className="w-full"
                        />
                        <span className="sr-only">Enlarge image</span>
                    </button>
                </DialogTrigger>
                <DialogContent
                    aria-describedby={undefined}
                    // With reduced motion it appears in place, without the zoom in
                    className={`max-w-[95vw] rounded-none p-2 sm:max-w-[min(95vw,80rem)] ${reducedMotionClass}`}
                >
                    <DialogTitle className="sr-only">{alt}</DialogTitle>
                    <div className="max-h-[85svh] overflow-auto">
                        <button
                            type="button"
                            onClick={handleZoomClick}
                            className={cn(
                                'block w-full',
                                isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in',
                            )}
                        >
                            <img
                                src={src}
                                alt={alt}
                                style={{ width: zoomedWidth ?? undefined }}
                                className={cn(
                                    'mx-auto block',
                                    isZoomed
                                        ? 'max-w-none'
                                        : 'max-h-[85svh] w-auto object-contain',
                                )}
                            />
                            <span className="sr-only">
                                {isZoomed ? 'Zoom out' : 'Zoom in'}
                            </span>
                        </button>
                    </div>
                </DialogContent>
            </Dialog>
        </figure>
    )
}
