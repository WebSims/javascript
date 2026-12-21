import { loader } from '@monaco-editor/react'

let loading: Promise<void> | null = null

// Gets Monaco ready for the editor. Monaco comes with the app, as a download of its own that
// starts when the editor first shows. It used to come from a CDN, in pieces that could arrive
// in the wrong order: about one load in four then logged errors ("depends on UNKNOWN service").
// A CDN can also be blocked, at a school for one, and then the editor never showed.
export const loadMonaco = () => {
    loading ??= import('./monaco').then(({ default: monaco }) => {
        loader.config({ monaco })
    })
    return loading
}
