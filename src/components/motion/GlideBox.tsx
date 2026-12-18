import React, { useEffect, useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'
import { cn } from '@/lib/utils'
import { isMotionReduced } from '@/components/stage/motion'

export type Box = {
    left: number
    top: number
    width: number
    height: number
}

type GlideBoxProps = {
    // where to be, inside the closest positioned parent; nothing to fade away
    box: Box | null
    className?: string
    children?: React.ReactNode
}

// Layout effects only run in a browser; tests draw on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// A box that glides to where it is told to be, instead of jumping there. It pops in when it
// first shows and fades out when it has nowhere to be.
const GlideBox: React.FC<GlideBoxProps> = ({ box, className, children }) => {
    const ref = useRef<HTMLSpanElement>(null)
    const isShownRef = useRef(false)
    const left = box?.left
    const top = box?.top
    const width = box?.width
    const height = box?.height

    useBrowserLayoutEffect(() => {
        const element = ref.current
        if (!element) return
        const speed = isMotionReduced() ? 0 : 1
        if (left === undefined) {
            if (isShownRef.current) gsap.to(element, { autoAlpha: 0, duration: 0.16 * speed, ease: 'power1.out', overwrite: true })
            isShownRef.current = false
            return
        }
        const place = { x: left, y: top, width, height }
        if (isShownRef.current) {
            gsap.to(element, { ...place, autoAlpha: 1, scale: 1, duration: 0.26 * speed, ease: 'power3.out', overwrite: true })
        } else {
            gsap.killTweensOf(element)
            gsap.set(element, place)
            gsap.fromTo(element, { autoAlpha: 0, scale: 0.92 }, { autoAlpha: 1, scale: 1, duration: 0.2 * speed, ease: 'back.out(2)' })
        }
        isShownRef.current = true
    }, [left, top, width, height])

    useEffect(() => {
        const element = ref.current
        return () => {
            if (element) gsap.killTweensOf(element)
        }
    }, [])

    return (
        <span ref={ref} aria-hidden='true' className={cn('pointer-events-none invisible absolute left-0 top-0', className)}>
            {children}
        </span>
    )
}

export default GlideBox
