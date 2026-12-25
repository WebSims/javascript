// What the boxes that hold values are made of (see Box.tsx), and how their paper labels are lit.

export type BoxLook = {
    // the edge around the opening
    rim: string
    // inside: the wall at the back, the walls at the sides and the floor
    back: string
    sides: string
    floor: string
    front: string
    // the words printed on the front
    print: string
}

// Thin upright lines, like the ribs of cardboard.
const RIBS = 'repeating-linear-gradient(90deg, rgba(120, 72, 24, 0.09) 0 1px, transparent 1px 4px)'
// The light runs over steel in soft bands.
const SHINE = 'linear-gradient(100deg, transparent 12%, rgba(255, 255, 255, 0.5) 22%, transparent 34%, transparent 62%, rgba(255, 255, 255, 0.35) 70%, transparent 80%)'

export const CARDBOARD: BoxLook = {
    rim: '#ecca98',
    back: '#8f6638',
    sides: '#a97c49',
    floor: 'linear-gradient(#a57743, #c39460)',
    front: `${RIBS}, linear-gradient(#dcb47e, #cc9c62)`,
    print: '#5a3714',
}

export const STEEL: BoxLook = {
    rim: '#e8edf3',
    back: '#475569',
    sides: '#64748b',
    floor: 'linear-gradient(#64748b, #8593a7)',
    front: `${SHINE}, linear-gradient(#c3ccd7, #93a0b1)`,
    print: '#1e293b',
}

// Amber marks what this step touches, on the label only: the box and what it holds keep their look.
export const PLAIN_LABEL = { backgroundColor: 'rgb(255, 253, 245)', boxShadow: '0 0 0 0px rgb(245, 158, 11)' }
const READ_LABEL = { backgroundColor: 'rgb(254, 243, 199)', boxShadow: '0 0 0 2px rgb(245, 158, 11)' }
const CHANGED_LABEL = { backgroundColor: 'rgb(252, 211, 77)', boxShadow: '0 0 0 2px rgb(245, 158, 11)' }
// the item a loop is at
const CURRENT_LABEL = { backgroundColor: 'rgb(186, 230, 253)', boxShadow: '0 0 0 2px rgb(56, 189, 248)' }

type Touched = { changed: boolean, read?: boolean, isCurrent?: boolean }

export const getLabelLook = (cell: Touched | undefined) =>
    cell?.changed ? CHANGED_LABEL : cell?.isCurrent ? CURRENT_LABEL : cell?.read ? READ_LABEL : PLAIN_LABEL
