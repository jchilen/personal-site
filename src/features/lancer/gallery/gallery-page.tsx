import { useRef, useState, type CSSProperties } from 'react'
import { cn } from 'cn'
import { flatCardClass } from '@/components/card-styles'
import { Eyebrow } from '@/components/eyebrow'
import { ToolLayout } from '@/components/tool-layout'
import { ArtCredit } from './art-credit'
import { ArtLightbox } from './art-lightbox'
import {
    artSize,
    GALLERY,
    PROJECT_CREDITS,
    smallSrc,
    type Art,
} from './gallery-art'

// How long each grid tile waits after the one before it to scan in, so they arrive in a quick wave
const STAGGER_MS = 60

type ArtImageProps = {
    art: Art
    className?: string
}

// A piece's small version. The text beside it names the piece, so the image itself stays silent
// (alt=""), and the lightbox gives the full description
function ArtImage({ art, className }: ArtImageProps) {
    const { width, height } = artSize(art)
    return (
        <img
            src={smallSrc(art)}
            alt=""
            width={width}
            height={height}
            loading="lazy"
            decoding="async"
            className={cn('size-full object-contain', className)}
        />
    )
}

export function GalleryPage() {
    const [open, setOpen] = useState(false)
    // Which piece the lightbox shows. Kept after it closes, so it doesn't change during the fade out
    const [index, setIndex] = useState(0)
    // Each piece's button, so focus can go back to the right one when the lightbox closes
    const buttons = useRef(new Map<number, HTMLButtonElement>())
    const [featured, ...rest] = GALLERY

    function view(pieceIndex: number) {
        setIndex(pieceIndex)
        setOpen(true)
    }

    return (
        <ToolLayout
            eyebrow="Lancer"
            title="Frontier Foundry Gallery"
            intro="Art from Frontier Foundry, my supplement's in-universe  manufacturer."
        >
            <section
                aria-labelledby="featured-title"
                className={cn(
                    flatCardClass,
                    'grid items-center gap-6 bg-card p-6 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-10 sm:p-10',
                )}
            >
                <button
                    // React 19 calls the function this returns when the button leaves the page.
                    // Braces around delete, since a cleanup has to return nothing and delete returns
                    // whether it found the button
                    ref={(button) => {
                        if (!button) return
                        buttons.current.set(0, button)
                        return () => {
                            buttons.current.delete(0)
                        }
                    }}
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`View ${featured.title} full size`}
                    onClick={() => view(0)}
                    className="group mx-auto size-40 sm:size-48"
                >
                    <ArtImage
                        art={featured}
                        className="transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none"
                    />
                </button>
                <div className="flex flex-col gap-3 text-center sm:text-left">
                    <Eyebrow>A Lancer Supplement</Eyebrow>
                    <h2
                        id="featured-title"
                        className="font-heading text-2xl font-semibold tracking-widest uppercase sm:text-3xl"
                    >
                        {featured.title}
                    </h2>
                    {/* The same gap-3 as the rest of the banner, so each credit sits on its own
                        line instead of the two running together. Change it here to space just
                        the credits */}
                    <div className="flex flex-col gap-3">
                        {PROJECT_CREDITS.map((artist) => (
                            <ArtCredit key={artist.name} artist={artist} />
                        ))}
                    </div>
                </div>
            </section>

            <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {rest.map((art, restIndex) => {
                    // The banner piece is first in GALLERY, so the grid's pieces start at 1
                    const pieceIndex = restIndex + 1
                    const delay: CSSProperties = {
                        animationDelay: `${restIndex * STAGGER_MS}ms`,
                    }
                    return (
                        <li key={art.slug}>
                            <button
                                ref={(button) => {
                                    if (!button) return
                                    buttons.current.set(pieceIndex, button)
                                    return () => {
                                        buttons.current.delete(pieceIndex)
                                    }
                                }}
                                type="button"
                                aria-haspopup="dialog"
                                onClick={() => view(pieceIndex)}
                                style={delay}
                                className={cn(
                                    flatCardClass,
                                    'group corner-brackets flex w-full animate-scan-reveal flex-col bg-card text-left text-cat-lancer transition-colors [--brackets-hover-opacity:1] hover:border-cat-lancer/60 focus-visible:border-cat-lancer/60 motion-reduce:animate-none',
                                )}
                            >
                                <span className="block aspect-4/3 overflow-hidden p-3">
                                    <ArtImage
                                        art={art}
                                        className="transition-transform duration-300 group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none"
                                    />
                                </span>
                                <span className="border-t px-3 py-2.5 font-heading text-xs font-semibold tracking-widest text-foreground uppercase transition-colors group-hover:text-cat-lancer group-focus-visible:text-cat-lancer">
                                    {art.title}
                                </span>
                            </button>
                        </li>
                    )
                })}
            </ul>

            <ArtLightbox
                art={GALLERY}
                index={index}
                open={open}
                onOpenChange={setOpen}
                onIndexChange={setIndex}
                returnFocusTo={(pieceIndex) => buttons.current.get(pieceIndex)}
            />
        </ToolLayout>
    )
}
