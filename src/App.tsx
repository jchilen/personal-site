import { Footer } from '@/components/footer'
import { ModeToggle } from '@/components/mode-toggle'
import { useEffect, useEffectEvent, useRef } from 'react'
import { Routes, Route, useLocation } from 'react-router'
import { scrollToSection } from '@/lib/scroll-to-section'
import { HomePage } from '@/pages/home/home-page'
import { SafeLeadPage } from '@/features/tools/safe-lead/safe-lead-page'
import { ConfidencePage } from '@/features/tools/confidence/confidence-page'
import { PollsPage } from '@/features/tools/polls/polls-page'
import { BallotPage } from '@/features/tools/polls/ballot-page'
import { ImprovingEfficientlyPage } from '@/features/articles/improving-efficiently/improving-efficiently-page'
import { PortfolioPage } from '@/features/articles/portfolio/portfolio-page'
import { ComingSoonPage } from '@/pages/coming-soon-page'
import { NotFoundPage } from '@/pages/not-found-page'
import { AdminPage } from '@/features/tools/polls/admin-page'
import { ResultsPage } from '@/features/tools/polls/results-page'
import { ChanceToHitPage } from '@/features/lancer/chance-to-hit/chance-to-hit-page'
import { SurvivabilityPage } from '@/features/lancer/survivability/survivability-page'
import { GalleryPage } from '@/features/lancer/gallery/gallery-page'

function App() {
    const { pathname, hash } = useLocation()
    // The page focus was last moved for, so a real page change can be told apart from the first
    // load, a link to a heading on the same page, or StrictMode running the effect twice
    const focusedPathname = useRef(pathname)

    // A page opens at its top, or at the section its address names, like /#contact. The browser can't
    // do that itself, since it looks for the section before React has drawn it. Links to a section
    // on the page you're already on are left to the browser, so this is an Effect Event: it reads
    // the hash without the effect below running again each time the hash changes
    const scrollToStart = useEffectEvent(() => {
        const section = document.getElementById(hash.slice(1))
        if (section) return scrollToSection(section)
        window.scrollTo(0, 0)
    })

    useEffect(() => {
        const cancelScroll = scrollToStart()

        // After moving to another page, focus its heading. Otherwise focus drops to the top of the
        // document and screen readers don't say a new page loaded. Each page's h1 has tabIndex -1
        // so it can take focus
        if (focusedPathname.current !== pathname) {
            focusedPathname.current = pathname
            document
                .querySelector<HTMLElement>('main h1')
                ?.focus({ preventScroll: true })
        }
        return cancelScroll
    }, [pathname])

    return (
        <div className="flex min-h-svh flex-col overflow-x-clip">
            {/* At the top of the page, like the hex bar, rather than following the scroll */}
            <ModeToggle className="absolute top-4 right-4 z-20 max-sm:hidden" />
            <main
                key={pathname}
                className="mx-auto w-full max-w-280 flex-1 px-6"
            >
                <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route
                        path="/tools/safe-lead-calculator"
                        element={<SafeLeadPage />}
                    />
                    <Route
                        path="/tools/confidence-calculator"
                        element={<ConfidencePage />}
                    />
                    <Route path="/tools/polls" element={<PollsPage />} />
                    <Route path="/tools/polls/:id" element={<BallotPage />} />
                    <Route
                        path="/tools/polls/:id/admin"
                        element={<AdminPage />}
                    />
                    <Route
                        path="/tools/polls/:id/results"
                        element={<ResultsPage />}
                    />
                    <Route
                        path="/lancer/chance-to-hit"
                        element={<ChanceToHitPage />}
                    />
                    <Route
                        path="/lancer/survivability"
                        element={<SurvivabilityPage />}
                    />
                    <Route path="/lancer/gallery" element={<GalleryPage />} />
                    <Route
                        path="/articles/the-article"
                        element={<ImprovingEfficientlyPage />}
                    />
                    <Route
                        path="/articles/portfolio"
                        element={<PortfolioPage />}
                    />
                    <Route path="/lancer/links" element={<ComingSoonPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
            </main>

            <Footer />
        </div>
    )
}

export default App
