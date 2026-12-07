import { getStepColorByDepth } from '@/helpers/steps'

const OBJECT_COLORS = ['#f97316', '#8b5cf6', '#10b981', '#ec4899', '#06b6d4', '#eab308']

// Same depth colors as the step slider, so a layer and its part of the timeline match.
export const getLayerColor = (scopeIndex: number, maxScopeIndex: number) =>
    getStepColorByDepth(scopeIndex, Math.max(maxScopeIndex, 1), scopeIndex > 0)

export const getObjectColor = (ref: number) => OBJECT_COLORS[ref % OBJECT_COLORS.length]

export const COLORS = {
    sheet: '#ffffff',
    code: '#1e293b',
    lineNumber: '#cbd5e1',
    lineBand: '#fef9c3',
    focus: '#fde047',
    value: '#d1fae5',
    valueText: '#064e3b',
    moving: '#fbbf24',
    movingText: '#1e293b',
    waiting: '#fcd34d',
    waitingText: '#451a03',
    answer: '#10b981',
    answerText: '#ffffff',
    answerBand: '#d1fae5',
    box: '#ffffff',
    boxText: '#0f172a',
    boxChanged: '#fcd34d',
    boxRead: '#bae6fd',
    functionText: '#6d28d9',
    running: '#34d399',
}
