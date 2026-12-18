import { useSyncExternalStore } from 'react'
import { voice } from '@/voice/voice'

// The voice as a component sees it.
export const useVoice = () => useSyncExternalStore(voice.subscribe, voice.getState, voice.getState)
