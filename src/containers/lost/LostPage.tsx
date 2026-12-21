import React from 'react'
import { Link } from 'react-router'
import { GraduationCapIcon, SquarePenIcon } from 'lucide-react'
import MainLayout from '@/layouts/MainLayout'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/hooks/usePageTitle'

type LostPageProps = {
    // the address names an example that does not exist
    isExample?: boolean
}

// What an address shows that leads nowhere, like a mistyped link or an example that is gone.
// It says so, keeps the header with its menu, and leads to the two places to start from.
const LostPage: React.FC<LostPageProps> = ({ isExample = false }) => {
    usePageTitle(isExample ? 'Example not found' : 'Page not found')

    return (
        <MainLayout headerActions={<></>}>
            <main className='flex h-full items-center justify-center overflow-y-auto bg-slate-100 p-4'>
                <section className='flex w-full max-w-md flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm'>
                    <div>
                        <h1 className='text-lg font-semibold text-slate-950'>
                            {isExample ? 'There is no example at this address' : 'There is no page at this address'}
                        </h1>
                        <p className='mt-1 text-sm text-slate-600'>
                            The link may be mistyped, or what it led to has moved.
                            {isExample && ' The examples are in the menu at the top.'}
                            {' '}Or start from one of these:
                        </p>
                    </div>
                    <div className='flex flex-wrap gap-2'>
                        <Button asChild>
                            <Link to='/'>
                                <SquarePenIcon aria-hidden='true' />
                                Open the playground
                            </Link>
                        </Button>
                        <Button asChild variant='outline'>
                            <Link to='/learn'>
                                <GraduationCapIcon aria-hidden='true' />
                                Take the lessons
                            </Link>
                        </Button>
                    </div>
                </section>
            </main>
        </MainLayout>
    )
}

export default LostPage
