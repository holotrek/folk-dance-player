import { describe, expect, it } from 'vitest'
import {
  NOTES_LIMIT,
  checkPublish,
  releaseNotes,
  requestedVersion,
  setReleaseNotes,
  submissionIdle
} from '../../scripts/store-publish.mjs'

const changelog = `# Changelog

## [Unreleased]

## [1.0.1] - 2026-12-20

### Fixed

- The projector no longer flickers.

### Added

* A new thing.

## [1.0.0] - 2026-12-18

### Added

- First release.
`

describe('requestedVersion', () => {
  it('accepts a version with or without v', () => {
    expect(requestedVersion('v1.0.1')).toBe('1.0.1')
    expect(requestedVersion(' 1.0.1 ')).toBe('1.0.1')
  })
  it('refuses anything else', () => {
    expect(() => requestedVersion('')).toThrow()
    expect(() => requestedVersion('main')).toThrow()
    expect(() => requestedVersion('1.0')).toThrow()
    expect(() => requestedVersion('1.0.1; rm -rf')).toThrow()
  })
})

describe('releaseNotes', () => {
  it("is the version's section as plain bullets, without headings or other versions", () => {
    expect(releaseNotes(changelog, '1.0.1')).toBe(
      '- The projector no longer flickers.\n- A new thing.'
    )
  })
  it('fails for a missing or empty section', () => {
    expect(() => releaseNotes(changelog, '2.0.0')).toThrow('2.0.0')
    expect(() => releaseNotes('## [1.0.1] - x\n\n## [1.0.0] - y\n- a', '1.0.1')).toThrow('empty')
  })
  it('stays within what Partner Center allows', () => {
    const long = `## [1.0.1] - x\n\n${'- word '.repeat(600)}\n`
    expect(releaseNotes(long, '1.0.1').length).toBeLessThanOrEqual(NOTES_LIMIT)
  })
})

describe('checkPublish', () => {
  const ok = { requested: 'v1.0.1', packageJson: '{"version":"1.0.1"}', changelog }
  it('passes for a tagged, noted version', () => {
    expect(checkPublish(ok)).toEqual({ ok: true, notes: expect.stringContaining('flickers') })
  })
  it('fails without the tag, with another version in the tag, or with a version the Store rejects', () => {
    expect(checkPublish({ ...ok, packageJson: null })).toMatchObject({
      ok: false,
      error: expect.stringContaining('no tag')
    })
    expect(checkPublish({ ...ok, packageJson: '{"version":"1.0.0"}' })).toMatchObject({
      ok: false
    })
    expect(
      checkPublish({ requested: '0.4.0', packageJson: '{"version":"0.4.0"}', changelog })
    ).toMatchObject({ ok: false, error: expect.stringContaining('starts with 0') })
    expect(checkPublish({ ...ok, requested: 'latest' })).toMatchObject({ ok: false })
    expect(checkPublish({ ...ok, changelog: null })).toMatchObject({ ok: false })
  })
})

describe('submissionIdle', () => {
  it('is true when the last submission is finished or failed', () => {
    expect(submissionIdle('Status: PUBLISHED')).toBe(true)
    expect(submissionIdle('{"status":"CertificationFailed"}')).toBe(true)
  })
  it('is false while a submission is pending', () => {
    for (const status of [
      'InCertification',
      'Certification',
      'PendingCommit',
      'CommitStarted',
      'Publishing',
      'PreProcessing',
      'Release'
    ]) {
      expect(submissionIdle(`Status: ${status}`), status).toBe(false)
    }
  })
  it('is false for output it does not recognize, and for empty output', () => {
    expect(submissionIdle('')).toBe(false)
    expect(submissionIdle('something new')).toBe(false)
  })
})

describe('setReleaseNotes', () => {
  it('replaces only the release notes, in every listing', () => {
    const input = JSON.stringify({
      Pricing: { PriceId: 'Free' },
      Listings: {
        'en-us': { BaseListing: { Title: 'A', ReleaseNotes: 'old' } },
        'fr-fr': { BaseListing: { Title: 'B' } }
      }
    })
    expect(JSON.parse(setReleaseNotes(input, 'new'))).toEqual({
      Pricing: { PriceId: 'Free' },
      Listings: {
        'en-us': { BaseListing: { Title: 'A', ReleaseNotes: 'new' } },
        'fr-fr': { BaseListing: { Title: 'B', ReleaseNotes: 'new' } }
      }
    })
  })
  it('refuses a submission without listings', () => {
    expect(() => setReleaseNotes('{}', 'x')).toThrow('no listings')
  })
})
