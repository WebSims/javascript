import React, { useState, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useResponsive } from '@/hooks/useResponsive'

import { Slider } from '@/components/ui/slider'
import useElementSize from '@/hooks/useElementSize'
import { useSpringFollower } from '@/hooks/useSpringFollower'
import { TOOLTIP_WIDTH, getStepTooltip } from '@/components/simulator/player/steps'
import { useStepScrub } from '@/components/simulator/player/useStepScrub'
import StepStrip from './StepStrip'
import StepTooltip from './StepTooltip'

// The look of the thumb: classic media player styling, a rectangular donut shape with
// triangular indicators.
const THUMB = [
    '**:[[role=slider]]:pointer-events-none',
    '**:[[role=slider]]:px-2.5',
    '**:[[role=slider]]:bg-transparent',
    '**:[[role=slider]]:border-none',
    '**:[[role=slider]]:shadow-none',
    '**:[[role=slider]]:relative',
    // Top triangle using ::before pseudo-element
    '**:[[role=slider]]:before:content-[""]',
    '**:[[role=slider]]:before:absolute',
    '**:[[role=slider]]:before:top-[-8px]',
    '**:[[role=slider]]:before:left-1/2',
    '**:[[role=slider]]:before:-translate-x-1/2',
    '**:[[role=slider]]:before:w-0',
    '**:[[role=slider]]:before:h-0',
    '**:[[role=slider]]:before:border-l-[6px]',
    '**:[[role=slider]]:before:border-r-[6px]',
    '**:[[role=slider]]:before:border-t-8',
    '**:[[role=slider]]:before:border-l-transparent',
    '**:[[role=slider]]:before:border-r-transparent',
    '**:[[role=slider]]:before:border-t-red-500',
    // Bottom triangle using ::after pseudo-element
    '**:[[role=slider]]:after:content-[""]',
    '**:[[role=slider]]:after:absolute',
    '**:[[role=slider]]:after:bottom-[-8px]',
    '**:[[role=slider]]:after:left-1/2',
    '**:[[role=slider]]:after:-translate-x-1/2',
    '**:[[role=slider]]:after:w-0',
    '**:[[role=slider]]:after:h-0',
    '**:[[role=slider]]:after:border-l-[6px]',
    '**:[[role=slider]]:after:border-r-[6px]',
    '**:[[role=slider]]:after:border-b-8',
    '**:[[role=slider]]:after:border-l-transparent',
    '**:[[role=slider]]:after:border-r-transparent',
    '**:[[role=slider]]:after:border-b-red-500',
    // Glass-like effect for filled portion with enhanced contrast
    '[&_[data-orientation=horizontal]_span[data-orientation=horizontal]]:bg-transparent',
].join(' ')

