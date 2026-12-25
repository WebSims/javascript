import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import { StepViews } from '@/core/stepViews'
import { Camera, MAIN_ORIGIN, ORIGIN, Origin, clamp, getOriginAt, isNearOrigin, seePlaceFrom } from '@/components/stage/geometry'
import { useStageWords } from '@/components/stage/words'
import { getCameraAt, getOverview, getPeekAt, seeCanvasFrom, useCanvas } from '@/components/stage/canvas'
import { Sight, getFlightPath, getSight, uniteSights } from '@/components/stage/sight'
import { Film, TIMING, createFilm, getNow, isMotionReduced } from '@/components/stage/motion'
import { QUIET_GAP, countAhead, getBaseRate, getNextChange, getRate } from '@/components/stage/playhead'
import { SoundPlayer, createSoundPlayer, getCues, readSoundSetting, saveSoundSetting } from '@/components/stage/sound'
import Printed from '@/components/stage/Printed'
import ValueHistory, { Watched } from '@/components/stage/ValueHistory'
import QueuePanel, { QUEUE_PANEL_WIDTH } from '@/components/stage/QueuePanel'
import Scene from '@/components/stage/Scene'
import StageControls from '@/components/stage/StageControls'
import StageNotice from '@/components/stage/StageNotice'
import TypeKey from '@/components/stage/TypeKey'
import { useCamera } from '@/components/stage/useCamera'
import { useGestures } from '@/components/stage/useGestures'

const NARROW_BELOW = 640

// Code is easy to read on a phone from this size on, in pixels.
const READABLE_FONT = 11.5
// A phone screen of full height shows more around the line that runs: the code may be a bit
// smaller there, but never as small as a long program would make it.
const PHONE_FONT = 10

// Room kept free around what the camera shows: the key sits on top, and the buttons too, or at
// the bottom on a narrow screen.
const MARGINS = {
    wide: { x: 28, top: 56, bottom: 24 },
    narrow: { x: 10, top: 42, bottom: 60, minFont: PHONE_FONT },
    // with the list of what waits to run: at the right side, or under the key on a narrow screen
    roomy: { x: 28, top: 56, bottom: 24, right: QUEUE_PANEL_WIDTH },
    narrowRoomy: { x: 10, top: 84, bottom: 60, minFont: PHONE_FONT },
    // a narrow screen that is short too: the key and the buttons share one row on top, and the
    // bottom is kept free only while a printed line stands there
    tight: { x: 8, top: 58, bottom: 8, minFont: READABLE_FONT },
    tightPrinted: { x: 8, top: 58, bottom: 62, minFont: READABLE_FONT },
}
// From this width on, the camera keeps the right side free for that list.
const ROOMY_FROM = 900
// A frame that took longer than this, in milliseconds, counts as this long: the film does not
// leap when the page was busy.
const MAX_FRAME = 64
// At most this many changes of step start in one frame.
const MAX_FILMS_PER_FRAME = 3

// How many more calls than the camera sees may stay drawn before the rest is taken away.
const SPARE_CALLS = 48

// What is on the canvas: a step, or, with a film, the change from the step before to that step.
// `sight` is what the camera sees of it: only that is drawn. `origin` is where it is drawn from.
type Shown = { views: StepViews, step: number, film: Film | null, sight: Sight, origin: Origin }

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

// The run view: the whole run on one endless canvas. A camera follows the call that is running.
// The viewer can move the whole canvas and zoom in and out, but never move what is on it; the
// player underneath moves through the steps.
// The canvas follows the player like the picture of a video follows its playhead: every change of
// step is a film that plays forward or backward, at the speed the player moves.
type StageProps = {
    // The canvas shares a phone's screen with something else, like the card of a lesson: on a
    // narrow screen it keeps as little room as it can for its key and its buttons.
    isTight?: boolean
}

