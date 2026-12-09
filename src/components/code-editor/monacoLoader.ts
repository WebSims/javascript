import { loader } from '@monaco-editor/react'

// The editor loads Monaco from the CDN. Keep this in step with monaco-editor in package.json,
// so the editor runs the same version as its types.
const MONACO_VERSION = '0.58.0'

loader.config({
    paths: { vs: `https://cdn.jsdelivr.net/npm/monaco-editor@${MONACO_VERSION}/min/vs` },
})
