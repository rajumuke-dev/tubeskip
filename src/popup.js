'use strict';

const api = chrome;
const toggle = document.getElementById('enabled');
const counter = document.getElementById('skipped');

api.storage.local.get({ enabled: true, skipped: 0 }, ({ enabled, skipped }) => {
  toggle.checked = enabled;
  counter.textContent = skipped;
});

toggle.addEventListener('change', () => api.storage.local.set({ enabled: toggle.checked }));

api.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.skipped) counter.textContent = changes.skipped.newValue;
});
