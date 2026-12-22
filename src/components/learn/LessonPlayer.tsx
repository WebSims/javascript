import React from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { SkipBackIcon, SkipForwardIcon } from 'lucide-react'
import StepNote from '@/components/simulator/player/StepNote'
import StepSlider from '@/components/simulator/player/StepSlider'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'

const BUTTON = 'flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-xl text-slate-700 outline-none hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-95 active:bg-slate-200 disabled:opacity-40'

// The player of a lesson on a small screen. The lesson's own big button plays the run, so this
// one is small and leaves the room to the canvas: the sentence of the step, and the slider with
// one step back and one step on beside it.
const LessonPlayer: React.FC = () => {
    const { stepForward, stepBackward, stepOver, stepOut, astError, currentStep, isRunning } = useSimulatorStore()
    const isDisabled = Boolean(astError) || !currentStep || isRunning

    // The same keys as the big player: a small window on a desktop has a keyboard.
    useHotkeys('right, pagedown', () => !isDisabled && stepForward(), { preventDefault: true }, [isDisabled, stepForward])
    useHotkeys('left, pageup', () => !isDisabled && stepBackward(), { preventDefault: true }, [isDisabled, stepBackward])
    useHotkeys('shift+right', () => !isDisabled && stepOver(), { preventDefault: true }, [isDisabled, stepOver])
    useHotkeys('shift+up', () => !isDisabled && stepOut(), { preventDefault: true }, [isDisabled, stepOut])

    return (
        <div className='w-full border-t border-slate-200 bg-slate-50 px-2 pb-1'>
            {/* The lesson's card is right above: the sentence of an error stays cut until it is tapped. */}
            <StepNote className='w-full' canOpenItself={false} />
            <div className='flex items-center gap-1'>
                <button type='button' aria-label='Step backward' disabled={isDisabled} onClick={stepBackward} className={BUTTON}>
                    <SkipBackIcon aria-hidden='true' size={20} />
                </button>
                <div className='min-w-0 flex-1 px-1'>
                    <StepSlider />
                </div>
                <button type='button' aria-label='Step forward' disabled={isDisabled} onClick={stepForward} className={BUTTON}>
                    <SkipForwardIcon aria-hidden='true' size={20} />
                </button>
            </div>
        </div>
    )
}

export default LessonPlayer
