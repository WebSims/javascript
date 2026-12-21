import React from 'react'
import { BookOpenIcon, GraduationCapIcon, RotateCwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { EXAMPLES_CONFIG } from '@/configs/examples'

type BrokenPageProps = {
    error: unknown
    // the files of the page did not arrive: nothing is wrong inside the page
    isLoad: boolean
    // a fresh load is on its way
    isReloading: boolean
}

const FIRST_EXAMPLE = EXAMPLES_CONFIG.find(example => example.active)

// What shows in the place of a page that failed (see PageGuard). It uses nothing of the app
// that could fail in turn: no menu, no stores, and plain links that load the page afresh.
const BrokenPage: React.FC<BrokenPageProps> = ({ error, isLoad, isReloading }) => (
    <div className='flex h-dvh flex-col'>
        <header className='flex h-14 flex-none items-center border-b border-slate-200 px-3'>
            <a href='/' aria-label='WebSims.org/js, go to the playground' className='rounded-md font-bold hover:text-blue-600 lg:text-lg'>
                WebSims.org/js
            </a>
        </header>
        {isReloading ? (
            <div role='status' className='flex flex-1 items-center justify-center gap-2 text-slate-500'>
                <Spinner />
                Loading the newest version…
            </div>
        ) : (
            <main className='flex flex-1 items-center justify-center overflow-y-auto bg-slate-100 p-4'>
                <section role='alert' className='flex w-full max-w-md flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm'>
                    <div>
                        <h1 className='text-lg font-semibold text-slate-950'>
                            {isLoad ? 'This page could not load' : 'This page stopped working'}
                        </h1>
                        <p className='mt-1 text-sm text-slate-600'>
                            {isLoad
                                ? 'Its files did not arrive. Check your connection, then load the page again.'
                                : 'Something went wrong inside the page. It is not a mistake in your code, and the code you wrote is kept on this device.'}
                        </p>
                    </div>
                    <div className='flex flex-wrap gap-2'>
                        <Button onClick={() => window.location.reload()}>
                            <RotateCwIcon aria-hidden='true' />
                            Load the page again
                        </Button>
                        {FIRST_EXAMPLE && (
                            <Button asChild variant='outline'>
                                <a href={`/examples/${FIRST_EXAMPLE.id}`}>
                                    <BookOpenIcon aria-hidden='true' />
                                    Open an example
                                </a>
                            </Button>
                        )}
                        <Button asChild variant='outline'>
                            <a href='/learn'>
                                <GraduationCapIcon aria-hidden='true' />
                                Take the lessons
                            </a>
                        </Button>
                    </div>
                    {!isLoad && (
                        <details className='text-xs text-slate-500'>
                            <summary className='cursor-pointer'>What the page reported</summary>
                            <p className='mt-1 break-words font-code'>{error instanceof Error ? error.message : String(error)}</p>
                        </details>
                    )}
                </section>
            </main>
        )}
    </div>
)

export default BrokenPage
