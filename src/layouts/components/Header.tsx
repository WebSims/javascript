import { Button } from '@/components/ui/button'
import React, { useState } from 'react'
import { Link } from 'react-router'

import { useResponsive } from '@/hooks/useResponsive'
import { useModeToggle } from '@/hooks/useModeToggle'
import { MenuIcon, PlayIcon, CodeIcon } from 'lucide-react'
import DesktopMenu from '@/layouts/components/DesktopMenu'
import MobileMenu from '@/layouts/components/MobileMenu'
import LevelSwitch from '@/layouts/components/LevelSwitch'
import { getAppBuild, getAppVersion } from '@/lib/utils'
import { getRunKeys, getRunKeysForAria } from '@/lib/keyboard'

type HeaderProps = {
    // shown in place of the Run / Code button, on pages that have no code mode
    actions?: React.ReactNode
    // shown before the Run / Code button
    tools?: React.ReactNode
}

const Header: React.FC<HeaderProps> = ({ actions, tools }) => {
    const { isDesktop } = useResponsive()
    const { currentMode, toggleMode } = useModeToggle()
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
    const appVersion = getAppVersion()
    const appBuild = getAppBuild()

    const handleMobileMenuToggle = () => {
        setIsMobileMenuOpen(!isMobileMenuOpen)
    }

    const handleMobileMenuClose = () => {
        setIsMobileMenuOpen(false)
    }

    return (
        <header className='h-14 bg-background flex justify-between items-center gap-2 px-3 border-b border-slate-200'>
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

            <div className='flex w-full items-center gap-6'>
                <Link
                    to="/"
                    aria-label="WebSims.org/js, go to the playground"
                    className='flex flex-col items-start rounded-md font-bold transition-colors hover:text-blue-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 lg:text-lg'
                >
                    <span>WebSims.org/js</span>
                    <span
                        className="max-w-48 truncate text-xs text-gray-500 font-normal"
                        title={appBuild ? `v${appVersion} · ${appBuild}` : undefined}
                    >
                        v{appVersion}
                        {appBuild && <span className="text-amber-700"> · {appBuild}</span>}
                    </span>
                </Link>
                {isDesktop && <DesktopMenu />}
            </div>

            <div className='flex items-center gap-2'>
                {/* On a phone the level is in the menu: the header has no room. */}
                {isDesktop && <LevelSwitch />}
                {actions ?? <div className="flex items-center space-x-2">
                    {tools}
                    <Button
                        variant='default'
                        size="sm"
                        onClick={toggleMode}
                        title={currentMode === 'RUN' ? 'Back to the code' : `Run the code (${getRunKeys()})`}
                        aria-keyshortcuts={currentMode === 'RUN' ? undefined : getRunKeysForAria()}
                        className={`w-20 text-white ${currentMode === 'RUN'
                            ? 'bg-blue-600 hover:bg-blue-700 border-blue-600'
                            : 'bg-green-700 hover:bg-green-800 border-green-700'
                            }`}
                    >
                        {currentMode === 'RUN' ? (
                            <CodeIcon className="w-4 h-4 mr-1" />
                        ) : (
                            <PlayIcon className="w-4 h-4 mr-1" fill="currentColor" />
                        )}
                        <span>
                            {currentMode === 'RUN' ? 'Code' : 'Run'}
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