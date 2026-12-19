# site/

The one-page site for [folkdanceplayer.com](https://folkdanceplayer.com): plain HTML, CSS and one
small script (`main.js`). It is not part of the Electron app and is never packaged into it
(`electron-builder.yml` packs only `out/`).

## Try it

```bash
python3 -m http.server 8765 -d site
```

Then open http://localhost:8765. The download buttons point at the latest release's page until
`main.js` has read the release from GitHub, and stay there if that fails.

## Search engines and Windows visitors

`index.html` carries the title, description, canonical link, social tags and `SoftwareApplication`
structured data; `robots.txt` and `sitemap.xml` sit beside it (update the sitemap's `lastmod` when the
page changes). What a visitor sees depends on their system: `system.js` (a blocking script in the head)
marks the page `windows` or `other`, and `style.css` swaps the buttons. A Mac (and anyone without the
script) gets the Mac download button. Windows gets the Microsoft Store button, and a "Download outside
the Store" link that opens a warning about the unsigned installer before the `.exe` link. Everyone
else (Linux, Android, iPhone, iPad, ChromeOS) gets no download, only a note that the app runs on macOS
and Windows. An iPad asking for the desktop site sends a Mac user agent; it is told from a Mac (a touch-screen one included) by its main pointer, touch on the iPad and a trackpad that can hover on a Mac (`(pointer: fine)` and `(hover: hover)`). Anything marked
`data-mac-only` (the Apple Music sync feature and the install steps) is hidden unless on a Mac.

## Hosting

Azure Static Web Apps (free tier). The `Deploy Site` workflow publishes `site/` when it changes on
`main`.

Previews: a pull request that changes `site/` gets its own address on the same Static Web App
(`Preview Site` workflow; the action comments it on the pull request, and it is removed when the
pull request closes). It is the real hosting, so `staticwebapp.config.json` (headers, the content
security policy, routes) applies as it will in production. The free plan keeps three previews at a
time. Only branches of this repository get one: a fork's pull request can't read the token.

One-time setup:

1. In the Azure portal, create a **Static Web App** (Free plan, deployment source **Other**).
2. Copy its deployment token into the repository secret `AZURE_STATIC_WEB_APPS_API_TOKEN`.
3. Add the custom domain (see below), then run **Deploy Site** from the Actions tab once.

Domain: `folkdanceplayer.com` is registered at GoDaddy. Static Web Apps needs a CNAME, which DNS
doesn't allow on a bare domain, so the nameservers point to an **Azure DNS** zone and the bare domain
is added as the app's custom domain. Registration stays at GoDaddy.

The zone `folkdanceplayer.com` is in the same resource group as the app, with:

- the four Azure nameservers set at GoDaddy (Domain → DNS → Nameservers → custom);
- a TXT record at `@` holding the app's validation token, created by
  `az staticwebapp hostname set --hostname folkdanceplayer.com --validation-method dns-txt-token`
  (`hostname show` prints the token);
- an **alias A record** at `@` pointing at the Static Web App resource (an alias, because the
  bare domain can't be a CNAME);
- a CNAME `www` to the app's `*.azurestaticapps.net` name, and `www.folkdanceplayer.com` added as a
  second custom domain.

Azure issues the HTTPS certificates itself. The bare domain can show a generic Microsoft
certificate for up to about fifteen minutes while its status is "Adding".

## Screenshots

The screenshots are 2× captures of the app in dark mode (a 1440×900 window), in `images/`.
Two features show a magnified circle over a screenshot; `scripts/make-site-lens.mts` draws those as
inline SVG between the `<!-- lens:NAME -->` markers in `index.html`. To change one, edit its entry
in that script and run `node scripts/make-site-lens.mts`. The other screenshots are plain
`<img>`s (cropped to the part their section is about).
