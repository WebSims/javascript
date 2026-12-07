import { getStepColorByDepth } from '@/helpers/steps'

const OBJECT_COLORS = ['#f97316', '#8b5cf6', '#10b981', '#ec4899', '#06b6d4', '#eab308']

// Same depth colors as the step slider, so a layer and its part of the timeline match.
export const getLayerColor = (depth: number, maxDepth: number) =>
    getStepColorByDepth(depth, Math.max(maxDepth, 1), depth > 0)

export const getObjectColor = (ref: number) => OBJECT_COLORS[ref % OBJECT_COLORS.length]
