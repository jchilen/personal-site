import { Button } from '@/components/ui/button'
import { pageNoticeClass } from './panel-styles'
import { STORAGE_REFUSED } from './saved-text'

/** Says the browser refused to store the open map */
export function SaveFailedNotice({ onDismiss }: { onDismiss: () => void }) {
    return (
        <div className={pageNoticeClass}>
            <p role="alert" className="min-w-0 flex-1 basis-64">
                {STORAGE_REFUSED}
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
