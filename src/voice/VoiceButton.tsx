import React, { useState } from 'react'
import { SpeechIcon, DownloadIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { Toggle } from '@/components/ui/toggle'
import { MODEL } from '@/voice/protocol'
import { useVoice } from '@/voice/useVoice'
import { voice } from '@/voice/voice'

type VoiceButtonProps = {
    className?: string
    // 'bubble': the small round button on what the coach says
    look?: 'tile' | 'bubble'
    // pressed while the voice is on and ready. Without it, a press turns the voice off.
    onReplay?: () => void
}

const LOOKS = {
    tile: 'size-8 min-w-8 rounded-lg border border-slate-200 bg-white/90 px-0 shadow-xs pointer-coarse:size-10 hover:bg-slate-100 data-[state=on]:bg-white/90 data-[state=on]:hover:bg-slate-100',
    bubble: 'size-7 min-w-7 rounded-full border border-slate-200 bg-white px-0 shadow-xs hover:bg-slate-50 data-[state=on]:bg-white data-[state=on]:hover:bg-slate-50',
}

// Turns the voice on and off. The first time, it says what turning it on means: a download.
// While the model comes, the button fills up. While a sentence is being made, it breathes.
const VoiceButton: React.FC<VoiceButtonProps> = ({ className, look = 'tile', onReplay }) => {
    const { isOn, status, progress, isMaking, hasModel, isReady } = useVoice()
    const [isAsking, setIsAsking] = useState(false)
    const isLoading = isOn && status === 'loading'
    const hasFailed = isOn && status === 'failed'
    const percent = Math.round(progress * 100)

    const title = !isOn ? 'Voice is off'
        : isLoading ? (percent < 100 ? `Getting the voice: ${percent}%` : 'Starting the voice…')
        : hasFailed ? 'The voice could not be loaded'
        : onReplay ? 'Say it again'
        : 'Voice is on'

    const handlePress = () => {
        if (isReady && onReplay) return onReplay()
        if (isOn && !hasFailed) return voice.turnOff()
        // The model is on this device already: nothing to ask.
        if (hasModel && !hasFailed) return voice.turnOn()
        setIsAsking(true)
    }

    const handleAccept = () => {
        setIsAsking(false)
        voice.turnOn()
    }

    return (
        <Popover open={isAsking} onOpenChange={setIsAsking}>
            <PopoverAnchor asChild>
                <Toggle
                    aria-label='Voice'
                    pressed={isOn}
                    onPressedChange={handlePress}
                    title={title}
                    data-voice={isLoading ? 'loading' : hasFailed ? 'failed' : isReady ? 'ready' : 'off'}
                    className={cn(
                        'relative overflow-hidden',
                        isMaking && 'ring-2 ring-blue-200',
                        LOOKS[look],
                        isOn ? 'text-blue-700 hover:text-blue-700 data-[state=on]:text-blue-700' : 'text-slate-400 hover:text-slate-400',
                        hasFailed && 'text-rose-600 hover:text-rose-600 data-[state=on]:text-rose-600',
                        className,
                    )}
                >
                    {isLoading && <span aria-hidden='true' className='absolute inset-x-0 bottom-0 bg-blue-100 transition-[height] duration-300' style={{ height: `${percent}%` }} />}
                    <SpeechIcon aria-hidden='true' className={cn('relative h-4 w-4', (isLoading || isMaking) && 'animate-pulse')} />
                    {isLoading && <span role='status' className='sr-only'>{title}</span>}
                </Toggle>
            </PopoverAnchor>
            <PopoverContent align='end' data-no-drag='' className='w-72 cursor-default rounded-xl p-4'>
                <h3 className='text-sm font-semibold text-slate-900'>{hasFailed ? 'The voice could not be loaded' : 'Hear it explained'}</h3>
                <p className='mt-1 text-sm leading-relaxed text-slate-600'>
                    {hasFailed
                        ? 'Check your connection and try again.'
                        : <>A voice reads every step out loud. It runs on your device, so it needs a one-time download of about {MODEL.megabytes} MB.</>}
                </p>
                <div className='mt-3 flex items-center gap-2'>
                    <Button size='sm' onClick={handleAccept} className='bg-blue-700 text-white hover:bg-blue-800'>
                        <DownloadIcon aria-hidden='true' />
                        {hasFailed ? 'Try again' : 'Turn on the voice'}
                    </Button>
                    <Button size='sm' variant='ghost' onClick={() => setIsAsking(false)}>Not now</Button>
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default VoiceButton
