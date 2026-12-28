import { PanelHeader } from '@/components/panel-header'
import { BrushPicker } from './brush-picker'
import type { MapDoc } from './map-state'
import { SidePanel } from './side-panel'
import type { MapEditor } from './use-map-editor'

export function LegendZonesPanel({
    doc,
    editor,
    onAddZone,
    onResetLegend,
}: {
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
                />
            ) : (
                <>
                    <PanelHeader number={1} label="Legend" />
                    <PanelHeader number={2} label="Zones" />
                </>
            )}
        </SidePanel>
    )
}
