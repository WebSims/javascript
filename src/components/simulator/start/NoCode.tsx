import React from 'react'
import { CodeIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import StartChoices from './StartChoices'

type NoCodeProps = {
    onWrite: () => void
}

// The run view of an empty editor: there is nothing to play, so it says how to get code.
const NoCode: React.FC<NoCodeProps> = ({ onWrite }) => (
    <div className='flex h-full items-center justify-center overflow-y-auto bg-slate-100 p-4'>
        <section className='flex w-full max-w-md flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm'>
            <div>
                <h2 className='text-lg font-semibold text-slate-950'>There is no code to run yet</h2>
                <p className='mt-1 text-sm text-slate-600'>
                    The computer needs a program to go through. Write your own, or start from one that is ready.
                </p>
            </div>
            <StartChoices isRunning />
            <Button variant='outline' size='sm' onClick={onWrite} className='self-start'>
                <CodeIcon aria-hidden='true' />
                Write my own code
            </Button>
        </section>
    </div>
)

export default NoCode
