import { RefObject, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

// How far each visited page was scrolled, by its entry in the browser's history.
const places = new Map<string, number>()

// A long page that scrolls inside itself opens where the learner left it when they come back
// with the browser's Back or Forward. The browser does this by itself only for a page that
// scrolls as a whole, and ours do not: the header stays in place. A fresh visit starts at the top.
export const useScrollPlace = (ref: RefObject<HTMLElement | null>) => {
    const { key } = useLocation()
    const isReturn = useNavigationType() === 'POP'

    useLayoutEffect(() => {
        const element = ref.current
        if (!element) return
        const place = places.get(key)
        if (isReturn && place !== undefined) element.scrollTop = place
        const keep = () => {
            places.set(key, element.scrollTop)
        }
        element.addEventListener('scroll', keep, { passive: true })
        return () => element.removeEventListener('scroll', keep)
    }, [ref, key, isReturn])
}
