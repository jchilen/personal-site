import { reducedMotionClass } from '@/components/motion-styles'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type ConfirmDialogProps = {
    open: boolean
    title: string
    description?: string
    /** The button that goes ahead */
    action: string
    onConfirm: () => void
    onClose: () => void
    /** Puts focus back where it belongs, once the dialog is gone */
    onCloseAutoFocus: (event: Event) => void
}

/** Asks before something that can't be undone */
export function ConfirmDialog({
    open,
    title,
    description,
    action,
    onConfirm,
    onClose,
    onCloseAutoFocus,
}: ConfirmDialogProps) {
    return (
        <AlertDialog open={open} onOpenChange={onClose}>
            <AlertDialogContent
                // Radix warns without one, unless it's left out on purpose
                {...(description === undefined && {
                    'aria-describedby': undefined,
                })}
                onCloseAutoFocus={onCloseAutoFocus}
                className={reducedMotionClass}
            >
                <AlertDialogHeader>
                    <AlertDialogTitle className="wrap-anywhere">
                        {title}
                    </AlertDialogTitle>
                    {description !== undefined && (
                        <AlertDialogDescription>
                            {description}
                        </AlertDialogDescription>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        variant="destructive"
                        onClick={onConfirm}
                    >
                        {action}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}
