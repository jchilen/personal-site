import { useRef, type ComponentType, type ReactElement } from 'react'
import { cn } from 'cn'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { reducedMotionClass } from '@/components/motion-styles'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type MenuAction = {
    label: string
    icon?: ComponentType
    lockedReason?: string
    /** Runs once the menu has closed and focus is back on its button, so a dialog can return it there */
    onSelect: () => void
}

type ActionMenuProps = {
    actions: MenuAction[]
    align?: 'start' | 'end'
    /** The button that opens the menu */
    children: ReactElement
}

/** A button that opens a menu of actions. Locked ones stay in the list and say why */
export function ActionMenu({
    actions,
    align = 'start',
    children,
}: ActionMenuProps) {
    // Beside the items, unless the menu is against the right edge, where a phone has no room for it
    const hintSide = align === 'end' ? 'top' : 'right'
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
                {actions.map(
                    ({ label, icon: Icon, lockedReason, onSelect }) => (
                        <Hint
                            key={label}
                            label={lockedReason ?? null}
                            side={hintSide}
                        >
                            <DropdownMenuItem
                                aria-disabled={lockedReason !== undefined}
                                onSelect={(event) => {
                                    // Keeps the menu open, since nothing happened
                                    if (lockedReason) event.preventDefault()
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
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
