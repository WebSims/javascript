// How fast Play goes. A speed is a number of steps a second; its mark is the one a video
// player shows, with the usual speed as 1×.
export type PlaySpeed = {
    name: string
    mark: string
    stepsASecond: number
}

export const PLAY_SPEEDS: PlaySpeed[] = [
    { name: 'Slow', mark: '0.5×', stepsASecond: 1 },
    { name: 'Normal', mark: '1×', stepsASecond: 2 },
    { name: 'Fast', mark: '2×', stepsASecond: 4 },
]

export const NORMAL_SPEED = PLAY_SPEEDS[1]

// The speed with this number of steps a second. A number that is no speed, like one kept by
// an older version, gives the usual speed.
export const getPlaySpeed = (stepsASecond: number | null): PlaySpeed => {
    return PLAY_SPEEDS.find(speed => speed.stepsASecond === stepsASecond) ?? NORMAL_SPEED
}

// The speed that one press of the speed button changes to: one faster, and after the fastest
// the slowest again.
export const getNextPlaySpeed = (stepsASecond: number): PlaySpeed => {
    const index = PLAY_SPEEDS.indexOf(getPlaySpeed(stepsASecond))
    return PLAY_SPEEDS[(index + 1) % PLAY_SPEEDS.length]
}
