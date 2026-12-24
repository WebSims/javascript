import React, { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { XIcon, BookOpenIcon, GraduationCapIcon, SquarePenIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getExampleById, getExampleGroups } from '@/configs/examples'
import { useModeToggle } from '@/hooks/useModeToggle'
import LevelSwitch from '@/layouts/components/LevelSwitch'

const EXAMPLE_GROUPS = getExampleGroups()
// the example a newcomer is pointed to, as in the menu of wide screens
const FIRST_EXAMPLE = EXAMPLE_GROUPS[0]?.examples[0]?.id

// The playground and the lessons look the same. Blue marks the place that is open, as it does
// for the open example below and in the menu of wide screens.
const PLACE = 'flex w-full min-w-0 items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-left text-slate-900 transition-colors hover:bg-slate-50 aria-[current=page]:border-blue-200 aria-[current=page]:bg-blue-50 aria-[current=page]:text-blue-900'
// On a phone held sideways there is little height: the two sit side by side, without their notes.
const PLACE_NOTE = 'block text-xs text-current/80 [@media(max-height:480px)]:hidden'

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
    const listRef = useRef<HTMLDivElement>(null)
    const openerRef = useRef<HTMLElement | null>(null)
    useEffect(() => {
        if (!isOpen) return
        openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        closeRef.current?.focus()
        // The open example may be far down the list: bring it to the middle.
        const list = listRef.current
        const current = list?.querySelector<HTMLElement>('[data-example][aria-current="page"]')
        if (list && current) {
            const offset = current.getBoundingClientRect().top - list.getBoundingClientRect().top
            list.scrollTop += offset - (list.clientHeight - current.offsetHeight) / 2
        }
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

    // One group of examples shows at a time: all of them made a list of 40 screens' worth of
    // scrolling, and only the first group could be found. The menu opens on the group of the
    // open example, or on the first.
    const [pickedGroup, setPickedGroup] = useState<string | null>(null)
    const [wasOpen, setWasOpen] = useState(isOpen)
    if (wasOpen !== isOpen) {
        setWasOpen(isOpen)
        if (isOpen) setPickedGroup(null)
    }
    const shownGroup = EXAMPLE_GROUPS.find(group => group.category === (pickedGroup ?? currentExample?.category)) ?? EXAMPLE_GROUPS[0]

    const handleGroupPick = (category: string) => {
        setPickedGroup(category)
        listRef.current?.scrollTo({ top: 0 })
    }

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

                    {/* The two places, the playground and the beginner path, stay in view above the list */}
                    <div className="flex flex-none flex-col gap-2 border-b border-border p-4 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:py-2">
                        <button
                            onClick={handleHomeClick}
                            aria-current={pathname === '/' ? 'page' : undefined}
                            className={PLACE}
                            aria-label="Open the playground"
                        >
                            <SquarePenIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
                            <span>
                                <span className="block text-sm font-medium">Playground</span>
                                <span className={PLACE_NOTE}>Write your own code and watch it run</span>
                            </span>
                        </button>
                        <button
                            onClick={handleLearnClick}
                            aria-current={pathname.startsWith('/learn') ? 'page' : undefined}
                            className={PLACE}
                            aria-label="Open the lessons"
                        >
                            <GraduationCapIcon className="w-5 h-5 shrink-0" aria-hidden="true" />
                            <span>
                                <span className="block text-sm font-medium">Learn</span>
                                <span className={PLACE_NOTE}>Short lessons for beginners</span>
                            </span>
                        </button>
                    </div>

                    {/* The level of the words, beginner or advanced */}
                    <div className="flex-none border-b border-border p-4 [@media(max-height:480px)]:py-2">
                        <LevelSwitch look="wide" />
                    </div>

                    {/* The examples scroll on their own */}
                    <div ref={listRef} className="flex-1 overflow-y-auto">
                        {/* Examples */}
                        <div className="p-4">
                            <div className="flex items-center gap-2 mb-3">
                                <BookOpenIcon className="w-4 h-4 text-muted-foreground" />
                                <span className="font-medium text-sm">Examples</span>
                            </div>

                            {/* The groups, as a map of what there is. The one that is open is pressed. A last group alone in its row takes the whole row. */}
                            <div role="group" aria-label="Groups of examples" className="mb-3 grid grid-cols-2 gap-1.5 [&>button:last-child:nth-child(odd)]:col-span-2">
                                {EXAMPLE_GROUPS.map(({ category, title, examples }) => (
                                    <button
                                        key={category}
                                        type="button"
                                        data-group={category}
                                        aria-pressed={category === shownGroup.category}
                                        onClick={() => handleGroupPick(category)}
                                        className="group flex min-h-10 items-center justify-between gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-left text-xs font-semibold leading-tight text-slate-700 transition-colors hover:bg-slate-50 aria-pressed:border-slate-900 aria-pressed:bg-slate-900 aria-pressed:text-white"
                                    >
                                        {title}
                                        <span className="shrink-0 font-medium text-slate-500 group-aria-pressed:text-slate-300" aria-label={`${examples.length} examples`}>{examples.length}</span>
                                    </button>
                                ))}
                            </div>

                            <h3 className="sr-only">{shownGroup.title}</h3>
                            <div className="space-y-1">
                                {shownGroup.examples.map((example) => (
                                    <button
                                        key={example.id}
                                        data-example={example.id}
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
                                        <div className="flex items-center gap-2 font-medium">
                                            {example.title}
                                            {example.id === FIRST_EXAMPLE && example.id !== currentExample?.id && (
                                                <span className="shrink-0 whitespace-nowrap rounded-full bg-green-100 px-1.5 text-[11px] font-semibold leading-4 text-green-800">Start here</span>
                                            )}
                                        </div>
                                        <div className={`mt-1 text-xs ${example.id === currentExample?.id ? 'text-blue-800' : 'text-muted-foreground'}`}>
                                            {example.description}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    )
}

export default MobileMenu 