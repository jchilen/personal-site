import type { RefObject } from 'react'
import { PanelHeader } from '@/components/panel-header'
import { BrushPicker, type TypesFiles } from './brush-picker'
import { MapName } from './map-name'
import type { MapDoc } from './map-state'
import { SidePanel } from './side-panel'
import type { MapEditor } from './use-map-editor'

export function LegendZonesPanel({
    doc,
    editor,
    legendRef,
    onAddZone,
    onResetLegend,
    onRename,
    ...typesFiles
}: TypesFiles & {
    legendRef: RefObject<HTMLDivElement | null>
    doc: MapDoc | null
    editor: MapEditor
    onAddZone: () => void
    onResetLegend: () => void
    onRename: (name: string) => void
}) {
    const { brush } = editor
    return (
        <SidePanel>
            {doc && brush ? (
                <>
                    <MapName
                        name={doc.name}
                        onRename={onRename}
                        className="border-b px-(--card-spacing) pb-(--card-spacing)"
                    />
                    <BrushPicker
                        doc={doc}
                        brush={brush}
                        editor={editor}
                        legendRef={legendRef}
                        onAddZone={onAddZone}
                        onResetLegend={onResetLegend}
                        {...typesFiles}
                    />
                </>
            ) : (
                <>
                    <PanelHeader label="Objects" />
                    <PanelHeader label="Zones" />
                </>
            )}
        </SidePanel>
    )
}
