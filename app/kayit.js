// Kurs ve izin kayıtları — veri katmanı.
//
// ÖNİZLEME AŞAMASI: yeni başvurular yalnızca bu cihazda (localStorage) tutulur,
// hiçbir yere gönderilmez. Sistem onaylanınca denemeEkle() Apps Script servisine,
// okuma da Drive'daki tabloya bağlanacak; arayüz aynı kalacak.
import * as S from './schedule.js';

const ANAHTAR = 'asistan-panel/kurs-deneme';
export const AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function denemeKayitlari() {
  try { return JSON.parse(localStorage.getItem(ANAHTAR) || '[]'); } catch { return []; }
}
export function denemeEkle(kayit) {
  const liste = denemeKayitlari();
  liste.push(kayit);
  localStorage.setItem(ANAHTAR, JSON.stringify(liste));   // doluysa hata yukarı çıksın
}
export function denemeSil() {
  try { localStorage.removeItem(ANAHTAR); } catch { /* gizli sekme */ }
}

/** Eski yıllık izinler + deneme başvuruları tek biçimde. donus = işe döndüğü ilk gün */
export function tumKayitlar(kurs) {
  const eski = kurs.izinler.map((x, i) => ({
    id: `g${i}`, r: x.r, tur: 'yillik', ayrilis: x.from, donus: S.addDays(x.to, 1),
    durum: 'onayli', gecmis: true
  }));
  return [...eski, ...denemeKayitlari()];
}

/** Durum motorunun beklediği izin biçimi (to dahil) */
export function izinSatirlari(kayitlar) {
  return kayitlar.filter((k) => k.durum !== 'red').map((k) => ({
    r: k.r, from: k.ayrilis, to: S.addDays(k.donus, -1), type: k.tur, kurs: k.kurs || null
  }));
}

/** [bas, donus) aralığındaki mesai günü (Pzt–Cum) ve takvim günü */
export function gunSay(bas, donus) {
  let takvim = 0, mesai = 0;
  for (let d = bas; d < donus; d = S.addDays(d, 1)) { takvim++; if (!S.isWeekend(d)) mesai++; }
  return { takvim, mesai };
}

/** "7–11 Eyl 2026" · "28 Eyl – 2 Eki 2026" (iki uç da dahil) */
export function aralik(a, b) {
  const x = S.parseIso(a), y = S.parseIso(b);
  const ay = (d) => AY_KISA[d.getMonth()];
  if (a === b) return `${x.getDate()} ${ay(x)} ${x.getFullYear()}`;
  if (x.getFullYear() !== y.getFullYear()) {
    return `${x.getDate()} ${ay(x)} ${x.getFullYear()} – ${y.getDate()} ${ay(y)} ${y.getFullYear()}`;
  }
  if (x.getMonth() !== y.getMonth()) return `${x.getDate()} ${ay(x)} – ${y.getDate()} ${ay(y)} ${y.getFullYear()}`;
  return `${x.getDate()}–${y.getDate()} ${ay(x)} ${x.getFullYear()}`;
}

/** Bir yılın yıllık izin özeti (mesai günü) */
export function izinOzeti(kayitlar, r, yil, bugun, hak) {
  const liste = kayitlar
    .filter((k) => k.r === r && k.tur === 'yillik' && k.durum !== 'red' && k.ayrilis.slice(0, 4) === yil)
    .sort((a, b) => a.ayrilis.localeCompare(b.ayrilis));
  let alinan = 0, kullanilan = 0;
  for (const k of liste) {
    alinan += gunSay(k.ayrilis, k.donus).mesai;
    const yarin = S.addDays(bugun, 1);
    const son = k.donus < yarin ? k.donus : yarin;
    if (k.ayrilis < son) kullanilan += gunSay(k.ayrilis, son).mesai;
  }
  return { liste, alinan, kullanilan, planlanan: alinan - kullanilan, kalan: hak - alinan };
}

/** Bir asistanın tamamladığı ve planladığı kurslar */
export function kursDurumu(kurs, kayitlar, r, bugun) {
  const kendi = kayitlar.filter((k) => k.r === r && k.tur === 'kurs' && k.durum !== 'red');
  const tamam = new Map();
  (kurs.gecmis[r] || []).forEach((ad) => tamam.set(ad, null));          // tarihi bilinmeyen eski kayıt
  kendi.filter((k) => k.kursBit < bugun).forEach((k) => tamam.set(k.kurs, k));
  const planlanan = kendi.filter((k) => k.kursBit >= bugun).sort((a, b) => a.kursBas.localeCompare(b.kursBas));
  return { tamam, planlanan, sayi: kurs.kurslar.filter((ad) => tamam.has(ad)).length };
}
