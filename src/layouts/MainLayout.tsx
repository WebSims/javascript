import React from 'react'

import Header from '@/layouts/components/Header'

interface MainLayoutProps {
    children: React.ReactNode
    // shown at the end of the header in place of the Run / Code button
    headerActions?: React.ReactNode
    // true while the Run button invites: the code has not been run yet
    isRunCalling?: boolean
}

const MainLayout: React.FC<MainLayoutProps> = ({ children, headerActions, isRunCalling }) => {
    // All header logic is now in Header
    return (
        <div className='h-dvh'>
            <Header actions={headerActions} isRunCalling={isRunCalling} />
            <div className='h-[calc(100dvh-56px)]'>
                {children}
            </div>
        </div>
    )
}

export default MainLayout