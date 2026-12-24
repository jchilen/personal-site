import { cn } from 'cn'
import { Link } from 'react-router'
import { SectionTitle } from '@/components/section-title'
import { glideClass } from '@/components/motion-styles'
import { FormError } from './form-error'

export type PollListItem = {
    id: string
    title: string
    to: string
    badge: string
    open: boolean
}

export function PollList({
    title,
    items,
    error,
}: {
    title: string
    items: PollListItem[]
    // Why the list couldn't load or update, if it couldn't
    error: string | null
}) {
    return (
        <section className={`border bg-card p-4 ${glideClass}`}>
            <SectionTitle>{title}</SectionTitle>
            {error !== null && (
                <div className="mt-3">
                    <FormError message={error} />
                </div>
            )}
            {items.length === 0 && error === null && (
                <p className="mt-3 text-sm text-muted-foreground">
                    No current polls
                </p>
            )}
            {items.length > 0 && (
                <ul className="mt-3 divide-y">
                    {items.map((item) => (
                        <li key={item.id}>
                            <Link
                                to={item.to}
                                className="flex items-center gap-3 py-2.5 transition-colors hover:text-cat-tools"
                            >
                                <span className="min-w-0 flex-1 truncate">
                                    {item.title}
                                </span>
                                <span
                                    className={cn(
                                        'shrink-0 border px-1.5 py-0.5 font-heading text-xs tracking-eyebrow uppercase',
                                        item.open
                                            ? 'border-cat-tools/40 text-cat-tools'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    {item.badge}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}
