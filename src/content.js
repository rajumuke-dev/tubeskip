'use strict';

// Tubeskip content script: mutes video ads (skippable or not, pre-roll, mid-roll, post-roll) and plays them
// at 16x so they end in a second or two, then restores the user's sound and speed. Static ad slots are hidden
// via hide.css.
//
// It never seeks the ad and never clicks Skip from the page. YouTube ignores untrusted Skip clicks and reports
// them, and untrusted seeks, as ad blocker signals; and if the ad class outlives the ad, a seek to `duration`
// lands in the user's own video and jumps it to the end, which looks like the video pausing after an ad.
// Instead, when a Skip button is showing, it asks background.js for a trusted click (Chrome only).

const api = chrome;

const OVERLAY_CLOSE = '.ytp-ad-overlay-close-button';
const AD_PLAYER = '.html5-video-player.ad-showing, .html5-video-player.ad-interrupting';
const SKIP = '.ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button';
const TICK_MS = 200;
const TOP = window === window.top;

let enabled = true;
let restore = null; // { muted, rate } of the user's own settings, captured when an ad starts
let lastAdKey = null;
let skipAskedFor = null; // ad key we last asked a Skip click for, so each ad gets one attempt

// Centre of a Skip button the user could click right now, or null if it is hidden, disabled or covered.
function skipPoint() {
  for (const el of document.querySelectorAll(SKIP)) {
    const r = el.getBoundingClientRect();
    if (el.disabled || r.width < 1 || r.height < 1) continue;
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (el.contains(document.elementFromPoint(x, y))) return { x, y };
  }
  return null;
}

function requestSkip() {
  const point = skipPoint();
  if (!point || skipAskedFor === lastAdKey) return;
  skipAskedFor = lastAdKey;
  api.runtime.sendMessage({ type: 'tubeskip-skip' }).catch(() => {});
}

function countAd() {
  api.storage.local.get({ skipped: 0 }, ({ skipped }) => {
    api.storage.local.set({ skipped: skipped + 1 });
  });
}

function handleAd(player) {
  const video = player.querySelector('video');
  if (!video) return;

  if (!restore) restore = { muted: video.muted, rate: video.playbackRate };
  video.muted = true;
  if (video.playbackRate < 16) video.playbackRate = 16;

  const key = `${video.currentSrc}|${video.duration}`;
  if (key !== lastAdKey && Number.isFinite(video.duration)) {
    lastAdKey = key;
    countAd();
  }
}

function restoreVideo() {
  const video = document.querySelector('.html5-video-player video');
  if (video && restore) {
    video.muted = restore.muted;
    video.playbackRate = restore.rate;
  }
  restore = null;
  lastAdKey = null;
  skipAskedFor = null;
}

function tick() {
  if (!enabled) return;

  const player = document.querySelector(AD_PLAYER);
  if (player) {
    handleAd(player);
    if (TOP) requestSkip();
  } else if (restore) restoreVideo();

  document.querySelector(OVERLAY_CLOSE)?.click();
}

function applyEnabled(value) {
  enabled = value !== false;
  document.documentElement.classList.toggle('tubeskip-off', !enabled);
  if (!enabled && restore) restoreVideo();
}

api.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== 'tubeskip-locate' || !TOP) return;
  const point = enabled && document.querySelector(AD_PLAYER) && skipPoint();
  reply(point ? { x: point.x, y: point.y } : null);
});

api.storage.local.get({ enabled: true }, ({ enabled: value }) => applyEnabled(value));
api.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.enabled) applyEnabled(changes.enabled.newValue);
});

// React as soon as the player class, Skip button or ad duration changes; the interval is a fallback.
// Only changes inside the player run tick, so the rest of YouTube's DOM churn stays cheap.
new MutationObserver((records) => {
  if (records.some((r) => r.target.closest?.('.html5-video-player'))) tick();
}).observe(document.documentElement, {
  subtree: true, childList: true, attributes: true, attributeFilter: ['class'],
});
for (const type of ['loadedmetadata', 'durationchange']) document.addEventListener(type, tick, true);
setInterval(tick, TICK_MS);
