import React from 'react'

// A small drawing for every button of the cheat sheet ribbon. Each one is a 32 by 32 picture
// that uses only two colors: the band's color (`currentColor`) and a quiet gray for the parts
// around it. To change the look of one, change its drawing here; nothing else draws them.

type DrawingProps = {
    className?: string
}

// the quiet gray of the things around the idea
const GRAY = 'var(--sheet-gray, #94a3b8)'
// a see-through wash of the band's color, for the inside of boxes
const SOFT = { fill: 'currentColor', fillOpacity: 0.16 }
const SOLID = { fill: 'currentColor', stroke: 'none' }

// A value, like 5: a small filled pill.
const Chip: React.FC<{ x: number, y: number, width?: number, color?: string, opacity?: number }> = ({ x, y, width = 10, color, opacity }) => (
    <rect x={x - width / 2} y={y - 3.5} width={width} height={7} rx={3.5} stroke="none" fill={color ?? 'currentColor'} fillOpacity={opacity} />
)

// The name tag over a box, like the name of a variable.
const NameTag: React.FC<{ x: number, y: number }> = ({ x, y }) => (
    <rect x={x} y={y} width={10} height={4} rx={1.5} stroke="none" fill={GRAY} />
)

const Word: React.FC<{ x: number, y: number, size: number, children: React.ReactNode }> = ({ x, y, size, children }) => (
    <text x={x} y={y} fontSize={size} fontWeight={700} textAnchor="middle" dominantBaseline="central" fill="currentColor" stroke="none" style={{ fontFamily: 'var(--font-code)' }}>
        {children}
    </text>
)

// An arrowhead at (x, y) that points along the angle, in degrees: 0 is to the right.
const Head: React.FC<{ x: number, y: number, angle: number, color?: string }> = ({ x, y, angle, color }) => (
    <path d="M-3.5 -3 L0 0 L-3.5 3" transform={`translate(${x} ${y}) rotate(${angle})`} stroke={color ?? 'currentColor'} />
)

