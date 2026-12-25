import React, { useState, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useResponsive } from '@/hooks/useResponsive'

import { Slider } from '@/components/ui/slider'
import useElementSize from '@/hooks/useElementSize'
import { useLevel } from '@/hooks/useLevel'
import { getStepTooltip } from '@/components/simulator/player/steps'
import { useStepScrub } from '@/components/simulator/player/useStepScrub'
import { useSeekPlace } from '@/contexts/simulator/seekHead'
import NarrationControls from '@/voice/NarrationControls'
import StepStrip from './StepStrip'
import StepTooltip from './StepTooltip'

// The thumb of the Radix slider keeps the keys and what a screen reader says, but it is not
// seen: the glass knob stands in its place, where the hand puts it, also between two steps.
const HIDDEN_THUMB = [
    '**:[[role=slider]]:pointer-events-none',
    '**:[[role=slider]]:opacity-0',
    '[&_[data-orientation=horizontal]_span[data-orientation=horizontal]]:bg-transparent',
].join(' ')

// Left and right of the strip, the room the knob takes at its ends, in pixels: see useStepScrub.
const EDGE = 10

type KnobProps = {
    // where it stands, from the left of the strip, in pixels
    x: number
    isHeld: boolean
}

// The knob of the slider, like a drop of glass on the strip: the colours of the steps under
// it show through, a little blurred and brighter. It glides to a new step, and follows the
// hand at once while it is held.
const Knob: React.FC<KnobProps> = ({ x, isHeld }) => (
    <span
        aria-hidden='true'
        data-knob=''
        className={cn(
            'pointer-events-none absolute top-1/2 z-30 block h-7 w-4.5 -translate-x-1/2 -translate-y-1/2 rounded-full lg:h-8 lg:w-5',
            'border border-white/80 bg-white/20 backdrop-blur-[3px] backdrop-brightness-125 backdrop-saturate-150',
            'shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.95),inset_0_-2px_3px_rgba(15,23,42,0.18),0_1px_2px_rgba(15,23,42,0.25),0_4px_14px_-2px_rgba(15,23,42,0.35)]',
            'ring-1 ring-slate-900/15',
            // a highlight on top, like light on a drop
            'before:absolute before:inset-x-[3px] before:top-[2px] before:h-[38%] before:rounded-full before:bg-linear-to-b before:from-white/90 before:to-white/0',
            // the hairline that marks the very place, in the middle
            'after:absolute after:inset-y-[5px] after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-slate-900/45',
            'group-has-[[role=slider]:focus-visible]:outline-2 group-has-[[role=slider]:focus-visible]:outline-offset-2 group-has-[[role=slider]:focus-visible]:outline-blue-600',
            isHeld ? 'scale-110 transition-transform duration-150' : 'transition-[left,transform] duration-250 ease-out motion-reduce:transition-none',
        )}
        style={{ left: x }}
    />
)

type StepSliderProps = {
    // the room kept at the left of the slider on a desktop, for the buttons beside it
    inset?: string
}

