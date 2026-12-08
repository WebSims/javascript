// Adds a section for the new version to CHANGELOG.md, built from the
// feat and fix commits since the last version.
// `npm version` runs it after it bumps package.json and before it commits.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const CHANGELOG_FILE = 'CHANGELOG.md'
// New sections go right below this line in CHANGELOG.md
export const MARKER = '<!-- versions -->'

const GROUPS = [
  { type: 'feat', title: 'New' },
  { type: 'fix', title: 'Fixes' },
]

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

// "feat(stage): show the run" -> { type: 'feat', scope: 'stage', text: 'show the run' }
export const parseSubject = (subject) => {
  const match = subject.match(/^(\w+)(?:\(([^)]*)\))?!?: (.+)$/)
  if (!match) return null
  const [, type, scope, text] = match
  return { type, scope, text }
}

// commits: [{ hash, subject }], oldest first
export const buildSection = (version, date, commits) => {
  const reverted = new Set(
    commits
      .map(({ subject }) => subject.match(/^Revert "(.+)"$/)?.[1])
      .filter(Boolean)
  )
  const parsed = commits
    .filter(({ subject }) => !reverted.has(subject))
    .map(({ hash, subject }) => ({ hash, ...parseSubject(subject) }))

  const groups = GROUPS
    .map(({ type, title }) => {
      const lines = parsed
        .filter((commit) => commit.type === type)
        .map(({ hash, scope, text }) => `- ${scope ? `**${scope}:** ` : ''}${text} (${hash})`)
      if (lines.length === 0) return null
      return `### ${title}\n\n${lines.join('\n')}\n`
    })
    .filter(Boolean)

  const body = groups.length > 0 ? groups.join('\n') : 'No new features or fixes.\n'
  return `## ${version} (${date})\n\n${body}`
}

export const insertSection = (changelog, section) => {
  const at = changelog.indexOf(MARKER)
  if (at === -1) throw new Error(`${CHANGELOG_FILE} has no ${MARKER} line`)
  const head = changelog.slice(0, at + MARKER.length)
  const rest = changelog.slice(at + MARKER.length).trimStart()
  return `${head}\n\n${section}${rest ? `\n${rest}` : ''}`
}

// The commit the previous version starts from: its tag, or else the commit
// that set that version in package.json
const findPreviousVersionCommit = (previousVersion) => {
  try {
    return git('rev-parse', '--verify', '--quiet', `refs/tags/v${previousVersion}^{commit}`)
  } catch {
    return git('log', '-1', '--format=%H', `-S"version": "${previousVersion}"`, '--', 'package.json')
  }
}

const readCommitsSince = (from) => {
  const range = from ? [`${from}..HEAD`] : ['HEAD']
  const output = git('log', '--no-merges', '--reverse', '--format=%h%x09%s', ...range)
  if (!output) return []
  return output.split('\n').map((line) => {
    const [hash, subject] = line.split('\t')
    return { hash, subject }
  })
}

const today = () => new Date().toLocaleDateString('en-CA')

const run = () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  const { version: previousVersion } = JSON.parse(git('show', 'HEAD:package.json'))
  const from = findPreviousVersionCommit(previousVersion)
  const section = buildSection(version, today(), readCommitsSince(from))
  const changelog = readFileSync(CHANGELOG_FILE, 'utf8')
  writeFileSync(CHANGELOG_FILE, insertSection(changelog, section))
  console.log(`${CHANGELOG_FILE}: added ${version}`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) run()
