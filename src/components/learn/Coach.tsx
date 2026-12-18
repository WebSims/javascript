import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { cn } from '@/lib/utils'
import { isMotionReduced } from '@/components/stage/motion'

export type CoachMood = 'idle' | 'thinking' | 'happy' | 'oops'

type CoachProps = {
    mood?: CoachMood
    // changes when the coach says something new: it nods
    spokenKey?: string | number
    // its voice is heard: the mouth moves
    isTalking?: boolean
    className?: string
}

const MOUTHS: Record<CoachMood, string> = {
    idle: 'M26 39 Q32 43 38 39',
    thinking: 'M27 40 H35',
    happy: 'M24 37 Q32 47 40 37 Z',
    oops: 'M29 41 Q32 37 35 41 Q32 44 29 41 Z',
}

// Bit, the coach of the lessons: a small robot that blinks, nods when it speaks and shows how
// an answer went.
const Coach: React.FC<CoachProps> = ({ mood = 'idle', spokenKey, isTalking = false, className }) => {
    const rootRef = useRef<SVGSVGElement>(null)

    // Blinks every few seconds, for as long as it is on the page.
    useEffect(() => {
        if (isMotionReduced()) return
        const context = gsap.context(() => {
            gsap.timeline({ repeat: -1, repeatDelay: 2.8, delay: 1.2 })
                .to('[data-eye]', { scaleY: 0.1, duration: 0.07, ease: 'power1.in' })
                .to('[data-eye]', { scaleY: 1, duration: 0.11, ease: 'power1.out' })
                .to('[data-eye]', { scaleY: 0.1, duration: 0.07, ease: 'power1.in' }, '+=1.9')
                .to('[data-eye]', { scaleY: 1, duration: 0.11, ease: 'power1.out' })
            gsap.to('[data-light]', { opacity: 0.35, duration: 0.9, ease: 'sine.inOut', repeat: -1, yoyo: true })
        }, rootRef)
        return () => context.revert()
    }, [])

    // Shows how it feels: a jump for a right answer, a shake of the head for a wrong one.
    useEffect(() => {
        const root = rootRef.current
        if (!root || isMotionReduced()) return
        if (mood === 'happy') gsap.fromTo(root, { y: 0 }, { y: -9, duration: 0.18, ease: 'power2.out', yoyo: true, repeat: 3 })
        if (mood === 'oops') gsap.fromTo(root, { x: 0 }, { x: 4, duration: 0.07, ease: 'sine.inOut', yoyo: true, repeat: 5 })
        if (mood === 'thinking') gsap.fromTo(root, { rotate: 0 }, { rotate: -7, duration: 0.3, ease: 'power2.out' })
        if (mood === 'idle') gsap.to(root, { rotate: 0, x: 0, y: 0, duration: 0.25 })
    }, [mood])

    useEffect(() => {
        const root = rootRef.current
        if (!root || isMotionReduced() || spokenKey === undefined) return
        gsap.fromTo(root.querySelector('[data-head]'), { y: 0 }, { y: 2.5, duration: 0.12, ease: 'sine.inOut', yoyo: true, repeat: 3 })
    }, [spokenKey])

    // While it talks, the mouth opens and closes.
    useEffect(() => {
        const mouth = rootRef.current?.querySelector('[data-mouth]')
        if (!mouth || !isTalking || isMotionReduced()) return
        const talk = gsap.fromTo(mouth, { scaleY: 0.5 }, { scaleY: 1.9, duration: 0.14, ease: 'sine.inOut', yoyo: true, repeat: -1 })
        return () => {
            talk.kill()
            gsap.set(mouth, { scaleY: 1 })
        }
    }, [isTalking, mood])

    return (
        <svg ref={rootRef} viewBox='0 0 64 64' aria-hidden='true' className={cn('shrink-0 overflow-visible', className)}>
            <g data-head=''>
                <line x1='32' y1='13' x2='32' y2='6' className='stroke-slate-400' strokeWidth='2.5' strokeLinecap='round' />
                <circle data-light='' cx='32' cy='5' r='3.5' className='fill-amber-400' />
                <rect x='3' y='27' width='6' height='12' rx='3' className='fill-blue-900' />
                <rect x='55' y='27' width='6' height='12' rx='3' className='fill-blue-900' />
                <rect x='7' y='12' width='50' height='42' rx='15' className='fill-blue-700' />
                <rect x='13' y='19' width='38' height='29' rx='11' className='fill-white' />
                <g className={cn(mood === 'thinking' && '-translate-y-0.5')}>
                    <ellipse data-eye='' cx='25' cy='31' rx='3.2' ry='4.2' className='fill-slate-900 origin-center [transform-box:fill-box]' />
                    <ellipse data-eye='' cx='39' cy='31' rx='3.2' ry='4.2' className='fill-slate-900 origin-center [transform-box:fill-box]' />
                </g>
                {mood === 'happy' && (
                    <>
                        <circle cx='19.5' cy='38' r='2.6' className='fill-rose-300' />
                        <circle cx='44.5' cy='38' r='2.6' className='fill-rose-300' />
                    </>
                )}
                <path data-mouth='' d={MOUTHS[mood]} className={cn('origin-center stroke-slate-900 [transform-box:fill-box]', mood === 'happy' || mood === 'oops' ? 'fill-slate-900' : 'fill-none')} strokeWidth='2.2' strokeLinecap='round' strokeLinejoin='round' />
            </g>
        </svg>
    )
}

export default Coach
