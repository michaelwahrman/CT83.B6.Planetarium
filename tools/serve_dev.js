/* © 2026 Michael Wahrman. All rights reserved.
 * Disclaimer: These mini-applications are sketches, not final or well-tested code. They are intended to be finger exercises to judge the utility of AI coding for a variety of real-time and/or animated applications. Because some of them are at least somewhat entertaining, I make them available in order to increase the perceived well-being of my fellow biped mammals. Use with caution. Remember that you get what you pay for, generally speaking. No fitness for purpose is implied. Comments, hopefully complements, can be sent to michael.wahrman@gmail.com. Tips are gratefully accepted.
 */
// Development server for CT83.A20.Zeiss: serves the folder and lets the page save images into images/.
// Not needed to run the app (open index.html directly). Usage: node tools/serve_dev.js [port]
// (c) 2026 Michael Wahrman. All rights reserved.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), PORT = +process.argv[2] || 8843;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.md': 'text/plain', '.txt': 'text/plain', '.css': 'text/css' };
http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (req.method === 'POST' && url.startsWith('/save/')) {
    const name = path.basename(url.slice(6)).replace(/[^\w.\-]/g, '_');
    if (!/\.(png|jpg|json)$/.test(name)) { res.writeHead(400); return res.end('bad name'); }
    const chunks = []; req.on('data', c => chunks.push(c));
    if (name.endsWith('.json')) { req.on('end', () => { fs.mkdirSync(path.join(ROOT, 'qa'), { recursive: true }); fs.writeFileSync(path.join(ROOT, 'qa', name), Buffer.concat(chunks)); res.end('saved qa/' + name); }); return; }   // CT83: check results
    req.on('end', () => { const b64 = Buffer.concat(chunks).toString().replace(/^data:image\/\w+;base64,/, ''); fs.writeFileSync(path.join(ROOT, 'images', name), Buffer.from(b64, 'base64')); res.end('saved ' + name); });
    return;
  }
  const p = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log('serving on http://127.0.0.1:' + PORT));
