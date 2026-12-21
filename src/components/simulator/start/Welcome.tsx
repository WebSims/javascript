import React from 'react'
import { Link } from 'react-router'
import { GraduationCapIcon, PlayIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

type WelcomeProps = {
    onRun: () => void
    onClose: () => void
}

// The first thing a newcomer reads in the playground: what this page does and the one button
// to press. It stays until it is closed or the code was run once.
const Welcome: React.FC<WelcomeProps> = ({ onRun, onClose }) => (
    <aside
        aria-label='Welcome'
        className='relative flex flex-none flex-col gap-2 border-b border-blue-100 bg-blue-50 py-2.5 pl-4 pr-12 animate-in fade-in slide-in-from-top-2 duration-300 motion-reduce:animate-none md:flex-row md:items-center md:gap-4'
    >
        <p className='min-w-0 flex-1 text-sm leading-snug text-slate-700'>
            <strong className='font-semibold text-slate-950'>New here? </strong>
            Press <strong className='font-semibold text-slate-950'>Run</strong> and watch the computer go through this code, one small step at a time.
        </p>
        <div className='flex flex-none flex-wrap items-center gap-2'>
            <Button size='sm' onClick={onRun} className='bg-green-600 text-white hover:bg-green-700'>
                <PlayIcon aria-hidden='true' fill='currentColor' />
                Run this code
            </Button>
            <Button asChild size='sm' variant='outline' onClick={onClose}>
                <Link to='/learn'>
                    <GraduationCapIcon aria-hidden='true' />
                    <span><span className='max-md:hidden'>Never coded? </span>Take the lessons</span>
                </Link>
            </Button>
        </div>
        <button
            type='button'
            onClick={onClose}
            aria-label='Close the welcome note'
            className='absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-blue-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 md:top-1/2 md:-translate-y-1/2'
        >
            <XIcon aria-hidden='true' className='h-4 w-4' />
        </button>
    </aside>
)

export default Welcome
