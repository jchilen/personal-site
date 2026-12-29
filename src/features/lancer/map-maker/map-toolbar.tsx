import type { ReactNode } from 'react'
import {
    IconChevronDown,
    IconDeviceFloppy,
    IconDimensions,
    IconDots,
    IconDownload,
    IconFilePlus,
    IconMap,
    IconSettings,
    IconUpload,
} from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedButtonClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Button } from '@/components/ui/button'
import { useModeSwitch } from '@/hooks/use-mode-switch'
import { ActionMenu, type MenuAction } from './action-menu'
import { LOCK_REASONS } from './lock-reasons'
import type { GridSize } from './map-state'
import {
    Divider,
    IconButton,
    SizeLabel,
    ToolButtons,
    UndoRedo,
    type HistoryControls,
} from './toolbar-parts'
import type { MapEditor } from './use-map-editor'

export type MapToolbarProps = HistoryControls & {
    /** Null while there's no map */
    size: GridSize | null
    editor: MapEditor
    onNewMap: () => void
    onResize: () => void
    onLoad: () => void
    onSave: () => void
    onExport: () => void
    onOpenSettings: () => void
}

type MapActions = Record<
    'newMap' | 'resize' | 'load' | 'save' | 'export' | 'settings',
    MenuAction
>

// Every action a menu can hold. Which ones it does depends on the layout
function mapActions({
    size,
    onNewMap,
    onResize,
    onLoad,
    onSave,
    onExport,
    onOpenSettings,
}: MapToolbarProps): MapActions {
    const noMap = size ? undefined : LOCK_REASONS.noMap
    return {
        newMap: { label: 'New map', icon: IconFilePlus, onSelect: onNewMap },
        resize: {
            label: 'Resize',
            icon: IconDimensions,
            lockedReason: noMap,
            onSelect: onResize,
        },
        load: { label: 'Load', icon: IconUpload, onSelect: onLoad },
        save: {
            label: 'Save',
            icon: IconDeviceFloppy,
            lockedReason: noMap,
            onSelect: onSave,
        },
        export: {
            label: 'Export',
            icon: IconDownload,
            lockedReason: noMap,
            onSelect: onExport,
        },
        settings: {
            label: 'Settings',
            icon: IconSettings,
            onSelect: onOpenSettings,
        },
    }
}

/** The desktop toolbar: always one row */
export function DesktopToolbar(props: MapToolbarProps) {
    const { size, onOpenSettings } = props
    const actions = mapActions(props)
    const exportLocked = actions.export.lockedReason

    return (
        <div className="flex items-center gap-2 px-6">
            <ActionMenu
                actions={[
                    actions.newMap,
                    actions.resize,
                    actions.load,
                    actions.save,
                ]}
            >
                <Button type="button" variant="framed" size="sm">
                    <IconMap data-icon="inline-start" />
                    Map
                    <IconChevronDown data-icon="inline-end" />
                </Button>
            </ActionMenu>
            {size && <SizeLabel size={size} />}
            <Divider />
            <UndoRedo {...props} hasMap={size !== null} />
            <Divider />
            <ToolButtons
                editor={props.editor}
                lockedReason={size ? undefined : LOCK_REASONS.noMap}
            />
            <div className="ml-auto flex items-center gap-2">
                <Hint label={exportLocked ?? null}>
                    <Button
                        type="button"
                        size="sm"
                        // Locked, it's outlined, since the stripes don't show on solid gold
                        variant={exportLocked ? 'outline' : 'default'}
                        aria-disabled={exportLocked !== undefined}
                        onClick={() => {
                            if (!exportLocked) props.onExport()
                        }}
                        className={cn(exportLocked && lockedButtonClass)}
                    >
                        <IconDownload data-icon="inline-start" />
                        Export
                    </Button>
                </Hint>
                <IconButton
                    label="Settings"
                    icon={IconSettings}
                    onClick={onOpenSettings}
                />
            </div>
        </div>
    )
}

/** The top toolbar of the phone layout, with everything that doesn't fit in a menu */
export function PhoneToolbar({
    tools,
    ...props
}: MapToolbarProps & {
    /** The tools and zoom, when the phone is sideways and has no row for them */
    tools?: ReactNode
}) {
    const { size, onNewMap } = props
    const actions = mapActions(props)
    const { label, icon, switchMode } = useModeSwitch()

    return (
        <div className="flex items-center gap-1.5 px-3 max-md:sideways:gap-1 max-md:sideways:px-2">
            <IconButton
                label="New map"
                icon={IconFilePlus}
                variant="framed"
                onClick={onNewMap}
            />
            {size && <SizeLabel size={size} />}
            {tools}
            <div className="ml-auto flex items-center gap-1.5 max-md:sideways:gap-1">
                <UndoRedo {...props} hasMap={size !== null} />
                <ActionMenu
                    align="end"
                    actions={[
                        actions.resize,
                        actions.load,
                        actions.save,
                        actions.export,
                        actions.settings,
                        { label, icon, onSelect: switchMode },
                    ]}
                >
                    <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label="More"
                    >
                        <IconDots />
                    </Button>
                </ActionMenu>
            </div>
        </div>
    )
}
