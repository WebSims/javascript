import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useElementSize from '@/hooks/useElementSize'
import { StepViews } from '@/core/stepViews'
import { Camera, MAIN_ORIGIN, Margins, ORIGIN, Origin, clamp, getOriginAt, isNearOrigin, moveCamera, seePlaceFrom } from '@/components/stage/geometry'
import { useStageWords } from '@/components/stage/words'
import { getCameraAt, getOverview, getPeekAt, isCopyInSight, seeCanvasFrom, useCanvas } from '@/components/stage/canvas'
import { Sight, getFlightPath, getSight, uniteSights } from '@/components/stage/sight'
import { COPY, Film, StageMotionContext, TIMING, createFilm, getNow, isMotionReduced } from '@/components/stage/motion'
import { QUIET_GAP, countAhead, getBaseRate, getNextChange, getRate } from '@/components/stage/playhead'
import { SoundPlayer, createSoundPlayer, getCues, readSoundSetting, saveSoundSetting } from '@/components/stage/sound'
import Printed from '@/components/stage/Printed'
import { CrowdContext } from '@/components/stage/faces'
import { getPrinterRoom } from '@/components/stage/printer'
import QueuePanel, { QUEUE_PANEL_WIDTH } from '@/components/stage/QueuePanel'
import Scene from '@/components/stage/Scene'
import StageControls from '@/components/stage/StageControls'
import StageNotice from '@/components/stage/StageNotice'
import { ease, useCamera } from '@/components/stage/useCamera'
import { useGestures } from '@/components/stage/useGestures'

const NARROW_BELOW = 640

// Code is easy to read on a phone from this size on, in pixels.
const READABLE_FONT = 11.5
// A phone screen of full height shows more around the line that runs: the code may be a bit
// smaller there, but never as small as a long program would make it.
const PHONE_FONT = 10

// Room kept free around what the camera shows: the buttons sit on top, or at the bottom on a
// narrow screen. On a wide one the bottom grows with the paper of the printer (getPrinterRoom).
const MARGINS = {
    wide: { x: 28, top: 56, bottom: 24 },
    narrow: { x: 10, top: 12, bottom: 60, minFont: PHONE_FONT },
    // with the list of what waits to run: at the right side, or on top on a narrow screen
    roomy: { x: 28, top: 56, bottom: 24, right: QUEUE_PANEL_WIDTH },
    narrowRoomy: { x: 10, top: 54, bottom: 60, minFont: PHONE_FONT },
    // a narrow screen that is short too: the buttons stand on top, and the bottom is kept free
    // only while a printed line stands there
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
    // narrow screen it keeps as little room as it can for its buttons.
    isTight?: boolean
}

