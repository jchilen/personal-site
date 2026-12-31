import { useId } from 'react'
import { cn } from 'cn'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Switch } from '@/components/ui/switch'
import { useMediaQuery } from '@/hooks/use-media-query'
import { DESKTOP_QUERY } from './screen-sizes'

type SettingRowProps = {
    label: string
    checked: boolean
    /** What the label doesn't say, as a tooltip. Only on desktop, where there's room beside the dialog */
    hint?: string
    lockedReason?: string
    onChange: (checked: boolean) => void
}

/** A switch at the end of its label's line */
export function SettingRow({
    label,
    checked,
    hint,
    lockedReason,
    onChange,
}: SettingRowProps) {
    const id = useId()
    const isDesktop = useMediaQuery(DESKTOP_QUERY)
    const tooltip = isDesktop ? hint : undefined
    const locked = lockedReason !== undefined
    return (
        <div className="relative flex items-center justify-between gap-4">
            <label htmlFor={id}>{label}</label>
            {/* On the right, so it doesn't cover the row above */}
            <Hint
                label={lockedReason ?? tooltip ?? null}
                side={tooltip === undefined ? 'top' : 'right'}
            >
                <Switch
                    id={id}
                    checked={checked}
                    aria-disabled={locked}
                    onCheckedChange={(next) => {
                        if (!locked) onChange(next)
                    }}
                    className={cn(
                        locked && lockedClass,
                        // Reaches over the whole row, so its tooltip shows from the label too
                        tooltip && 'static after:inset-0',
                    )}
                />
            </Hint>
        </div>
    )
}
