import { lazy, Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router'
import { ErrorBoundary } from '@/components/error-boundary'
import { PageLayout } from '@/components/page-layout'
import { PageStart } from '@/components/page-start'
import { HomePage } from '@/pages/home/home-page'
import { SafeLeadPage } from '@/features/tools/safe-lead/safe-lead-page'
import { ConfidencePage } from '@/features/tools/confidence/confidence-page'
import { PollsPage } from '@/features/tools/polls/polls-page'
import { BallotPage } from '@/features/tools/polls/ballot-page'
import { ImprovingEfficientlyPage } from '@/features/articles/improving-efficiently/improving-efficiently-page'
import { PortfolioPage } from '@/features/articles/portfolio/portfolio-page'
import { PageError } from '@/pages/page-error'
import { ComingSoonPage } from '@/pages/coming-soon-page'
import { NotFoundPage } from '@/pages/not-found-page'
import { AdminPage } from '@/features/tools/polls/admin-page'
import { ResultsPage } from '@/features/tools/polls/results-page'
import { ChanceToHitPage } from '@/features/lancer/chance-to-hit/chance-to-hit-page'
import { SurvivabilityPage } from '@/features/lancer/survivability/survivability-page'
import { GalleryPage } from '@/features/lancer/gallery/gallery-page'

// Downloaded only when someone opens it, since it's a large editor most visitors never use. The
// import has to give React a default export, and our pages use named ones
const MapMakerPage = lazy(() =>
    import('@/features/lancer/map-maker/map-maker-page').then((module) => ({
        default: module.MapMakerPage,
    })),
)

function App() {
    const { pathname } = useLocation()
    return (
        <ErrorBoundary resetKey={pathname} fallback={<PageError />}>
            <Suspense>
                <Routes>
                    {/* Fills the window and never scrolls, so it goes without the shared layout */}
                    <Route
                        path="/lancer/map-maker"
                        element={<MapMakerPage />}
                    />
                    <Route element={<PageLayout />}>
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
                        <Route
                            path="/tools/polls/:id"
                            element={<BallotPage />}
                        />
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
                        <Route
                            path="/lancer/gallery"
                            element={<GalleryPage />}
                        />
                        <Route
                            path="/articles/the-article"
                            element={<ImprovingEfficientlyPage />}
                        />
                        <Route
                            path="/articles/portfolio"
                            element={<PortfolioPage />}
                        />
                        <Route
                            path="/lancer/links"
                            element={<ComingSoonPage />}
                        />
                        <Route path="*" element={<NotFoundPage />} />
                    </Route>
                </Routes>
                <PageStart />
            </Suspense>
        </ErrorBoundary>
    )
}

export default App