const Stage: React.FC<StageProps> = ({ isTight = false }) => {
    const { stepViews, currentStep, simulatorError, runLimit, astError, isRunning, isPlaying, speed, changeStep, seekHead } = useSimulatorStore()
    const words = useStageWords()
    const [sizeRef, stageSize] = useElementSize<HTMLDivElement>()
    const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null)
    const hasCameraRef = useRef(false)
    const [isFollowing, setIsFollowing] = useState(true)
    // the variable whose history is open, of the program it was picked in
    const [watch, setWatch] = useState<{ views: StepViews, watched: Watched } | null>(null)
    const watched = watch && watch.views === stepViews ? watch.watched : null
    const index = currentStep?.index ?? 0

    const isNarrow = stageSize.width < NARROW_BELOW
    // A program with code that runs later gets a list of what waits, at the right side of a
    // wide screen. The camera keeps that side free when the screen is wide enough for both.
    const hasQueues = stepViews.usesQueues
    const keepsSideFree = hasQueues && stageSize.width >= ROOMY_FROM
    const canvas = useCanvas(isNarrow)

    const [shown, setShown] = useState<Shown>({ views: stepViews, step: index, film: null, sight: NO_SIGHT, origin: MAIN_ORIGIN })
    // Another program: its canvas starts on the step the player is on.
    if (shown.views !== stepViews) setShown({ views: stepViews, step: index, film: null, sight: NO_SIGHT, origin: MAIN_ORIGIN })
    const seen = useMemo(() => seeCanvasFrom(canvas, shown.origin), [canvas, shown.origin])
    const view = currentStep ? stepViews.at(shown.step) : undefined
    const before = shown.film ? stepViews.at(shown.step - 1) ?? null : null

    const hasTightLook = isTight && isNarrow && !hasQueues
    const tightMargins = view && view.output.length > 0 ? MARGINS.tightPrinted : MARGINS.tight
    const narrowMargins = hasQueues ? MARGINS.narrowRoomy : hasTightLook ? tightMargins : MARGINS.narrow
    const margins = isNarrow ? narrowMargins : keepsSideFree ? MARGINS.roomy : MARGINS.wide

    // The objects the running call uses, shown again beside its card when they stand far from it.
    const hasFilm = shown.film !== null
    const peek = useMemo(() => {
        const now = view && stageSize.width > 0 ? getPeekAt(canvas, shown.step, stageSize, margins) : null
        if (!now) return null
        const isNew = hasFilm && !getPeekAt(canvas, shown.step - 1, stageSize, margins)
        return { callId: now.callId, refs: now.refs, isNew, place: seePlaceFrom(now.place, shown.origin) }
    }, [canvas, view, shown.step, shown.origin, hasFilm, stageSize, margins])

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

    // The newest of everything the frames of a film need, which run outside React's own order.
    // `origin` is where the camera is shown from. The camera sets it too, when it gets too far from it.
    const live = useRef({ stepViews, canvas, stageSize, margins, isPlaying, speed, isFollowing, isSoundOn, origin: shown.origin })
    // Set once a render is kept and before any layout effect runs, so effects and frames read the newest.
    useInsertionEffect(() => {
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

    // A tap on a variable opens its history. A tap on the same one again shuts it.
    const handleTap = (target: HTMLElement) => {
        const cell = target.closest<HTMLElement>('[data-cell]')
        const card = cell?.closest<HTMLElement>('[data-layer]')
        if (!cell?.dataset.cell || !card) return
        const picked = { callId: Number(card.dataset.layer), name: cell.dataset.cell }
        setWatch(watched && watched.callId === picked.callId && watched.name === picked.name ? null : { views: stepViews, watched: picked })
    }

    const { worldRef, cameraRef, showCamera, stopCamera, flyTo } = useCamera({ liveRef: live, setShown, look })
    const { isHeld, handlePointerDown, handlePointerMove, handlePointerUp } = useGestures({ stageNode, cameraRef, limits, showCamera, stopCamera, look, onTap: handleTap })

    const headRef = useRef<Playhead>({ step: index, isMoving: false, time: 0, direction: 1, ahead: 0, rate: 1, at: null })
    const targetRef = useRef(index)
    const filmRef = useRef<Film | null>(null)
    const loopRef = useRef(0)
    // the step the camera was last sent to
    const aimRef = useRef(index)
    // when the player last moved, and whether it moves too fast for sound
    const paceRef = useRef({ at: -Infinity, isQuiet: false })
    // The player jumped further than one step: the canvas shows that step at once, and only the
    // camera moves.
    const jumpRef = useRef(false)
    // the knob was let go: the change it stood in plays on, and is heard from there
    const releasedRef = useRef(false)
    // where the knob of the slider is held, between two steps; null when it is not held
    const seekRef = useRef<number | null>(null)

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
    // `from`: the moment of the film it plays from, when that is not its start (or its end, backward).
    const playSound = (step: number, direction: 1 | -1, length: number, rate: number, from?: number) => {
        const { stepViews: views, isSoundOn: isOn } = live.current
        const view = isOn ? views.at(step) : undefined
        if (!view) return
        soundRef.current ??= createSoundPlayer()
        const flight = length > 0 && view.flights.length > 0 ? TIMING.flight : 0
        const cues = getCues(view, views.at(step - 1), { flight, isLastStep: step === views.length - 1 })
        soundRef.current.play(cues, { rate, isReversed: direction === -1, total: length, from })
    }

    // A soft click for a step the held knob passes slowly: higher forward, lower backward. Knob
    // moves that pass steps faster than QUIET_GAP are silent, like any other fast scrub.
    const tickedRef = useRef(-Infinity)
    const tickSound = (direction: 1 | -1) => {
        const now = performance.now()
        const isFast = now - tickedRef.current < QUIET_GAP
        tickedRef.current = now
        if (isFast || !live.current.isSoundOn) return
        soundRef.current ??= createSoundPlayer()
        soundRef.current.tick(direction)
    }

    // The knob of the slider is held at `place`, like 12.4: the canvas shows the change from step
    // 12 to step 13, four tenths of the way. Nothing plays by itself and nothing is heard. The
    // camera goes to the step the knob is nearest to, quickly.
    const showSeek = (place: number) => {
        const head = headRef.current
        const last = live.current.stepViews.length - 1
        if (last < 1) return
        const at = clamp(place, 0, last)
        // the change shown: the one that ends on `step`
        const step = clamp(Math.floor(at) + 1, 1, last)
        if (!head.isMoving || head.step !== step || !filmRef.current) {
            soundRef.current?.hush()
            if (head.step !== step) tickSound(step > head.step ? 1 : -1)
            show(step, isMotionReduced() ? null : createFilm(), step)
            Object.assign(head, { step, isMoving: filmRef.current !== null, direction: 1, ahead: 0, rate: 1, at: null })
        }
        const nearest = Math.round(at)
        if (aimRef.current !== nearest) aim(nearest, isMotionReduced() ? 0 : TIMING.jump)
        const film = filmRef.current
        if (!film) {
            // Nothing moves: the canvas shows the step the knob is nearest to.
            if (head.step !== nearest) {
                show(nearest, null)
                head.step = nearest
            }
            return
        }
        head.time = clamp(at - (step - 1), 0, 1) * film.getLength()
        film.seek(head.time)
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

        if (seekRef.current !== null) {
            showSeek(seekRef.current)
            return
        }
        if (jumpRef.current) {
            jumpRef.current = false
            soundRef.current?.hush()
            show(target, null, target)
            aim(target, isMotionReduced() ? 0 : TIMING.jump)
            Object.assign(head, { step: target, isMoving: false, at: null })
            return
        }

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
            // The knob was let go in the middle of this change: the rest of it is heard.
            if (releasedRef.current) {
                releasedRef.current = false
                if (ahead === 0 && !hasStarted) playSound(head.step, direction, length, head.rate, head.time)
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
        jumpRef.current = false
        seekRef.current = seekHead.get()
    }, [stepViews]) // eslint-disable-line react-hooks/exhaustive-deps

    // The player moved: the canvas goes after it.
    useEffect(() => {
        if (targetRef.current === index) return
        const now = performance.now()
        paceRef.current = { at: now, isQuiet: now - paceRef.current.at < QUIET_GAP }
        // While the knob is held, the knob says what shows. A move of more than one step at once
        // is a jump: no film plays, only the camera moves.
        if (seekRef.current === null && Math.abs(index - targetRef.current) > 1) jumpRef.current = true
        targetRef.current = index
        if (!loopRef.current) loopRef.current = requestAnimationFrame(() => tickRef.current())
    }, [index])

    // The knob of the slider: held, the canvas shows the moment under it. Let go, the canvas
    // plays the rest of the change to the nearest step, forward or back, at its own speed.
    useEffect(() => seekHead.subscribe(() => {
        const place = seekHead.get()
        const held = seekRef.current
        seekRef.current = place
        if (place === null) {
            if (held === null) return
            jumpRef.current = false
            releasedRef.current = true
            targetRef.current = clamp(Math.round(held), 0, Math.max(0, live.current.stepViews.length - 1))
            // the film goes on from where the knob left it
            headRef.current.at = null
        }
        if (!loopRef.current) loopRef.current = requestAnimationFrame(() => tickRef.current())
    }), [seekHead])

    useEffect(() => () => {
        if (loopRef.current) cancelAnimationFrame(loopRef.current)
        stopCamera()
        filmRef.current?.clear()
        soundRef.current?.stop()
    }, [stopCamera])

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

    const handleStageRef = useCallback((node: HTMLDivElement | null) => {
        setStageNode(node)
        sizeRef(node)
    }, [sizeRef])

    const errorMessage = astError || simulatorError
    if (errorMessage) return <StageNotice message={errorMessage} isSyntaxError={!!astError} limit={astError ? null : runLimit} />

    if (!view) {
        // While the program runs, the run view says so (RunMode).
        return <div className='flex h-full items-center justify-center text-slate-400'>{!isRunning && 'Preparing the steps…'}</div>
    }

    const handleFollowClick = () => {
        setIsFollowing(true)
        flyTo(getCameraAt(canvas, aimRef.current, stageSize, margins), TIMING.camera)
    }

    const handleOverviewClick = () => {
        setIsFollowing(false)
        flyTo(overview, TIMING.camera)
    }

    const description = `Canvas with every call so far. ${words.open}, newest last: ${view.layers.map(layer => `${layer.depth === 0 ? words.main : layer.title} is ${layer.status}`).join(', ')}.`

    return (
        <div
            ref={handleStageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            // The viewer only looks: nothing on the canvas can be picked up and dragged away.
            onDragStart={event => event.preventDefault()}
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
                        scrolls={seen.scrolls}
                        scrollWidth={canvas.scrollWidth}
                        peek={peek}
                        maxScopeIndex={canvas.maxScopeIndex}
                    />
                </div>
            )}

            {/* A card that is cut off at the top goes under a strip, not under the key and the buttons. */}
            {isNarrow && <div aria-hidden='true' className={cn('pointer-events-none absolute inset-x-0 top-0 border-b border-slate-200 bg-slate-100/95', hasTightLook ? 'h-12.5' : 'h-10')} />}

            <div className={cn('absolute left-2 top-2 sm:right-56 sm:top-3 md:right-108', hasTightLook ? 'right-50 top-3 mask-[linear-gradient(to_right,black_calc(100%-24px),transparent)]' : 'right-2')}>
                <TypeKey types={canvas.types} />
            </div>

            <StageControls
                isTight={hasTightLook}
                isSoundOn={isSoundOn}
                onSoundClick={handleSoundClick}
                isFollowing={isFollowing}
                onFollowClick={handleFollowClick}
                onOverviewClick={handleOverviewClick}
            />

            {view.queues && <QueuePanel queues={view.queues} isNarrow={isNarrow} />}

            <Printed lines={view.output} isNarrow={isNarrow} isAlone={hasTightLook} />

            {watched && (
                <ValueHistory
                    views={stepViews}
                    watched={watched}
                    step={shown.step}
                    isNarrow={isNarrow}
                    hasSidePanel={keepsSideFree}
                    onJump={changeStep}
                    onClose={() => setWatch(null)}
                />
            )}
        </div>
    )
}

export default Stage
