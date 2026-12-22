import React, { useRef } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import {
    NavigationMenu,
    NavigationMenuContent,
    NavigationMenuItem,
    NavigationMenuLink,
    NavigationMenuList,
    NavigationMenuTrigger,
    navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu'
import { type ExampleCategory, type ExampleConfig, getExampleById, getExampleGroups, getExamplePath } from '@/configs/examples'
import { useModeToggle } from '@/hooks/useModeToggle'
import { BlocksIcon, BoxesIcon, GraduationCapIcon, HourglassIcon, RocketIcon, SquarePenIcon, type LucideIcon, ZapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

const CATEGORY_ICONS: Record<ExampleCategory, LucideIcon> = {
    basics: BlocksIcon,
    functions: ZapIcon,
    classes: BoxesIcon,
    advanced: RocketIcon,
    async: HourglassIcon,
}

const EXAMPLE_GROUPS = getExampleGroups()
// the example a beginner opens first
const FIRST_EXAMPLE = EXAMPLE_GROUPS[0]?.examples[0]?.id

type ExampleLinkProps = {
    example: ExampleConfig
    isCurrent: boolean
    isRunning: boolean
}

const ExampleLink: React.FC<ExampleLinkProps> = ({ example, isCurrent, isRunning }) => (
    <li>
        <NavigationMenuLink asChild active={isCurrent}>
            <Link
                to={example.active ? getExamplePath(example.id, isRunning) : '#'}
                aria-current={isCurrent ? 'page' : undefined}
                aria-disabled={!example.active || undefined}
                className={cn(
                    'block select-none rounded-md px-2.5 py-2 no-underline',
                    isCurrent && 'bg-blue-50 text-blue-900 ring-1 ring-inset ring-blue-200',
                    !example.active && 'cursor-not-allowed opacity-50',
                )}
            >
                <span className='flex items-center gap-2 text-sm font-medium leading-5'>
                    {example.title}
                    {example.id === FIRST_EXAMPLE && !isCurrent && (
                        <span className='shrink-0 whitespace-nowrap rounded-full bg-green-100 px-1.5 text-[11px] font-semibold leading-4 text-green-800'>Start here</span>
                    )}
                </span>
                <span className='mt-0.5 line-clamp-2 text-xs leading-snug text-muted-foreground'>{example.description}</span>
            </Link>
        </NavigationMenuLink>
    </li>
)

const DesktopMenu: React.FC = () => {
    const { exampleId } = useParams()
    const { currentMode } = useModeToggle()
    const { pathname } = useLocation()
    const isLearning = pathname.startsWith('/learn')
    // the playground with the learner's own code; an example lights the Examples button
    const isPlaying = pathname === '/'
    const currentExample = exampleId ? getExampleById(exampleId) : null
    // what pressed the Examples button last: a mouse, a finger or a pen
    const pointerRef = useRef('')

    // The menu opens when the mouse comes over its button. A mouse click on the open menu's
    // button would shut it again, so that click is dropped. The keyboard and a finger have no
    // way to come over the button: their press opens and shuts the menu.
    const handleTriggerClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        const isOpen = event.currentTarget.dataset.state === 'open'
        if (isOpen && event.detail > 0 && pointerRef.current === 'mouse') event.preventDefault()
    }

    return (
        <NavigationMenu delayDuration={100} className='z-50'>
            <NavigationMenuList>
                <NavigationMenuItem>
                    <NavigationMenuLink asChild className={cn(navigationMenuTriggerStyle(), isPlaying && "text-blue-600 focus:text-blue-600")}>
                        <Link to="/" aria-current={isPlaying ? 'page' : undefined} className="flex-row items-center gap-1.5">
                            <SquarePenIcon className="w-4 h-4" aria-hidden="true" />
                            Playground
                        </Link>
                    </NavigationMenuLink>
                </NavigationMenuItem>
                <NavigationMenuItem>
                    <NavigationMenuLink asChild className={cn(navigationMenuTriggerStyle(), isLearning && "text-blue-600 focus:text-blue-600")}>
                        <Link to="/learn" className="flex-row items-center gap-1.5">
                            <GraduationCapIcon className="w-4 h-4" aria-hidden="true" />
                            Learn
                        </Link>
                    </NavigationMenuLink>
                </NavigationMenuItem>
                <NavigationMenuItem>
                    <NavigationMenuTrigger
                        onPointerDown={(event) => { pointerRef.current = event.pointerType }}
                        onClick={handleTriggerClick}
                        className={cn(
                            navigationMenuTriggerStyle(),
                            currentExample ? "text-blue-600 focus:text-blue-600" : ""
                        )}
                    >
                        {/* An open example is named here: nothing else on the page says which one runs. */}
                        {currentExample ? <span className='max-w-64 truncate'>Example: {currentExample.title}</span> : 'Examples'}
                    </NavigationMenuTrigger>
                    <NavigationMenuContent>
                        {/* A column for each group where the window has the width: all of the menu then shows on most laptops without a scroll. */}
                        <div className="grid max-h-[calc(100dvh-5rem)] w-[820px] grid-cols-3 gap-x-3 gap-y-6 overflow-y-auto p-4 xl:w-[1080px] xl:grid-cols-5">
                            {EXAMPLE_GROUPS.map(({ category, title, examples }) => {
                                const Icon = CATEGORY_ICONS[category]
                                return (
                                    <section key={category} aria-labelledby={`examples-${category}`}>
                                        <h3 id={`examples-${category}`} className="mb-1 flex items-center gap-2 px-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                            <Icon aria-hidden="true" className="h-4 w-4" />
                                            {title}
                                        </h3>
                                        <ul className="grid grid-cols-1 gap-0.5">
                                            {examples.map(example => (
                                                <ExampleLink
                                                    key={example.id}
                                                    example={example}
                                                    isCurrent={example.id === currentExample?.id}
                                                    isRunning={currentMode === 'RUN'}
                                                />
                                            ))}
                                        </ul>
                                    </section>
                                )
                            })}
                        </div>
                    </NavigationMenuContent>
                </NavigationMenuItem>
            </NavigationMenuList>
        </NavigationMenu>
    )
}

export default DesktopMenu
