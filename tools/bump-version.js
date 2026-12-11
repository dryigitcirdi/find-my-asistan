#!/usr/bin/env node
/**
 * sw.js içindeki VERSION numarasını bir artırır:  node tools/bump-version.js
 * Telefonlardaki çevrimdışı önbellek böyle tazelenir; veri değiştiğinde atlanırsa
 * eski veri görünmeye devam eder.
 */
const fs = require('node:fs');
const path = require('node:path');

const yol = path.join(__dirname, '..', 'sw.js');
const s = fs.readFileSync(yol, 'utf8');
const m = s.match(/const VERSION = 'asistan-panel-v(\d+)';/);
if (!m) { console.error("sw.js içinde VERSION satırı bulunamadı"); process.exit(1); }
const yeni = `asistan-panel-v${Number(m[1]) + 1}`;
fs.writeFileSync(yol, s.replace(m[0], `const VERSION = '${yeni}';`));
console.log(`sw.js: v${m[1]} → ${yeni}`);
