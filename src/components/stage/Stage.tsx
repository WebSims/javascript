import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Hourglass, Volume2, VolumeX } from 'lucide-react'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import { Limit } from '@/core/simulator'
import { StepViews } from '@/core/stepViews'
import { Camera, MAIN_ORIGIN, ORIGIN, Origin, Point, clamp, getOriginAt, isNearOrigin, moveCamera, seeCameraFrom, toCameraTransform, zoomCamera } from '@/components/stage/geometry'
import { getCameraAt, getOverview, seeCanvasFrom, useCanvas } from '@/components/stage/canvas'
import { Sight, getFlightPath, getSight, uniteSights } from '@/components/stage/sight'
import { Film, TIMING, createFilm, isMotionReduced } from '@/components/stage/motion'
import { QUIET_GAP, countAhead, getBaseRate, getNextChange, getRate } from '@/components/stage/playhead'
import { SoundPlayer, createSoundPlayer, getCues, readSoundSetting, saveSoundSetting } from '@/components/stage/sound'
import Printed from '@/components/stage/Printed'
import Scene from '@/components/stage/Scene'
import TypeKey from '@/components/stage/TypeKey'
import VoiceButton from '@/voice/VoiceButton'
import { Toggle } from '@/components/ui/toggle'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'

const NARROW_BELOW = 640

// What the canvas says in place of a run that was stopped at a limit.
const LIMIT_HEADINGS: Record<Limit, string> = {
    steps: 'This program ran for too long',
    memory: 'This program needs too much memory',
}

// Follow and Overview keep their own look: a dark pill for the one that is on
const CAMERA_BUTTON = 'h-auto rounded-md px-3 py-1 pointer-coarse:py-2 font-normal text-slate-600 hover:bg-slate-100 hover:text-slate-600 data-[spacing=0]:rounded-md data-[spacing=0]:first:rounded-md data-[spacing=0]:last:rounded-md data-[state=on]:bg-slate-900 data-[state=on]:text-white data-[state=on]:hover:bg-slate-900 data-[state=on]:hover:text-white'

// Room kept free around what the camera shows: the key sits on top, and the buttons too, or at
// the bottom on a narrow screen.
const MARGINS = {
    wide: { x: 28, top: 56, bottom: 24 },
    narrow: { x: 10, top: 42, bottom: 60 },
}
// How much one notch of the mouse wheel zooms. A pinch on a trackpad sends smaller numbers.
const WHEEL_ZOOM = 0.0016
const PINCH_ZOOM = 0.01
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

// How many more calls than the camera sees may stay drawn before the rest is taken away.
const SPARE_CALLS = 48

// What is on the canvas: a step, or, with a film, the change from the step before to that step.
// `sight` is what the camera sees of it: only that is drawn. `origin` is where it is drawn from.
type Shown = { views: StepViews, step: number, film: Film | null, sight: Sight, origin: Origin }

// The camera on its way: where it left, where it goes, and when, on the clock of the films.
type Flight = { from: Camera, to: Camera, start: number, duration: number, frame: number }