const DRAWINGS: Record<string, React.ReactNode> = {
    // a value goes into a box and changes it
    'st-exp-useful': <>
        <Chip x={8} y={17} />
        <path d="M13 17 H17" /><Head x={18} y={17} angle={0} />
        <rect x={19} y={11} width={10} height={12} rx={2.5} {...SOFT} />
        <path d="M24 8 L25 5.5 M28 9 L30 7" />
    </>,
    // a value falls into the bin
    'st-exp-useless': <>
        <Chip x={16} y={6} opacity={0.55} />
        <path d="M16 11 V16" strokeDasharray="2 2" stroke={GRAY} /><Head x={16} y={17} angle={90} color={GRAY} />
        <path d="M9 20 H23 L21.5 28 H10.5 Z" stroke={GRAY} />
    </>,
    // an empty box with a name
    'st-dec-var': <>
        <NameTag x={7} y={6} />
        <rect x={7} y={12} width={18} height={14} rx={3} strokeDasharray="3 2.5" />
    </>,
    // a box with a name and a value in it
    'st-dec-assign': <>
        <NameTag x={7} y={6} />
        <rect x={7} y={12} width={18} height={14} rx={3} {...SOFT} />
        <Chip x={16} y={19} />
    </>,
    // a box that keeps a function
    'st-dec-func': <>
        <NameTag x={7} y={6} />
        <rect x={7} y={12} width={18} height={14} rx={3} {...SOFT} />
        <Word x={16} y={19.5} size={11}>ƒ</Word>
    </>,
    // a plan, and a thing made from it
    'st-dec-class': <>
        <rect x={10} y={5} width={17} height={14} rx={2.5} strokeDasharray="2.5 2" stroke={GRAY} />
        <rect x={5} y={11} width={17} height={15} rx={2.5} {...SOFT} />
        <path d="M9 16 H18 M9 21 H15" />
    </>,
    // one way runs when it is true
    'st-cond-if': <>
        <path d="M16 3 V7" stroke={GRAY} />
        <path d="M16 7 L21 12 L16 17 L11 12 Z" {...SOFT} />
        <path d="M11 12 H7 V23" /><Head x={7} y={25} angle={90} />
        <path d="M21 12 H25 V24" strokeDasharray="2 2.5" stroke={GRAY} />
    </>,
    // one of two ways runs
    'st-cond-else': <>
        <path d="M16 3 V7" stroke={GRAY} />
        <path d="M16 7 L21 12 L16 17 L11 12 Z" {...SOFT} />
        <path d="M11 12 H7 V23" /><Head x={7} y={25} angle={90} />
        <path d="M21 12 H25 V23" stroke={GRAY} /><Head x={25} y={25} angle={90} color={GRAY} />
    </>,
    // one of many cases
    'st-cond-switch': <>
        <path d="M16 3 V8" stroke={GRAY} />
        <circle cx={16} cy={11} r={3} {...SOFT} />
        <path d="M14 13.5 L7 21 M16 14 V21 M18 13.5 L25 21" stroke={GRAY} />
        <rect x={3.5} y={22} width={7} height={6} rx={1.5} stroke={GRAY} />
        <rect x={12.5} y={22} width={7} height={6} rx={1.5} {...SOLID} />
        <rect x={21.5} y={22} width={7} height={6} rx={1.5} stroke={GRAY} />
    </>,
    // round and round, counting
    'st-loop-for-3statements': <>
        <path d="M16 6 A10 10 0 1 1 6.3 13.5" />
        <Head x={16.5} y={6} angle={0} />
        <Word x={16} y={16.5} size={7.5}>i++</Word>
    </>,
    // each name of an object in turn
    'st-loop-for-in': <>
        <rect x={4} y={5} width={18} height={22} rx={2.5} stroke={GRAY} />
        <path d="M8 11 H12 M8 16 H12 M8 21 H12" />
        <path d="M15 11 H18 M15 16 H18 M15 21 H18" stroke={GRAY} />
        <path d="M30 16 H25" /><Head x={24} y={16} angle={180} />
    </>,
    // each item of a list in turn
    'st-loop-for-of': <>
        <rect x={3} y={15} width={8} height={9} rx={1.5} stroke={GRAY} />
        <rect x={12} y={15} width={8} height={9} rx={1.5} {...SOFT} />
        <rect x={21} y={15} width={8} height={9} rx={1.5} stroke={GRAY} />
        <path d="M7 12 Q11.5 4 15.5 11" /><Head x={16} y={12} angle={60} />
    </>,
    // check first, then run, then back to the check
    'st-loop-while-standard': <>
        <path d="M16 3 L20.5 7.5 L16 12 L11.5 7.5 Z" {...SOFT} />
        <path d="M16 12 V18" stroke={GRAY} />
        <rect x={11} y={19} width={10} height={8} rx={2} stroke={GRAY} />
        <path d="M11 23 H6 V7.5 H9.5" /><Head x={11} y={7.5} angle={0} />
    </>,
    // run first, then check
    'st-loop-while-dowhile': <>
        <rect x={11} y={4} width={10} height={8} rx={2} stroke={GRAY} />
        <path d="M16 12 V17" stroke={GRAY} />
        <path d="M16 17 L20.5 21.5 L16 26 L11.5 21.5 Z" {...SOFT} />
        <path d="M11.5 21.5 H6 V8 H9.5" /><Head x={11} y={8} angle={0} />
    </>,
    // the answer leaves the function
    'st-flow-return': <>
        <rect x={3} y={7} width={15} height={18} rx={3} stroke={GRAY} />
        <Chip x={11} y={16} />
        <path d="M16 16 H27" /><Head x={29} y={16} angle={0} />
    </>,
    // stop with an error
    'st-flow-throw': <>
        <rect x={3} y={7} width={13} height={18} rx={3} stroke={GRAY} />
        <path d="M23 4 L17.5 16 H22 L19 28 L28.5 13 H24 L27 4 Z" {...SOFT} />
    </>,
    // out of the loop
    'st-flow-break': <>
        <path d="M17 9.5 A8 8 0 1 0 17 22.5" stroke={GRAY} />
        <path d="M14 16 H27" /><Head x={29} y={16} angle={0} />
        <path d="M19.5 11 L22 13 M19.5 21 L22 19" stroke={GRAY} />
    </>,
    // skip the rest, back to the top for the next round
    'st-flow-continue': <>
        <path d="M14 7 H27" stroke={GRAY} />
        <path d="M14 16 H27 M14 25 H27" stroke={GRAY} strokeDasharray="2 2.5" />
        <path d="M11 16 C4 16 4 7 9 7" /><Head x={11} y={7} angle={0} />
        <circle cx={11} cy={16} r={1.6} {...SOLID} />
    </>,
    // an error falls into a net
    'st-error-trycatch': <>
        <rect x={5} y={3} width={22} height={9} rx={2.5} stroke={GRAY} />
        <path d="M17.5 12 L14 18 H18 L15.5 23" />
        <path d="M4 21 Q16 31 28 21" />
        <path d="M9 24.5 L10 27 M16 26 V28.5 M23 24.5 L22 27" />
    </>,
    // the net, and a last part that always runs
    'st-error-trycatchfinally': <>
        <rect x={5} y={2} width={22} height={7} rx={2} stroke={GRAY} />
        <path d="M17.5 9 L14.5 14 H18 L16 18" />
        <path d="M4 16 Q16 25 28 16" />
        <rect x={5} y={25} width={22} height={4} rx={2} {...SOLID} />
    </>,
    // a copy of the value comes out of the box
    'exp-read-var': <>
        <rect x={7} y={15} width={18} height={12} rx={3} stroke={GRAY} />
        <Chip x={16} y={21} color={GRAY} />
        <path d="M16 13 V10" /><Head x={16} y={9.5} angle={-90} />
        <Chip x={16} y={5} />
    </>,
    // one value of an object, by its name
    'exp-read-prop-static': <>
        <rect x={5} y={5} width={22} height={22} rx={3} stroke={GRAY} />
        <rect x={7.5} y={12.5} width={17} height={7} rx={2} {...SOFT} />
        <path d="M10 10 H14 M10 16 H14 M10 22 H14" stroke={GRAY} />
        <Chip x={20} y={16} width={6} />
    </>,
    // one item of a list, by its place
    'exp-read-prop-dynamic': <>
        <Word x={7.5} y={7} size={7}>[0]</Word>
        <rect x={3} y={12} width={9} height={9} rx={1.5} {...SOFT} />
        <rect x={12} y={12} width={9} height={9} rx={1.5} stroke={GRAY} />
        <rect x={21} y={12} width={8} height={9} rx={1.5} stroke={GRAY} />
        <path d="M7.5 24 V28" />
    </>,
    // a new value goes into the box
    'exp-write-var': <>
        <Chip x={16} y={5} />
        <path d="M16 10 V14" /><Head x={16} y={15} angle={90} />
        <rect x={7} y={17} width={18} height={11} rx={3} {...SOFT} />
    </>,
    // a new value goes into one place of an object
    'exp-write-prop': <>
        <Chip x={23} y={5} width={8} />
        <rect x={4} y={10} width={22} height={18} rx={3} stroke={GRAY} />
        <path d="M8 15 H13" stroke={GRAY} />
        <rect x={6.5} y={19} width={17} height={6.5} rx={2} {...SOFT} />
        <path d="M23 9.5 Q23 16 20 18" /><Head x={19.5} y={18.5} angle={135} />
    </>,
    // values go in, an answer comes out
    'exp-func': <>
        <path d="M1 16 H5" stroke={GRAY} /><Head x={6.5} y={16} angle={0} color={GRAY} />
        <rect x={7} y={8} width={16} height={16} rx={3} {...SOFT} />
        <Word x={15} y={16.5} size={8}>f()</Word>
        <path d="M23 16 H28" /><Head x={30} y={16} angle={0} />
    </>,
    // one value in, a new value out
    'exp-op-unary': <>
        <Chip x={7} y={18} color={GRAY} />
        <Word x={16} y={11} size={9}>!</Word>
        <path d="M13 18 H19" /><Head x={20.5} y={18} angle={0} />
        <Chip x={26} y={18} />
    </>,
    // two values in, one value out
    'exp-op-binary': <>
        <Chip x={7} y={8} color={GRAY} />
        <Chip x={7} y={24} color={GRAY} />
        <path d="M12 8 Q15 8 15.5 13 M12 24 Q15 24 15.5 19" stroke={GRAY} />
        <circle cx={17} cy={16} r={3.6} {...SOFT} />
        <path d="M15.5 16 H18.5 M17 14.5 V17.5" strokeWidth={1.3} />
        <Chip x={26} y={16} width={8} />
    </>,
    // a test picks one of two values
    'exp-op-ternary': <>
        <path d="M9 11 L14 16 L9 21 L4 16 Z" {...SOFT} />
        <path d="M14 16 Q17 8 20 8" /><Head x={21} y={8} angle={0} />
        <path d="M14 16 Q17 24 20 24" stroke={GRAY} strokeDasharray="2 2" />
        <Chip x={26} y={8} width={8} />
        <Chip x={26} y={24} width={8} color={GRAY} opacity={0.6} />
    </>,
    'data-number': <>
        <rect x={4} y={9} width={24} height={14} rx={4} {...SOFT} />
        <Word x={16} y={16.5} size={10}>42</Word>
    </>,
    'data-boolean': <>
        <rect x={4} y={10} width={24} height={12} rx={6} {...SOFT} />
        <circle cx={22} cy={16} r={4} {...SOLID} />
    </>,
    'data-string': <>
        <rect x={3} y={9} width={26} height={14} rx={4} {...SOFT} />
        <Word x={16} y={16.5} size={8.5}>"ab"</Word>
    </>,
    // nothing, on purpose: an empty set
    'data-null': <>
        <circle cx={16} cy={16} r={8.5} />
        <path d="M10 22 L22 10" />
    </>,
    // no value yet: a box still waiting
    'data-undefined': <>
        <rect x={7} y={8} width={18} height={16} rx={3} strokeDasharray="3 2.5" />
        <Word x={16} y={16.5} size={10}>?</Word>
    </>,
    // names with their values
    'data-object': <>
        <rect x={5} y={5} width={22} height={22} rx={3} {...SOFT} />
        <path d="M9 12 H13 M9 20 H13" stroke={GRAY} />
        <Chip x={20} y={12} width={8} />
        <Chip x={20} y={20} width={8} />
    </>,
    // items in a row, each in its place
    'data-array': <>
        <rect x={3} y={10} width={8.5} height={10} rx={1.5} {...SOFT} />
        <rect x={11.75} y={10} width={8.5} height={10} rx={1.5} {...SOFT} />
        <rect x={20.5} y={10} width={8.5} height={10} rx={1.5} {...SOFT} />
        <text x={16} y={26} fontSize={5.5} textAnchor="middle" fill={GRAY} stroke="none" style={{ fontFamily: 'var(--font-code)', wordSpacing: 4 }}>0 1 2</text>
    </>,
    'data-function': <>
        <rect x={6} y={6} width={20} height={20} rx={4} {...SOFT} />
        <Word x={16} y={16.5} size={13}>ƒ</Word>
    </>,
    'data-arrow': <>
        <path d="M4 12.5 H21 M4 19.5 H21" />
        <path d="M18 7 L27 16 L18 25" />
    </>,
}

// The drawing of an entry; an entry without one draws an empty square.
const Drawing: React.FC<DrawingProps & { id: string }> = ({ id, className }) => (
    <svg
        viewBox="0 0 32 32"
        aria-hidden="true"
        className={className}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
    >
        {DRAWINGS[id]}
    </svg>
)

export default Drawing
