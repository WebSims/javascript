import React from 'react'
import { cn } from '@/lib/utils'
import { Shown, ValueType } from '@/core/stepViews'
import Token from '@/components/stage/Token'

// The type of a value, read from how it is written in code.
const getType = (text: string): ValueType => {
    if (/^["'`]/.test(text)) return 'string'
    if (text === 'true' || text === 'false') return 'boolean'
    if (text === 'undefined') return 'undefined'
    if (text === 'null') return 'null'
    return 'number'
}

const toShown = (text: string): Shown => ({ text, type: getType(text) })

type ValueTileProps = {
    text: string
    className?: string
}

// A value the learner picks up and puts down: it looks like the same value on the stage.
const ValueTile: React.FC<ValueTileProps> = ({ text, className }) => (
    <Token value={toShown(text)} className={cn('text-sm leading-7', className)} />
)

export default ValueTile
