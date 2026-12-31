import type { ReactNode } from 'react'
import {
    IconChevronDown,
    IconDeviceFloppy,
    IconDimensions,
    IconDots,
    IconDownload,
    IconFilePlus,
    IconHelp,
    IconMap,
    IconSettings,
    IconUpload,
} from '@tabler/icons-react'
import { cn } from 'cn'
import { lockedButtonClass } from '@/components/field-styles'
import { Hint } from '@/components/hint'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/hooks/use-media-query'
import { useModeSwitch } from '@/hooks/use-mode-switch'
import { ActionMenu, type MenuAction } from './action-menu'
import { LOCK_REASONS } from './lock-reasons'
import type { MapContent } from './map-state'
import { MapWindow } from './map-window'
import { TIGHT_DESKTOP_QUERY } from './screen-sizes'
import {
    Divider,
    IconButton,
    ToolButtons,
    UndoRedo,
    type HistoryControls,
} from './toolbar-parts'
import type { MapEditor } from './use-map-editor'

export type MapToolbarProps = HistoryControls & {
    /** Null while there's no map */
    map: Pick<MapContent, 'grid' | 'colors'> | null
    editor: MapEditor
    onNewMap: () => void
    onResize: () => void
    onLoad: () => void
    onSave: () => void
    onExport: () => void
    onOpenHelp: () => void
    onOpenSettings: () => void
}

type MapActions = Record<
    'newMap' | 'resize' | 'load' | 'save' | 'help' | 'export' | 'settings',
    MenuAction
>

// Every action a menu can hold. Which ones it does depends on the layout
function mapActions({
    map,
    onNewMap,
    onResize,
    onLoad,
    onSave,
    onExport,
    onOpenHelp,
    onOpenSettings,
}: MapToolbarProps): MapActions {
    const noMap = map ? undefined : LOCK_REASONS.noMap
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
        help: { label: 'Help', icon: IconHelp, onSelect: onOpenHelp },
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

/** Outlined in gold: easy to find, without competing with Export's solid gold */
function HelpButton({ onClick }: { onClick: () => void }) {
    const isTight = useMediaQuery(TIGHT_DESKTOP_QUERY)
    return (
        <Hint label={isTight ? 'Help' : null}>
            <Button
                type="button"
                variant="outline"
                size={isTight ? 'icon-sm' : 'sm'}
                aria-label={isTight ? 'Help' : undefined}
                onClick={onClick}
                className="border-primary text-primary hover:bg-primary/10 hover:text-primary dark:hover:bg-primary/10"
            >
                <IconHelp data-icon={isTight ? undefined : 'inline-start'} />
                {!isTight && 'Help'}
            </Button>
        </Hint>
    )
}

/** The desktop toolbar: always one row */
export function DesktopToolbar(props: MapToolbarProps) {
    const { map, onOpenSettings } = props
    const actions = mapActions(props)
    const exportLocked = actions.export.lockedReason

    return (
        <div className="flex items-center gap-2 px-6 tight-desktop:gap-1.5">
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
            {map && <MapWindow map={map} editor={props.editor} />}
            <Divider />
            <UndoRedo {...props} hasMap={map !== null} />
            <Divider />
            <ToolButtons
                editor={props.editor}
                lockedReason={map ? undefined : LOCK_REASONS.noMap}
            />
            <div className="ml-auto flex items-center gap-2 tight-desktop:gap-1.5">
                <HelpButton onClick={props.onOpenHelp} />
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
    const { map, onNewMap } = props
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
            {map && <MapWindow map={map} editor={props.editor} />}
            {tools}
            <div className="ml-auto flex items-center gap-1.5 max-md:sideways:gap-1">
                <UndoRedo {...props} hasMap={map !== null} />
                <ActionMenu
                    align="end"
                    actions={[
                        actions.resize,
                        actions.load,
                        actions.save,
                        actions.help,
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
