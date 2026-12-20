import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string): string => readFileSync(`site/${file}`, 'utf8')
const html = read('index.html')

// Runs the page's blocking script against a fake page, as a browser with this user agent would.
interface Device {
  maxTouchPoints?: number
  finePointer?: boolean // the primary pointer is a mouse or trackpad
  hover?: boolean // the primary input can hover
}

function systemOf(userAgent: string, device: Device = {}): string | undefined {
  const { maxTouchPoints = 0, finePointer = true, hover = true } = device
  const root = { dataset: {} as Record<string, string> }
  const matchMedia = (query: string): { matches: boolean } => ({
    matches: query.includes('pointer: fine')
      ? finePointer
      : query.includes('hover: hover')
        ? hover
        : false
  })
  new Function('document', 'navigator', 'window', read('system.js'))(
    { documentElement: root },
    { userAgent, maxTouchPoints },
    { matchMedia }
  )
  return root.dataset['system']
}

describe('the visitor’s system', () => {
  it('is marked on the page for Windows, which gets the Microsoft Store button', () => {
    expect(
      systemOf(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36'
      )
    ).toBe('windows')
  })

  it('is not marked for a Mac, which keeps the Mac download button', () => {
    expect(
      systemOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15')
    ).toBeUndefined()
  })

  it('is "other" for everything else: Linux, Android, iPhone, iPad, ChromeOS, Windows Phone', () => {
    for (const ua of [
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36',
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36',
      'Mozilla/5.0 (Windows Phone 10.0; Android 6.0.1) AppleWebKit/537.36 Mobile Safari/537.36 Edge/15'
    ]) {
      expect(systemOf(ua), ua).toBe('other')
    }
  })

  it('treats a Mac with a touch screen as a Mac: its trackpad is the main pointer', () => {
    expect(
      systemOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', {
        maxTouchPoints: 10,
        finePointer: true,
        hover: true
      })
    ).toBeUndefined()
  })

  it('treats an iPad asking for the desktop site as "other": touch is its main pointer, even with a trackpad', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'
    expect(systemOf(mac, { maxTouchPoints: 5, finePointer: false, hover: false })).toBe('other')
    expect(systemOf(mac, { maxTouchPoints: 5, finePointer: false, hover: true })).toBe('other')
    expect(systemOf(mac, { maxTouchPoints: 5, finePointer: true, hover: false })).toBe('other')
  })

  it('does not look at the pointer for a Mac without touch, or when matchMedia is missing', () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'
    expect(systemOf(mac, { finePointer: false, hover: false })).toBeUndefined()
    const root = { dataset: {} as Record<string, string> }
    new Function('document', 'navigator', 'window', read('system.js'))(
      { documentElement: root },
      { userAgent: mac, maxTouchPoints: 5 },
      {}
    )
    expect(root.dataset['system']).toBeUndefined()
  })

  it('loads before the page is drawn (a blocking script in the head), so the button never flashes', () => {
    const head = html.slice(0, html.indexOf('</head>'))
    expect(head).toMatch(/<script src="system\.js"><\/script>/)
  })

  it('swaps the download call to action: Store for Windows, a note for everyone else', () => {
    const css = read('style.css')
    expect(css).toMatch(
      /\[data-system='windows'\] \.cta,\s*\[data-system='other'\] \.cta\s*\{\s*display: none/
    )
    expect(css).toMatch(/\[data-system='windows'\] \.windows-get\s*\{\s*display: block/)
    expect(css).toMatch(/\[data-system='other'\] \.system-note\s*\{\s*display: block/)
    expect(html.match(/data-windows-get/g)).toHaveLength(2)
    expect(html.match(/data-other-note/g)).toHaveLength(2)
    expect(read('main.js')).not.toMatch(/navigator|data-other-note/)
  })

  it('says the app runs on macOS and Windows only, to everyone else', () => {
    const notes = html.match(/<p class="system-note"[^>]*>[\s\S]*?<\/p>/g) ?? []
    expect(notes).toHaveLength(2)
    for (const note of notes) expect(note).toMatch(/macOS and Windows only/)
  })
})

describe('Mac-only content', () => {
  it('is hidden from everyone but Mac visitors: the Apple Music sync feature and the install steps', () => {
    expect(read('style.css')).toMatch(
      /\[data-system='windows'\] \[data-mac-only\],\s*\[data-system='other'\] \[data-mac-only\]\s*\{\s*display: none/
    )
    const marked = html.match(/<[^>]*data-mac-only[^>]*>/g) ?? []
    expect(marked).toHaveLength(2)
    expect(marked.some((tag) => tag.startsWith('<article'))).toBe(true)
    expect(marked.some((tag) => tag.startsWith('<ol'))).toBe(true)
    // The marked article is the Apple Music one, not another feature.
    const after = html.slice(html.indexOf('<article class="feature stack" data-mac-only>'))
    expect(after.slice(0, after.indexOf('</article>'))).toContain('Your Apple Music library')
  })
})

describe('what search engines read', () => {
  it('has a title and a description that say what the app is', () => {
    expect(html).toMatch(/<title>[^<]*music player for folk dance organizers/i)
    expect(html).toMatch(/name="description"\s+content="[^"]*music player[^"]*folk dance/i)
  })

  it('names its one address', () => {
    expect(html).toContain('<link rel="canonical" href="https://folkdanceplayer.com/" />')
    expect(html).toContain('property="og:url" content="https://folkdanceplayer.com/"')
    expect(html).toContain('property="og:type" content="website"')
  })

  it('describes the app as structured data that parses', () => {
    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)
    expect(match).not.toBeNull()
    const data = JSON.parse(match![1])
    expect(data).toMatchObject({
      '@type': 'SoftwareApplication',
      name: 'Folk Dance Player',
      url: 'https://folkdanceplayer.com/',
      license: 'https://opensource.org/license/mit',
      offers: { price: '0' }
    })
    expect(data.sameAs).toContain('https://github.com/holotrek/folk-dance-player')
  })

  it('has a robots.txt that points to the sitemap, and a sitemap that lists the page', () => {
    expect(read('robots.txt')).toMatch(/Sitemap: https:\/\/folkdanceplayer\.com\/sitemap\.xml/)
    expect(read('sitemap.xml')).toContain('<loc>https://folkdanceplayer.com/</loc>')
  })
})