const NO_SIGHT: Sight = new Map()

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
    const { stepViews, currentStep, simulatorError, runLimit, astError, isRunning, isPlaying, speed } = useSimulatorStore()
    const [sizeRef, stageSize] = useElementSize<HTMLDivElement>()
    const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null)
    const worldRef = useRef<HTMLDivElement>(null)
    const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 })
    const flightRef = useRef<Flight | null>(null)
    const pointersRef = useRef(new Map<number, Point>())
    const gestureRef = useRef<{ camera: Camera, middle: Point, spread: number } | null>(null)
    const hasCameraRef = useRef(false)
    const [isFollowing, setIsFollowing] = useState(true)
    const [isHeld, setIsHeld] = useState(false)
    const index = currentStep?.index ?? 0

    const isNarrow = stageSize.width < NARROW_BELOW
    const margins = isNarrow ? MARGINS.narrow : MARGINS.wide
    const canvas = useCanvas(isNarrow)

    const [shown, setShown] = useState<Shown>({ views: stepViews, step: index, film: null, sight: NO_SIGHT, origin: MAIN_ORIGIN })
    // Another program: its canvas starts on the step the player is on.
    if (shown.views !== stepViews) setShown({ views: stepViews, step: index, film: null, sight: NO_SIGHT, origin: MAIN_ORIGIN })
    const seen = useMemo(() => seeCanvasFrom(canvas, shown.origin), [canvas, shown.origin])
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
    // The newest of everything the frames of a film need, which run outside React's own order.
    // `origin` is where the camera is shown from. The camera sets it too, when it gets too far from it.
    const live = useRef({ stepViews, canvas, stageSize, margins, isPlaying, speed, isFollowing, isSoundOn, origin: shown.origin })
    // Set once a render is kept and before any layout effect runs, so effects and frames read the newest.
    useInsertionEffect(() => {
        stageSizeRef.current = stageSize
        live.current = { stepViews, canvas, stageSize, margins, isPlaying, speed, isFollowing, isSoundOn, origin: shown.origin }
    })

    // Draws what the camera sees from these places. What was drawn before stays, so nothing goes
    // away in the middle of a step, until it is much more than what is seen now.
    const look = useCallback((cameras: Camera[]) => {
        const { canvas: laidOut, stageSize: size } = live.current
        setShown(now => {
            const seen = getSight(laidOut, cameras, size, now.step)
            const sight = now.sight.size > 2 * seen.size + SPARE_CALLS ? seen : uniteSights(now.sight, seen)
            return sight === now.sight ? now : { ...now, sight }
        })
    }, [])

    // Puts the camera somewhere. When that is too far from the origin, the scene is first drawn
    // again from an origin where the camera is. `isInEffect`: React is laying the page out, and
    // draws the scene again by itself before the page is painted.
    const showCamera = useCallback((camera: Camera, isInEffect = false) => {
        cameraRef.current = camera
        if (!isNearOrigin(camera, live.current.origin)) {
            const origin = getOriginAt(camera)
            live.current = { ...live.current, origin }
            if (isInEffect) setShown(now => ({ ...now, origin }))
            else flushSync(() => setShown(now => ({ ...now, origin })))
        }
        const world = worldRef.current
        if (!world) return
        const view = seeCameraFrom(camera, live.current.origin)
        world.style.transform = toCameraTransform(view, stageSizeRef.current)
        // Cards read this to know how small they are on the screen.
        world.style.setProperty('--zoom', String(view.zoom))
    }, [])

    // Stops the camera where it is right now, in the middle of a flight.
    const stopCamera = useCallback(() => {
        if (flightRef.current) cancelAnimationFrame(flightRef.current.frame)
        flightRef.current = null
    }, [])

    // Flies the camera there, a little further on every frame. `delay` holds it where it is for
    // a while first.
    const flyTo = useCallback((to: Camera, duration: number, delay = 0) => {
        stopCamera()
        const from = cameraRef.current
        const isThere = Math.abs(from.x - to.x) < 0.01 && Math.abs(from.y - to.y) < 0.01 && Math.abs(from.zoom / to.zoom - 1) < 0.0001
        look(getFlightPath(from, to))
        if (duration <= 0 || isThere || isMotionReduced()) return showCamera(to)
        const flight: Flight = { from, to, start: getNow() + delay, duration, frame: 0 }
        const fly = () => {
            const amount = clamp((getNow() - flight.start) / flight.duration, 0, 1)
            showCamera(moveCamera(from, to, ease(amount)))
            if (amount >= 1) flightRef.current = null
            else flight.frame = requestAnimationFrame(fly)
        }
        flightRef.current = flight
        flight.frame = requestAnimationFrame(fly)
    }, [showCamera, stopCamera, look])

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

    // `aimStep` is the step the camera goes to with this change, if it goes anywhere: what it
    // sees on the way there is drawn together with the step.
    const show = (step: number, film: Film | null, aimStep: number | null = null) => {
        filmRef.current?.clear()
        filmRef.current = film
        const { stepViews: views, canvas: laidOut, stageSize: size, margins: room, isFollowing: follows } = live.current
        const originBefore = live.current.origin
        let sight: Sight | null = null
        if (aimStep !== null && size.width > 0) {
            const from = cameraRef.current
            const to = follows ? getCameraAt(laidOut, aimStep, size, room) : from
            sight = getSight(laidOut, getFlightPath(from, to), size, step)
            // The origin moves now if the camera's way would take it far: not in the middle of the film.
            const isEasy = [from, to].every(camera => isNearOrigin(camera, originBefore, ORIGIN.easyZoom, ORIGIN.easyReach))
            if (!isEasy) live.current = { ...live.current, origin: getOriginAt(to) }
        }
        const { origin } = live.current
        // The page is laid out and the film is filled before this returns.
        flushSync(() => setShown(now => ({ views, step, film, sight: sight ?? now.sight, origin })))
        if (origin !== originBefore) showCamera(cameraRef.current)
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
                    show(target, null, target)
                    aim(target, 0)
                    Object.assign(head, { step: target, at: null })
                    return
                }
                const change = getNextChange(head.step, target)
                const film = createFilm(change.direction === -1)
                show(change.step, film, change.direction === 1 ? change.step : change.step - 1)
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
    useInsertionEffect(() => {
        tickRef.current = tick
    })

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
        if (flightRef.current) cancelAnimationFrame(flightRef.current.frame)
        filmRef.current?.clear()
        soundRef.current?.stop()
    }, [])

    // The camera's place on the screen depends on the size of the screen and on what is laid out.
    useLayoutEffect(() => {
        if (stageSize.width === 0) return
        const target = getCameraAt(canvas, aimRef.current, stageSize, margins)
        if (!hasCameraRef.current) {
            hasCameraRef.current = true
            showCamera(isFollowing ? target : overview, true)
            look([cameraRef.current])
            return
        }
        stopCamera()
        showCamera(isFollowing ? target : cameraRef.current, true)
        look([cameraRef.current])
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
            look([cameraRef.current])
        }
        stageNode.addEventListener('wheel', handleWheel, { passive: false })
        return () => stageNode.removeEventListener('wheel', handleWheel)
    }, [stageNode, limits, showCamera, stopCamera, look])

    const handleStageRef = useCallback((node: HTMLDivElement | null) => {
        setStageNode(node)
        sizeRef(node)
    }, [sizeRef])

    const errorMessage = astError || simulatorError
    if (errorMessage) {
        // A run that went over a limit was stopped on purpose: that is no fault, and says so.
        const limit = astError ? null : runLimit
        const heading = astError ? 'This code has a syntax error' : limit ? LIMIT_HEADINGS[limit] : "This code can't run in the simulator yet"
        return (
            <div className='flex h-full items-center justify-center p-4 sm:p-6'>
                <div role='alert' className={cn('max-w-lg rounded-xl border p-5 text-slate-800 sm:p-6', limit ? 'border-amber-200 bg-amber-50' : 'border-red-200 bg-red-50')}>
                    <h2 className='mb-2 flex items-center gap-2 text-lg font-semibold'>
                        {limit && <Hourglass aria-hidden='true' className='h-5 w-5 shrink-0 text-amber-600' />}
                        {heading}
                    </h2>
                    <p className={cn('wrap-anywhere', limit ? 'text-slate-700' : 'font-mono text-sm text-red-700')}>{errorMessage}</p>
                </div>
            </div>
        )
    }

    if (!view) {
        // While the program runs, the run view says so (RunMode).
        return <div className='flex h-full items-center justify-center text-slate-400'>{!isRunning && 'Preparing the steps…'}</div>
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
        if (gesture.spread === 0) {
            showCamera(moved)
        } else {
            const box = event.currentTarget.getBoundingClientRect()
            const point = { x: middle.x - box.left - box.width / 2, y: middle.y - box.top - box.height / 2 }
            showCamera(zoomCamera(moved, point, clamp(gesture.camera.zoom * (getSpread(points) / gesture.spread), limits.min, limits.max)))
        }
        look([cameraRef.current])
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
                        sight={shown.sight}
                        places={seen.places}
                        sizes={canvas.sizes}
                        shelf={seen.shelf}
                        maxScopeIndex={canvas.maxScopeIndex}
                    />
                </div>
            )}

            <div className='absolute left-2 right-2 top-2 sm:right-56 sm:top-3 md:right-108'>
                <TypeKey types={canvas.types} />
            </div>

            <div className='absolute bottom-3 right-3 flex items-center gap-3 sm:bottom-auto sm:top-3'>
                <span className='hidden rounded-md bg-slate-100/85 px-2 py-1 text-xs text-slate-500 md:inline'>
                    Drag to move · <span className='pointer-coarse:hidden'>Scroll</span><span className='hidden pointer-coarse:inline'>Pinch</span> to zoom
                </span>
                <div className='flex items-center gap-1.5'>
                    <Toggle
                        aria-label='Sound'
                        pressed={isSoundOn}
                        onPressedChange={handleSoundClick}
                        title={isSoundOn ? 'Sound is on' : 'Sound is off'}
                        className={cn(
                            'size-8 min-w-8 rounded-lg border border-slate-200 bg-white/90 px-0 shadow-xs pointer-coarse:size-10 hover:bg-slate-100 data-[state=on]:bg-white/90 data-[state=on]:hover:bg-slate-100',
                            isSoundOn ? 'text-slate-800 hover:text-slate-800 data-[state=on]:text-slate-800' : 'text-slate-400 hover:text-slate-400',
                        )}
                    >
                        {isSoundOn ? <Volume2 aria-hidden='true' className='h-4 w-4' /> : <VolumeX aria-hidden='true' className='h-4 w-4' />}
                    </Toggle>
                    <VoiceButton />
                </div>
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

            <Printed lines={view.output} isNarrow={isNarrow} />
        </div>
    )
}

export default Stage
