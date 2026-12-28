import type { ReactNode } from 'react'
import { cn } from 'cn'
import { flatCardClass } from '@/components/card-styles'
import { Card } from '@/components/ui/card'

/** One of the panels beside the map */
export function SidePanel({ children }: { children: ReactNode }) {
    return (
        <Card
            size="sm"
            className={cn(
                flatCardClass,
                'min-h-0 overflow-y-auto short-desktop:data-[size=sm]:[--card-spacing:--spacing(2.5)]',
            )}
        >
            {children}
        </Card>
    )
}
