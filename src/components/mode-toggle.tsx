import { Button } from '@/components/ui/button'
import { useModeSwitch } from '@/hooks/use-mode-switch'

export function ModeToggle({ className }: { className?: string }) {
    const { label, icon: Icon, switchMode } = useModeSwitch()

    return (
        <Button
            variant="framed"
            size="sm"
            className={className}
            onClick={switchMode}
        >
            <Icon data-icon="inline-start" />
            {label}
        </Button>
    )
}
