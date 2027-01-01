/** A key to press, in Help and in tooltips */
export function KeyCap({ children }: { children: string }) {
    return (
        <kbd className="inline-block border border-b-2 border-muted-foreground/50 bg-muted/50 px-[7px] py-1 font-heading text-[12.5px] leading-none font-semibold text-foreground">
            {children}
        </kbd>
    )
}
