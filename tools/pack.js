/* node tools/pack.js : writes play/ (index.html, game.js, sprites.js), the whole game in three files, for hosts where a folder of 270 pictures is unwieldy. */
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.join(root, 'play');
fs.mkdirSync(out, { recursive: true });
const man = JSON.parse(fs.readFileSync(path.join(root, 'assets/sprites/manifest.json'), 'utf8')), files = {};
for (const k in man) { const f = man[k].file; if (!files[f]) files[f] = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'assets/sprites', f)).toString('base64'); }
fs.writeFileSync(path.join(out, 'sprites.js'), 'window.EV_PACK = ' + JSON.stringify({ manifest: man, files }) + ';\n');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), js = '';
html = html.replace(/<script src="src\/(\w+)\.js"><\/script>\n?/g, (m, n) => { js += fs.readFileSync(path.join(root, 'src', n + '.js'), 'utf8') + '\n'; return ''; });
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + fs.readFileSync(path.join(root, 'style.css'), 'utf8') + '</style>');
html = html.replace('</body>', '<script src="sprites.js"></script>\n<script src="game.js"></script>\n</body>');
fs.writeFileSync(path.join(out, 'game.js'), js); fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('play/: index.html ' + html.length + ', game.js ' + js.length + ', sprites.js ' + fs.statSync(path.join(out, 'sprites.js')).size);
