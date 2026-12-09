import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Volume2, VolumeX } from 'lucide-react'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import { StepViews } from '@/core/stepViews'
import { Camera, Point, clamp, moveCamera, toCameraTransform, zoomCamera } from '@/components/stage/geometry'
import { getCameraAt, getOverview, useCanvas } from '@/components/stage/canvas'
import { Film, TIMING, createFilm, isMotionReduced } from '@/components/stage/motion'
import { QUIET_GAP, countAhead, getBaseRate, getNextChange, getRate } from '@/components/stage/playhead'
import { SoundPlayer, createSoundPlayer, getCues, readSoundSetting, saveSoundSetting } from '@/components/stage/sound'
import Scene from '@/components/stage/Scene'
import TypeKey from '@/components/stage/TypeKey'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const NARROW_BELOW = 640

// Follow and Overview keep their own look: a dark pill for the one that is on
const CAMERA_BUTTON = 'h-auto rounded-md px-3 py-1 font-normal text-slate-600 hover:bg-slate-100 hover:text-slate-600 data-[spacing=0]:rounded-md data-[spacing=0]:first:rounded-md data-[spacing=0]:last:rounded-md data-[state=on]:bg-slate-900 data-[state=on]:text-white data-[state=on]:hover:bg-slate-900 data-[state=on]:hover:text-white'

// Room kept free around what the camera shows: the key sits on top, and the buttons too, or at
// the bottom on a narrow screen.
const MARGINS = {
    wide: { x: 28, top: 56, bottom: 24 },
    narrow: { x: 10, top: 42, bottom: 60 },
}
// How much one notch of the mouse wheel zooms. A pinch on a trackpad sends smaller numbers.
const WHEEL_ZOOM = 0.0016
const PINCH_ZOOM = 0.01
// A flight of the camera is handed to the browser as this many positions along its path.
const FLIGHT_SAMPLES = 24
// A frame that took longer than this, in milliseconds, counts as this long: the film does not
// leap when the page was busy.
const MAX_FRAME = 64
// At most this many changes of step start in one frame.
const MAX_FILMS_PER_FRAME = 3

const ease = (amount: number) => amount < 0.5 ? 4 * amount ** 3 : 1 - (-2 * amount + 2) ** 3 / 2

// The clock of the films. It is the page's own animation clock, so tools that slow the page's
// animations down slow the films down with them.
const getNow = () => {
    const time = typeof document !== 'undefined' ? document.timeline?.currentTime : null
    return typeof time === 'number' ? time : performance.now()
}

// What is on the canvas: a step, or, with a film, the change from the step before to that step.
type Shown = { views: StepViews, step: number, film: Film | null }

// Where the canvas is in the run, like the playhead of a video.
type Playhead = {
    // The step it stands on. While a film plays: the step the film ends on when played forward.
    step: number
    isMoving: boolean
    // where the film is, in milliseconds at normal speed
    time: number
    direction: 1 | -1
    ahead: number
    rate: number
    // when the last frame was shown; null while nothing plays
    at: number | null
}

const getMiddle = (points: Point[]): Point => ({
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
})

const getSpread = (points: Point[]) => points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0

