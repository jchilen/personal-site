import { useId, useState } from 'react'
import { cn } from 'cn'
import { eyebrowClass } from '@/components/text-styles'
import { MAX_MAP_NAME_LENGTH } from './map-state'
import { TitleField } from './title-field'

export type MapNameProps = {
    name: string
    onRename: (name: string) => void
    /** Why the map wouldn't save itself under a name, or null if it would */
    warningFor: (name: string) => string | null
    /** In one row, where there's less room */
    phoneLayout?: boolean
    className?: string
}

/** The open map's name, edited in place */
export function MapName({
    name,
    onRename,
    warningFor,
    phoneLayout,
    className,
}: MapNameProps) {
    const warningId = useId()
    const [typed, setTyped] = useState<string | null>(null)
    // Leaving the field empty keeps the old name
    const warning = warningFor(typed || name)
    return (
        <div className={cn('flex flex-col', className)}>
            <div
                className={cn(
                    'flex min-w-0',
                    phoneLayout ? 'items-baseline gap-3' : 'flex-col',
                )}
            >
                <p className={eyebrowClass}>Map</p>
                <TitleField
                    label="Map name"
                    describedBy={warning === null ? undefined : warningId}
                    name={name}
                    maxLength={MAX_MAP_NAME_LENGTH}
                    onRename={onRename}
                    onType={setTyped}
                />
            </div>
            {warning !== null && (
                <p
                    id={warningId}
                    role="alert"
                    className="mt-1 text-xs wrap-anywhere text-destructive"
                >
                    {warning}
                </p>
            )}
        </div>
    )
}
