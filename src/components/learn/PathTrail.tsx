import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { isMotionReduced } from '@/components/stage/motion'

export type TrailPoint = { x: number, y: number }

type PathTrailProps = {
    points: TrailPoint[]
    // how many of the points the learner has reached: the trail is colored up to the last of them
    reached: number
    width: number
    height: number
}

// A smooth line through the points, each bend halfway between two of them.
const getTrailPath = (points: TrailPoint[]) => points.map((point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`
    const before = points[index - 1]
    const middle = (before.y + point.y) / 2
    return `C ${before.x} ${middle} ${point.x} ${middle} ${point.x} ${point.y}`
}).join(' ')

// The trail the lessons sit on. The part the learner has walked is drawn in color, from the
// first lesson on, when the page opens.
const PathTrail: React.FC<PathTrailProps> = ({ points, reached, width, height }) => {
    const walkedRef = useRef<SVGPathElement>(null)
    const walked = points.slice(0, Math.max(reached, 1))

    useEffect(() => {
        const path = walkedRef.current
        if (!path || walked.length < 2 || isMotionReduced()) return
        const length = path.getTotalLength()
        const tween = gsap.fromTo(path, { strokeDasharray: length, strokeDashoffset: length }, { strokeDashoffset: 0, duration: 0.5 + walked.length * 0.22, ease: 'power2.inOut', delay: 0.3 })
        return () => {
            tween.revert()
        }
         
    }, [walked.length, width])

    return (
        <svg aria-hidden='true' width={width} height={height} viewBox={`0 0 ${width} ${height}`} className='pointer-events-none absolute left-0 top-0 overflow-visible'>
            <path d={getTrailPath(points)} fill='none' strokeWidth='10' strokeLinecap='round' strokeDasharray='2 18' className='stroke-slate-300' />
            {walked.length > 1 && <path ref={walkedRef} d={getTrailPath(walked)} fill='none' strokeWidth='10' strokeLinecap='round' className='stroke-blue-600' />}
        </svg>
    )
}

export default PathTrail
