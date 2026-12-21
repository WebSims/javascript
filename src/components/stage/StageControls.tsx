import React from 'react'
import { LocateFixedIcon, ScanIcon, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'
import VoiceButton from '@/voice/VoiceButton'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

// Follow and Overview keep their own look: a dark pill for the one that is on
const CAMERA_BUTTON = 'h-auto rounded-md px-3 py-1 pointer-coarse:py-2 font-normal text-slate-600 hover:bg-slate-100 hover:text-slate-600 data-[spacing=0]:rounded-md data-[spacing=0]:first:rounded-md data-[spacing=0]:last:rounded-md data-[state=on]:bg-slate-900 data-[state=on]:text-white data-[state=on]:hover:bg-slate-900 data-[state=on]:hover:text-white'

type StageControlsProps = {
    // on a narrow screen: one short row at the top, with signs in place of the words
    isTight?: boolean
    isSoundOn: boolean
    onSoundClick: () => void
    isFollowing: boolean
    onFollowClick: () => void
    onOverviewClick: () => void
}

// The buttons on the canvas: sound, voice, and where the camera looks.
const StageControls: React.FC<StageControlsProps> = ({ isTight = false, isSoundOn, onSoundClick, isFollowing, onFollowClick, onOverviewClick }) => {
    // A click on the button that is already on gives '': fly there again, e.g. after a drag.
    const handleCameraChange = (value: string) => {
        const choice = value || (isFollowing ? 'follow' : 'overview')
        if (choice === 'follow') onFollowClick()
        else onOverviewClick()
    }

    return (
        <div className={cn('absolute flex items-center sm:bottom-auto sm:right-3 sm:top-3 sm:gap-3', isTight ? 'right-2 top-2 gap-1.5' : 'bottom-3 right-3 gap-3')}>
            <span className='hidden rounded-md bg-slate-100/85 px-2 py-1 text-xs text-slate-500 md:inline'>
                Drag to move · <span className='pointer-coarse:hidden'>Scroll</span><span className='hidden pointer-coarse:inline'>Pinch</span> to zoom
            </span>
            <div className='flex items-center gap-1.5'>
                <Toggle
                    aria-label='Sound'
                    pressed={isSoundOn}
                    onPressedChange={onSoundClick}
                    title={isSoundOn ? 'Sound is on' : 'Sound is off'}
                    className={cn(
                        'size-8 min-w-8 rounded-lg border border-slate-200 bg-white/90 px-0 shadow-xs pointer-coarse:size-10 hover:bg-slate-100 data-[state=on]:bg-white/90 data-[state=on]:hover:bg-slate-100',
                        isSoundOn ? 'text-slate-800 hover:text-slate-800 data-[state=on]:text-slate-800' : 'text-slate-400 hover:text-slate-400',
                    )}
                >
                    {isSoundOn ? <Volume2 aria-hidden='true' className='h-4 w-4' /> : <VolumeX aria-hidden='true' className='h-4 w-4' />}
                </Toggle>
                <VoiceButton />
            </div>
            <ToggleGroup
                type='single'
                aria-label='Camera'
                value={isFollowing ? 'follow' : 'overview'}
                onValueChange={handleCameraChange}
                // the arrow keys step through the code, so they don't move between these buttons
                rovingFocus={false}
                className='cursor-default rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-xs'
            >
                {/* Words need room: a small screen gets signs, like the tight row. */}
                <ToggleGroupItem value='follow' aria-label='Follow' title='Follow the step that runs' className={CAMERA_BUTTON}>
                    <LocateFixedIcon aria-hidden='true' className={cn('size-4.5', !isTight && 'sm:hidden')} />
                    {!isTight && <span className='hidden sm:inline'>Follow</span>}
                </ToggleGroupItem>
                <ToggleGroupItem value='overview' aria-label='Overview' title='Show the whole run' className={CAMERA_BUTTON}>
                    <ScanIcon aria-hidden='true' className={cn('size-4.5', !isTight && 'sm:hidden')} />
                    {!isTight && <span className='hidden sm:inline'>Overview</span>}
                </ToggleGroupItem>
            </ToggleGroup>
        </div>
    )
}

export default StageControls
