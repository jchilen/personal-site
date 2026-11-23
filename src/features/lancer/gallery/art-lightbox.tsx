import { useEffect, useRef, useState } from 'react'
import { IconArrowLeft, IconArrowRight, IconX } from '@tabler/icons-react'
import { cn } from 'cn'
import { Eyebrow } from '@/components/eyebrow'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog'
import { wrapIndex } from '@/lib/wrap-index'
import { ArtCredit } from './art-credit'
import { artSize, largeSrc, type Art } from './gallery-art'

// How far a finger has to slide sideways, in pixels, to count as a swipe rather than a tap
const SWIPE_DISTANCE = 50

// The arrows sit beside the title and credit on a phone, leaving the art the whole width, then move
// up to the middle of either side on bigger screens. They're placed against the whole lightbox,
// which is fixed to the screen
const arrowClass =
    'absolute bottom-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2'

type ArtLightboxProps = {
    art: Art[]
    // Which piece is showing
    index: number
    open: boolean
    onOpenChange: (open: boolean) => void
    onIndexChange: (index: number) => void
    // The button to put focus back on when it closes: the one for the piece showing by then, which
    // isn't always the one that opened it
    returnFocusTo: (index: number) => HTMLElement | null | undefined
}

/**
 * One piece at a time, as big as the screen allows, with its title and credit underneath. The
 * arrows, the arrow keys, and swiping on a touch screen all step through the pieces, looping
 * around at either end
 */
export function ArtLightbox({
    art,
    index,
    open,
    onOpenChange,
    onIndexChange,
    returnFocusTo,
}: ArtLightboxProps) {
    const titleRef = useRef<HTMLHeadingElement>(null)
    // Which way the last step went, so the new piece slides in from that side. null when it has
    // just opened, which has its own zoom
    const [direction, setDirection] = useState<'next' | 'previous' | null>(null)
    // Read out by screen readers after each step, since focus stays on the arrow
    const [announcement, setAnnouncement] = useState('')
    // Where a finger first touched, to tell which way it swiped
    const swipeStart = useRef<number | null>(null)

    const piece = art[index]
    const { width, height } = artSize(piece)
    const canStep = art.length > 1

    function step(by: 1 | -1) {
        if (!canStep) return
        const next = wrapIndex(index + by, art.length)
        setDirection(by === 1 ? 'next' : 'previous')
        setAnnouncement(`${art[next].title}, ${next + 1} of ${art.length}`)
        onIndexChange(next)
    }

    // Starts loading the pieces on either side of this one, so stepping to them shows them at once
    // instead of after a blank moment. The browser keeps them for when the page asks
    useEffect(() => {
        if (!open || !canStep) return
        for (const by of [1, -1]) {
            new Image().src = largeSrc(art[wrapIndex(index + by, art.length)])
        }
    }, [open, index, art, canStep])

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                showCloseButton={false}
                // Focus starts on the title, so screen readers begin with which piece this is
                onOpenAutoFocus={(event) => {
                    event.preventDefault()
                    setDirection(null)
                    setAnnouncement('')
                    titleRef.current?.focus()
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault()
                    returnFocusTo(index)?.focus()
                }}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowRight') step(1)
                    else if (event.key === 'ArrowLeft') step(-1)
                }}
                className={cn(
                    'inset-0 top-0 left-0 flex h-svh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 bg-background/95 p-0 shadow-none ring-0 sm:max-w-none',
                    reducedMotionClass,
                )}
            >
                <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
                    <Eyebrow>
                        {index + 1} of {art.length}
                    </Eyebrow>
                    <Hint label="Close">
                        <DialogClose asChild>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Close"
                            >
                                <IconX />
                            </Button>
                        </DialogClose>
                    </Hint>
                </div>

                {/* touch-pan-y leaves sideways finger movement to the swipe below, instead of
                    the browser treating it as a scroll */}
                <div
                    className="flex min-h-0 flex-1 touch-pan-y items-center justify-center px-4 sm:px-24"
                    onPointerDown={(event) => {
                        if (event.pointerType === 'touch')
                            swipeStart.current = event.clientX
                    }}
                    onPointerUp={(event) => {
                        const start = swipeStart.current
                        swipeStart.current = null
                        if (start === null) return
                        const moved = event.clientX - start
                        // Sliding the finger left brings in the next piece from the right
                        if (Math.abs(moved) >= SWIPE_DISTANCE)
                            step(moved < 0 ? 1 : -1)
                    }}
                    onPointerCancel={() => {
                        swipeStart.current = null
                    }}
                >
                    {/* The key gives each piece its own img, so the slide-in plays again on every
                        step instead of the same img just swapping its picture. h-auto and w-auto
                        let max-h-full and max-w-full shrink it without stretching it, while
                        width and height still tell the browser its shape before it loads */}
                    <img
                        key={piece.slug}
                        src={largeSrc(piece)}
                        alt={piece.alt}
                        width={width}
                        height={height}
                        draggable={false}
                        className={cn(
                            'h-auto max-h-full w-auto max-w-full object-contain select-none',
                            direction && 'animate-in duration-300 fade-in',
                            direction === 'next' && 'slide-in-from-right-8',
                            direction === 'previous' && 'slide-in-from-left-8',
                            reducedMotionClass,
                        )}
                    />
                    {canStep && (
                        <>
                            <Hint label="Previous piece">
                                <Button
                                    variant="outline"
                                    size="icon"
                                    aria-label="Previous piece"
                                    onClick={() => step(-1)}
                                    className={cn(
                                        arrowClass,
                                        'left-4 sm:left-6',
                                    )}
                                >
                                    <IconArrowLeft />
                                </Button>
                            </Hint>
                            <Hint label="Next piece">
                                <Button
                                    variant="outline"
                                    size="icon"
                                    aria-label="Next piece"
                                    onClick={() => step(1)}
                                    className={cn(
                                        arrowClass,
                                        'right-4 sm:right-6',
                                    )}
                                >
                                    <IconArrowRight />
                                </Button>
                            </Hint>
                        </>
                    )}
                </div>

                <div className="flex flex-col items-center gap-1 px-16 pt-4 pb-6 text-center sm:px-6">
                    <DialogTitle
                        ref={titleRef}
                        tabIndex={-1}
                        className="text-xl tracking-widest outline-none"
                    >
                        {piece.title}
                    </DialogTitle>
                    <DialogDescription asChild>
                        <ArtCredit artist={piece.artist} />
                    </DialogDescription>
                </div>

                <p aria-live="polite" className="sr-only">
                    {announcement}
                </p>
            </DialogContent>
        </Dialog>
    )
}
