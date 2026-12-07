import React from 'react'
import { Point, Wire, routeCall } from '@/components/stage/geometry'

// The lines on the canvas that show how things belong together.

export type CallLine = {
    id: number
    // from the caller's card, under the call as it is written, to the top of the new card
    from: Point
    to: Point
    color: string
    width: number
    isOver: boolean
}

export type ObjectWire = Wire & {
    key: string
    color: string
    width: number
}

type LinesProps = {
    calls: CallLine[]
}

// One line from every call to the place in its caller's code where it was made. What goes into
// the call went down this line, and its answer comes back up along it.
export const CallLines: React.FC<LinesProps> = ({ calls }) => (
    <svg aria-hidden='true' width={1} height={1} className='pointer-events-none absolute left-0 top-0 overflow-visible'>
        {calls.map(line => (
            <path
                key={line.id}
                d={routeCall(line.from, line.to)}
                fill='none'
                stroke={line.color}
                strokeWidth={line.width}
                strokeLinecap='round'
                opacity={line.isOver ? 0.35 : 0.9}
                className='transition-opacity duration-500'
            />
        ))}
    </svg>
)

type WiresProps = {
    wires: ObjectWire[]
}

// One wire from every value that links to an object, to that object. Two names that share one
// object show as two wires that end on the same card. How a wire runs: see routeWire.
export const ObjectWires: React.FC<WiresProps> = ({ wires }) => (
    <svg aria-hidden='true' width={1} height={1} className='pointer-events-none absolute left-0 top-0 overflow-visible'>
        {wires.map(wire => (
            <g key={wire.key} opacity={0.75}>
                <path d={wire.path} fill='none' stroke={wire.color} strokeWidth={wire.width} strokeLinecap='round' strokeLinejoin='round' />
                <circle cx={wire.end.x} cy={wire.end.y} r={wire.width * 2} fill={wire.color} />
            </g>
        ))}
    </svg>
)
