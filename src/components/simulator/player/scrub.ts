// How the hand on the knob moves through the run. No rendering here (see useStepScrub.ts).
//
// A run of many steps has only a few pixels of the strip for each of them, too few to stop
// inside one. So the knob listens to how fast the hand goes. A slow hand has the same room for
// every step, however long the run is: it can go back and forth inside one change. A quick hand
// crosses the run as the strip shows it. In between, the one turns into the other.
//
// After a slow stretch the knob is not under the hand any more: the hand went further than the
// knob did. The next quick move brings the two together again.

// How far a slow hand goes for one step, in pixels.
export const STEP_ROOM = 60

// Up to the first speed the hand counts as slow, from the second one on as quick, in pixels per
// millisecond.
const SPEED = { slow: 0.2, quick: 0.8 }
// How fast the measured speed follows the hand, in milliseconds: a single jerk is no quick move.
const SPEED_MEMORY = 50
// How far a quick hand goes until most of the way between it and the knob is made up, in pixels.
const CATCH_UP = 120
// The most of a move that goes into catching up, as a share of it: with the hand, the knob may
// run ahead a lot. Against it, the knob only slows down, and never goes the other way.
const CATCH_SHARE = { along: 1.5, against: 0.6 }

export type Strip = {
    // how much of the strip one step has, in pixels
    room: number
    // the last step the knob may go to
    last: number
}

export type Hand = {
    // where in the run the knob is: 12.4 is between steps 12 and 13
    place: number
    // where the hand is on the strip, in pixels from its first step
    x: number
    // when it was there, in milliseconds
    at: number
    speed: number
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high))

const clampPlace = (place: number, { last }: Strip) => clamp(place, 0, last)

// The hand takes the knob, or presses the strip somewhere else and the knob comes there.
export const takeKnob = (x: number, at: number, strip: Strip): Hand =>
    ({ place: clampPlace(x / strip.room, strip), x, at, speed: 0 })

// The step a press on the strip goes to: the one nearest to it. A press at the side of the knob,
// up to `reach` pixels from its middle, takes it where it stands, on step `index`.
export const getPressedStep = (x: number, index: number, reach: number, strip: Strip) =>
    Math.abs(x - index * strip.room) <= reach ? index : Math.round(clampPlace(x / strip.room, strip))

// The hand that holds the knob has moved to `x`.
export const moveHand = (hand: Hand, x: number, at: number, strip: Strip): Hand => {
    // Every step has room enough: the knob is always right under the hand.
    if (strip.room >= STEP_ROOM) return takeKnob(x, at, strip)

    const way = x - hand.x
    const time = Math.max(0, at - hand.at)
    const speed = time === 0 ? hand.speed : hand.speed + (Math.abs(way) / time - hand.speed) * (1 - Math.exp(-time / SPEED_MEMORY))
    const share = clamp((speed - SPEED.slow) / (SPEED.quick - SPEED.slow), 0, 1)
    const quickness = share * share * (3 - 2 * share)

    // A quick hand thrown off the end of the strip means the end of the run.
    const end = x <= 0 ? 0 : x >= strip.last * strip.room ? strip.last : null
    if (end !== null && quickness > 0.5) return { place: end, x, at, speed }

    // The room of a step goes from the slow hand's to the strip's evenly, however far apart they are.
    const room = STEP_ROOM * (strip.room / STEP_ROOM) ** quickness
    const steps = way / room
    const behind = x / strip.room - (hand.place + steps)
    const isAlong = Math.sign(behind) === Math.sign(way)
    const most = Math.abs(steps) * (isAlong ? CATCH_SHARE.along : CATCH_SHARE.against)
    const caughtUp = clamp(behind * quickness * (1 - Math.exp(-Math.abs(way) / CATCH_UP)), -most, most)
    return { place: clampPlace(hand.place + steps + caughtUp, strip), x, at, speed }
}
