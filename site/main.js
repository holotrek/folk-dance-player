// The page works without this script: the download buttons already link to the latest release's
// page. This points them straight at the .dmg and shows the version. (Windows visitors get the
// Microsoft Store button instead: system.js marks the page and the stylesheet swaps them. Their
// "Download outside the Store" link opens a warning first; the .exe link is inside it.)
const REPO = 'holotrek/folk-dance-player'
const CACHE_KEY = 'fdp-latest-release'
const CACHE_MS = 10 * 60 * 1000

function readCache() {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY))
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.release
  } catch {
    // Storage can be unavailable; just ask GitHub.
  }
  return null
}

function writeCache(release) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), release }))
  } catch {
    // Not worth failing over.
  }
}

async function latestRelease() {
  const cached = readCache()
  if (cached) return cached
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' }
  })
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
  const data = await response.json()
  const dmg = data.assets.find((asset) => asset.name.endsWith('.dmg'))
  if (!dmg) throw new Error('The latest release has no .dmg')
  const exe = data.assets.find((asset) => asset.name.endsWith('.exe'))
  const release = {
    version: String(data.tag_name).replace(/^v/, ''),
    url: dmg.browser_download_url,
    exeUrl: exe?.browser_download_url ?? null
  }
  writeCache(release)
  return release
}

latestRelease()
  .then(({ version, url, exeUrl }) => {
    for (const link of document.querySelectorAll('[data-download]')) link.href = url
    if (exeUrl) {
      for (const link of document.querySelectorAll('[data-download-exe]')) link.href = exeUrl
    }
    for (const line of document.querySelectorAll('[data-version-line]')) {
      line.textContent = `Version ${version}`
      line.hidden = false
    }
  })
  .catch(() => {
    // The buttons keep linking to the Releases page.
  })

// "Download outside the Store" opens a warning about the unsigned installer first. Without this
// script (or without <dialog>), the link goes to the latest release's page.
const dialog = document.getElementById('direct-dialog')
if (dialog && typeof dialog.showModal === 'function') {
  for (const link of document.querySelectorAll('[data-direct-open]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault()
      dialog.showModal()
    })
  }
  for (const button of dialog.querySelectorAll('[data-direct-close]')) {
    button.addEventListener('click', () => dialog.close())
  }
  // A click on the dimmed area outside the box closes it.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
}
