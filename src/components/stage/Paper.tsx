import React from 'react'
import { cn } from '@/lib/utils'
import { PAPERS, PaperKind, ROLL, getSheetFill } from '@/components/stage/paper'

type RollProps = { kind: PaperKind, isTop: boolean, ribbon?: string, rollRef?: React.Ref<HTMLDivElement> }

// One end of the paper, rolled up around a rod: a knob stands out at each side.
const Roll: React.FC<RollProps> = ({ kind, isTop, ribbon, rollRef }) => {
    const { roll, knob } = PAPERS[kind]
    return (
        <div ref={rollRef} className={cn('absolute', isTop ? 'top-0' : 'bottom-0')} style={{ left: -ROLL.side, right: -ROLL.side, height: ROLL.height }}>
            {[{ left: 0 }, { right: 0 }].map((side, index) => (
                <span key={index} className='absolute inset-y-[3px] rounded-[2px]' style={{ ...side, width: ROLL.knob + 4, background: ribbon ? `linear-gradient(rgba(0, 0, 0, 0.35), rgba(255, 255, 255, 0.4) 32%, transparent 62%, rgba(0, 0, 0, 0.35)), ${ribbon}` : knob }} />
            ))}
            <span
                className='absolute inset-y-0 rounded-[3px]'
                style={{ left: ROLL.knob, right: ROLL.knob, background: roll, boxShadow: isTop ? '0 3px 5px -1px rgba(74, 44, 10, 0.45)' : '0 -2px 5px -1px rgba(74, 44, 10, 0.3), 0 6px 12px -2px rgba(74, 44, 10, 0.35)' }}
            />
        </div>
    )
}

const SHADOW = '0 20px 25px -5px rgba(69, 26, 3, 0.15), 0 8px 10px -6px rgba(69, 26, 3, 0.15)'
const LIT_SHADOW = `0 0 44px 6px rgba(251, 191, 36, 0.38), ${SHADOW}`

type PaperProps = {
    kind: PaperKind
    // what moves when the scroll opens: the sheet, and the roll at its lower end
    sheetRef?: React.Ref<HTMLDivElement>
    rollRef?: React.Ref<HTMLDivElement>
    // The color of the call this paper runs in: on the ends of its rods, and on a ribbon under the upper one.
    ribbon?: string
    // the computer works on this paper now: warm light falls on it
    isLit?: boolean
    children?: React.ReactNode
}

// An open scroll that fills the box around it: a sheet of paper between two rolls.
const Paper: React.FC<PaperProps> = ({ kind, sheetRef, rollRef, ribbon, isLit = false, children }) => {
    const { trim, ink } = PAPERS[kind]
    return (
        <div data-paper={kind} className='absolute inset-0' style={{ color: ink }}>
            <div ref={sheetRef} className='absolute inset-x-0' style={{ top: ROLL.height / 2, bottom: ROLL.height / 2 }}>
                <div
                    aria-hidden='true'
                    className='absolute inset-0 transition-shadow duration-500'
                    style={{ background: getSheetFill(kind), boxShadow: isLit ? LIT_SHADOW : SHADOW }}
                />
                {ribbon && <div aria-hidden='true' className='absolute inset-x-0 h-1' style={{ top: ROLL.height / 2, backgroundColor: ribbon }} />}
                {trim && <div aria-hidden='true' className='absolute inset-x-[5px] inset-y-[11px] border-[3px] border-double' style={{ borderColor: trim }} />}
                {children}
            </div>
            <Roll kind={kind} isTop ribbon={ribbon} />
            <Roll kind={kind} isTop={false} ribbon={ribbon} rollRef={rollRef} />
        </div>
    )
}

export default Paper
