/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_APP_VERSION: string
    readonly CF_PAGES_BRANCH?: string
    readonly CF_PAGES_COMMIT_SHA?: string
    // more env variables...
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}
