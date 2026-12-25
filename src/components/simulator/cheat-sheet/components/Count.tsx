import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'

import { cn } from '@/lib/utils'
import { isMotionReduced } from '@/components/stage/motion'

type CountProps = {
    value: number
    className?: string
}

// How often an entry shows up in the code. It pops when it appears and when the number changes,
// so the sheet answers what was just typed.
const Count: React.FC<CountProps> = ({ value, className }) => {
    const ref = useRef<HTMLSpanElement>(null)

    useEffect(() => {
        if (!ref.current || isMotionReduced()) return
        const tween = gsap.fromTo(ref.current, { scale: 0.4 }, { scale: 1, duration: 0.45, ease: 'back.out(3)' })
        return () => {
            tween.progress(1).kill()
        }
    }, [value])

    return (
        <span ref={ref} role='img' aria-label={`${value} in your code`} className={cn('min-w-4 flex-none rounded-full px-1 text-center text-[10px] font-semibold leading-4', className)}>
            {value}
        </span>
    )
}

export default Count
