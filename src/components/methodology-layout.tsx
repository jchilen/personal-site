import { useRef, useState, type ReactNode } from 'react'
import { IconArrowUp, IconMinus, IconPlus } from '@tabler/icons-react'
import { Eyebrow } from '@/components/eyebrow'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { glideClass } from '@/components/motion-styles'
import { animateLayout } from '@/lib/animate-layout'
import { cn } from 'cn'

// Where and how the methodology sits beside the tool. Wide tools keep their full width, so they
// need a bigger screen before the panel fits next to them
const LAYOUTS = {
    normal: {
        closed: 'lg:grid-cols-[minmax(0,1fr)_0rem]',
        open: 'lg:grid-cols-[minmax(0,1fr)_36rem]',
        tool: 'max-w-188',
        topOnly: 'max-lg:hidden',
        belowOnly: 'lg:hidden',
        article:
            'lg:mt-12 lg:ml-8 lg:w-136 lg:border-t-0 lg:border-l-2 lg:pt-0 lg:pl-8',
    },
    wide: {
        closed: '2xl:grid-cols-[minmax(0,1fr)_0rem]',
        // The grid grows by the panel's 36rem, half on each side, so the tool keeps its width and
        // slides left while the pair stays centered
        open: '2xl:-mx-72 2xl:grid-cols-[minmax(0,1fr)_36rem]',
        tool: 'max-w-none',
        topOnly: 'max-2xl:hidden',
        belowOnly: '2xl:hidden',
        article:
            '2xl:mt-12 2xl:ml-8 2xl:w-136 2xl:border-t-0 2xl:border-l-2 2xl:pt-0 2xl:pl-8',
    },
}

type MethodologyLayoutProps = {
    title: string
    methodology: ReactNode
    defaultOpen?: boolean
    // Keeps the tool at the full page width, with the methodology opening beside it on big screens
    wide?: boolean
    // Lines the Methodology button up with the tool's content, when that content is narrower than
    // the tool, like 'mx-auto w-full max-w-md' for one card centered on the page
    toggleRowClass?: string
    children: ReactNode
}

export function MethodologyLayout({
    title,
    methodology,
    defaultOpen = false,
    wide = false,
    toggleRowClass,
    children,
}: MethodologyLayoutProps) {
    const [isOpen, setIsOpen] = useState(defaultOpen)
    const toolRef = useRef<HTMLDivElement>(null)
    const layout = LAYOUTS[wide ? 'wide' : 'normal']

    function backToTool() {
        toolRef.current?.scrollIntoView()
        // Focus goes up too, to the page's heading, or the next Tab would jump back down here.
        // preventScroll leaves the scroll above to finish on its own
        document
            .querySelector<HTMLElement>('main h1')
            ?.focus({ preventScroll: true })
    }

    const toggle = (
        <Button
            variant="framed"
            size="sm"
            // Its own glide, so it slides as one piece when its row changes width, rather than
            // stretching along with the row
            className={glideClass}
            aria-expanded={isOpen}
            // The tool's cards glide to their new places as the panel opens or closes
            onClick={() => animateLayout(() => setIsOpen(!isOpen))}
        >
            Methodology
            {isOpen ? (
                <IconMinus data-icon="inline-end" />
            ) : (
                <IconPlus data-icon="inline-end" />
            )}
        </Button>
    )

    return (
        <div className={cn('grid', isOpen ? layout.open : layout.closed)}>
            <div
                ref={toolRef}
                className={cn(
                    '@container mx-auto w-full scroll-mt-8',
                    layout.tool,
                )}
            >
                <div
                    className={cn(
                        'mb-4 flex justify-end',
                        layout.topOnly,
                        toggleRowClass,
                    )}
                >
                    {toggle}
                </div>
                {children}
                <div
                    className={cn('mt-8 flex justify-center', layout.belowOnly)}
                >
                    {toggle}
                </div>
            </div>

            <Collapsible open={isOpen}>
                <CollapsibleContent asChild>
                    <article
                        className={cn(
                            'mt-8 border-t-2 border-primary pt-6',
                            glideClass,
                            layout.article,
                        )}
                    >
                        <Eyebrow className="font-semibold text-foreground dark:text-primary">
                            Methodology
                        </Eyebrow>
                        <h2 className="mt-2 font-heading text-xl font-semibold tracking-widest uppercase">
                            {title}
                        </h2>
                        <div className="mt-4 space-y-4 font-serif text-lg">
                            {methodology}
                        </div>
                        <Button
                            variant="link"
                            size="sm"
                            className={cn('mt-6 h-auto p-0', layout.belowOnly)}
                            onClick={backToTool}
                        >
                            Back to tool
                            <IconArrowUp data-icon="inline-end" />
                        </Button>
                    </article>
                </CollapsibleContent>
            </Collapsible>
        </div>
    )
}