const StepSlider: React.FC<StepSliderProps> = ({ inset }) => {
    const {
        steps,
        stepViews,
        currentStep,
        changeStep,
        astError,
        isRunning,
        stepLimit,
        seekHead,
    } = useSimulatorStore()
    const { level } = useLevel()

    const { isMobile } = useResponsive()
    const [stepsContainerRef, containerSize] = useElementSize<HTMLDivElement>()
    const [containerElement, setContainerElement] = useState<HTMLDivElement | null>(null)
    const { isDragging, isMouseHidden, isTooltipOpen, hoveredStepIndex, pointerHandlers } = useStepScrub({
        containerElement,
        width: containerSize.width,
        total: steps.length,
        index: currentStep?.index ?? 0,
        limit: stepLimit,
        isMobile,
        changeStep,
        seekHead,
    })
    const seekPlace = useSeekPlace(seekHead)

    const setRefs = useCallback((el: HTMLDivElement | null) => {
        stepsContainerRef(el)
        setContainerElement(el)
    }, [stepsContainerRef])

    // where a place in the run is, from the left of the strip, in pixels
    const getX = useCallback((place: number) => {
        if (!containerSize.width || steps.length < 2) return EDGE
        return EDGE + place * containerSize.width / (steps.length - 1)
    }, [containerSize.width, steps.length])

    // Show error state when there's an AST error or no current step. While a program runs, the
    // steps are still the ones of the run before.
    if (astError || !currentStep || isRunning) {
        return (
            <div className="lg:flex lg:flex-col h-9 lg:h-24 w-full">
                <div className={cn("relative h-full lg:pt-6", inset)}>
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

    // While the knob is held, it is where the hand put it. Else it is on the step of the player.
    const place = seekPlace ?? currentStep.index
    const knobX = getX(place)

    // On a desktop the sentence stands under the slider. A sentence of two lines makes the
    // player taller: the slider keeps its height, so the sentence stays clear of the buttons.
    return (
        <div className="lg:flex lg:flex-col h-9 lg:h-auto lg:min-h-24 w-full">
            <div className={cn("group relative h-full lg:h-15 lg:shrink-0 lg:pt-6", inset)}>
                {/* The hand's area: a bit taller than the strip, so the knob is easy to take. */}
                <div
                    className="absolute z-20 left-0 right-0 inset-0 h-full select-none [-webkit-touch-callout:none]"
                    {...pointerHandlers}
                    style={{ cursor: isMouseHidden ? 'none' : isDragging ? 'grabbing' : 'pointer', touchAction: 'none' }}
                />

                <div
                    ref={setRefs}
                    className={cn(
                        "absolute left-0 right-0 top-1/2 -translate-y-1/2 px-2.5 flex overflow-hidden rounded-full transition-all duration-200",
                        isTooltipOpen ? "h-3.5" : "h-2.5"
                    )}
                    style={{
                        pointerEvents: 'none',
                    }}
                >
                    <StepStrip steps={steps} width={containerSize.width} />
                </div>

                <Knob x={knobX} isHeld={isDragging} />

                {/* Desktop Tooltip */}
                {!isMobile && isTooltipOpen && (() => {
                    const containerRect = containerElement?.getBoundingClientRect()
                    if (!containerRect) return null
                    // While dragging, the tooltip goes with the knob and names the step it is
                    // nearest to. Else it names the step under the mouse.
                    const stepIndex = isDragging ? currentStep.index : (hoveredStepIndex ?? currentStep.index)
                    const tooltipStep = steps[stepIndex] ?? currentStep
                    const x = containerRect.left + (isDragging ? knobX : getX(stepIndex))
                    // The picture of the canvas is left out while dragging: the canvas itself shows it.
                    return (
                        <StepTooltip
                            box={containerRect}
                            x={x}
                            step={tooltipStep}
                            index={stepIndex}
                            total={steps.length}
                            hasSnapshot={!isDragging}
                            share={isDragging ? place % 1 : undefined}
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
                        'pointer-events-none w-full absolute left-0 right-0 top-1/2 -translate-y-1/2 z-10 px-2.5',
                        '**:data-[orientation=horizontal]:h-2 **:data-[orientation=horizontal]:bg-transparent',
                        HIDDEN_THUMB,
                    )}
                    style={{ touchAction: 'none' }}
                />
            </div>

            {/* Desktop Description */}
            {!isMobile && (() => {
                const sentence = stepViews.at(currentStep.index)?.sentence || getStepTooltip(currentStep.type, level)
                return (
                    <div className="pl-0.5 pr-2.5 pb-2 text-sm flex items-center gap-1">
                        <span className="flex-1 text-lg font-medium text-gray-900" aria-live="polite">{sentence}</span>
                        <NarrationControls />
                        <span className="ml-1 text-xs opacity-75">Step {currentStep.index + 1} of {steps.length}</span>
                    </div>
                )
            })()}
        </div>
    )
}

export default StepSlider
