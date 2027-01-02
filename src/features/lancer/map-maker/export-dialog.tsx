import { useId, useMemo, useRef, useState } from 'react'
import { IconLoader2 } from '@tabler/icons-react'
import { cn } from 'cn'
import { Choice } from '@/components/choice'
import { lockedClass, underlineInputClass } from '@/components/field-styles'
import { reducedMotionClass } from '@/components/motion-styles'
import { eyebrowClass } from '@/components/text-styles'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { LOCK_REASONS } from './lock-reasons'
import { canMakeWebp, largestTileSize } from './map-canvas'
import { gridFor, MAX_MAP_NAME_LENGTH, type MapDoc } from './map-state'
import {
    EXPORT_TILE_SIZE,
    exportSizeLabel,
    IMAGE_FORMAT_NAMES,
    smallerImageNote,
} from './map-text'
import { cleanName } from './names'
import { notALogin } from './not-a-login'
import {
    IMAGE_FORMATS,
    type ExportSettings,
    type ImageFormat,
} from './page-settings'
import {
    loadExportSettings,
    storeExportSettings,
} from './page-settings-storage'
import { SettingRow } from './setting-row'
import { useImageExport } from './use-image-export'

type ExportFormProps = {
    open: boolean
    onClose: () => void
    doc: MapDoc
    onRename: (name: string) => void
}

export function ExportDialog({
    onCloseAutoFocus,
    ...form
}: ExportFormProps & {
    /** Puts focus back where it belongs, once the dialog is gone */
    onCloseAutoFocus: (event: Event) => void
}) {
    return (
        <Dialog open={form.open} onOpenChange={form.onClose}>
            <DialogContent
                aria-describedby={undefined}
                onCloseAutoFocus={onCloseAutoFocus}
                className={cn(
                    reducedMotionClass,
                    // Held by its top edge, so the formats stay put when picking one shows or hides the note
                    'top-(--top) max-h-[calc(100dvh-var(--top)-1rem)] translate-y-0 overflow-y-auto [--top:max(1rem,50dvh-19rem)]',
                )}
            >
                <DialogHeader>
                    <DialogTitle>Export</DialogTitle>
                </DialogHeader>
                <ExportForm {...form} />
            </DialogContent>
        </Dialog>
    )
}

function ExportForm({ open, onClose, doc, onRename }: ExportFormProps) {
    const nameId = useId()
    // What's typed so far. Like the one in the panel, it keeps its old name if it's left empty
    const [draft, setDraft] = useState<string | null>(null)
    const [settings, setSettings] = useState(loadExportSettings)
    const { isBusy, hasFailed, clearFailure, start } = useImageExport({
        isOpen: open,
        onDone: onClose,
    })
    const exportRef = useRef<HTMLButtonElement>(null)
    const largest = useMemo(
        () => largestTileSize(gridFor(doc.grid)),
        [doc.grid],
    )

    const formats = IMAGE_FORMATS.filter(
        (format) => format !== 'webp' || canMakeWebp(),
    )
    const format = formats.includes(settings.format) ? settings.format : 'png'
    const tileSize = format === 'svg' ? EXPORT_TILE_SIZE : largest
    const formatName = IMAGE_FORMAT_NAMES[format]
    const lockedReason = isBusy ? LOCK_REASONS.exporting : undefined

    function saveName(): string {
        const typed = cleanName(draft ?? '', MAX_MAP_NAME_LENGTH).trim()
        setDraft(null)
        if (typed === '' || typed === doc.name) return doc.name
        onRename(typed)
        return typed
    }

    function change(changes: Partial<ExportSettings>): void {
        const next = { ...settings, ...changes }
        setSettings(next)
        storeExportSettings(next)
        clearFailure()
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault()
                start(
                    { ...doc, name: saveName() },
                    { ...settings, format },
                    tileSize,
                )
            }}
            className="flex flex-col gap-5"
        >
            <div className="flex flex-col gap-1.5">
                <label htmlFor={nameId} className={eyebrowClass}>
                    Name
                </label>
                <Input
                    id={nameId}
                    value={draft ?? doc.name}
                    maxLength={MAX_MAP_NAME_LENGTH}
                    {...notALogin}
                    readOnly={isBusy}
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={saveName}
                    className={cn(underlineInputClass, isBusy && lockedClass)}
                />
            </div>
            <Choice
                label="Format"
                value={format}
                options={formats.map((option): [ImageFormat, string] => [
                    option,
                    IMAGE_FORMAT_NAMES[option],
                ])}
                onChange={(next) => change({ format: next })}
                lockedReason={lockedReason}
            />
            <div className="flex flex-col gap-4">
                <SettingRow
                    label="Grid lines"
                    hint="Turn off to use Foundry's grid instead"
                    checked={settings.gridLines}
                    lockedReason={lockedReason}
                    onChange={(gridLines) => change({ gridLines })}
                />
                <SettingRow
                    label="Borders"
                    hint="Lines between objects and object borders"
                    checked={settings.borders}
                    lockedReason={lockedReason}
                    onChange={(borders) => change({ borders })}
                />
                <SettingRow
                    label="Transparent background"
                    hint="Leaves the background out of the export"
                    checked={settings.transparentBackground}
                    lockedReason={lockedReason}
                    onChange={(transparentBackground) =>
                        change({ transparentBackground })
                    }
                />
                <SettingRow
                    label="Zones"
                    checked={settings.zones}
                    lockedReason={lockedReason}
                    onChange={(zones) => change({ zones })}
                />
                <SettingRow
                    label="Labels"
                    hint="Height numbers and zone names"
                    checked={settings.labels}
                    lockedReason={lockedReason}
                    onChange={(labels) => change({ labels })}
                />
                <SettingRow
                    label="Object names"
                    hint="Names you've typed for object types"
                    checked={settings.objectNames}
                    lockedReason={lockedReason}
                    onChange={(objectNames) => change({ objectNames })}
                />
            </div>
            <div className="flex flex-col gap-3">
                <p className="text-muted-foreground">
                    Export size: {exportSizeLabel(doc.grid, tileSize)}
                </p>
                {tileSize < EXPORT_TILE_SIZE && (
                    <p className="border border-primary bg-primary/10 px-3 py-2">
                        {smallerImageNote(doc.grid.kind, tileSize)}
                    </p>
                )}
            </div>
            <div className="flex flex-col gap-3">
                {hasFailed && (
                    <div className="flex flex-wrap items-center gap-x-1.5">
                        <p role="alert" className="text-destructive">
                            This device couldn't make the image.
                        </p>
                        {format !== 'svg' && (
                            <Button
                                type="button"
                                variant="link"
                                onClick={() => {
                                    change({ format: 'svg' })
                                    // This button is about to go away
                                    exportRef.current?.focus()
                                }}
                                className="h-6 p-0 font-sans text-sm font-normal tracking-normal text-primary normal-case"
                            >
                                Export SVG instead
                            </Button>
                        )}
                    </div>
                )}
                <Button
                    ref={exportRef}
                    type="submit"
                    aria-disabled={isBusy}
                    className={cn(
                        isBusy && 'cursor-not-allowed hover:bg-primary',
                    )}
                >
                    {isBusy ? (
                        <>
                            <IconLoader2
                                data-icon="inline-start"
                                className="animate-spin motion-reduce:animate-none"
                            />
                            {LOCK_REASONS.exporting}
                        </>
                    ) : (
                        `Export ${formatName}`
                    )}
                </Button>
            </div>
        </form>
    )
}
