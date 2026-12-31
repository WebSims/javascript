import { Button } from '@/components/ui/button'
import React, { useState } from 'react'
import { Link } from 'react-router'

import { useResponsive } from '@/hooks/useResponsive'
import { useModeToggle } from '@/hooks/useModeToggle'
import { MenuIcon, PlayIcon, CodeIcon } from 'lucide-react'
import DesktopMenu from '@/layouts/components/DesktopMenu'
import MobileMenu from '@/layouts/components/MobileMenu'
import LevelSwitch from '@/layouts/components/LevelSwitch'
import { cn, getAppBuild, getAppVersion } from '@/lib/utils'
import { getRunKeysForAria } from '@/lib/keyboard'

type HeaderProps = {
    // shown in place of the Run / Code button, on pages that have no code mode
    actions?: React.ReactNode
    // The Run button invites: it says what it is for, and a slow ring goes out from it.
    isRunCalling?: boolean
}

const Header: React.FC<HeaderProps> = ({ actions, isRunCalling = false }) => {
    const { isDesktop } = useResponsive()
    const { currentMode, toggleMode } = useModeToggle()
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
    const appVersion = getAppVersion()
    const appBuild = getAppBuild()
    const isCalling = isRunCalling && currentMode === 'CODE'

    const handleMobileMenuToggle = () => {
        setIsMobileMenuOpen(!isMobileMenuOpen)
    }

    const handleMobileMenuClose = () => {
        setIsMobileMenuOpen(false)
    }

    return (
        // On a wide screen the two sides are equally wide, so the level sits in the very middle.
        <header className='h-14 bg-background flex justify-between items-center gap-2 px-3 border-b border-slate-200 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'>
            <div className='lg:hidden'>
                <Button
                    variant='ghost'
                    size='icon'
                    aria-label="Open menu"
                    aria-haspopup="dialog"
                    aria-expanded={isMobileMenuOpen}
                    onClick={handleMobileMenuToggle}
                >
                    <MenuIcon className='w-6 h-6' />
                </Button>
            </div>

            <div className='flex w-full min-w-0 items-center gap-3 xl:gap-6'>
                <Link
                    to="/"
                    aria-label="WebSims.org/js, go to the playground"
                    className='flex shrink-0 flex-col items-start rounded-md font-bold transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 lg:text-lg'
                >
                    <span>WebSims.org/js</span>
                    <span
                        className="max-w-48 truncate text-xs text-gray-500 font-normal"
                    >
                        v{appVersion}
                        {appBuild && <span className="text-amber-700"> · {appBuild}</span>}
                    </span>
                </Link>
                {isDesktop && <DesktopMenu />}
            </div>

            {/* On a phone the level is in the menu: the header has no room. */}
            {isDesktop && <LevelSwitch />}

            <div className='flex items-center justify-end gap-2'>
                {actions ?? <div className="flex items-center space-x-2">
                    <Button
                        variant='default'
                        size="sm"
                        onClick={toggleMode}
                        aria-keyshortcuts={currentMode === 'RUN' ? undefined : getRunKeysForAria()}
                        className={cn(
                            'text-white',
                            isCalling ? 'animate-call [--call:var(--color-green-600)] motion-reduce:animate-none' : 'w-20',
                            currentMode === 'RUN' ? 'bg-blue-600 hover:bg-blue-700 border-blue-600' : 'bg-green-700 hover:bg-green-800 border-green-700',
                        )}
                    >
                        {currentMode === 'RUN' ? (
                            <CodeIcon className="w-4 h-4 mr-1" />
                        ) : (
                            <PlayIcon className="w-4 h-4 mr-1" fill="currentColor" />
                        )}
                        <span>
                            {currentMode === 'RUN' ? 'Code' : isCalling ? 'Watch it run' : 'Run'}
                        </span>
                    </Button>
                </div>}
            </div>
            <MobileMenu
                isOpen={isMobileMenuOpen}
                onClose={handleMobileMenuClose}
            />
        </header>
    )
}

export default Header