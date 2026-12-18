import React, { useCallback, useEffect, useState } from 'react'

type Options = {
    // the strip of steps, and how wide it is
    containerElement: HTMLDivElement | null
    width: number
    // how many steps the run has
    total: number
    isMobile: boolean
    changeStep: (index: number) => void
}

// The viewer's hand on the slider. With a mouse: moving over it shows a step, pressing and
// dragging goes to it. With a finger: touching and dragging goes to it.
export const useStepScrub = ({ containerElement, width, total, isMobile, changeStep }: Options) => {
    const [isDragging, setIsDragging] = useState(false)
    const [isPointerDown, setIsPointerDown] = useState(false)
    const [hoveredStepIndex, setHoveredStepIndex] = useState<number | null>(null)
    const [isTooltipOpen, setIsTooltipOpen] = useState(false)

    // The step under a place on the screen
    const getStepAt = useCallback((clientX: number) => {
        if (!containerElement || !width) return null
        const rect = containerElement.getBoundingClientRect()
        const x = clientX - rect.left - 10

        const stepWidth = width / (total - 1)
        return Math.max(0, Math.min(Math.round(x / stepWidth), total - 1))
    }, [containerElement, width, total])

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
            const stepIndex = getStepAt(e.clientX)
            if (stepIndex !== null && stepIndex !== hoveredStepIndex) {
                setHoveredStepIndex(stepIndex)
            }
            setIsTooltipOpen(true)
        }
    }, [isMobile, getStepAt, hoveredStepIndex])

    const handlePointerDown = useCallback((e: React.PointerEvent) => {
        if (!isMobile) {
            e.preventDefault()
            setIsPointerDown(true)
            setIsTooltipOpen(true)
            const stepIndex = getStepAt(e.clientX)
            if (stepIndex !== null) {
                changeStep(stepIndex)
                setHoveredStepIndex(stepIndex)
            }
        }
    }, [isMobile, getStepAt, changeStep])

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
            const stepIndex = getStepAt(touch.clientX)
            if (stepIndex !== null) {
                changeStep(stepIndex)
                setHoveredStepIndex(stepIndex)
            }
        }
    }, [isMobile, getStepAt, changeStep])

    const handleTouchMove = useCallback((e: React.TouchEvent) => {
        if (isMobile && isDragging) {
            const touch = e.touches[0]
            const stepIndex = getStepAt(touch.clientX)
            if (stepIndex !== null) {
                setHoveredStepIndex(stepIndex)
                changeStep(stepIndex)
            }
            setIsTooltipOpen(true)
        }
    }, [isMobile, isDragging, getStepAt, changeStep])

    const handleTouchEnd = useCallback(() => {
        if (isMobile) {
            setIsDragging(false)
            setIsTooltipOpen(false)
        }
    }, [isMobile])

    // Add global pointer event listeners when dragging on desktop
    useEffect(() => {
        if (isPointerDown && !isMobile) {
            const handleGlobalPointerMove = (e: PointerEvent) => {
                // Start actual dragging on first move
                if (!isDragging) {
                    setIsDragging(true)
                }
                setIsTooltipOpen(true)
                const stepIndex = getStepAt(e.clientX)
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
    }, [isPointerDown, isDragging, isMobile, containerElement, getStepAt, changeStep])

    // Add global touch event listeners when dragging on mobile
    useEffect(() => {
        if (isDragging && isMobile) {
            const handleGlobalTouchMove = (e: TouchEvent) => {
                const touch = e.touches[0]
                const stepIndex = getStepAt(touch.clientX)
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
    }, [isDragging, isMobile, getStepAt, changeStep])

    return {
        isDragging,
        isTooltipOpen,
        hoveredStepIndex,
        pointerHandlers: { onPointerEnter: handlePointerEnter, onPointerLeave: handlePointerLeave, onPointerMove: handlePointerMove, onPointerDown: handlePointerDown, onPointerUp: handlePointerUp },
        touchHandlers: { onTouchStart: handleTouchStart, onTouchMove: handleTouchMove, onTouchEnd: handleTouchEnd },
    }
}
