import { cn } from 'cn'
import { eyebrowClass } from '@/components/text-styles'
import { MAX_MAP_NAME_LENGTH } from './map-state'
import { TitleField } from './title-field'

type MapNameProps = {
    name: string
    onRename: (name: string) => void
    /** In one row, where there's less room */
    phoneLayout?: boolean
    className?: string
}

/** The open map's name, edited in place */
export function MapName({
    name,
    onRename,
    phoneLayout,
    className,
}: MapNameProps) {
    return (
        <div
            className={cn(
                'flex min-w-0',
                phoneLayout ? 'items-baseline gap-3' : 'flex-col',
                className,
            )}
        >
            <p className={eyebrowClass}>Map</p>
            <TitleField
                label="Map name"
                name={name}
                maxLength={MAX_MAP_NAME_LENGTH}
                onRename={onRename}
            />
        </div>
    )
}
