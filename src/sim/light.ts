// The small parts of the simulator that bring neither the engine nor the run view: a page that
// shows no run takes these, and opens fast (the engine and its parser are more than 1 MB).

export { isMotionReduced } from '@/components/stage/motion'
export { useResponsive, isPhoneWidth } from '@/hooks/useResponsive'
export { isOnControl } from '@/lib/keyboard'
export { EXAMPLES_CONFIG } from '@/configs/examples'
export type { ExampleConfig } from '@/configs/examples'

// The sentences a site recorded ahead (their names, see getRecordedName) and where it keeps them.
export { setRecordings } from '@/voice/recorded'
