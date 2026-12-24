import { Link } from 'react-router'
import { CategoryBar } from '@/components/category-bar'
import { Eyebrow } from '@/components/eyebrow'
import { Button } from '@/components/ui/button'

/** Any address that isn't a page, like a mistyped one */
export function NotFoundPage() {
    return (
        <>
            <title>Page not found // IceNine</title>
            {/* The server answers every address with the site itself, so this keeps a wrong one out of
                search results */}
            <meta name="robots" content="noindex" />
            <CategoryBar floating />
            <section className="flex flex-col items-center pt-24 pb-16 text-center">
                <Eyebrow>404</Eyebrow>
                {/* tabIndex -1 and no outline: App focuses this heading after moving to the page */}
                <h1
                    tabIndex={-1}
                    className="mt-3 font-heading text-3xl font-semibold tracking-widest uppercase outline-none sm:text-5xl"
                >
                    Oops, this page doesn't exist!
                </h1>
                <Button asChild variant="link" className="mt-8">
                    <Link to="/">Back to the home page</Link>
                </Button>
            </section>
        </>
    )
}
