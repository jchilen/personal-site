import {
    useRef,
    type KeyboardEvent,
    type MouseEvent,
    type ReactNode,
} from 'react'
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
    /** Applies the angle. Only there while it's a preview, which shows in gold */
    onApply?: () => void
}

export function RotateField({
    angle,
    canTurn,
    onTurn,
    onApply,
}: RotateFieldProps) {
    // After a click, focus stays on the arrow, where Enter would only turn it again
    const wasClicked = useRef(false)
    const arrow = (by: 1 | -1): ArrowProps => ({
        isLocked: !canTurn,
        onClick: ({ detail }) => {
            wasClicked.current = detail > 0
            onTurn(by)
        },
        onKeyDown: (event) => {
            if (event.key !== 'Enter' || !onApply || !wasClicked.current) return
            event.preventDefault()
            onApply()
        },
    })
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
                    {...arrow(-1)}
                >
                    <IconRotate />
                </TurnButton>
                <span
                    className={cn(
                        'w-11 text-center font-heading text-lg leading-7 font-semibold',
                        onApply && 'text-primary',
                    )}
                >
                    {angle}°
                </span>
                <TurnButton
                    label="Rotate right"
                    keys={<KeyCap>R</KeyCap>}
                    {...arrow(1)}
                >
                    <IconRotateClockwise />
                </TurnButton>
            </div>
        </div>
    )
}

type ArrowProps = {
    isLocked: boolean
    onClick: (event: MouseEvent) => void
    onKeyDown: (event: KeyboardEvent) => void
}

type TurnButtonProps = ArrowProps & {
    label: string
    keys: ReactNode
    children: ReactNode
}

function TurnButton({
    label,
    keys,
    isLocked,
    onClick,
    onKeyDown,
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
                onClick={(event) => {
                    if (!isLocked) onClick(event)
                }}
                onKeyDown={onKeyDown}
                className={cn('size-7', isLocked && lockedButtonClass)}
            >
                {children}
            </Button>
        </Hint>
    )
}
