import { cn } from 'cn'
import { plainChoiceItemClass } from '@/components/field-styles'

/** A small button in the Selected panel that's filled by a picture, and gold while it's on */
export const pictureClass = cn(
    plainChoiceItemClass,
    'flex size-8 items-center justify-center p-0 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 short-desktop:size-7',
)
