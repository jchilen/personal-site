import {
    Fragment,
    useId,
    useRef,
    type ComponentType,
    type ReactElement,
} from 'react'
import { cn } from 'cn'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type MenuAction = {
    label: string
    icon?: ComponentType
    lockedReason?: string
    /** Runs once the menu has closed and focus is back on its button, so a dialog can return it there */
    onSelect: () => void
}

export type MenuSection = { caption?: string; actions: MenuAction[] }

type ActionMenuProps = {
    /** With a line between each */
    sections: MenuSection[]
    align?: 'start' | 'end'
    /** The button that opens the menu */
    children: ReactElement
}

/** A button that opens a menu of actions. Locked ones stay in the list and say why */
export function ActionMenu({
    sections,
    align = 'start',
    children,
}: ActionMenuProps) {
    // Beside the items, unless the menu is against the right edge, where a phone has no room for it
    const hintSide = align === 'end' ? 'top' : 'right'
    const captionId = useId()
    const triggerRef = useRef<HTMLButtonElement>(null)
    const picked = useRef<(() => void) | null>(null)

    return (
        <DropdownMenu>
            <DropdownMenuTrigger ref={triggerRef} asChild>
                {children}
            </DropdownMenuTrigger>
            <DropdownMenuContent
                align={align}
                onCloseAutoFocus={(event) => {
                    const run = picked.current
                    if (!run) return
                    picked.current = null
                    event.preventDefault()
                    triggerRef.current?.focus()
                    run()
                }}
                className={reducedMotionClass}
            >
                {sections.map(({ caption, actions }, i) => (
                    <Fragment key={i}>
                        {i > 0 && <DropdownMenuSeparator />}
                        <DropdownMenuGroup
                            aria-labelledby={caption && `${captionId}-${i}`}
                        >
                            {caption && (
                                <DropdownMenuLabel
                                    id={`${captionId}-${i}`}
                                    className="pb-1"
                                >
                                    {caption}
                                </DropdownMenuLabel>
                            )}
                            {actions.map(
                                ({
                                    label,
                                    icon: Icon,
                                    lockedReason,
                                    onSelect,
                                }) => (
                                    <Hint
                                        key={label}
                                        label={lockedReason ?? null}
                                        side={hintSide}
                                    >
                                        <DropdownMenuItem
                                            aria-disabled={
                                                lockedReason !== undefined
                                            }
                                            onSelect={(event) => {
                                                // Keeps the menu open, since nothing happened
                                                if (lockedReason)
                                                    event.preventDefault()
                                                else picked.current = onSelect
                                            }}
                                            className={cn(
                                                'cursor-pointer',
                                                // Highlighting a locked item doesn't fill it in, so it still looks locked
                                                lockedReason &&
                                                    `${lockedClass} focus:bg-transparent`,
                                            )}
                                        >
                                            {Icon && <Icon />}
                                            {label}
                                        </DropdownMenuItem>
                                    </Hint>
                                ),
                            )}
                        </DropdownMenuGroup>
                    </Fragment>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
