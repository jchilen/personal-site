import { Component, type ReactNode } from 'react'

type ErrorBoundaryProps = {
    /** Shown instead of the children once something in them fails */
    fallback: ReactNode
    /** Changing this tries the children again, like a new address does for a page */
    resetKey?: string
    children: ReactNode
}

/**
 * Keeps a failure to its own part of the page. Without one, React removes everything. The usual cause
 * is a tab that was open during a deploy, whose next download is a file that's no longer there.
 * It's a class because React has no hook for this
 */
export class ErrorBoundary extends Component<
    ErrorBoundaryProps,
    { hasFailed: boolean }
> {
    state = { hasFailed: false }

    static getDerivedStateFromError(): { hasFailed: boolean } {
        return { hasFailed: true }
    }

    componentDidUpdate({ resetKey }: ErrorBoundaryProps): void {
        if (this.state.hasFailed && resetKey !== this.props.resetKey) {
            this.setState({ hasFailed: false })
        }
    }

    render(): ReactNode {
        return this.state.hasFailed ? this.props.fallback : this.props.children
    }
}
