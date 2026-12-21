import React from 'react'

import Header from '@/layouts/components/Header'

interface MainLayoutProps {
    children: React.ReactNode
    // shown at the end of the header in place of the Run / Code button
    headerActions?: React.ReactNode
    // shown in the header before the Run / Code button
    headerTools?: React.ReactNode
}

const MainLayout: React.FC<MainLayoutProps> = ({ children, headerActions, headerTools }) => {
    // All header logic is now in Header
    return (
        <div className='h-dvh'>
            <Header actions={headerActions} tools={headerTools} />
            <div className='h-[calc(100dvh-56px)]'>
                {children}
            </div>
        </div>
    )
}

export default MainLayout