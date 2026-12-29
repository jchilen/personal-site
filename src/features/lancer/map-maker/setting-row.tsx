import { useId } from 'react'
import { cn } from 'cn'
import { lockedClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Switch } from '@/components/ui/switch'

type SettingRowProps = {
    label: string
    checked: boolean
    lockedReason?: string
    onChange: (checked: boolean) => void
}

/** A switch at the end of its label's line */
export function SettingRow({
    label,
    checked,
    lockedReason,
    onChange,
}: SettingRowProps) {
    const id = useId()
    const locked = lockedReason !== undefined
    return (
        <div className="flex items-center justify-between gap-4">
            <label htmlFor={id}>{label}</label>
            <Hint label={lockedReason ?? null}>
                <Switch
                    id={id}
                    checked={checked}
                    aria-disabled={locked}
                    onCheckedChange={(next) => {
                        if (!locked) onChange(next)
                    }}
                    className={cn(locked && lockedClass)}
                />
            </Hint>
        </div>
    )
}
