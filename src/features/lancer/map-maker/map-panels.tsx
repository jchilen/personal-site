import { PanelHeader } from '@/components/panel-header'
import { BrushPicker, type TypesFiles } from './brush-picker'
import type { MapDoc } from './map-state'
import { SidePanel } from './side-panel'
import type { MapEditor } from './use-map-editor'

export function LegendZonesPanel({
    doc,
    editor,
    onAddZone,
    onResetLegend,
    ...typesFiles
}: TypesFiles & {
    doc: MapDoc | null
    editor: MapEditor
    onAddZone: () => void
    onResetLegend: () => void
}) {
    const { brush } = editor
    return (
        <SidePanel>
            {doc && brush ? (
                <BrushPicker
                    doc={doc}
                    brush={brush}
                    editor={editor}
                    onAddZone={onAddZone}
                    onResetLegend={onResetLegend}
                    {...typesFiles}
                />
            ) : (
                <>
                    <PanelHeader label="Objects" />
                    <PanelHeader label="Zones" />
                </>
            )}
        </SidePanel>
    )
}
