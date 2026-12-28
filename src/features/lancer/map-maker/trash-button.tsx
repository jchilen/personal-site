import { IconTrash } from '@tabler/icons-react'
import { cn } from 'cn'
import { Hint } from '@/components/hint'

type TrashButtonProps = {
    label: string
    onClick: () => void
    /** The mouse has reached it, or left it */
    onPreview?: (isOver: boolean) => void
    className?: string
}

/** Deletes a row. For the mouse and fingers: Tab skips it, since the Delete key does the same on its row */
export function TrashButton({
    label,
    onClick,
    onPreview,
    className,
}: TrashButtonProps) {
    return (
        <Hint label={label} side="right">
            <button
                type="button"
                tabIndex={-1}
                aria-label={label}
                // A menu row selects on both of these
                onPointerUp={(event) => event.stopPropagation()}
                onClick={(event) => {
                    event.stopPropagation()
                    onClick()
                }}
                onPointerEnter={() => onPreview?.(true)}
                onPointerLeave={() => onPreview?.(false)}
                className={cn(
                    'flex size-7 shrink-0 cursor-pointer items-center justify-center hover:bg-destructive/20',
                    className,
                )}
            >
                {/* By its stroke, since a highlighted menu row changes the text color of everything in it */}
                <IconTrash className="size-4 stroke-destructive" />
            </button>
        </Hint>
    )
}
