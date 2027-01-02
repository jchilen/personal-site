import { Button } from '@/components/ui/button'
import { downloadFile } from './map-file'
import { pageNoticeClass } from './panel-styles'

type RejectedMapNoticeProps = {
    /** The autosave that didn't load, exactly as it was stored */
    saved: string
    onDismiss: () => void
}

/** Says a saved map was moved aside, and how to get it back */
export function RejectedMapNotice({
    saved,
    onDismiss,
}: RejectedMapNoticeProps) {
    return (
        <div className={pageNoticeClass}>
            <p role="alert" className="min-w-0 flex-1 basis-64">
                A saved map couldn't be opened, so it was moved aside in this
                browser. To try it again, download it and open the file with
                Load.
            </p>
            <div className="flex flex-wrap gap-1">
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                        downloadFile(
                            new Blob([saved], { type: 'application/json' }),
                            'map-backup.json',
                        )
                    }
                >
                    Download old map
                </Button>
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
        </div>
    )
}
