import React, { Suspense, lazy, useMemo, useState, useCallback } from 'react'
import { EXEC_STEP_TYPE } from '@/types/simulator'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useResponsive } from '@/hooks/useResponsive'

import { Slider } from '@/components/ui/slider'
import useElementSize from '@/hooks/useElementSize'
import { useSpringFollower } from '@/hooks/useSpringFollower'
import { TOOLTIP_WIDTH } from '@/configs/steps.config'
import { getStepColorByDepth } from '@/helpers/steps'
import { getStepTag, getStepClassName, getStepTooltip } from '@/helpers/steps'

// The picture of the hovered step comes with the canvas, which is loaded on its own.
const Snapshot = lazy(() => import('@/components/stage/Snapshot'))
const SNAPSHOT_HEIGHT = Math.round(TOOLTIP_WIDTH * 0.62)

const StepSlider: React.FC = () => {
    const {
        steps,
        stepViews,
        currentStep,
        changeStep,
        astError,
    } = useSimulatorStore()

    const { isMobile } = useResponsive()
    const [stepsContainerRef, containerSize] = useElementSize<HTMLDivElement>()
    const [isDragging, setIsDragging] = useState(false)
    const [isPointerDown, setIsPointerDown] = useState(false)
    const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null)
    const [hoveredStepIndex, setHoveredStepIndex] = useState<number | null>(null)
    const [isTooltipOpen, setIsTooltipOpen] = useState(false)

    const setRefs = useCallback((el: HTMLDivElement | null) => {
        stepsContainerRef(el)
        setContainerElement(el)
    }, [stepsContainerRef])

    const getMaxDepth = useMemo(() => {
        return Math.max(...steps.map(step => step.scopeIndex))
    }, [steps])

    const isInFunctionScope = useCallback((stepIndex: number) => {
        const step = steps[stepIndex]
        if (!step) return false

        // Check if current scope is a function scope
        const currentScope = step.memorySnapshot.scopes[step.scopeIndex]
        return currentScope?.type === 'function'
    }, [steps])

    // Helper to get hovered step and half - improved precision for large step counts
    const getHoveredStepAndHalf = useCallback((clientX: number) => {
        if (!containerElement || !containerSize.width) return { stepIndex: null, half: null }
        const rect = containerElement.getBoundingClientRect()
        const x = clientX - rect.left - 10

        // Use more precise calculation for large step counts
        const stepWidth = containerSize.width / (steps.length - 1)
        const stepIndex = Math.max(0, Math.min(Math.round(x / stepWidth), steps.length - 1))

        return {
            stepIndex,
            half: x > (stepIndex * stepWidth + stepWidth / 2) ? 'right' : 'left',
        }
    }, [containerElement, containerSize.width, steps.length])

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

    // Pointer event handlers for desktop hover and interaction
    const handlePointerEnter = useCallback(() => {
        if (!isMobile) {
            setIsTooltipOpen(true)
        }
    }, [isMobile])

    const handlePointerLeave = useCallback(() => {
        if (!isMobile && !isDragging) {
            setIsTooltipOpen(false)
            setHoveredStepIndex(null)
        }
    }, [isMobile, isDragging])

    const handlePointerMove = useCallback((e: React.PointerEvent) => {
        if (!isMobile) {
            const { stepIndex } = getHoveredStepAndHalf(e.clientX)
            if (stepIndex !== null && stepIndex !== hoveredStepIndex) {
                setHoveredStepIndex(stepIndex)
            }
            setIsTooltipOpen(true)
        }
    }, [isMobile, getHoveredStepAndHalf, hoveredStepIndex])

    const handlePointerDown = useCallback((e: React.PointerEvent) => {
        if (!isMobile) {
            e.preventDefault()
            setIsPointerDown(true)
            setIsTooltipOpen(true)
            const { stepIndex } = getHoveredStepAndHalf(e.clientX)
            if (stepIndex !== null) {
                changeStep(stepIndex)
                setHoveredStepIndex(stepIndex)
            }
        }
    }, [isMobile, getHoveredStepAndHalf, changeStep])

    const handlePointerUp = useCallback(() => {
        if (!isMobile) {
            setIsDragging(false)
        }
    }, [isMobile])

    // Touch event handlers for mobile
    const handleTouchStart = useCallback((e: React.TouchEvent) => {
        if (isMobile) {
            setIsDragging(true)
            setIsTooltipOpen(true)
            const touch = e.touches[0]
            const { stepIndex } = getHoveredStepAndHalf(touch.clientX)
            if (stepIndex !== null) {
                changeStep(stepIndex)
                setHoveredStepIndex(stepIndex)
            }
        }
    }, [isMobile, getHoveredStepAndHalf, changeStep])

    const handleTouchMove = useCallback((e: React.TouchEvent) => {
        if (isMobile && isDragging) {
            const touch = e.touches[0]
            const { stepIndex } = getHoveredStepAndHalf(touch.clientX)
            if (stepIndex !== null) {
                setHoveredStepIndex(stepIndex)
                changeStep(stepIndex)
            }
            setIsTooltipOpen(true)
        }
    }, [isMobile, isDragging, getHoveredStepAndHalf, changeStep])

    const handleTouchEnd = useCallback(() => {
        if (isMobile) {
            setIsDragging(false)
            setIsTooltipOpen(false)
        }
    }, [isMobile])

    // Add global pointer event listeners when dragging on desktop
    React.useEffect(() => {
        if (isPointerDown && !isMobile) {
            const handleGlobalPointerMove = (e: PointerEvent) => {
                // Start actual dragging on first move
                if (!isDragging) {
                    setIsDragging(true)
                }
                setIsTooltipOpen(true)
                const { stepIndex } = getHoveredStepAndHalf(e.clientX)
                if (stepIndex !== null) {
                    setHoveredStepIndex(stepIndex)
                    changeStep(stepIndex)
                }
            }

            const handleGlobalPointerUp = (e: PointerEvent) => {
                setIsDragging(false)
                setIsPointerDown(false)

                // Check if pointer is outside the slider area
                if (containerElement) {
                    const rect = containerElement.getBoundingClientRect()
                    const isOutside = (
                        e.clientX < rect.left ||
                        e.clientX > rect.right ||
                        e.clientY < rect.top ||
                        e.clientY > rect.bottom
                    )

                    if (isOutside) {
                        setIsTooltipOpen(false)
                        setHoveredStepIndex(null)
                    }
                }
            }

            document.addEventListener('pointermove', handleGlobalPointerMove, { capture: true })
            document.addEventListener('pointerup', handleGlobalPointerUp, { capture: true })

            return () => {
                document.removeEventListener('pointermove', handleGlobalPointerMove, { capture: true })
                document.removeEventListener('pointerup', handleGlobalPointerUp, { capture: true })
            }
        }
    }, [isPointerDown, isDragging, isMobile, getHoveredStepAndHalf, changeStep])

    // Add global touch event listeners when dragging on mobile
    React.useEffect(() => {
        if (isDragging && isMobile) {
            const handleGlobalTouchMove = (e: TouchEvent) => {
                const touch = e.touches[0]
                const { stepIndex } = getHoveredStepAndHalf(touch.clientX)
                if (stepIndex !== null) {
                    setHoveredStepIndex(stepIndex)
                    changeStep(stepIndex)
                }
                setIsTooltipOpen(true)
            }

            const handleGlobalTouchEnd = () => {
                setIsDragging(false)
                setIsTooltipOpen(false)
            }

            document.addEventListener('touchmove', handleGlobalTouchMove, { capture: true })
            document.addEventListener('touchend', handleGlobalTouchEnd, { capture: true })

            return () => {
                document.removeEventListener('touchmove', handleGlobalTouchMove, { capture: true })
                document.removeEventListener('touchend', handleGlobalTouchEnd, { capture: true })
            }
        }
    }, [isDragging, isMobile, getHoveredStepAndHalf, changeStep])

    // Show error state when there's an AST error or no current step
    if (astError || !currentStep) {
        return (
            <div className="lg:flex lg:flex-col h-8 lg:h-24 w-full">
                <div className="relative h-full lg:pt-6 lg:ml-32">
                    <div className="absolute left-0 right-0 top-3 lg:top-1/2 -translate-y-1/2 flex items-center justify-center h-2.5 lg:h-2">
                        <div className="w-full h-full bg-gray-200 rounded-full flex items-center justify-center"></div>
                    </div>
                </div>

                {/* Desktop Description */}
                {!isMobile && (
                    <div className="px-0.5 pb-2 text-sm flex items-center gap-1">
                        <span className="flex-1 text-gray-500">
                            {astError ? "Fix the syntax error to run simulation" : "No execution steps available"}
                        </span>
                    </div>
                )}
            </div>
        )
    }

    return (
        <div className="lg:flex lg:flex-col h-8 lg:h-24 w-full">
            {/* Extended hover area for desktop only */}
            <div className="relative h-full lg:pt-6 lg:ml-32">
                {!isMobile && (
                    <div
                        className="absolute z-20 left-0 right-0 inset-0 h-full"
                        onPointerEnter={handlePointerEnter}
                        onPointerLeave={handlePointerLeave}
                        onPointerMove={handlePointerMove}
                        onPointerDown={handlePointerDown}
                        onPointerUp={handlePointerUp}
                        style={{ cursor: isDragging ? 'grabbing' : 'pointer', pointerEvents: 'auto' }}
                    />
                )}

                {isMobile && (
                    <div
                        className="absolute z-20 left-0 right-0 inset-0 h-full"
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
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
                        "absolute left-0 right-0 top-3 lg:top-1/2 -translate-y-1/2 px-2.5 flex overflow-hidden transition-all duration-200",
                        isTooltipOpen ? "h-3.5" : "h-2"
                    )}
                    style={{
                        pointerEvents: 'none',
                        transform: 'translateY(-50%)',
                    }}
                >
                    {steps.map((step, index) => {
                        if (index === steps.length - 1) return

                        // For POP_SCOPE steps, use the next step's values
                        const shouldUseNextStep = step.type === EXEC_STEP_TYPE.POP_SCOPE && index < steps.length - 1
                        const targetIndex = shouldUseNextStep ? index + 1 : index
                        const targetScopeIndex = shouldUseNextStep ? steps[index + 1].scopeIndex : step.scopeIndex

                        // Get depth-based colors using the shared configuration
                        const stepColor = getStepColorByDepth(
                            targetScopeIndex,
                            getMaxDepth,
                            isInFunctionScope(targetIndex)
                        )

                        return (
                            <div
                                key={step.index}
                                className='flex-1 h-full'
                                style={{ backgroundColor: stepColor.backgroundColor }}
                            />
                        )
                    })}
                </div>

                {/* Mobile Tooltip */}
                {isMobile && currentStep && (() => {
                    const stepTag = getStepTag(currentStep.type, currentStep)
                    const stepType = stepViews[currentStep.index]?.sentence || getStepTooltip(currentStep.type)
                    const stepClassName = getStepClassName(currentStep.type, currentStep)
                    const stepNumber = `${currentStep.index + 1}/${steps.length}`

                    return (
                        <div className="absolute top-8 left-24 p-0.5 pl-3 pr-2.5 text-sm w-[calc(100%-96px)] flex items-center gap-1">
                            {stepTag && stepTag.trim() && (
                                <span className={cn("inline-flex items-center justify-center w-6 h-6 text-gray-800 text-xs font-bold rounded-full", stepClassName)}>
                                    {stepTag}
                                </span>
                            )}
                            <span className="flex-1 text-gray-700 line-clamp-2">{stepType}</span>
                            <span className="text-xs opacity-75">{stepNumber}</span>
                        </div>
                    )
                })()}

                {/* Desktop Tooltip */}
                {!isMobile && isTooltipOpen && (() => {
                    const containerRect = containerElement?.getBoundingClientRect()
                    if (!containerRect) return null
                    const stepIndex = isDragging ? currentStep.index : (hoveredStepIndex !== null ? hoveredStepIndex : currentStep.index)
                    // When dragging, always show current step index, otherwise show hovered step
                    const tooltipStep = isDragging ? currentStep : (hoveredStepIndex !== null && steps[hoveredStepIndex])
                        ? steps[hoveredStepIndex]
                        : currentStep
                    const stepTag = getStepTag(tooltipStep.type, tooltipStep)
                    const stepType = getStepTooltip(tooltipStep.type)
                    const stepNumber = `${stepIndex + 1}/${steps.length}`
                    const stepClassName = getStepClassName(tooltipStep.type, tooltipStep)

                    // Use final tooltip position (immediate for hover, animated for dragging)
                    const baseX = finalTooltipX

                    // Calculate boundaries
                    const leftBoundary = containerRect.left
                    const rightBoundary = containerRect.right
                    const halfTooltipWidth = TOOLTIP_WIDTH / 2

                    // Determine positioning
                    let left = baseX
                    let transform = 'translateX(-50%)'
                    if (baseX - halfTooltipWidth < leftBoundary) {
                        left = leftBoundary
                        transform = 'translateX(0)'
                    } else if (baseX + halfTooltipWidth > rightBoundary) {
                        left = rightBoundary
                        transform = 'translateX(-100%)'
                    }

                    // Calculate arrow position relative to tooltip
                    let arrowLeft = '50%'
                    let arrowTransform = 'translateX(-50%)'
                    if (baseX - halfTooltipWidth < leftBoundary) {
                        const arrowOffset = Math.max(baseX - leftBoundary - 10, 2)
                        arrowLeft = `${arrowOffset}px`
                        arrowTransform = 'translateX(0)'
                    } else if (baseX + halfTooltipWidth > rightBoundary) {
                        const arrowOffset = Math.min(baseX - (rightBoundary - TOOLTIP_WIDTH) - 10, 238)
                        arrowLeft = `${arrowOffset}px`
                        arrowTransform = 'translateX(0)'
                    }

                    return (
                        <div
                            className="fixed rounded-md bg-gray-900 px-3 py-2 text-sm text-white shadow-lg pointer-events-none border border-gray-700 z-50"
                            style={{
                                left,
                                top: containerRect.top - 60,
                                transform,
                                minWidth: `${TOOLTIP_WIDTH}px`,
                            }}
                        >
                            {/* Like the preview on a video's timeline: the canvas as it is at the hovered step */}
                            {!isDragging && (
                                <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 overflow-hidden rounded-md border border-gray-700 bg-slate-100 shadow-lg">
                                    <Suspense fallback={<div style={{ width: TOOLTIP_WIDTH, height: SNAPSHOT_HEIGHT }} />}>
                                        <Snapshot index={stepIndex} width={TOOLTIP_WIDTH} height={SNAPSHOT_HEIGHT} />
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
                })()}

                <Slider
                    value={[currentStep.index]}
                    min={0}
                    max={steps.length > 0 ? steps.length - 1 : 0}
                    step={1}
                    className={cn(
                        'pointer-events-none w-full absolute left-0 right-0 top-3 lg:top-1/2 -translate-y-1/2 z-30 px-2.5',
                        isTooltipOpen ? '[&_[data-orientation=horizontal]]:h-3.5' : '[&_[data-orientation=horizontal]]:h-2',
                        '[&_[data-orientation=horizontal]]:transition-all [&_[data-orientation=horizontal]]:duration-200',
                        '[&_[data-orientation=horizontal]]:rounded-none',
                        // Enable pointer events and add hover styles for the thumb
                        '[&_[role=slider]]:pointer-events-none',
                        isDragging ? '[&_[role=slider]]:cursor-grabbing' : '[&_[role=slider]]:cursor-pointer',
                        // Classic media player button styling - rectangular donut shape with triangular indicators
                        '[&_[role=slider]]:px-2.5',
                        '[&_[role=slider]]:bg-transparent',
                        '[&_[role=slider]]:border-none',
                        '[&_[role=slider]]:shadow-none',
                        '[&_[role=slider]]:relative',
                        // Top triangle using ::before pseudo-element
                        '[&_[role=slider]]:before:content-[""]',
                        '[&_[role=slider]]:before:absolute',
                        '[&_[role=slider]]:before:top-[-8px]',
                        '[&_[role=slider]]:before:left-1/2',
                        '[&_[role=slider]]:before:-translate-x-1/2',
                        '[&_[role=slider]]:before:w-0',
                        '[&_[role=slider]]:before:h-0',
                        '[&_[role=slider]]:before:border-l-[6px]',
                        '[&_[role=slider]]:before:border-r-[6px]',
                        '[&_[role=slider]]:before:border-t-[8px]',
                        '[&_[role=slider]]:before:border-l-transparent',
                        '[&_[role=slider]]:before:border-r-transparent',
                        '[&_[role=slider]]:before:border-t-red-500',
                        // Bottom triangle using ::after pseudo-element
                        '[&_[role=slider]]:after:content-[""]',
                        '[&_[role=slider]]:after:absolute',
                        '[&_[role=slider]]:after:bottom-[-8px]',
                        '[&_[role=slider]]:after:left-1/2',
                        '[&_[role=slider]]:after:-translate-x-1/2',
                        '[&_[role=slider]]:after:w-0',
                        '[&_[role=slider]]:after:h-0',
                        '[&_[role=slider]]:after:border-l-[6px]',
                        '[&_[role=slider]]:after:border-r-[6px]',
                        '[&_[role=slider]]:after:border-b-[8px]',
                        '[&_[role=slider]]:after:border-l-transparent',
                        '[&_[role=slider]]:after:border-r-transparent',
                        '[&_[role=slider]]:after:border-b-red-500',
                        // Glass-like effect for filled portion with enhanced contrast
                        '[&_[data-orientation=horizontal]_span[data-orientation=horizontal]]:bg-transparent',
                    )}
                    style={{ touchAction: 'none' }}
                />
            </div>

            {/* Desktop Description */}
            {!isMobile && (() => {
                const sentence = stepViews[currentStep.index]?.sentence || getStepTooltip(currentStep.type)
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
