#!/usr/bin/env node
/**
 * Yıllık izinleri okur (Rotasyon Takvimi > "Yıllık izin" sayfası).
 *   node tools/import-leaves.js <izin.json|izin.md> [--dry] [--force]
 *
 * Girdi, ikisinden biri:
 *   · JSON (tercih edilen): Google Sheets get_values çıktısı, satır dizisi
 *       [["Asistan ismi-soyismi","İzin tarihleri"],["Müge Kıraç","7-11.09.2026","17-18.09.2026"], ...]
 *     (doğrudan { "values": [...] } da olur)
 *   · Eski Drive markdown tablosu: | Müge Kıraç | 7-11.09.2026 |
 *     Drive'ın metin çıktısı tabloyu yarım veriyor, bu yüzden JSON kullanılmalı.
 *
 * VERİ KAYBI KORUMASI: yeni liste eskisinin %60'ından küçükse (eski en az 5 kayıtsa)
 * hiçbir şey yazılmaz, çıkış kodu 2 olur. Kaynak gerçekten böyleyse --force kullan.
 */
const fs = require('node:fs');
const path = require('node:path');

const RESIDENTS = {
  tky: ['tahir', 'koray', 'yozgatl'], mk: ['müge', 'muge', 'kıraç', 'kirac'],
  ma: ['metehan', 'metahan', 'akdağ', 'akdag'], moc: ['oğuz', 'oguz', 'çolak', 'colak'],
  ty: ['tarık', 'tarik', 'yılmaz', 'yilmaz'], ce: ['can eser', 'eser']
};
const norm = (s) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim();
const warnings = [];

function matchResident(cell) {
  const n = norm(cell.replace(/\\?\[merged\\?\]/g, ''));
  let best = null, score = 0;
  for (const [id, keys] of Object.entries(RESIDENTS)) {
    const k = keys.filter((x) => n.includes(x)).length;
    if (k > score) { best = id; score = k; }
  }
  return score ? best : null;
}

const iso = (d, m, y) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** "7-11.09.2026" · "12-16.10.2026" · "1.10.2026-5.10.2026" · "3.11.2026" */
function parseRange(raw) {
  const s = String(raw).trim();
  if (!s) return null;

  // gün-gün.ay.yıl
  let m = s.match(/^(\d{1,2})\s*-\s*(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{2,4})$/);
  if (m) {
    let [, d1, d2, mo, y] = m.map(Number);
    if (y < 100) y += 2000;
    return { from: iso(d1, mo, y), to: iso(d2, mo, y) };
  }
  // tam tarih - tam tarih
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})\s*-\s*(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (m) {
    let [, d1, m1, y1, d2, m2, y2] = m.map(Number);
    if (y1 < 100) y1 += 2000; if (y2 < 100) y2 += 2000;
    return { from: iso(d1, m1, y1), to: iso(d2, m2, y2) };
  }
  // tek gün
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/);
  if (m) {
    let [, d, mo, y] = m.map(Number);
    if (y < 100) y += 2000;
    return { from: iso(d, mo, y), to: iso(d, mo, y) };
  }
  warnings.push(`okunamayan izin aralığı: "${s}"`);
  return null;
}

const kaynak = process.argv[2];
if (!kaynak) { console.error('Kullanım: node tools/import-leaves.js <izin.json|izin.md> [--dry] [--force]'); process.exit(1); }
const ham = fs.readFileSync(kaynak, 'utf8');

/** Her satır = hücre dizisi (ilk hücre asistan adı, kalanı izin aralıkları) */
let satirlar;
if (/\.json$/i.test(kaynak) || ham.trim().startsWith('[') || ham.trim().startsWith('{')) {
  const j = JSON.parse(ham);
  satirlar = (Array.isArray(j) ? j : (j.values || []))
    .map((r) => (r || []).map((c) => String(c == null ? '' : c).trim()));
} else {
  satirlar = ham.split('\n').filter((l) => l.trim().startsWith('|'))
    .map((line) => line.split('|').slice(1, -1).map((c) => c.replace(/\\?\[merged\\?\]/g, '').trim()));
}

const leaves = [];
for (const cells of satirlar) {
  const id = matchResident(cells[0] || '');
  if (!id) continue;
  for (const cell of cells.slice(1)) {
    for (const part of cell.split(/[,;]/)) {
      const r = parseRange(part);
      if (r) leaves.push({ r: id, from: r.from, to: r.to, type: 'yillik' });
    }
  }
}

const uniq = [...new Map(leaves.map((l) => [`${l.r}|${l.from}|${l.to}`, l])).values()]
  .sort((a, b) => a.from.localeCompare(b.from));
console.log(`yıllık izin: ${uniq.length} kayıt`);
uniq.forEach((l) => console.log(`  ${l.r}  ${l.from} → ${l.to}`));
if (warnings.length) { console.log('\nuyarılar:'); [...new Set(warnings)].forEach((w) => console.log('  · ' + w)); }

const target = path.join(__dirname, '..', 'data', 'schedule.json');
const db = JSON.parse(fs.readFileSync(target, 'utf8'));

/* ---- eski veriyle fark ve veri kaybı koruması ---- */
const eski = db.leaves || [];
const anahtar = (l) => `${l.r}|${l.from}|${l.to}`;
const eskiSet = new Set(eski.map(anahtar)), yeniSet = new Set(uniq.map(anahtar));
const eklenen = uniq.filter((l) => !eskiSet.has(anahtar(l)));
const silinen = eski.filter((l) => !yeniSet.has(anahtar(l)));
console.log(`\neski: ${eski.length} · yeni: ${uniq.length} · eklenen: ${eklenen.length} · silinen: ${silinen.length}`);
eklenen.forEach((l) => console.log(`  + ${l.r}  ${l.from} → ${l.to}`));
silinen.forEach((l) => console.log(`  − ${l.r}  ${l.from} → ${l.to}`));
if (eski.length >= 5 && uniq.length < eski.length * 0.6 && !process.argv.includes('--force')) {
  console.error(`\nKORUMA: yeni liste eskisinden belirgin küçük (${eski.length} → ${uniq.length}), hiçbir şey yazılmadı.`);
  console.error('Kaynak gerçekten böyleyse --force ile yeniden çalıştır.');
  process.exit(2);
}

if (process.argv.includes('--dry')) process.exit(0);
db.leaves = uniq;
fs.writeFileSync(target, JSON.stringify(db, null, 2));
console.log('\ndata/schedule.json güncellendi');
