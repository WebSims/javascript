import React from 'react'
import { XIcon } from 'lucide-react'

type StartNoteProps = {
    // what the note is, for a screen reader
    label: string
    closeLabel: string
    onClose: () => void
    // the buttons beside the words
    actions: React.ReactNode
    children: React.ReactNode
}

// A note above the code for a newcomer: a line of words, its buttons, and a way to close it.
const StartNote: React.FC<StartNoteProps> = ({ label, closeLabel, onClose, actions, children }) => (
    <aside
        aria-label={label}
        className='relative flex flex-none flex-col gap-2 border-b border-blue-100 bg-blue-50 py-2.5 pl-4 pr-12 animate-in fade-in slide-in-from-top-2 duration-300 motion-reduce:animate-none md:flex-row md:items-center md:gap-4'
    >
        <p role='status' className='min-w-0 flex-1 text-sm leading-snug text-slate-700'>{children}</p>
        <div className='flex flex-none flex-wrap items-center gap-2'>{actions}</div>
        <button
            type='button'
            onClick={onClose}
            aria-label={closeLabel}
            className='absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-blue-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600 md:top-1/2 md:-translate-y-1/2'
        >
            <XIcon aria-hidden='true' className='h-4 w-4' />
        </button>
    </aside>
)

export default StartNote
