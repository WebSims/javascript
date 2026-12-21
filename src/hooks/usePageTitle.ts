import { useEffect } from 'react'
import { HOME_TITLE, getPageTitle } from '@/lib/pageTitle'

// Names the page in the browser tab while it is open: usePageTitle('For Loop', 'Example').
export const usePageTitle = (...parts: (string | null | undefined | false)[]) => {
    const title = getPageTitle(parts)

    useEffect(() => {
        document.title = title
        return () => {
            document.title = HOME_TITLE
        }
    }, [title])
}
