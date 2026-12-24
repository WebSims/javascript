import React from 'react'
import { PauseIcon, PlayIcon, RotateCcwIcon, SquareIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useVoice } from '@/voice/useVoice'
import { voice } from '@/voice/voice'
import VoiceButton from '@/voice/VoiceButton'

const BUTTON = 'flex size-8 shrink-0 touch-manipulation items-center justify-center rounded-lg text-slate-600 outline-none hover:bg-slate-200/70 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-95 disabled:pointer-events-none disabled:opacity-35 pointer-coarse:size-10'

type NarrationControlsProps = {
    className?: string
    // on a phone: no "say it again" button. Play reads the step again once the voice is quiet.
    isCompact?: boolean
}

// The viewer's hands on the voice that reads the steps out: turn it on or off, pause it and go
// on, stop it, or hear the step again. It stands beside the sentence it reads.
const NarrationControls: React.FC<NarrationControlsProps> = ({ className, isCompact = false }) => {
    const { stepViews, currentStep } = useSimulatorStore()
    const { isOn, speaker, pausedSpeaker } = useVoice()
    const sentence = currentStep ? stepViews.at(currentStep.index)?.sentence : undefined

    const isSpeaking = speaker === 'steps'
    const isPaused = pausedSpeaker === 'steps'

    const sayAgain = () => {
        if (sentence) void voice.say(sentence, 'steps')
    }

    const handlePlay = () => {
        if (isSpeaking) voice.pause()
        else if (isPaused) voice.resume()
        else sayAgain()
    }

    const playLabel = isSpeaking ? 'Pause the voice' : isPaused ? 'Go on' : 'Read this step out'

    return (
        <div role='group' aria-label='Voice' className={cn('flex shrink-0 items-center gap-0.5', className)}>
            {isOn && (
                <>
                    <button type='button' aria-label={playLabel} title={playLabel} disabled={!sentence} onClick={handlePlay} className={BUTTON}>
                        {isSpeaking ? <PauseIcon aria-hidden='true' className='size-4' fill='currentColor' /> : <PlayIcon aria-hidden='true' className='size-4' fill='currentColor' />}
                    </button>
                    <button type='button' aria-label='Stop the voice' title='Stop the voice' disabled={!isSpeaking && !isPaused} onClick={voice.hush} className={BUTTON}>
                        <SquareIcon aria-hidden='true' className='size-3.5' fill='currentColor' />
                    </button>
                    {!isCompact && <button type='button' aria-label='Say it again' title='Say it again' disabled={!sentence} onClick={sayAgain} className={BUTTON}>
                        <RotateCcwIcon aria-hidden='true' className='size-4' />
                    </button>}
                </>
            )}
            <VoiceButton className='ml-0.5' />
        </div>
    )
}

export default NarrationControls
