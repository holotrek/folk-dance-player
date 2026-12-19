// Pure helpers and a small CLI for the "Publish to Microsoft Store" workflow. Nothing here talks to
// the Store: the workflow runs `msstore`, and these functions only check what it is about to send.
//   node scripts/store-publish.mts check <version>              the tag, version and notes are right
//   node scripts/store-publish.mts notes <version> <file>       write the release notes for the version
//   node scripts/store-publish.mts idle <file>                  exit 0 only if no submission is pending
//   node scripts/store-publish.mts set-notes <in> <out> <file>  put the notes into a submission's JSON
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { storeVersion, storeVersionWarning } from './store.mts'

// Partner Center allows 1500 characters of release notes.
export const NOTES_LIMIT = 1500

// The version a person typed, with an optional leading v: "v1.0.1" and "1.0.1" are the same.
export function requestedVersion(input: string): string {
  const version = input.trim().replace(/^v/, '')
  storeVersion(version) // throws unless major.minor.patch
  return version
}

// The CHANGELOG section of a released version, flattened for the Store's plain-text notes box.
export function releaseNotes(changelog: string, version: string): string {
  const lines = changelog.split('\n')
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`))
  if (start === -1) throw new Error(`CHANGELOG.md has no section for ${version}.`)
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## ['))
  const body = lines
    .slice(start + 1, end === -1 ? undefined : end)
    .filter((line) => !line.startsWith('###') && line.trim() !== '')
    .map((line) => line.replace(/^[-*]\s+/, '- '))
    .join('\n')
  if (body === '') throw new Error(`The CHANGELOG section for ${version} is empty.`)
  return body.length <= NOTES_LIMIT ? body : `${body.slice(0, NOTES_LIMIT - 1).trimEnd()}…`
}

export type PublishCheck = { ok: true; notes: string } | { ok: false; error: string }

// The released tag's package.json must carry the version asked for (the Store version is the
// app's), and the version must be one the Store accepts.
export function checkPublish(input: {
  requested: string
  packageJson: string | null
  changelog: string | null
}): PublishCheck {
  let version: string
  try {
    version = requestedVersion(input.requested)
  } catch {
    return { ok: false, error: `"${input.requested}" is not a version like 1.0.1.` }
  }
  if (input.packageJson === null) {
    return { ok: false, error: `There is no tag v${version}: publish the GitHub release first.` }
  }
  const actual = (JSON.parse(input.packageJson) as { version: string }).version
  if (actual !== version) {
    return { ok: false, error: `The tag v${version} has package.json version ${actual}.` }
  }
  const warning = storeVersionWarning(version)
  if (warning) return { ok: false, error: warning }
  if (input.changelog === null) {
    return { ok: false, error: `The tag v${version} has no CHANGELOG.md.` }
  }
  try {
    return { ok: true, notes: releaseNotes(input.changelog, version) }
  } catch (err) {
    return { ok: false, error: (err as Error).message }
  }
}

// Statuses of the Store submission API (Partner Center). Anything not recognized counts as busy: the
// workflow must never replace a submission it cannot read.
const IDLE = [
  'published',
  'commitfailed',
  'certificationfailed',
  'publishfailed',
  'canceled',
  'cancelled'
]
const BUSY = [
  'commitstarted',
  'pendingcommit',
  'pendingpublication',
  'preprocessing',
  'certification',
  'release',
  'publishing',
  'inprogress',
  'inreview',
  'pendingcancel'
]

export function submissionIdle(statusOutput: string): boolean {
  const text = statusOutput.toLowerCase().replace(/[^a-z]/g, '')
  // "CertificationFailed" contains "certification" and "PublishFailed" contains "publish": a busy word
  // counts unless an idle word that contains it is also there.
  const busy = BUSY.some(
    (word) =>
      text.includes(word) && !IDLE.some((idle) => idle.includes(word) && text.includes(idle))
  )
  return !busy && IDLE.some((word) => text.includes(word))
}

// `msstore submission get` returns the whole submission; only its release notes change. Listings are
// keyed by language ("en-us"); the notes go into every listing so no language keeps last version's.
export function setReleaseNotes(submissionJson: string, notes: string): string {
  const submission = JSON.parse(submissionJson) as {
    Listings?: Record<string, { BaseListing?: { ReleaseNotes?: string } }>
  }
  const listings = Object.values(submission.Listings ?? {})
  if (listings.length === 0) {
    throw new Error('The submission has no listings to put release notes in.')
  }
  for (const listing of listings) {
    if (!listing.BaseListing) throw new Error('A listing has no BaseListing.')
    listing.BaseListing.ReleaseNotes = notes
  }
  return JSON.stringify(submission)
}

function gitShow(tag: string, file: string): string | null {
  try {
    return execFileSync('git', ['show', `${tag}:${file}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    })
  } catch {
    return null
  }
}

function main(argv: string[]): number {
  const [command, ...args] = argv
  try {
    if (command === 'check' || command === 'notes') {
      const version = requestedVersion(args[0] ?? '')
      const tag = `v${version}`
      const result = checkPublish({
        requested: version,
        packageJson: gitShow(tag, 'package.json'),
        changelog: gitShow(tag, 'CHANGELOG.md')
      })
      if (!result.ok) {
        console.error(`::error::${result.error}`)
        return 1
      }
      if (command === 'notes') writeFileSync(args[1], result.notes)
      return 0
    }
    if (command === 'idle') {
      if (submissionIdle(readFileSync(args[0], 'utf8'))) return 0
      console.error(
        '::error::A Store submission is pending, or its status was not recognized. Nothing was changed. Wait for it, or cancel it in Partner Center.'
      )
      return 1
    }
    if (command === 'set-notes') {
      writeFileSync(
        args[1],
        setReleaseNotes(readFileSync(args[0], 'utf8'), readFileSync(args[2], 'utf8'))
      )
      return 0
    }
  } catch (err) {
    console.error(`::error::${(err as Error).message}`)
    return 1
  }
  console.error('Usage: store-publish.mts check|notes|idle|set-notes …')
  return 2
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exit(main(process.argv.slice(2)))
}
