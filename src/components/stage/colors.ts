import { getStepColorByDepth } from '@/helpers/steps'
import { FlightKind } from '@/core/stepViews'

const OBJECT_COLORS = ['#f97316', '#8b5cf6', '#10b981', '#ec4899', '#06b6d4', '#eab308']

// Same depth colors as the step slider, so a layer and its part of the timeline match.
export const getLayerColor = (scopeIndex: number, maxScopeIndex: number) =>
    getStepColorByDepth(scopeIndex, Math.max(maxScopeIndex, 1), scopeIndex > 0)

export const getObjectColor = (ref: number) => OBJECT_COLORS[ref % OBJECT_COLORS.length]

// How a value looks: settled in the code, just worked out, or the answer a layer gives back.
export type Tone = 'value' | 'fresh' | 'answer'

export const TONE_CLASSES: Record<Tone, string> = {
    value: 'bg-emerald-100 text-emerald-900',
    fresh: 'bg-amber-300 text-slate-900',
    answer: 'bg-emerald-500 text-white',
}

export const FLIGHT_TONES: Record<FlightKind, Tone> = {
    read: 'fresh',
    write: 'fresh',
    argument: 'fresh',
    answer: 'answer',
}

export const TRAIL_COLORS: Record<Tone, string> = {
    value: '#10b981',
    fresh: '#d97706',
    answer: '#059669',
}
