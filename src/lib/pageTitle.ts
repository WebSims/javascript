// The title of the browser tab. Every page names itself first and the site last, so tabs,
// the history and a screen reader tell the pages apart.
export const SITE_TITLE = 'WebSims JS'

// What the tab says before a page has named itself: the title in index.html.
export const HOME_TITLE = `${SITE_TITLE}: watch JavaScript run, step by step`

// "For Loop · Example · WebSims JS" from ['For Loop', 'Example']. Empty parts are left out.
export const getPageTitle = (parts: (string | null | undefined | false)[]) => {
    const named = parts.filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    return named.length === 0 ? HOME_TITLE : [...named, SITE_TITLE].join(' · ')
}
