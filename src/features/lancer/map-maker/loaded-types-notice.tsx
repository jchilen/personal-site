import { useEffect, useRef } from 'react'
import { IconX } from '@tabler/icons-react'
import { cn } from 'cn'
import { noticeClass } from './panel-styles'
import { IconButton } from './toolbar-parts'

type LoadedTypesNoticeProps = {
    text: string
    onDismiss: () => void
    className?: string
}

/** Says what loading object types or custom zones did */
export function LoadedTypesNotice({
    text,
    onDismiss,
    className,
}: LoadedTypesNoticeProps) {
    const ref = useRef<HTMLDivElement>(null)

    // The types just added can push it out of view
    useEffect(() => {
        ref.current?.scrollIntoView({ block: 'nearest' })
    }, [])

    return (
        <div
            ref={ref}
            className={cn(
                noticeClass,
                'flex scroll-my-3 items-start gap-1 py-1 pr-1 pl-3',
                className,
            )}
        >
            <p role="alert" className="min-w-0 flex-1 py-1">
                {text}
            </p>
            <IconButton
                label="Dismiss"
                icon={IconX}
                variant="ghost"
                className="size-7"
                onClick={onDismiss}
            />
        </div>
    )
}
