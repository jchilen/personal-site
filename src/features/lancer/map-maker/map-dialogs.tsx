import { Choice } from '@/components/choice'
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
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import type { GridSize } from './map-state'
import { NewMapForm } from './new-map-form'
import type { MergeChoice } from './page-settings'
import { SettingRow } from './setting-row'

export type MapDialogProps = {
    open: boolean
    onClose: () => void
    /** Puts focus back where it belongs, once the dialog is gone */
    onCloseAutoFocus: (event: Event) => void
}

export function NewMapDialog({
    open,
    onClose,
    onCloseAutoFocus,
    onCreate,
}: MapDialogProps & { onCreate: (size: GridSize) => void }) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                aria-describedby={undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                className={reducedMotionClass}
            >
                <DialogHeader>
                    <DialogTitle>New map</DialogTitle>
                </DialogHeader>
                <NewMapForm onCreate={onCreate} />
            </DialogContent>
        </Dialog>
    )
}

/** Asks before replacing a map that has anything on it */
export function DiscardDialog({
    open,
    onClose,
    onCloseAutoFocus,
    onSaveFirst,
    onDiscard,
}: MapDialogProps & { onSaveFirst: () => void; onDiscard: () => void }) {
    return (
        <AlertDialog open={open} onOpenChange={onClose}>
            <AlertDialogContent
                onCloseAutoFocus={onCloseAutoFocus}
                className={reducedMotionClass}
            >
                <AlertDialogHeader>
                    <AlertDialogTitle>Discard current map?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This can't be undone.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    {/* Plain buttons: AlertDialogAction would close the dialog itself, right after
                        these had opened the next one */}
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onSaveFirst}
                    >
                        Save first
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        onClick={onDiscard}
                    >
                        Discard
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

/** Asks first, since undo doesn't cover the legend */
export function ResetLegendDialog({
    open,
    onClose,
    onCloseAutoFocus,
    onReset,
}: MapDialogProps & { onReset: () => void }) {
    return (
        <AlertDialog open={open} onOpenChange={onClose}>
            <AlertDialogContent
                onCloseAutoFocus={onCloseAutoFocus}
                className={reducedMotionClass}
            >
                <AlertDialogHeader>
                    <AlertDialogTitle>Reset object types?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This removes your types and custom zones. Objects on the
                        map stay.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={onReset}>
                        Reset
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

export function LoadErrorDialog({
    message,
    open,
    onClose,
    onCloseAutoFocus,
}: MapDialogProps & { message: string }) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                role="alertdialog"
                aria-describedby={undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                showCloseButton={false}
                className={reducedMotionClass}
            >
                <DialogHeader>
                    <DialogTitle className="font-sans text-base leading-normal font-normal tracking-normal normal-case">
                        {message}
                    </DialogTitle>
                </DialogHeader>
                <DialogFooter showCloseButton />
            </DialogContent>
        </Dialog>
    )
}

type SettingsDialogProps = MapDialogProps & {
    rulers: boolean
    objectNames: boolean
    swapZoom: boolean
    merging: MergeChoice
    onChangeRulers: (on: boolean) => void
    onChangeObjectNames: (on: boolean) => void
    onChangeSwapZoom: (on: boolean) => void
    onChangeMerging: (choice: MergeChoice) => void
}

export function SettingsDialog({
    open,
    onClose,
    onCloseAutoFocus,
    rulers,
    objectNames,
    swapZoom,
    merging,
    onChangeRulers,
    onChangeObjectNames,
    onChangeSwapZoom,
    onChangeMerging,
}: SettingsDialogProps) {
    return (
        <Dialog open={open} onOpenChange={onClose}>
            <DialogContent
                aria-describedby={undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                className={reducedMotionClass}
            >
                <DialogHeader>
                    <DialogTitle>Settings</DialogTitle>
                </DialogHeader>
                <div className="flex flex-col gap-4">
                    <SettingRow
                        label="Rulers"
                        checked={rulers}
                        onChange={onChangeRulers}
                    />
                    <SettingRow
                        label="Show object names"
                        checked={objectNames}
                        onChange={onChangeObjectNames}
                    />
                    <SettingRow
                        label="Swap wheel zoom and scroll"
                        checked={swapZoom}
                        onChange={onChangeSwapZoom}
                    />
                    <Choice
                        label="Merge touching objects"
                        value={merging}
                        options={[
                            ['default', 'Default'],
                            ['on', 'On everywhere'],
                            ['off', 'Off everywhere'],
                        ]}
                        note="Default: Draw merges, Stamp doesn't."
                        onChange={onChangeMerging}
                    />
                </div>
            </DialogContent>
        </Dialog>
    )
}
