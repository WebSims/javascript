import medium from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff?url'
import bold from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff?url'

// One monospace font for everything in the scene: every character has the same width,
// so the layout can place code and values without measuring text.
export const FONT = { medium, bold }

// Every character a slab is likely to show. They are prepared before the scene appears,
// so text never shows up a few letters at a time.
export const GLYPHS = Array.from({ length: 95 }, (_, position) => String.fromCharCode(32 + position)).join('') + '\u00A0…'
