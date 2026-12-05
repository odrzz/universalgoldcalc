// dex_editor.js
// Runs the Universal Gold Dex on your PC with saving turned on: every change you make on the Splits tab
// (order, labels, items, new trainers, trainer/encounter edits) is written straight to src/dex/splits.js.
// Run update.ps1 afterwards to publish. Start it with "Dex Editor.cmd" in the calc folder, or:
//   node tools/dex_editor.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = 8790;
const root = path.resolve(__dirname, '..');
const dexDir = path.join(root, 'src', 'dex');
const layoutFile = path.join(dexDir, 'splits.js');
const backupDir = path.join(root, 'tools', 'splits_backups');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.json': 'application/json' };

let backedUp = false;
function backupOnce() {
  if (backedUp || !fs.existsSync(layoutFile)) return;
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  fs.copyFileSync(layoutFile, path.join(backupDir, `splits_${stamp}.js`));
  // keep the 20 newest backups
  const old = fs.readdirSync(backupDir).filter((f) => /^splits_.*\.js$/.test(f)).sort().reverse().slice(20);
  old.forEach((f) => { try { fs.unlinkSync(path.join(backupDir, f)); } catch (e) {} });
  backedUp = true;
}

function gameDir() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'update_config.json'), 'utf8').replace(/^﻿/, '')).Game; } catch (e) { return null; }
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/__editor') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}'); return; }
  if (url === '/__save' && req.method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 20e6) req.destroy(); });
    req.on('end', () => {
      try {
        const layout = JSON.parse(body);
        if (!layout || !layout.splits) throw new Error('not a splits layout');
        backupOnce();
        fs.writeFileSync(layoutFile, '// Universal Gold Dex splits layout. Edited in the dex (Dex Editor.cmd saves it); keep it in the repo.\n' +
          'window.UGSPLITS = ' + JSON.stringify(layout, null, 1) + ';\n');
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{"ok":true}');
      } catch (e) { res.writeHead(400); res.end(JSON.stringify({ ok: false, error: e.message })); }
    });
    return;
  }
  if (url === '/__rebuild' && req.method === 'POST') {
    const g = gameDir();
    if (!g) { res.writeHead(400); res.end('{"ok":false,"error":"Game folder unknown: run update.ps1 once first."}'); return; }
    const p = spawn(process.execPath, [path.join(__dirname, 'build_dex.js'), g], { cwd: root });
    let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => { res.writeHead(code ? 500 : 200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: !code, out })); });
    return;
  }
  let file = path.join(dexDir, url === '/' ? 'index.html' : url);
  if (!file.startsWith(dexDir)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
});
server.listen(PORT, '127.0.0.1', () => {
  const u = `http://localhost:${PORT}/#split:1`;
  console.log(`Universal Gold Dex editor: ${u}\nEdits on the Splits tab save to src/dex/splits.js. Close this window to stop.`);
  const opener = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  try { spawn(opener[0], opener[1], { detached: true, stdio: 'ignore' }).unref(); } catch (e) {}
});