// The run view: the whole run on one endless canvas. A camera follows the call that is running.
// The viewer can drag the canvas and zoom in and out; the player underneath moves through the steps.
// The canvas follows the player like the picture of a video follows its playhead: every change of
// step is a film that plays forward or backward, at the speed the player moves.
const Stage: React.FC = () => {
    const { stepViews, currentStep, simulatorError, astError, isPlaying, speed } = useSimulatorStore()
    const [sizeRef, stageSize] = useElementSize<HTMLDivElement>()
    const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null)
    const worldRef = useRef<HTMLDivElement>(null)
    const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 })
    const flightRef = useRef<{ animation: Animation, from: Camera, to: Camera } | null>(null)
    const pointersRef = useRef(new Map<number, Point>())
    const gestureRef = useRef<{ camera: Camera, middle: Point, spread: number } | null>(null)
    const hasCameraRef = useRef(false)
    const [isFollowing, setIsFollowing] = useState(true)
    const [isHeld, setIsHeld] = useState(false)
    const index = currentStep?.index ?? 0

    const isNarrow = stageSize.width < NARROW_BELOW
    const margins = isNarrow ? MARGINS.narrow : MARGINS.wide
    const canvas = useCanvas(isNarrow)

    const [shown, setShown] = useState<Shown>({ views: stepViews, step: index, film: null })
    // Another program: its canvas starts on the step the player is on.
    if (shown.views !== stepViews) setShown({ views: stepViews, step: index, film: null })
    const view = currentStep ? stepViews.at(shown.step) : undefined
    const before = shown.film ? stepViews.at(shown.step - 1) ?? null : null

    const overview = useMemo(() => getOverview(canvas, stageSize, margins), [canvas, stageSize, margins])
    const limits = useMemo(() => ({ min: overview.zoom * 0.4, max: 3 / canvas.smallest }), [overview, canvas])

    const [isSoundOn, setIsSoundOn] = useState(readSoundSetting)
    const soundRef = useRef<SoundPlayer | null>(null)

    const handleSoundClick = () => {
        const isOn = !isSoundOn
        setIsSoundOn(isOn)
        saveSoundSetting(isOn)
        if (!isOn) soundRef.current?.stop()
        if (!isOn) soundRef.current = null
    }

    const stageSizeRef = useRef(stageSize)
    stageSizeRef.current = stageSize

    const showCamera = useCallback((camera: Camera) => {
        cameraRef.current = camera
        const world = worldRef.current
        if (!world) return
        world.style.transform = toCameraTransform(camera, stageSizeRef.current)
        // Cards read this to know how small they are on the screen.
        world.style.setProperty('--zoom', String(camera.zoom))
    }, [])

    // Stops the camera where it is right now, in the middle of a flight.
    const stopCamera = useCallback(() => {
        const flight = flightRef.current
        if (!flight) return
        const progress = flight.animation.effect?.getComputedTiming().progress
        flight.animation.cancel()
        flightRef.current = null
        showCamera(moveCamera(flight.from, flight.to, ease(typeof progress === 'number' ? progress : 1)))
    }, [showCamera])

    // `delay` holds the camera where it is for a while first.
    const flyTo = useCallback((to: Camera, duration: number, delay = 0) => {
        stopCamera()
        const from = cameraRef.current
        const world = worldRef.current
        const isThere = Math.abs(from.x - to.x) < 0.01 && Math.abs(from.y - to.y) < 0.01 && Math.abs(from.zoom / to.zoom - 1) < 0.0001
        showCamera(to)
        if (!world || duration <= 0 || isThere || isMotionReduced()) return
        const frames = Array.from({ length: FLIGHT_SAMPLES + 1 }, (_, position) => ({
            transform: toCameraTransform(moveCamera(from, to, ease(position / FLIGHT_SAMPLES)), stageSizeRef.current),
            offset: position / FLIGHT_SAMPLES,
        }))
        const animation = world.animate(frames, { duration, delay, easing: 'linear', fill: 'backwards' })
        flightRef.current = { animation, from, to }
        animation.finished
            .then(() => { if (flightRef.current?.animation === animation) flightRef.current = null })
            .catch(() => undefined)
    }, [showCamera, stopCamera])

    // The newest of everything the frames of a film need, which run outside React's own order.
    const live = useRef({ stepViews, canvas, stageSize, margins, isPlaying, speed, isFollowing, isSoundOn })
    live.current = { stepViews, canvas, stageSize, margins, isPlaying, speed, isFollowing, isSoundOn }

    const headRef = useRef<Playhead>({ step: index, isMoving: false, time: 0, direction: 1, ahead: 0, rate: 1, at: null })
    const targetRef = useRef(index)
    const filmRef = useRef<Film | null>(null)
    const loopRef = useRef(0)
    // the step the camera was last sent to
    const aimRef = useRef(index)
    // when the player last moved, and whether it moves too fast for sound
    const paceRef = useRef({ at: -Infinity, isQuiet: false })

    // Like the path of a presentation: every step brings the camera to the call that runs then.
    // In between, the viewer is free to look around.
    const aim = useCallback((step: number, duration: number, delay = 0) => {
        aimRef.current = step
        const { canvas: laidOut, stageSize: size, margins: room, isFollowing: follows } = live.current
        if (follows && size.width > 0) flyTo(getCameraAt(laidOut, step, size, room), duration, delay)
    }, [flyTo])

    const show = (step: number, film: Film | null) => {
        filmRef.current?.clear()
        filmRef.current = film
        // The page is laid out and the film is filled before this returns.
        flushSync(() => setShown({ views: live.current.stepViews, step, film }))
    }

    // What a change of step sounds like. Undone, it plays backward, like its film.
    const playSound = (step: number, direction: 1 | -1, length: number, rate: number) => {
        const { stepViews: views, isSoundOn: isOn } = live.current
        const view = isOn ? views.at(step) : undefined
        if (!view) return
        soundRef.current ??= createSoundPlayer()
        const flight = length > 0 && view.flights.length > 0 ? TIMING.flight : 0
        const cues = getCues(view, views.at(step - 1), { flight, isLastStep: step === views.length - 1 })
        soundRef.current.play(cues, { rate, isReversed: direction === -1, total: length })
    }

    // One frame: moves the film on by the time that has passed, and starts the next film when
    // one is over, until the canvas stands on the step the player is on.
    const tick = () => {
        loopRef.current = 0
        const head = headRef.current
        const { stepViews: views, isPlaying: plays, speed: pace } = live.current
        const target = clamp(targetRef.current, 0, Math.max(0, views.length - 1))
        const now = getNow()
        let left = head.at === null ? 0 : clamp(now - head.at, 0, MAX_FRAME)
        head.at = now

        for (let count = 0; count < MAX_FILMS_PER_FRAME; count++) {
            let hasStarted = false
            if (!head.isMoving) {
                if (head.step === target) {
                    head.at = null
                    return
                }
                if (isMotionReduced()) {
                    // Nothing moves: the canvas shows the step at once. One step still has its sound.
                    const direction = target > head.step ? 1 : -1
                    if (Math.abs(target - head.step) === 1 && !paceRef.current.isQuiet) playSound(direction === 1 ? target : head.step, direction, 0, 1)
                    show(target, null)
                    aim(target, 0)
                    Object.assign(head, { step: target, at: null })
                    return
                }
                const change = getNextChange(head.step, target)
                const film = createFilm(change.direction === -1)
                show(change.step, film)
                Object.assign(head, { step: change.step, isMoving: true, direction: change.direction, time: change.direction === 1 ? 0 : film.getLength() })
                hasStarted = true
            }

            const film = filmRef.current
            const length = film?.getLength() ?? 0
            const direction = target >= head.step ? 1 : -1
            const ahead = countAhead(head.step, direction, target)
            const remaining = direction === 1 ? length - head.time : head.time

            if (hasStarted || direction !== head.direction || ahead !== head.ahead) {
                const base = getBaseRate(length, plays, pace)
                const rate = getRate({ ahead, remaining, base })
                const hasTurned = direction !== head.direction
                Object.assign(head, { direction, ahead, rate })
                if (hasStarted || hasTurned) {
                    // Forward, the camera leaves with the film. Backward, it arrives with it.
                    const wait = direction === 1 ? 0 : Math.max(0, remaining - TIMING.camera)
                    aim(direction === 1 ? head.step : head.step - 1, TIMING.camera / rate, wait / rate)
                }
                // Only a step that plays at its own speed is heard: a scrub is silent.
                if (hasStarted && ahead === 0 && !paceRef.current.isQuiet) playSound(head.step, direction, length, rate)
                else soundRef.current?.hush()
            }

            const need = remaining / head.rate
            if (left < need) {
                head.time += direction * left * head.rate
                film?.seek(head.time)
                break
            }
            // This film is over: the canvas stands on a step again.
            left -= need
            head.isMoving = false
            if (direction === -1) head.step -= 1
            if (head.step === target) {
                show(head.step, null)
                head.at = null
                return
            }
        }
        loopRef.current = requestAnimationFrame(() => tickRef.current())
    }
    const tickRef = useRef(tick)
    tickRef.current = tick

    // Another program: the canvas stands on its current step, and nothing plays.
    useLayoutEffect(() => {
        if (loopRef.current) cancelAnimationFrame(loopRef.current)
        loopRef.current = 0
        filmRef.current?.clear()
        filmRef.current = null
        soundRef.current?.hush()
        headRef.current = { step: index, isMoving: false, time: 0, direction: 1, ahead: 0, rate: 1, at: null }
        targetRef.current = index
        aimRef.current = index
    }, [stepViews]) // eslint-disable-line react-hooks/exhaustive-deps

    // The player moved: the canvas goes after it.
    useEffect(() => {
        if (targetRef.current === index) return
        const now = performance.now()
        paceRef.current = { at: now, isQuiet: now - paceRef.current.at < QUIET_GAP }
        targetRef.current = index
        if (!loopRef.current) loopRef.current = requestAnimationFrame(() => tickRef.current())
    }, [index])

    useEffect(() => () => {
        if (loopRef.current) cancelAnimationFrame(loopRef.current)
        filmRef.current?.clear()
        soundRef.current?.stop()
    }, [])

    // The camera's place on the screen depends on the size of the screen and on what is laid out.
    useLayoutEffect(() => {
        if (stageSize.width === 0) return
        const target = getCameraAt(canvas, aimRef.current, stageSize, margins)
        if (!hasCameraRef.current) {
            hasCameraRef.current = true
            showCamera(isFollowing ? target : overview)
            return
        }
        stopCamera()
        showCamera(isFollowing ? target : cameraRef.current)
    }, [stageSize.width, stageSize.height, canvas]) // eslint-disable-line react-hooks/exhaustive-deps

    // The wheel zooms around the pointer. React listens passively, so this is a listener of its own.
    useEffect(() => {
        if (!stageNode) return
        const handleWheel = (event: WheelEvent) => {
            event.preventDefault()
            stopCamera()
            const box = stageNode.getBoundingClientRect()
            const point = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 }
            const camera = cameraRef.current
            const zoom = clamp(camera.zoom * Math.exp(-event.deltaY * (event.ctrlKey ? PINCH_ZOOM : WHEEL_ZOOM)), limits.min, limits.max)
            showCamera(zoomCamera(camera, point, zoom))
        }
        stageNode.addEventListener('wheel', handleWheel, { passive: false })
        return () => stageNode.removeEventListener('wheel', handleWheel)
    }, [stageNode, limits, showCamera, stopCamera])

    const handleStageRef = useCallback((node: HTMLDivElement | null) => {
        setStageNode(node)
        sizeRef(node)
    }, [sizeRef])

    const errorMessage = astError || simulatorError
    if (errorMessage) {
        return (
            <div className='flex h-full items-center justify-center p-6'>
                <div role='alert' className='max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 text-slate-800'>
                    <h2 className='mb-2 text-lg font-semibold'>This code can't run in the simulator yet</h2>
                    <p className='font-mono text-sm text-red-700'>{errorMessage}</p>
                </div>
            </div>
        )
    }

    if (!view) {
        return <div className='flex h-full items-center justify-center text-slate-400'>Preparing the steps…</div>
    }

    // One finger or the mouse drags the canvas. Two fingers also zoom it.
    const startGesture = () => {
        const points = [...pointersRef.current.values()]
        gestureRef.current = points.length > 0 ? { camera: cameraRef.current, middle: getMiddle(points), spread: getSpread(points) } : null
    }

    const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0 || (event.target as HTMLElement).closest('button, [data-no-drag]')) return
        event.currentTarget.setPointerCapture(event.pointerId)
        stopCamera()
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        startGesture()
        setIsHeld(true)
    }

    const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
        const gesture = gestureRef.current
        if (!gesture || !pointersRef.current.has(event.pointerId)) return
        pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
        const points = [...pointersRef.current.values()]
        const middle = getMiddle(points)
        const moved = {
            ...gesture.camera,
            x: gesture.camera.x - (middle.x - gesture.middle.x) / gesture.camera.zoom,
            y: gesture.camera.y - (middle.y - gesture.middle.y) / gesture.camera.zoom,
        }
        if (gesture.spread === 0) return showCamera(moved)
        const box = event.currentTarget.getBoundingClientRect()
        const point = { x: middle.x - box.left - box.width / 2, y: middle.y - box.top - box.height / 2 }
        showCamera(zoomCamera(moved, point, clamp(gesture.camera.zoom * (getSpread(points) / gesture.spread), limits.min, limits.max)))
    }

    const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
        pointersRef.current.delete(event.pointerId)
        startGesture()
        if (pointersRef.current.size === 0) setIsHeld(false)
    }

    const handleFollowClick = () => {
        setIsFollowing(true)
        flyTo(getCameraAt(canvas, aimRef.current, stageSize, margins), TIMING.camera)
    }

    const handleOverviewClick = () => {
        setIsFollowing(false)
        flyTo(overview, TIMING.camera)
    }

    // A click on the button that is already on gives '': fly there again, e.g. after a drag.
    const handleCameraChange = (value: string) => {
        const choice = value || (isFollowing ? 'follow' : 'overview')
        if (choice === 'follow') handleFollowClick()
        else handleOverviewClick()
    }

    const description = `Canvas with every call so far. On the stack now, newest last: ${view.layers.map(layer => `${layer.title} is ${layer.status}`).join(', ')}.`

    return (
        <div
            ref={handleStageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={cn(
                'relative h-full touch-none select-none overflow-hidden bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px]',
                isHeld ? 'cursor-grabbing' : 'cursor-grab',
            )}
        >
            {stageSize.width > 0 && (
                <div ref={worldRef} role='group' aria-label={description} className='absolute left-0 top-0 origin-top-left [font-variant-ligatures:none]'>
                    <Scene
                        view={view}
                        before={before}
                        film={shown.film}
                        code={canvas.code}
                        metrics={canvas.metrics}
                        views={canvas.views}
                        places={canvas.places}
                        sizes={canvas.sizes}
                        shelf={canvas.shelfPlace}
                        maxScopeIndex={canvas.maxScopeIndex}
                    />
                </div>
            )}

            <div className='absolute left-2 right-2 top-2 sm:right-56 sm:top-3 md:right-108'>
                <TypeKey types={canvas.types} />
            </div>

            <div className='absolute bottom-3 right-3 flex items-center gap-3 sm:bottom-auto sm:top-3'>
                <span className='hidden rounded-md bg-slate-100/85 px-2 py-1 text-xs text-slate-500 md:inline'>Drag to move · Scroll to zoom</span>
                <Toggle
                    aria-label='Sound'
                    pressed={isSoundOn}
                    onPressedChange={handleSoundClick}
                    title={isSoundOn ? 'Sound is on' : 'Sound is off'}
                    className={cn(
                        'size-8 min-w-8 rounded-lg border border-slate-200 bg-white/90 px-0 shadow-xs hover:bg-slate-100 data-[state=on]:bg-white/90 data-[state=on]:hover:bg-slate-100',
                        isSoundOn ? 'text-slate-800 hover:text-slate-800 data-[state=on]:text-slate-800' : 'text-slate-400 hover:text-slate-400',
                    )}
                >
                    {isSoundOn ? <Volume2 aria-hidden='true' className='h-4 w-4' /> : <VolumeX aria-hidden='true' className='h-4 w-4' />}
                </Toggle>
                <ToggleGroup
                    type='single'
                    aria-label='Camera'
                    value={isFollowing ? 'follow' : 'overview'}
                    onValueChange={handleCameraChange}
                    // the arrow keys step through the code, so they don't move between these buttons
                    rovingFocus={false}
                    className='cursor-default rounded-lg border border-slate-200 bg-white/90 p-0.5 shadow-xs'
                >
                    <ToggleGroupItem value='follow' className={CAMERA_BUTTON}>
                        Follow
                    </ToggleGroupItem>
                    <ToggleGroupItem value='overview' className={CAMERA_BUTTON}>
                        Overview
                    </ToggleGroupItem>
                </ToggleGroup>
            </div>

            {view.output.length > 0 && (
                <div data-no-drag='' className='absolute bottom-3 left-3 max-w-sm cursor-default rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm'>
                    <h3 className='mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400'>Printed</h3>
                    <pre className='whitespace-pre-wrap font-mono text-sm text-slate-800'>{view.output.join('\n')}</pre>
                </div>
            )}
        </div>
    )
}

export default Stage
