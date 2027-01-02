import { useRef, type ReactNode, type RefObject } from 'react'
import { IconChevronUp, IconChevronDown, IconX } from '@tabler/icons-react'
import { cn } from 'cn'
import { Dialog } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerTitle } from '@/components/ui/drawer'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DRAWER_TABS, PEEK, TALL, type DrawerTab } from './drawer'
import { IconButton } from './toolbar-parts'

type PhoneDrawerProps = {
    open: boolean
    /** Slid out of view for now, with everything in it kept as it is */
    isAway: boolean
    onClose: () => void
    tab: DrawerTab
    onChangeTab: (tab: DrawerTab) => void
    height: number
    onChangeHeight: (height: number) => void
    tabRef: RefObject<HTMLButtonElement | null>
    /** What opened it, which gets the focus back */
    barRef: RefObject<HTMLButtonElement | null>
    /** Uses up an Esc pressed on the map, if that has something of its own to cancel */
    onMapEscape: () => boolean
    /** At the top, whichever tab is open */
    mapName: ReactNode
    children: Record<DrawerTab, ReactNode>
}

/** The desktop side panels, in a drawer over the bottom of the map. The map above it still works */
export function PhoneDrawer({
    open,
    isAway,
    onClose,
    tab,
    onChangeTab,
    height,
    onChangeHeight,
    tabRef,
    barRef,
    onMapEscape,
    mapName,
    children,
}: PhoneDrawerProps) {
    const contentRef = useRef<HTMLDivElement>(null)
    const isTall = height === TALL
    return (
        <Drawer
            open={open}
            onOpenChange={(next) => !next && onClose()}
            modal={false}
            snapPoints={[PEEK, TALL]}
            activeSnapPoint={height}
            setActiveSnapPoint={(next) => {
                if (typeof next === 'number') onChangeHeight(next)
            }}
            // The browser already scrolls a field into view above its keyboard
            repositionInputs={false}
        >
            {/* vaul 1.1.2 doesn't pass `modal` on to the Radix dialog it's built on, which would then trap
            focus and hide the map from screen readers. This root is closer, so it's the one that counts */}
            <Dialog
                open={open}
                onOpenChange={(next) => !next && onClose()}
                modal={false}
            >
                <DrawerContent
                    ref={contentRef}
                    inert={isAway}
                    aria-describedby={undefined}
                    onOpenAutoFocus={() => tabRef.current?.focus()}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault()
                        // Someone who has moved on to the map stays there
                        if (document.activeElement === document.body) {
                            barRef.current?.focus()
                        }
                    }}
                    onEscapeKeyDown={(event) => {
                        const isInside =
                            event.target instanceof Node &&
                            contentRef.current?.contains(event.target)
                        if (!isInside && onMapEscape()) event.preventDefault()
                    }}
                    // As tall as the window, since it slides down until only its height shows
                    className={cn(
                        'bg-card data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:h-dvh data-[vaul-drawer-direction=bottom]:max-h-none motion-reduce:animate-none! motion-reduce:transition-none!',
                        // Its transform is the library's, for dragging
                        isAway && 'translate-y-full',
                    )}
                >
                    <DrawerTitle className="sr-only">
                        Brush and selection
                    </DrawerTitle>
                    <Tabs
                        value={tab}
                        onValueChange={(value) => {
                            const next = DRAWER_TABS.find(
                                (option) => option.tab === value,
                            )
                            if (next) onChangeTab(next.tab)
                        }}
                        className="absolute inset-x-0 top-0 gap-0"
                        style={{ height: `${height * 100}dvh` }}
                    >
                        <div className="flex justify-between px-2 pt-1">
                            <IconButton
                                label={isTall ? 'Make shorter' : 'Make taller'}
                                icon={isTall ? IconChevronDown : IconChevronUp}
                                variant="ghost"
                                onClick={() =>
                                    onChangeHeight(isTall ? PEEK : TALL)
                                }
                            />
                            <IconButton
                                label="Close"
                                icon={IconX}
                                variant="ghost"
                                onClick={onClose}
                            />
                        </div>
                        {/* Dragging here selects text instead of moving the drawer */}
                        <div data-vaul-no-drag className="px-4 pb-1">
                            {mapName}
                        </div>
                        <TabsList
                            variant="line"
                            className="w-full gap-0 border-b p-0"
                        >
                            {DRAWER_TABS.map((option) => (
                                <TabsTrigger
                                    key={option.tab}
                                    ref={
                                        option.tab === tab ? tabRef : undefined
                                    }
                                    value={option.tab}
                                    className="font-heading tracking-widest after:bg-primary group-data-horizontal/tabs:after:-bottom-px data-active:text-primary dark:data-active:text-primary"
                                >
                                    {option.label}
                                </TabsTrigger>
                            ))}
                        </TabsList>
                        {DRAWER_TABS.map((option) => (
                            <TabsContent
                                key={option.tab}
                                value={option.tab}
                                // Radix fills a tab a moment after it's picked. This way it's in the same
                                // render, so focus can move straight to something in it
                                forceMount
                                // Dragging in here scrolls instead of moving the drawer
                                data-vaul-no-drag
                                className={cn(
                                    'min-h-0 touch-pan-y overflow-y-auto overscroll-contain py-3 [--card-spacing:--spacing(4)] data-[state=inactive]:hidden',
                                    'focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-inset',
                                )}
                            >
                                <div className="mx-auto max-w-md">
                                    {option.tab === tab && children[option.tab]}
                                </div>
                            </TabsContent>
                        ))}
                    </Tabs>
                </DrawerContent>
            </Dialog>
        </Drawer>
    )
}
