import { Button } from '@/components/ui/button'

export function ReloadButton() {
    return (
        <Button type="button" onClick={() => window.location.reload()}>
            Reload
        </Button>
    )
}
