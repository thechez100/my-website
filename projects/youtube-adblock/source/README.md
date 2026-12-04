# YT Quiet: a personal YouTube adblocker (Chrome / Edge / Brave)

## Install (2 minutes)
1. Copy this whole `youtube-adblock` folder somewhere permanent on your PC
   (e.g. `C:\Users\<you>\Extensions\youtube-adblock`). Chrome loads it from there, so don't delete it.
2. Open `chrome://extensions` (Edge: `edge://extensions`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and pick the folder.
5. Reload any open YouTube tabs.

To update after editing a file: hit the circular **reload** arrow on the extension's card, then refresh YouTube.

## How it works: three layers, like a goalkeeper behind two defenders
| Layer | File | What it does |
|---|---|---|
| 1. Hide | `hide.css` | CSS that hides banner ads, feed ads, sidebar promos, and overlay ads. Cheap and instant. |
| 2. Strip | `inject.js` | Runs inside YouTube's own JavaScript before the player starts. It deletes `adPlacements` / `playerAds` / `adSlots` from the video data, so the player never learns an ad exists. This is the main defense. |
| 3. Skip | `content.js` | Safety net. If an ad plays anyway, it clicks **Skip**, or mutes the ad and jumps to its end. It also restores sound afterward and closes the "ad blockers aren't allowed" popup if it appears. |

`manifest.json` just tells Chrome to run these files on youtube.com.

## Honest limits
- **YouTube changes its ad system often.** When ads start slipping through, the usual fix is a new class name in `hide.css` or a new selector in `content.js`. Open DevTools (F12), inspect the ad, and add its tag/class.
- **Manifest V3 can't do heavy network blocking** the way old uBlock Origin could, which is why this works on the page instead of blocking requests.
- If you see a brief flash of ad or a frame of black, that's layer 3 doing its job.
- Personal use only; YouTube Premium is the ad-free route that supports creators.

## Ideas to extend it (good practice)
- Add a popup with an on/off toggle (`action` + `chrome.storage`).
- Count how many ads were skipped and show it as a badge.
- Add a SponsorBlock-style skip for in-video sponsor segments.
