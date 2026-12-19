// Runs before the page is drawn (a blocking script in the head), so a visitor never sees the wrong
// download button flash. The stylesheet does the hiding, keyed on this attribute:
//   windows  the Microsoft Store button and the direct download's warning
//   other    Linux, Android, iPhone, iPad, ChromeOS and the rest: no download, only a note that the
//            app runs on macOS and Windows
//   (unset)  a Mac, and anyone without this script: the Mac download button
// An iPad asking for the desktop site (Safari's default) sends a Mac's user agent. What tells it
// apart from a Mac, a touch-screen one included, is the main pointer: touch on an iPad, even with a
// trackpad attached; a trackpad or mouse that can hover on a Mac.
const ua = navigator.userAgent
const matches = (query) =>
  typeof window.matchMedia !== 'function' ? true : window.matchMedia(query).matches
const touch = (navigator.maxTouchPoints || 0) > 1
let system = 'other'
if (/windows/i.test(ua) && !/windows phone/i.test(ua)) system = 'windows'
else if (/macintosh/i.test(ua) && !/iphone|ipad|ipod/i.test(ua)) {
  const finePointer = matches('(pointer: fine)') && matches('(hover: hover)')
  if (!touch || finePointer) system = 'mac'
}
if (system !== 'mac') document.documentElement.dataset.system = system
