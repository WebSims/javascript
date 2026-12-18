import React, { Suspense, lazy } from 'react'
import { cn } from '@/lib/utils'
import { ExecStep } from '@/core/types'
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
}

// What the slider says about one step, above the place of that step.
const StepTooltip: React.FC<StepTooltipProps> = ({ box, x, step, index, total, hasSnapshot }) => {
    const stepTag = getStepTag(step.type, step)
    const stepType = getStepTooltip(step.type)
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

    return (
        <div
            className="fixed rounded-md bg-gray-900 px-3 py-2 text-sm text-white shadow-lg pointer-events-none border border-gray-700 z-50"
            style={{
                left,
                top: box.top - 60,
                transform,
                minWidth: `${TOOLTIP_WIDTH}px`,
            }}
        >
            {hasSnapshot && (
                <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 overflow-hidden rounded-md border border-gray-700 bg-slate-100 shadow-lg">
                    <Suspense fallback={<div style={{ width: TOOLTIP_WIDTH, height: SNAPSHOT_HEIGHT }} />}>
                        <Snapshot index={index} width={TOOLTIP_WIDTH} height={SNAPSHOT_HEIGHT} />
                    </Suspense>
                </div>
            )}
            <div className="flex items-center gap-2 text-nowrap">
                {stepTag && stepTag.trim() && (
                    <span className={cn("inline-flex items-center justify-center w-6 h-6 text-gray-800 text-xs font-bold rounded-full", stepClassName)}>
                        {stepTag}
                    </span>
                )}
                <span className="flex-1 text-white">{stepType}</span>
                <span className="text-xs opacity-75">{stepNumber}</span>
            </div>
            {/* Arrow pointing down */}
            <div
                className="absolute top-full border-l-[9px] border-r-[9px] border-t-[9px] border-l-transparent border-r-transparent border-t-gray-900"
                style={{
                    left: arrowLeft,
                    transform: arrowTransform,
                }}
            />
        </div>
    )
}

export default StepTooltip
