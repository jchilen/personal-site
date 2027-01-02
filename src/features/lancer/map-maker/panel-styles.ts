import { cn } from 'cn'
import { plainChoiceItemClass } from '@/components/field-styles'

/** Something the page has to say, until it's dismissed */
export const noticeClass = 'border border-primary bg-primary/10 text-sm'

/** One that goes across the page, under the toolbar */
export const pageNoticeClass = cn(
    noticeClass,
    'mx-3 mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 min-[1200px]:mx-6',
)

/** A small button in the Selected panel that's filled by a picture, and gold while it's on */
export const pictureClass = cn(
    plainChoiceItemClass,
    'flex size-8 items-center justify-center p-0 outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 short-desktop:size-7',
)
