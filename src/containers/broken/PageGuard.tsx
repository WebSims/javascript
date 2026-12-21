import React from 'react'
import { isLoadError, reloadForNewRelease } from '@/lib/loadError'
import BrokenPage from './BrokenPage'

type PageGuardProps = {
    // the address that is open: a move to another address gives the page a new try
    place: string
    children: React.ReactNode
}

type PageGuardState = {
    error: unknown
    hasFailed: boolean
    isReloading: boolean
}

const WORKING: PageGuardState = { error: null, hasFailed: false, isReloading: false }

// Without this, one failure anywhere in a page left the whole screen empty. Two things fail:
// - The files of a page do not arrive, mostly because a new release replaced them while the
//   tab was open. The page then loads itself afresh, once, and is the new release.
// - Something goes wrong inside a page. The page then says so and offers ways to go on.
class PageGuard extends React.Component<PageGuardProps, PageGuardState> {
    state = WORKING

    static getDerivedStateFromError(error: unknown): Partial<PageGuardState> {
        return { error, hasFailed: true }
    }

    componentDidCatch(error: unknown) {
        if (isLoadError(error) && reloadForNewRelease()) this.setState({ isReloading: true })
    }

    componentDidUpdate(previous: PageGuardProps) {
        if (previous.place !== this.props.place && this.state.hasFailed) this.setState(WORKING)
    }

    render() {
        const { error, hasFailed, isReloading } = this.state
        if (!hasFailed) return this.props.children
        return <BrokenPage error={error} isLoad={isLoadError(error)} isReloading={isReloading} />
    }
}

export default PageGuard
