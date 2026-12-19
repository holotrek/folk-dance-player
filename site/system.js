// Runs before the page is drawn (a blocking script in the head), so a visitor never sees the wrong
// download button flash. The stylesheet does the hiding, keyed on this attribute:
//   windows  the Microsoft Store button and the direct download's warning
//   other    Linux, Android, iPhone, iPad and the rest: no download, only a note that the app
//            runs on macOS and Windows
//   (unset)  a Mac, and anyone without this script: the Mac download button
// An iPad asks for desktop sites with a Mac's user agent, so a "Mac" with a touch screen is not one.
const ua = navigator.userAgent
const touch = (navigator.maxTouchPoints || 0) > 1
let system = 'other'
if (/windows/i.test(ua) && !/windows phone/i.test(ua)) system = 'windows'
else if (/macintosh/i.test(ua) && !touch && !/iphone|ipad|ipod/i.test(ua)) system = 'mac'
if (system !== 'mac') document.documentElement.dataset.system = system
