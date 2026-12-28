import { ReloadButton } from '@/components/reload-button'
import { focusOnMount } from '@/lib/focus'

/** In place of a page that failed, usually because its file couldn't be downloaded */
export function PageError() {
    return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-8 px-6 text-center">
            <title>Something went wrong // IceNine</title>
            <h1
                ref={focusOnMount}
                tabIndex={-1}
                className="font-heading text-3xl font-semibold tracking-widest uppercase outline-none sm:text-5xl"
            >
                Something went wrong
            </h1>
            <ReloadButton />
        </main>
    )
}