const Stage: React.FC<StageProps> = ({ isTight = false }) => {
    const { stepViews, currentStep, simulatorError, runLimit, astError, isRunning, isPlaying, speed, seekHead } = useSimulatorStore()
    const words = useStageWords()
    const [sizeRef, stageSize] = useElementSize<HTMLDivElement>()
    const [stageNode, setStageNode] = useState<HTMLDivElement | null>(null)
    const hasCameraRef = useRef(false)
    const [isFollowing, setIsFollowing] = useState(true)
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
    // What the program has printed by a step takes room of its own: the camera goes round it.
    const getMargins = useCallback((step: number): Margins => {
        const output = stepViews.at(step)?.output ?? []
        if (!isNarrow) {
            const base = keepsSideFree ? MARGINS.roomy : MARGINS.wide
            return { ...base, bottom: getPrinterRoom(output, base.bottom) }
        }
        if (hasQueues) return MARGINS.narrowRoomy
        if (!hasTightLook) return MARGINS.narrow
        return output.length > 0 ? MARGINS.tightPrinted : MARGINS.tight
    }, [stepViews, isNarrow, keepsSideFree, hasQueues, hasTightLook])
    const margins = useMemo(() => getMargins(shown.step), [getMargins, shown.step])

    // The objects the running call uses, shown again beside its card when they stand far from it.
    const hasFilm = shown.film !== null
    const peek = useMemo(() => {
        const now = view && stageSize.width > 0 ? getPeekAt(canvas, shown.step, stageSize, margins) : null
        if (!now) return null
        const isNew = hasFilm && !getPeekAt(canvas, shown.step - 1, stageSize, getMargins(shown.step - 1))
        return { callId: now.callId, refs: now.refs, isNew, place: seePlaceFrom(now.place, shown.origin) }
    }, [canvas, view, shown.step, shown.origin, hasFilm, stageSize, margins, getMargins])

    // The card that opens comes out of its scroll first. Then it moves to its place, and only then
    // the camera leaves too. The step before, a call, is about that scroll already.
    const isCalling = !!view?.calling
    const isCopyShown = useMemo(() => {
        const opens = isCalling ? shown.step + 1 : shown.step
        return stageSize.width > 0 && isCopyInSight(canvas, opens, stageSize, getMargins(opens - 1), isFollowing)
    }, [canvas, shown.step, isCalling, stageSize, getMargins, isFollowing])

    // The printer and the tickets of what waits stand on the screen, not on the canvas, and move
    // with the same film.
    const cornerMotion = useMemo(() => ({ film: shown.film, land: 0, targets: [] }), [shown.film])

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
    const live = useRef({ stepViews, canvas, stageSize, getMargins, isPlaying, speed, isFollowing, isSoundOn, origin: shown.origin })
    // Set once a render is kept and before any layout effect runs, so effects and frames read the newest.
    useInsertionEffect(() => {
        live.current = { stepViews, canvas, stageSize, getMargins, isPlaying, speed, isFollowing, isSoundOn, origin: shown.origin }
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

    const { worldRef, cameraRef, showCamera, stopCamera, flyTo } = useCamera({ liveRef: live, setShown, look })
    // Where the camera stands at each moment of a change whose card comes out of its scroll. The
    // knob holds that change, or held it until now: the camera then keeps to the film, so the card
    // never leaves the screen on its way. `from` and `since`: where the camera came from, and when.
    const lockRef = useRef<{ step: number, start: Camera, end: Camera, from: Camera, since: number } | null>(null)

    // Shows the camera at this moment of the locked film. Whether it is still on its way there.
    const showLocked = useCallback((time: number): boolean => {
        const lock = lockRef.current
        if (!lock) return false
        const camera = moveCamera(lock.start, lock.end, ease(clamp((time - COPY.rise) / COPY.move, 0, 1)))
        const arrived = clamp((getNow() - lock.since) / TIMING.jump, 0, 1)
        showCamera(moveCamera(lock.from, camera, ease(arrived)))
        return arrived < 1
    }, [showCamera])

    // The viewer looks around: the camera is theirs from here on.
    const freeCamera = useCallback(() => {
        lockRef.current = null
        stopCamera()
    }, [stopCamera])
    const { isHeld, handlePointerDown, handlePointerMove, handlePointerUp } = useGestures({ stageNode, cameraRef, limits, showCamera, stopCamera: freeCamera, look })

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
        const { canvas: laidOut, stageSize: size, getMargins: roomAt, isFollowing: follows } = live.current
        if (follows && size.width > 0) flyTo(getCameraAt(laidOut, step, size, roomAt(step)), duration, delay)
    }, [flyTo])

    // `aimStep` is the step the camera goes to with this change, if it goes anywhere: what it
    // sees on the way there is drawn together with the step.
    const show = (step: number, film: Film | null, aimStep: number | null = null) => {
        filmRef.current?.clear()
        filmRef.current = film
        const { stepViews: views, canvas: laidOut, stageSize: size, getMargins: roomAt, isFollowing: follows } = live.current
        const originBefore = live.current.origin
        let sight: Sight | null = null
        if (aimStep !== null && size.width > 0) {
            const from = cameraRef.current
            const to = follows ? getCameraAt(laidOut, aimStep, size, roomAt(aimStep)) : from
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
    // Says whether the camera still has a way to go.
    const showSeek = (place: number): boolean => {
        const head = headRef.current
        const last = live.current.stepViews.length - 1
        if (last < 1) return false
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
        const film = filmRef.current
        const { canvas: laidOut, stageSize: size, getMargins: roomAt, isFollowing: follows } = live.current
        const isLocked = film !== null && follows && isCopyInSight(laidOut, step, size, roomAt(step - 1))
        const wasLocked = lockRef.current !== null
        if (!isLocked) lockRef.current = null
        else if (lockRef.current?.step !== step) {
            const [start, end] = [step - 1, step].map(index => getCameraAt(laidOut, index, size, roomAt(index)))
            stopCamera()
            look(getFlightPath(start, end))
            lockRef.current = { step, start, end, from: cameraRef.current, since: getNow() }
        }
        if (isLocked) aimRef.current = nearest
        else if (wasLocked || aimRef.current !== nearest) aim(nearest, isMotionReduced() ? 0 : TIMING.jump)
        if (!film) {
            // Nothing moves: the canvas shows the step the knob is nearest to.
            if (head.step !== nearest) {
                show(nearest, null)
                head.step = nearest
            }
            return false
        }
        head.time = clamp(at - (step - 1), 0, 1) * film.getLength()
        film.seek(head.time)
        return showLocked(head.time)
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
            if (showSeek(seekRef.current)) loopRef.current = requestAnimationFrame(() => tickRef.current())
            return
        }
        if (jumpRef.current) {
            jumpRef.current = false
            lockRef.current = null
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
                if (hasStarted || hasTurned && !lockRef.current) {
                    // Forward, the camera leaves with the film, or with the card that has come out
                    // of its scroll. Backward, it arrives with it.
                    const { canvas: laidOut, stageSize: size, getMargins: roomAt } = live.current
                    const isCopy = isCopyInSight(laidOut, head.step, size, roomAt(head.step - 1), live.current.isFollowing)
                    const [start, duration] = isCopy ? [COPY.rise, COPY.move] : [0, TIMING.camera]
                    const wait = direction === 1 ? Math.max(0, start - head.time) : Math.max(0, remaining - start - duration)
                    aim(direction === 1 ? head.step : head.step - 1, duration / rate, wait / rate)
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
                showLocked(head.time)
                break
            }
            // This film is over: the canvas stands on a step again.
            left -= need
            head.isMoving = false
            if (direction === -1) head.step -= 1
            if (lockRef.current) {
                lockRef.current = null
                aim(head.step, 0)
            }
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
        lockRef.current = null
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
        const target = getCameraAt(canvas, aimRef.current, stageSize, getMargins(aimRef.current))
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
        flyTo(getCameraAt(canvas, aimRef.current, stageSize, getMargins(aimRef.current)), TIMING.camera)
    }

    const handleOverviewClick = () => {
        setIsFollowing(false)
        flyTo(overview, TIMING.camera)
    }

    const description = `Canvas with every call so far. ${words.open}, newest last: ${view.layers.map(layer => `${layer.depth === 0 ? words.main : layer.title} is ${layer.status}`).join(', ')}.`

    return (
        <CrowdContext value={canvas.views.getCrowd()}>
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
                            source={seen.source}
                            scrolls={seen.scrolls}
                            scrollWidth={canvas.scrollWidth}
                            peek={peek}
                            maxScopeIndex={canvas.maxScopeIndex}
                            isOverview={!isFollowing}
                            isCopyInSight={isCopyShown}
                        />
                    </div>
                )}

                {/* A card that is cut off at the top goes under a strip, not under the buttons. */}
                {hasTightLook && <div aria-hidden='true' className='pointer-events-none absolute inset-x-0 top-0 h-12.5 border-b border-slate-200 bg-slate-100/95' />}

                <StageControls
                    isTight={hasTightLook}
                    isSoundOn={isSoundOn}
                    onSoundClick={handleSoundClick}
                    isFollowing={isFollowing}
                    onFollowClick={handleFollowClick}
                    onOverviewClick={handleOverviewClick}
                />

                <StageMotionContext.Provider value={cornerMotion}>
                    {view.queues && <QueuePanel queues={view.queues} before={before?.queues ?? null} isNarrow={isNarrow} />}
                    <Printed lines={view.output} before={before?.output ?? null} isNarrow={isNarrow} isAlone={hasTightLook} />
                </StageMotionContext.Provider>
            </div>
        </CrowdContext>
    )
}

export default Stage
