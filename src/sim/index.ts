// The simulator as a building block: everything a site built on it may use, and nothing else.
// The lessons site installs it as a package (vite.lib.config.ts builds it). Code that is not
// named here, in engine.ts or in light.ts can change from one release to the next.
// A page that shows no run imports from light.ts only: this file brings the engine.

export * from '@/sim/engine'
export * from '@/sim/light'

// One program on screen: its run, its player, its memory. Every SimulatorProvider is a
// simulator of its own.
export { SimulatorProvider } from '@/contexts/SimulatorContext'
export { useSimulatorStore } from '@/hooks/useSimulatorStore'
export { default as RunMode } from '@/containers/simulator/components/RunMode'
export { default as StepSlider } from '@/components/simulator/player/StepSlider'
export { default as StepNote } from '@/components/simulator/player/StepNote'
export { default as Token } from '@/components/stage/Token'

// The voice that reads a run out.
export { voice } from '@/voice/voice'
export type { SayResult, Speaker, VoiceState } from '@/voice/voice'
export { useVoice } from '@/voice/useVoice'
export { default as VoiceButton } from '@/voice/VoiceButton'

// Sounds, so a site's own parts sound like the stage.
export { createSoundPlayer, readSoundSetting } from '@/components/stage/sound'
export type { SoundName, SoundPlayer } from '@/components/stage/sound'
