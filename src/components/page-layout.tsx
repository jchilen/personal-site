import { Outlet, useLocation } from 'react-router'
import { Footer } from '@/components/footer'
import { ModeToggle } from '@/components/mode-toggle'

/** What most pages share: a centered column that scrolls, the light and dark switch, and the footer */
export function PageLayout() {
    const { pathname } = useLocation()

    return (
        <div className="flex min-h-svh flex-col overflow-x-clip">
            {/* At the top of the page, like the hex bar, rather than following the scroll */}
            <ModeToggle className="absolute top-4 right-4 z-20 max-sm:hidden" />
            <main
                key={pathname}
                className="mx-auto w-full max-w-280 flex-1 px-6"
            >
                <Outlet />
            </main>

            <Footer />
        </div>
    )
}
