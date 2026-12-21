import React, { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { XIcon, BookOpenIcon, GraduationCapIcon, SquarePenIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getExampleById, getExampleGroups } from '@/configs/examples'
import { useModeToggle } from '@/hooks/useModeToggle'

const EXAMPLE_GROUPS = getExampleGroups()

interface MobileMenuProps {
    isOpen: boolean
    onClose: () => void
}

const MobileMenu: React.FC<MobileMenuProps> = ({ isOpen, onClose }) => {
    const navigate = useNavigate()
    const { exampleId } = useParams()
    const { currentMode } = useModeToggle()
    const { pathname } = useLocation()

    const handleExampleSelect = (exampleId: string) => {
        const example = getExampleById(exampleId)
        if (example && example.active) {
            const url = currentMode === 'RUN'
                ? `/examples/${exampleId}?mode=run`
                : `/examples/${exampleId}`
            navigate(url)
            onClose()
        }
    }

    const handleHomeClick = () => {
        const url = currentMode === 'RUN' ? '/?mode=run' : '/'
        navigate(url)
        onClose()
    }

    const handleLearnClick = () => {
        navigate('/learn')
        onClose()
    }

    // The open menu takes the keyboard: it starts on the close button, Escape shuts it, and the
    // button that opened it gets the keyboard back.
    // Tab goes round inside the menu.
    const menuRef = useRef<HTMLDivElement>(null)
    const closeRef = useRef<HTMLButtonElement>(null)
    const openerRef = useRef<HTMLElement | null>(null)
    useEffect(() => {
        if (!isOpen) return
        openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        closeRef.current?.focus()
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose()
            if (event.key !== 'Tab' || !menuRef.current) return
            const stops = menuRef.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')
            const first = stops[0]
            const last = stops[stops.length - 1]
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last?.focus()
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first?.focus()
            }
        }
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('keydown', handleKeyDown)
            openerRef.current?.focus()
        }
    }, [isOpen, onClose])

    const currentExample = exampleId ? getExampleById(exampleId) : null

    return (
        <>
            {/* Backdrop */}
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}

            {/* Menu Drawer. While it is shut it is off screen, and the keyboard skips it. */}
            <div
                ref={menuRef}
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
                inert={!isOpen}
                className={`
                fixed top-0 left-0 h-full w-80 max-w-[85vw] bg-background border-r border-border z-50 
                transform transition-transform duration-300 ease-in-out lg:hidden
                ${isOpen ? 'translate-x-0' : '-translate-x-full'}
            `}>
                <div className="flex flex-col h-full">
                    {/* Header */}
                    <div className="flex items-center justify-between p-4 border-b border-border">
                        <button
                            type="button"
                            className="font-bold text-lg cursor-pointer hover:text-blue-600 transition-colors"
                            onClick={handleHomeClick}
                            aria-label="WebSims.org/js, go to the playground"
                        >
                            WebSims.org/js
                        </button>
                        <Button
                            ref={closeRef}
                            variant="ghost"
                            size="icon"
                            onClick={onClose}
                            aria-label="Close menu"
                        >
                            <XIcon className="w-5 h-5" />
                        </Button>
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto">
                        {/* The two places: the playground and the beginner path */}
                        <div className="flex flex-col gap-2 px-4 pt-4">
                            <button
                                onClick={handleHomeClick}
                                aria-current={pathname === '/' ? 'page' : undefined}
                                className="flex w-full items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-left text-slate-900 transition-colors hover:bg-slate-50 aria-[current=page]:border-slate-400"
                                aria-label="Open the playground"
                            >
                                <SquarePenIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
                                <span>
                                    <span className="block text-sm font-medium">Playground</span>
                                    <span className="block text-xs text-slate-600">Write your own code and watch it run</span>
                                </span>
                            </button>
                            <button
                                onClick={handleLearnClick}
                                aria-current={pathname.startsWith('/learn') ? 'page' : undefined}
                                className="flex w-full items-center gap-3 rounded-md border border-blue-200 bg-blue-50 px-3 py-2.5 text-left text-blue-900 transition-colors hover:bg-blue-100"
                                aria-label="Open the lessons"
                            >
                                <GraduationCapIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
                                <span>
                                    <span className="block text-sm font-medium">Learn</span>
                                    <span className="block text-xs text-blue-900/80">Short lessons for beginners</span>
                                </span>
                            </button>
                        </div>

                        {/* Examples */}
                        <div className="p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <BookOpenIcon className="w-4 h-4 text-muted-foreground" />
                                <span className="font-medium text-sm">Examples</span>
                            </div>

                            {EXAMPLE_GROUPS.map(({ category, title, examples }) => (
                                <div key={category} className="mb-4">
                                    <h3 className="text-sm font-medium text-muted-foreground mb-2 uppercase tracking-wide">
                                        {title}
                                    </h3>
                                    <div className="space-y-1">
                                        {examples.map((example) => (
                                            <button
                                                key={example.id}
                                                onClick={() => handleExampleSelect(example.id)}
                                                disabled={!example.active}
                                                className={`
                                                    w-full text-left px-3 py-2 rounded-md text-sm transition-colors
                                                    ${example.id === currentExample?.id
                                                        ? 'bg-blue-100 text-blue-900 border border-blue-200'
                                                        : 'hover:bg-accent hover:text-accent-foreground'
                                                    }
                                                    ${!example.active ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                                                `}
                                                aria-label={`Load ${example.title} example`}
                                                aria-current={example.id === currentExample?.id ? 'page' : undefined}
                                            >
                                                <div className="font-medium">{example.title}</div>
                                                <div className="text-xs text-muted-foreground mt-1">
                                                    {example.description}
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </>
    )
}

export default MobileMenu 