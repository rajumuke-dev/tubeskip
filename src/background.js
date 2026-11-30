'use strict';

// Clicks YouTube's Skip button with a real (trusted) mouse click through the Chrome DevTools Protocol.
// YouTube ignores script clicks on Skip, and its post-ad card waits on a wall-clock timer that 16x speed cannot
// shorten, so a trusted click is the only way to end it early. Chrome shows a "started debugging" bar while
// attached; we attach only for the click and detach straight away. Browsers without chrome.debugger (Firefox)
// never get here and keep the mute + 16x behaviour. Approach after github.com/ZainnQureshii/yt-skip (MIT).

const busy = new Set(); // tab IDs with a click in flight

function send(target, method, params) {
  return chrome.debugger.sendCommand(target, method, params);
}

// The content script reports the button's centre, or null if it is gone, hidden or covered.
function locate(tabId) {
  return chrome.tabs.sendMessage(tabId, { type: 'tubeskip-locate' }, { frameId: 0 }).catch(() => null);
}

async function trustedClick(tabId) {
  const target = { tabId };
  await chrome.debugger.attach(target, '1.3');
  try {
    await locate(tabId); // first answer can be stale: the debugging bar may resize the page as we attach
    await new Promise((r) => setTimeout(r, 150));
    const point = await locate(tabId);
    if (!point) return;
    const base = { x: point.x, y: point.y, button: 'left', clickCount: 1 };
    await send(target, 'Input.dispatchMouseEvent', { ...base, type: 'mouseMoved', button: 'none', clickCount: 0 });
    await send(target, 'Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
    await send(target, 'Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
  } finally {
    await chrome.debugger.detach(target).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  const tabId = sender.tab?.id;
  if (msg?.type !== 'tubeskip-skip' || sender.frameId !== 0 || tabId === undefined || busy.has(tabId)) return;
  busy.add(tabId);
  // Attach fails when DevTools is already open on the tab; then the ad simply plays out muted at 16x.
  trustedClick(tabId).catch(() => {}).finally(() => busy.delete(tabId));
});
