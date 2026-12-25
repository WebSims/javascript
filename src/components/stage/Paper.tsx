import React from 'react'
import { cn } from '@/lib/utils'
import { PAPERS, PaperKind, ROLL } from '@/components/stage/paper'

type RollProps = { kind: PaperKind, isTop: boolean, rollRef?: React.Ref<HTMLDivElement> }

// One end of the paper, rolled up around a rod: a knob stands out at each side.
const Roll: React.FC<RollProps> = ({ kind, isTop, rollRef }) => {
    const { roll, knob } = PAPERS[kind]
    return (
        <div ref={rollRef} className={cn('absolute', isTop ? 'top-0' : 'bottom-0')} style={{ left: -ROLL.side, right: -ROLL.side, height: ROLL.height }}>
            {[{ left: 0 }, { right: 0 }].map((side, index) => (
                <span key={index} className='absolute inset-y-[3px] rounded-[2px]' style={{ ...side, width: ROLL.knob + 4, background: knob }} />
            ))}
            <span
                className='absolute inset-y-0 rounded-[3px]'
                style={{ left: ROLL.knob, right: ROLL.knob, background: roll, boxShadow: isTop ? '0 3px 5px -1px rgba(74, 44, 10, 0.45)' : '0 -2px 5px -1px rgba(74, 44, 10, 0.3), 0 6px 12px -2px rgba(74, 44, 10, 0.35)' }}
            />
        </div>
    )
}

type PaperProps = {
    kind: PaperKind
    // what moves when the scroll opens: the sheet, and the roll at its lower end
    sheetRef?: React.Ref<HTMLDivElement>
    rollRef?: React.Ref<HTMLDivElement>
    children?: React.ReactNode
}

// An open scroll that fills the box around it: a sheet of paper between two rolls.
const Paper: React.FC<PaperProps> = ({ kind, sheetRef, rollRef, children }) => {
    const { edge, sheet, trim, ink } = PAPERS[kind]
    return (
        <div data-paper={kind} className='absolute inset-0' style={{ color: ink }}>
            <div ref={sheetRef} className='absolute inset-x-0' style={{ top: ROLL.height / 2, bottom: ROLL.height / 2 }}>
                <div
                    aria-hidden='true'
                    className='absolute inset-0 shadow-xl shadow-amber-950/15'
                    style={{
                        // the fibers of the paper, over a sheet that is darker at its edges
                        background: `repeating-linear-gradient(2deg, rgba(120, 80, 20, 0.035) 0 1px, transparent 1px 5px), linear-gradient(90deg, ${edge}, ${sheet} 9%, ${sheet} 91%, ${edge})`,
                    }}
                />
                {trim && <div aria-hidden='true' className='absolute inset-x-[5px] inset-y-[11px] border-[3px] border-double' style={{ borderColor: trim }} />}
                {children}
            </div>
            <Roll kind={kind} isTop />
            <Roll kind={kind} isTop={false} rollRef={rollRef} />
        </div>
    )
}

export default Paper
