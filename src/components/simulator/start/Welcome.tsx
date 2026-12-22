import React from 'react'
import { Link } from 'react-router'
import { GraduationCapIcon, PlayIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import StartNote from './StartNote'

type WelcomeProps = {
    onRun: () => void
    onClose: () => void
}

// The first thing a newcomer reads in the playground: what this page does and the one button
// to press. It stays until it is closed or the code was run once.
const Welcome: React.FC<WelcomeProps> = ({ onRun, onClose }) => (
    <StartNote
        label='Welcome'
        closeLabel='Close the welcome note'
        onClose={onClose}
        actions={<>
            <Button size='sm' onClick={onRun} className='bg-green-700 text-white hover:bg-green-800'>
                <PlayIcon aria-hidden='true' fill='currentColor' />
                Run this code
            </Button>
            <Button asChild size='sm' variant='outline' onClick={onClose}>
                <Link to='/learn'>
                    <GraduationCapIcon aria-hidden='true' />
                    <span><span className='max-md:hidden'>Never coded? </span>Take the lessons</span>
                </Link>
            </Button>
        </>}
    >
        <strong className='font-semibold text-slate-950'>New here? </strong>
        Press <strong className='font-semibold text-slate-950'>Run</strong> and watch the computer go through this code, one small step at a time.
    </StartNote>
)

export default Welcome