const StepSlider: React.FC = () => {
    const {
        steps,
        stepViews,
        currentStep,
        changeStep,
        astError,
        isRunning,
    } = useSimulatorStore()

    const { isMobile } = useResponsive()
    const [stepsContainerRef, containerSize] = useElementSize<HTMLDivElement>()
    const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null)
    const { isDragging, isTooltipOpen, hoveredStepIndex, pointerHandlers, touchHandlers } = useStepScrub({
        containerElement,
        width: containerSize.width,
        total: steps.length,
        isMobile,
        changeStep,
    })

    const setRefs = useCallback((el: HTMLDivElement | null) => {
        stepsContainerRef(el)
        setContainerElement(el)
    }, [stepsContainerRef])

    const getStepStartPosition = useCallback((stepIndex: number) => {
        if (!containerSize.width) return 0
        const stepWidth = containerSize.width / (steps.length - 1)
        return stepIndex * stepWidth
    }, [containerSize.width, steps.length])

    // Calculate tooltip position for hover and pointer down (immediate)
    const immediateTooltipX = (() => {
        if (!containerElement || !containerSize.width || !currentStep) return 0

        const containerRect = containerElement.getBoundingClientRect()
        const stepIndex = hoveredStepIndex !== null ? hoveredStepIndex : currentStep.index
        const baseX = containerRect.left + getStepStartPosition(stepIndex) + 10

        return baseX
    })()

    // Calculate tooltip position for dragging (animated)
    const dragTooltipX = (() => {
        if (!containerElement || !containerSize.width || !currentStep) return 0

        const containerRect = containerElement.getBoundingClientRect()
        const baseX = containerRect.left + getStepStartPosition(currentStep.index) + 10

        return baseX
    })()

    // Use spring follower only for dragging transitions
    const animatedDragTooltipX = useSpringFollower(
        dragTooltipX,
        { lagMs: 200, snapEps: TOOLTIP_WIDTH }
    )

    // For hover and pointer down, use immediate position; for dragging, use animated position
    const finalTooltipX = isDragging ? animatedDragTooltipX : immediateTooltipX

    // Show error state when there's an AST error or no current step. While a program runs, the
    // steps are still the ones of the run before.
    if (astError || !currentStep || isRunning) {
        return (
            <div className="lg:flex lg:flex-col h-9 lg:h-24 w-full">
                <div className="relative h-full lg:pt-6 lg:ml-68">
                    <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 flex items-center justify-center h-2.5 lg:h-2">
                        <div className="w-full h-full bg-gray-200 rounded-full flex items-center justify-center"></div>
                    </div>
                </div>

                {/* Desktop Description */}
                {!isMobile && (
                    <div className="px-0.5 pb-2 text-sm flex items-center gap-1">
                        <span className="flex-1 text-gray-500">
                            {astError ? "Fix the syntax error to run simulation" : isRunning ? "" : "No execution steps available"}
                        </span>
                    </div>
                )}
            </div>
        )
    }

    // On a desktop the sentence stands under the slider. A sentence of two lines makes the
    // player taller: the slider keeps its height, so the sentence stays clear of the buttons.
    return (
        <div className="lg:flex lg:flex-col h-9 lg:h-auto lg:min-h-24 w-full">
            {/* Extended hover area for desktop only */}
            <div className="relative h-full lg:h-15 lg:shrink-0 lg:pt-6 lg:ml-68">
                {!isMobile && (
                    <div
                        className="absolute z-20 left-0 right-0 inset-0 h-full"
                        {...pointerHandlers}
                        style={{ cursor: isDragging ? 'grabbing' : 'pointer', pointerEvents: 'auto' }}
                    />
                )}

                {isMobile && (
                    <div
                        className="absolute z-20 left-0 right-0 inset-0 h-full"
                        {...touchHandlers}
                        style={{
                            touchAction: 'none',
                            pointerEvents: 'auto',
                            userSelect: 'none',
                            WebkitUserSelect: 'none'
                        }}
                    />
                )}

                <div
                    ref={setRefs}
                    className={cn(
                        "absolute left-0 right-0 top-1/2 -translate-y-1/2 px-2.5 flex overflow-hidden transition-all duration-200",
                        isTooltipOpen ? "h-3.5" : "h-2"
                    )}
                    style={{
                        pointerEvents: 'none',
                    }}
                >
                    <StepStrip steps={steps} width={containerSize.width} />
                </div>

                {/* Desktop Tooltip */}
                {!isMobile && isTooltipOpen && (() => {
                    const containerRect = containerElement?.getBoundingClientRect()
                    if (!containerRect) return null
                    const stepIndex = isDragging ? currentStep.index : (hoveredStepIndex !== null ? hoveredStepIndex : currentStep.index)
                    // When dragging, always show current step index, otherwise show hovered step
                    const tooltipStep = isDragging ? currentStep : (hoveredStepIndex !== null && steps[hoveredStepIndex])
                        ? steps[hoveredStepIndex]
                        : currentStep

                    // The place is immediate for hover, animated for dragging. The picture of the
                    // canvas is left out while dragging.
                    return (
                        <StepTooltip
                            box={containerRect}
                            x={finalTooltipX}
                            step={tooltipStep}
                            index={stepIndex}
                            total={steps.length}
                            hasSnapshot={!isDragging}
                        />
                    )
                })()}

                <Slider
                    value={[currentStep.index]}
                    min={0}
                    max={steps.length > 0 ? steps.length - 1 : 0}
                    step={1}
                    aria-label='Step of the run'
                    // The keys of a slider, while it has the focus: arrows, Page Up and Down,
                    // Home and End. The pointer is taken by the layer above.
                    onValueChange={([index]) => changeStep(index)}
                    aria-valuetext={`Step ${currentStep.index + 1} of ${steps.length}`}
                    className={cn(
                        'pointer-events-none w-full absolute left-0 right-0 top-1/2 -translate-y-1/2 z-30 px-2.5',
                        isTooltipOpen ? '**:data-[orientation=horizontal]:h-3.5' : '**:data-[orientation=horizontal]:h-2',
                        '**:data-[orientation=horizontal]:transition-all **:data-[orientation=horizontal]:duration-200',
                        '**:data-[orientation=horizontal]:rounded-none',
                        isDragging ? '**:[[role=slider]]:cursor-grabbing' : '**:[[role=slider]]:cursor-pointer',
                        THUMB,
                    )}
                    style={{ touchAction: 'none' }}
                />
            </div>

            {/* Desktop Description */}
            {!isMobile && (() => {
                const sentence = stepViews.at(currentStep.index)?.sentence || getStepTooltip(currentStep.type)
                return (
                    <div className="pl-0.5 pr-2.5 pb-2 text-sm flex items-center gap-1">
                        <span className="flex-1 text-lg font-medium text-gray-900" aria-live="polite">{sentence}</span>
                        <span className="text-xs opacity-75">Step {currentStep.index + 1} of {steps.length}</span>
                    </div>
                )
            })()}
        </div>
    )
}

export default StepSlider
