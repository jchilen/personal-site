import type { ReactNode } from 'react'

export function Tagline({ children }: { children: ReactNode }) {
    return (
        // A div, not a p: when the text sits on its own lines in the article, MDX wraps it in a p of
        // its own, and a p can't hold another p
        <div className="not-prose -mt-2 mb-6 font-heading text-sm tracking-widest text-muted-foreground uppercase">
            {children}
        </div>
    )
}
