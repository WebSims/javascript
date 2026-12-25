import React, { Suspense, lazy } from 'react'
import { cn } from '@/lib/utils'
import { ExecStep } from '@/core/types'
import { useLevel } from '@/hooks/useLevel'
import { TOOLTIP_WIDTH, getStepClassName, getStepTag, getStepTooltip } from '@/components/simulator/player/steps'

// The picture of the hovered step comes with the canvas, which is loaded on its own.
const Snapshot = lazy(() => import('@/components/stage/Snapshot'))
const SNAPSHOT_HEIGHT = Math.round(TOOLTIP_WIDTH * 0.62)

type StepTooltipProps = {
    // the box of the slider on the screen: the tooltip stays inside its left and right edge
    box: DOMRect
    // where on the screen the tooltip points at
    x: number
    step: ExecStep
    index: number
    total: number
    // Like the preview on a video's timeline: the canvas as it is at this step.
    hasSnapshot: boolean
    // while the knob is held: how far it is between the step before it and the one after, 0 to 1
    share?: number
}

// What the slider says about one step, above the place of that step.
const StepTooltip: React.FC<StepTooltipProps> = ({ box, x, step, index, total, hasSnapshot, share }) => {
    const { level } = useLevel()
    const stepTag = getStepTag(step.type, step)
    const stepType = getStepTooltip(step.type, level)
    const stepNumber = `${index + 1}/${total}`
    const stepClassName = getStepClassName(step.type, step)

    // Calculate boundaries
    const leftBoundary = box.left
    const rightBoundary = box.right
    const halfTooltipWidth = TOOLTIP_WIDTH / 2

    // Determine positioning
    let left = x
    let transform = 'translateX(-50%)'
    if (x - halfTooltipWidth < leftBoundary) {
        left = leftBoundary
        transform = 'translateX(0)'
    } else if (x + halfTooltipWidth > rightBoundary) {
        left = rightBoundary
        transform = 'translateX(-100%)'
    }

    // Calculate arrow position relative to tooltip
    let arrowLeft = '50%'
    let arrowTransform = 'translateX(-50%)'
    if (x - halfTooltipWidth < leftBoundary) {
        const arrowOffset = Math.max(x - leftBoundary - 10, 2)
        arrowLeft = `${arrowOffset}px`
        arrowTransform = 'translateX(0)'
    } else if (x + halfTooltipWidth > rightBoundary) {
        const arrowOffset = Math.min(x - (rightBoundary - TOOLTIP_WIDTH) - 10, 238)
        arrowLeft = `${arrowOffset}px`
        arrowTransform = 'translateX(0)'
    }

    // One card: the picture of the canvas on top, joined to the line that names the step. Its
    // bottom edge stands a little above the slider, and its arrow points at the step.
    return (
        <div
            className="fixed z-50 pointer-events-none"
            style={{
                left,
                top: box.top - 14,
                transform: `${transform} translateY(-100%)`,
                width: `${TOOLTIP_WIDTH}px`,
            }}
        >
            <div className="overflow-hidden rounded-lg border border-gray-700 bg-gray-900 text-sm text-white shadow-lg">
                {hasSnapshot && (
                    <div className="bg-slate-100">
                        <Suspense fallback={<div style={{ width: TOOLTIP_WIDTH - 2, height: SNAPSHOT_HEIGHT }} />}>
                            <Snapshot index={index} width={TOOLTIP_WIDTH - 2} height={SNAPSHOT_HEIGHT} />
                        </Suspense>
                    </div>
                )}
                <div className="flex items-center gap-2 text-nowrap px-3 py-2">
                    {stepTag && stepTag.trim() && (
                        <span className={cn("inline-flex items-center justify-center w-6 h-6 text-gray-800 text-xs font-bold rounded-full", stepClassName)}>
                            {stepTag}
                        </span>
                    )}
                    <span className="flex-1 truncate text-white">{stepType}</span>
                    <span className="text-xs opacity-75">{stepNumber}</span>
                </div>
                {share !== undefined && <div data-share='' className="h-0.75 origin-left bg-sky-400" style={{ transform: `scaleX(${share})` }} />}
            </div>
            {/* Arrow pointing down */}
            <div
                className="absolute top-full -mt-px border-l-[9px] border-r-[9px] border-t-[9px] border-l-transparent border-r-transparent border-t-gray-900"
                style={{
                    left: arrowLeft,
                    transform: arrowTransform,
                }}
            />
        </div>
    )
}

export default StepTooltip
