import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { StarIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isMotionReduced } from '@/components/stage/motion'
import { LessonProgress } from '@/lessons/types'

type StarsProps = {
    progress: LessonProgress | undefined
    // big stars come with what each one is for
    size?: 'small' | 'big'
    className?: string
}

const STARS: { key: keyof LessonProgress, label: string }[] = [
    { key: 'done', label: 'Watched to the end' },
    { key: 'sharp', label: 'Every answer right' },
    { key: 'turn', label: 'Your turn done' },
]

// The three stars of a lesson. A star pops when it is earned while it is on the page.
const Stars: React.FC<StarsProps> = ({ progress, size = 'small', className }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const shownRef = useRef<LessonProgress | undefined>(progress)

    useEffect(() => {
        const before = shownRef.current
        shownRef.current = progress
        if (!rootRef.current || isMotionReduced()) return
        const fresh = STARS.filter(star => progress?.[star.key] && !before?.[star.key]).map(star => rootRef.current!.querySelector(`[data-star="${star.key}"]`))
        if (fresh.length === 0) return
        gsap.fromTo(fresh, { scale: 0, rotate: -80 }, { scale: 1, rotate: 0, duration: 0.6, ease: 'back.out(2.4)', stagger: 0.16, delay: 0.15 })
    }, [progress])

    const earned = STARS.filter(star => progress?.[star.key]).length

    return (
        <div ref={rootRef} role='img' aria-label={`${earned} of 3 stars`} className={cn('flex', size === 'big' ? 'gap-4' : 'gap-0.5', className)}>
            {STARS.map(star => {
                const isEarned = !!progress?.[star.key]
                return (
                    <div key={star.key} className='flex flex-1 flex-col items-center gap-1 text-center'>
                        <StarIcon
                            data-star={star.key}
                            aria-hidden='true'
                            className={cn(
                                size === 'big' ? 'size-9' : 'size-4',
                                isEarned ? 'fill-amber-400 text-amber-500' : 'fill-slate-100 text-slate-300',
                            )}
                        />
                        {size === 'big' && <span className={cn('text-xs leading-tight', isEarned ? 'text-slate-700' : 'text-slate-400')}>{star.label}</span>}
                    </div>
                )
            })}
        </div>
    )
}

export default Stars
