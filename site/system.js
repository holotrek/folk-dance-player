// Runs before the page is drawn (a blocking script in the head), so a visitor never sees the wrong
// download button flash. The stylesheet does the hiding, keyed on this attribute:
//   windows  the Microsoft Store button and the direct download's warning
//   other    Linux, Android, iPhone, ChromeOS and the rest: no download, only a note that the app
//            runs on macOS and Windows
//   (unset)  a Mac, and anyone without this script: the Mac download button
// A Mac may have a touch screen, so touch doesn't count against it. The one cost: an iPad asking for
// the desktop site reports a Mac's user agent and gets the Mac button.
const ua = navigator.userAgent
let system = 'other'
if (/windows/i.test(ua) && !/windows phone/i.test(ua)) system = 'windows'
else if (/macintosh/i.test(ua) && !/iphone|ipad|ipod/i.test(ua)) system = 'mac'
if (system !== 'mac') document.documentElement.dataset.system = system
