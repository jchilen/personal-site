import type { ReactNode } from 'react'
import { IconRotate, IconRotateClockwise } from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedButtonClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { eyebrowClass } from '@/components/text-styles'
import { Button } from '@/components/ui/button'
import { KeyCap } from './key-cap'
import { LOCK_REASONS } from './lock-reasons'

type RotateFieldProps = {
    /** In degrees */
    angle: number
    /** False for a shape that looks the same at every angle */
    canTurn: boolean
    /** One step to the right, or with -1 to the left */
    onTurn: (by: 1 | -1) => void
}

export function RotateField({ angle, canTurn, onTurn }: RotateFieldProps) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className={eyebrowClass}>Rotate</span>
            <div className="flex items-center gap-1">
                <TurnButton
                    label="Rotate left"
                    keys={
                        <>
                            <KeyCap>Shift</KeyCap> + <KeyCap>R</KeyCap>
                        </>
                    }
                    isLocked={!canTurn}
                    onClick={() => onTurn(-1)}
                >
                    <IconRotate />
                </TurnButton>
                <span className="w-11 text-center font-heading text-lg leading-7 font-semibold">
                    {angle}°
                </span>
                <TurnButton
                    label="Rotate right"
                    keys={<KeyCap>R</KeyCap>}
                    isLocked={!canTurn}
                    onClick={() => onTurn(1)}
                >
                    <IconRotateClockwise />
                </TurnButton>
            </div>
        </div>
    )
}

type TurnButtonProps = {
    label: string
    keys: ReactNode
    isLocked: boolean
    onClick: () => void
    children: ReactNode
}

function TurnButton({
    label,
    keys,
    isLocked,
    onClick,
    children,
}: TurnButtonProps) {
    return (
        <Hint
            label={isLocked ? LOCK_REASONS.sameAtEveryAngle : label}
            after={isLocked ? undefined : keys}
        >
            <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={label}
                aria-disabled={isLocked}
                onClick={() => {
                    if (!isLocked) onClick()
                }}
                className={cn('size-7', isLocked && lockedButtonClass)}
            >
                {children}
            </Button>
        </Hint>
    )
}
