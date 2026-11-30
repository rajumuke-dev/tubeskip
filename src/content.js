'use strict';

// Tubeskip content script: skips skippable ads, fast-forwards unskippable ones
// (pre-roll, mid-roll, post-roll) and hides static ad slots via hide.css.

const api = chrome;

const SKIP_BUTTONS = [
  '.ytp-skip-ad-button',
  '.ytp-ad-skip-button',
  '.ytp-ad-skip-button-modern',
  '.ytp-ad-skip-button-slot button',
  '.ytm-skip-ad-button',
].join(',');

const OVERLAY_CLOSE = '.ytp-ad-overlay-close-button';
const AD_PLAYER = '.html5-video-player.ad-showing, .html5-video-player.ad-interrupting';
const TICK_MS = 200;

let enabled = true;
let restore = null; // { muted, rate } of the user's own settings, captured when an ad starts
let lastAdKey = null;

function countAd() {
  api.storage.local.get({ skipped: 0 }, ({ skipped }) => {
    api.storage.local.set({ skipped: skipped + 1 });
  });
}

function handleAd(player) {
  const video = player.querySelector('video');

  const skip = player.querySelector(SKIP_BUTTONS) || document.querySelector(SKIP_BUTTONS);
  if (skip) skip.click();

  if (!video) return;

  if (!restore) restore = { muted: video.muted, rate: video.playbackRate };
  video.muted = true;
  if (video.playbackRate < 16) video.playbackRate = 16;
  if (Number.isFinite(video.duration) && video.duration > 0 && video.currentTime < video.duration - 0.1) {
    video.currentTime = video.duration;
  }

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
}

function tick() {
  if (!enabled) return;

  const player = document.querySelector(AD_PLAYER);
  if (player) handleAd(player);
  else if (restore) restoreVideo();

  document.querySelector(OVERLAY_CLOSE)?.click();
}

function applyEnabled(value) {
  enabled = value !== false;
  document.documentElement.classList.toggle('tubeskip-off', !enabled);
  if (!enabled && restore) restoreVideo();
}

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
