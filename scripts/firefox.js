'use strict';

// Builds dist/firefox from src: Firefox has no chrome.debugger, so drop the trusted Skip click
// (background.js and the debugger permission). Content script, CSS and popup are shared.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'firefox');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'src'), out, { recursive: true, filter: (p) => !path.basename(p).startsWith('.') });
fs.rmSync(path.join(out, 'background.js'));

const file = path.join(out, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
delete manifest.background;
manifest.permissions = manifest.permissions.filter((p) => p !== 'debugger');
fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
