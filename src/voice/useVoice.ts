import { useEffect, useSyncExternalStore } from 'react'
import { voice } from '@/voice/voice'

// The voice as a component sees it. A page that shows the voice also loads its model, when
// the viewer turned the voice on at an earlier visit.
export const useVoice = () => {
    const state = useSyncExternalStore(voice.subscribe, voice.getState, voice.getState)

    useEffect(() => {
        voice.resume()
    }, [])

    return { ...state, isReady: state.isOn && state.status === 'ready' }
}
