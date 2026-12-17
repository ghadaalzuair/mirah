// Production build: copies the app into dist/, stamps the service worker with a content hash so every deploy
// refreshes caches, and generates its precache list from the actual files. No bundler or dependencies needed —
// the app ships as native ES modules.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist');
const INCLUDE = ['index.html', 'manifest.webmanifest', 'sw.js', 'src', 'assets', '_headers'];
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
const files = [];
const copy = (rel) => {
  const from = path.join(root, rel), to = path.join(out, rel), st = fs.statSync(from);
  if (st.isDirectory()) { fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(from)) copy(path.join(rel, f)); }
  else { fs.copyFileSync(from, to); files.push(rel.split(path.sep).join('/')); }
};
INCLUDE.forEach(copy);
const hash = crypto.createHash('sha256');
for (const f of files.sort()) if (f !== 'sw.js') hash.update(f).update(fs.readFileSync(path.join(out, f)));
const version = 'mirah-' + hash.digest('hex').slice(0, 12);
const shell = ['./', ...files.filter((f) => f !== 'sw.js' && f !== '_headers' && !f.endsWith('.png') || /icon-(192|512)/.test(f)).map((f) => './' + f)];
let sw = fs.readFileSync(path.join(out, 'sw.js'), 'utf8');
sw = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`).replace(/const SHELL = \[[\s\S]*?\];/, `const SHELL = ${JSON.stringify(shell)};`);
fs.writeFileSync(path.join(out, 'sw.js'), sw);
const bytes = files.reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0);
console.log(`Built ${files.length} files (${(bytes / 1024).toFixed(0)} KB) → dist/  cache ${version}`);
