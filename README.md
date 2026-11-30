# ⏭️ tubeskip

[![CI](https://github.com/rajumuke-dev/tubeskip/actions/workflows/ci.yml/badge.svg)](https://github.com/rajumuke-dev/tubeskip/actions/workflows/ci.yml)
![Manifest V3](https://img.shields.io/badge/manifest-v3-blue)
![Chrome | Edge | Brave | Firefox](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge%20%7C%20Brave%20%7C%20Firefox-orange)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/rajumuke-dev/tubeskip?style=social)](https://github.com/rajumuke-dev/tubeskip/stargazers)

**A tiny browser extension that gets you past YouTube ads: skippable, unskippable, before the video, in the middle, and the banners around it.**

About 100 lines of plain JavaScript. No dependencies, no network requests, no tracking, one permission (`storage`).

![tubeskip skipping an unskippable ad and hiding banner ads](docs/demo.gif)

<sub>Recorded in Chromium with the real extension loaded, on a mock YouTube page (like the one the tests use), not on youtube.com. Tubeskip starts off, then is switched on.</sub>

## What it does

| Ad type | What tubeskip does |
|---|---|
| Video ad, skippable or not (pre-roll, mid-roll, post-roll) | Mutes it and plays it at 16×, so a 30-second ad ends in about 2 seconds |
| Overlay / image ad on the player | Hides it and clicks its close button |
| Masthead, home feed, sidebar and search ad slots | Hidden with CSS |
| Your own video | Mute state and playback speed are restored when the ad ends |

It works on `www.youtube.com`, `m.youtube.com`, `music.youtube.com` and embedded `youtube-nocookie.com` players.
The popup has an on/off switch and an "ads skipped" counter.

## How it works

YouTube adds an `ad-showing` class to the player while an ad plays. `src/content.js` checks for it as soon as
anything inside the player changes or the ad's length is known, and every 200 ms as a fallback:

1. mute the ad and set `playbackRate = 16`,
2. when the class goes away, put your mute state and speed back.

It never seeks the ad and never clicks Skip. YouTube ignores script clicks on Skip (they are not "trusted") and,
like script seeks, treats them as an ad-blocker signal. A seek to the ad's end could also land in your own video
if the `ad-showing` class lingers for a moment, jumping it to the end so it looks paused. This follows
[yt-skip](https://github.com/ZainnQureshii/yt-skip)'s design notes, which measured both on the live player.

`src/hide.css` hides static ad slots. It does not block requests, so it does not trigger YouTube's ad-blocker warning the way network blocking can.

## Install

**Chrome, Edge, Brave, Opera** (load unpacked):

1. Download or clone this repository.
2. Open `chrome://extensions`, turn on **Developer mode**.
3. Click **Load unpacked** and pick the `src` folder.

**Firefox 140+**:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and pick `src/manifest.json`.

## Development

```bash
npm install
npx playwright install chromium
npm test        # loads the real extension into Chromium against a fake YouTube page
npm run zip     # tubeskip.zip for store upload
```

The tests check that an ad is muted and sped up without any seek or Skip click, ad slots are hidden,
your video settings come back afterwards, and the popup switch turns everything off.

YouTube changes its markup often. If an ad gets through, open an issue with the page URL and the
ad's element (right-click → Inspect), or send a pull request adding the selector to `src/content.js` or `src/hide.css`.

## Related projects

- [uBlock Origin](https://github.com/gorhill/uBlock): full content blocker; use it if you want network-level blocking everywhere.
- [SponsorBlock](https://github.com/ajayyy/SponsorBlock): skips sponsor segments *inside* videos, which tubeskip does not do. The two work well together.

## Disclaimer

Skipping ads may conflict with YouTube's Terms of Service, and ads pay creators. Consider
[YouTube Premium](https://www.youtube.com/premium) or supporting creators directly. Not affiliated with YouTube or Google.

Built with help from GitHub Copilot.

## License

[MIT](LICENSE)
