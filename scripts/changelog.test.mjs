import { describe, expect, it } from 'vitest'
import { MARKER, buildSection, insertSection, parseSubject } from './changelog.mjs'

describe('parseSubject', () => {
  it('reads type, scope and text', () => {
    expect(parseSubject('feat(stage): show the run')).toEqual({ type: 'feat', scope: 'stage', text: 'show the run' })
    expect(parseSubject('fix: stop crashing')).toEqual({ type: 'fix', scope: undefined, text: 'stop crashing' })
  })

  it('ignores subjects without a type', () => {
    expect(parseSubject('1.0.2')).toBeNull()
    expect(parseSubject('Merge branch main')).toBeNull()
  })
})

describe('buildSection', () => {
  it('lists features and fixes, oldest first, and skips other types', () => {
    const section = buildSection('1.1.0', '2026-12-08', [
      { hash: 'a1', subject: 'feat(stage): show the run' },
      { hash: 'b2', subject: 'refactor(stage): tidy up' },
      { hash: 'c3', subject: 'fix: stop crashing' },
      { hash: 'd4', subject: 'feat(parts): add a page' },
    ])
    expect(section).toBe([
      '## 1.1.0 (2026-12-08)',
      '',
      '### New',
      '',
      '- **stage:** show the run (a1)',
      '- **parts:** add a page (d4)',
      '',
      '### Fixes',
      '',
      '- stop crashing (c3)',
      '',
    ].join('\n'))
  })

  it('drops reverted commits', () => {
    const section = buildSection('1.0.3', '2026-12-08', [
      { hash: 'a1', subject: 'feat(stage): try a thing' },
      { hash: 'b2', subject: 'Revert "feat(stage): try a thing"' },
    ])
    expect(section).toBe('## 1.0.3 (2026-12-08)\n\nNo new features or fixes.\n')
  })
})

describe('insertSection', () => {
  it('puts the newest section first, below the marker', () => {
    const changelog = `# Changelog\n\n${MARKER}\n\n## 1.0.0 (2025-08-06)\n\nFirst version.\n`
    const next = insertSection(changelog, '## 1.0.1 (2025-08-10)\n\nFixes.\n')
    expect(next).toBe(`# Changelog\n\n${MARKER}\n\n## 1.0.1 (2025-08-10)\n\nFixes.\n\n## 1.0.0 (2025-08-06)\n\nFirst version.\n`)
  })

  it('works on an empty list of versions', () => {
    expect(insertSection(`# Changelog\n\n${MARKER}\n`, '## 1.0.0 (2025-08-06)\n\nFirst version.\n'))
      .toBe(`# Changelog\n\n${MARKER}\n\n## 1.0.0 (2025-08-06)\n\nFirst version.\n`)
  })
})
