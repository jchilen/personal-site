import { Button } from '@/components/ui/button'
import { pageNoticeClass } from './panel-styles'

/** Says the browser refused to store the open map */
export function SaveFailedNotice({ onDismiss }: { onDismiss: () => void }) {
    return (
        <div className={pageNoticeClass}>
            <p role="alert" className="min-w-0 flex-1 basis-64">
                Your browser couldn't save this map. It's still open, and
                nothing is lost.
            </p>
            <Button
                type="button"
                variant="ghost"
                size="sm"
                className="px-2"
                onClick={onDismiss}
            >
                Dismiss
            </Button>
        </div>
    )
}
