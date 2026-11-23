import type { ComponentProps } from 'react'
import { cn } from 'cn'
import { InlineLink } from '@/components/inline-link'
import type { Artist } from './gallery-art'

type ArtCreditProps = ComponentProps<'p'> & {
    artist: Artist
}

// "Logo by Gregory Takenaga", with the name linking to more of their work when there's somewhere to
// link to. Passes other props on to the paragraph, so the lightbox can use it as the dialog's
// description
export function ArtCredit({ artist, className, ...props }: ArtCreditProps) {
    return (
        <p
            className={cn('text-sm text-muted-foreground', className)}
            {...props}
        >
            {artist.role} by{' '}
            {artist.url ? (
                <InlineLink href={artist.url}>{artist.name}</InlineLink>
            ) : (
                artist.name
            )}
        </p>
    )
}
