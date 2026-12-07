import { useSearchParams } from 'react-router'

export type RunView = 'simple' | 'detailed'

export const useRunView = () => {
    const [searchParams, setSearchParams] = useSearchParams()
    const view: RunView = searchParams.get('view') === 'detailed' ? 'detailed' : 'simple'

    const changeView = (nextView: RunView) => {
        const nextParams = new URLSearchParams(searchParams)
        if (nextView === 'detailed') {
            nextParams.set('view', 'detailed')
        } else {
            nextParams.delete('view')
        }
        setSearchParams(nextParams)
    }

    return { view, changeView }
}
