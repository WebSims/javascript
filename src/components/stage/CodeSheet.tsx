import React from 'react'
import { cn } from '@/lib/utils'
import { Sub } from '@/core/stepViews'
import { getObjectColor } from '@/components/stage/colors'

type CodeSheetProps = {
    code: string
    range: [number, number]
    subs: Sub[]
    focus: [number, number] | null
    isWaiting: boolean
}

type Piece = {
    text: string
    isValue: boolean
    inFocus: boolean
    ref?: number
}

const isWithin = (start: number, end: number, focus: [number, number] | null) =>
    !!focus && start >= focus[0] && end <= focus[1]

// Splits the code into plain parts, parts that already have a value, and the part in focus.
const toPieces = (code: string, range: [number, number], subs: Sub[], focus: [number, number] | null): Piece[] => {
    const pieces: Piece[] = []
    const sorted = [...subs].sort((a, b) => a.range[0] - b.range[0])
    let cursor = range[0]

    while (cursor < range[1]) {
        const sub = sorted.find(item => item.range[0] >= cursor)
        if (sub && sub.range[0] === cursor) {
            pieces.push({ text: sub.text, isValue: true, inFocus: isWithin(sub.range[0], sub.range[1], focus), ref: sub.ref })
            cursor = sub.range[1]
            continue
        }
        const stops = [range[1], sub?.range[0] ?? range[1]]
        if (focus && focus[0] > cursor) stops.push(focus[0])
        if (focus && focus[1] > cursor) stops.push(focus[1])
        const next = Math.min(...stops)
        pieces.push({ text: code.slice(cursor, next), isValue: false, inFocus: isWithin(cursor, next, focus) })
        cursor = next
    }
    return pieces
}

const CodeSheet: React.FC<CodeSheetProps> = ({ code, range, subs, focus, isWaiting }) => {
    const firstLine = code.slice(0, range[0]).split('\n').length
    const lineCount = code.slice(range[0], range[1]).split('\n').length
    const pieces = toPieces(code, range, subs, focus)

    return (
        <div className='flex min-w-0 flex-1 rounded-xl bg-slate-50 py-3 font-mono text-[15px] leading-8 lg:text-lg lg:leading-9'>
            <div aria-hidden='true' className='select-none px-3 text-right text-slate-300'>
                {Array.from({ length: lineCount }, (_, index) => (
                    <div key={index}>{firstLine + index}</div>
                ))}
            </div>
            <pre className='min-w-0 flex-1 overflow-x-auto whitespace-pre pr-4 text-slate-800'>
                {pieces.map((piece, index) => {
                    if (piece.isValue && piece.ref !== undefined) {
                        const color = getObjectColor(piece.ref)
                        return (
                            <span
                                key={`${index}-${piece.text}`}
                                className='inline-flex items-center gap-1 rounded-md border-2 bg-white px-1.5 text-base font-semibold leading-6 animate-in zoom-in-50 duration-300'
                                style={{ borderColor: color, color }}
                            >
                                <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />
                                {piece.text}
                            </span>
                        )
                    }
                    if (piece.isValue) {
                        return (
                            <span
                                key={`${index}-${piece.text}`}
                                className={cn(
                                    'inline-block rounded-md px-1.5 font-semibold leading-7 animate-in zoom-in-50 duration-300',
                                    piece.inFocus && !isWaiting ? 'bg-amber-300 text-slate-900' : 'bg-emerald-100 text-emerald-900'
                                )}
                            >
                                {piece.text}
                            </span>
                        )
                    }
                    if (piece.inFocus) {
                        return (
                            <span
                                key={index}
                                className={cn(
                                    'rounded-md',
                                    isWaiting ? 'outline-dashed outline-2 outline-offset-2 outline-amber-500' : 'bg-yellow-200 ring-2 ring-yellow-400'
                                )}
                            >
                                {piece.text}
                            </span>
                        )
                    }
                    return <span key={index}>{piece.text}</span>
                })}
            </pre>
        </div>
    )
}

export default CodeSheet
