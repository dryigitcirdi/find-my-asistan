// Kurs, toplantı ve izin kayıtları — veri katmanı.
//
// ÖNİZLEME AŞAMASI: yeni başvurular yalnızca bu cihazda (localStorage) tutulur,
// hiçbir yere gönderilmez. Sistem onaylanınca denemeEkle/denemeGuncelle Apps Script
// servisine, okuma da Drive'daki tabloya bağlanacak; arayüz aynı kalacak.
//
// KURALLAR
// - Yıllık izin: yılda 14 gün (iş günü olarak 10) = yazın 5 + kışın 5 gün, bölünmez.
//   Olağan dışı durumda bölünebilir: gerekçe + onay ister.
// - HER başvuru (izin, kurs, toplantı) üç onay ister: Özer, Yiğit, Serkan. Onaylanmayan
//   başvuru panele ve sayımlara girmez. Biri reddederse reddedilir.
// - Resmi izin belgesi: kurs ve izinde başvuruda zorunlu, toplantıda onaydan sonra eklenir.
// - Kurs ve toplantıda sertifika durumu ve sorumlu hoca zorunlu; izinde hoca isteğe bağlı.
import * as S from './schedule.js';

const ANAHTAR = 'asistan-panel/kurs-deneme';
export const AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

export function denemeKayitlari() {
  try {
    // "Kongre" türünün adı "toplantı" oldu; eski deneme kayıtları kaybolmasın
    return JSON.parse(localStorage.getItem(ANAHTAR) || '[]')
      .map((k) => (k.tur === 'kongre' ? { ...k, tur: 'toplanti' } : k));
  } catch { return []; }
}
function yaz(liste) {
  localStorage.setItem(ANAHTAR, JSON.stringify(liste));   // doluysa hata yukarı çıksın
}
export function denemeEkle(kayit) { yaz([...denemeKayitlari(), kayit]); }
export function denemeGuncelle(id, degisim) {
  yaz(denemeKayitlari().map((k) => (k.id === id ? { ...k, ...degisim } : k)));
}
export function denemeSil() {
  try { localStorage.removeItem(ANAHTAR); } catch { /* gizli sekme */ }
}

/* ---------------- Onay ---------------- */

/** Eski tablodan gelen kayıtlar hariç her başvuru onay ister */
export const onayGerekir = (k) => !k.gecmis;

/** 'bekliyor' · 'onayli' · 'red' · (onay gerektirmeyenlerde kendi durumu) */
export function onayDurumu(k, onaylayanlar) {
  if (!onayGerekir(k)) return k.durum;
  const o = k.onaylar || {};
  if (onaylayanlar.some((x) => o[x.id] === 'red')) return 'red';
  if (onaylayanlar.every((x) => o[x.id] === 'onay')) return 'onayli';
  return 'bekliyor';
}

/** Panele ve sayımlara giren kayıtlar: yalnız onaylananlar */
export function gecerli(k, onaylayanlar) {
  return onayDurumu(k, onaylayanlar) === 'onayli';
}

/** Önizleme: onayı taklit et (boş → onay → red → boş) */
export function onayDondur(id, kim) {
  const k = denemeKayitlari().find((x) => x.id === id);
  if (!k) return;
  const onaylar = { ...(k.onaylar || {}) };
  if (!onaylar[kim]) onaylar[kim] = 'onay';
  else if (onaylar[kim] === 'onay') onaylar[kim] = 'red';
  else delete onaylar[kim];
  denemeGuncelle(id, { onaylar });
}

/* ---------------- Kayıtlar ---------------- */

/** Eski yıllık izinler + deneme başvuruları tek biçimde. donus = işe döndüğü ilk gün */
export function tumKayitlar(kurs) {
  const eski = kurs.izinler.map((x, i) => ({
    id: `g${i}`, r: x.r, tur: 'yillik', ayrilis: x.from, donus: S.addDays(x.to, 1),
    durum: 'onayli', gecmis: true
  }));
  return [...eski, ...denemeKayitlari()];
}

/** Durum motorunun beklediği izin biçimi (to dahil) */
export function izinSatirlari(kayitlar, onaylayanlar) {
  return kayitlar.filter((k) => gecerli(k, onaylayanlar)).map((k) => ({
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

/** "Prof. Dr. Ad Soyad"; listede yoksa kayıttaki ad aynen */
export function hocaUnvanli(kurs, ad) {
  const h = (kurs.hocalar || []).find((x) => x.ad === ad);
  return h ? `${h.unvan} ${h.ad}` : ad;
}

/* ---------------- Yıllık izin ---------------- */

export const donem = (tarih, kural) => (kural.yazAylari.includes(Number(tarih.slice(5, 7))) ? 'yaz' : 'kis');
export const DONEM_ADI = { yaz: 'Yaz', kis: 'Kış' };

/** Bir takvim yılının izin özeti (iş günü). Hak = 2 blok. Onay bekleyenler ayrı sayılır. */
export function izinOzeti(kayitlar, r, yil, kural, onaylayanlar) {
  const yilin = kayitlar
    .filter((k) => k.r === r && k.tur === 'yillik' && k.ayrilis.slice(0, 4) === yil)
    .sort((a, b) => a.ayrilis.localeCompare(b.ayrilis));
  const liste = yilin.filter((k) => gecerli(k, onaylayanlar));
  const say = (kume) => kume.reduce((g, k) => {
    g[donem(k.ayrilis, kural)] += gunSay(k.ayrilis, k.donus).mesai;
    return g;
  }, { yaz: 0, kis: 0 });
  const gun = say(liste);
  const bekleyen = say(yilin.filter((k) => onayDurumu(k, onaylayanlar) === 'bekliyor'));
  const toplam = gun.yaz + gun.kis;
  return { liste, ...gun, bekleyen, toplam, kalan: 2 * kural.blokMesaiGunu - toplam };
}

/** Eksi bakiye de olduğu gibi gösterilir: "−2" */
export const gunSayisi = (n) => (n < 0 ? `−${-n}` : `${n}`);

/** Seçilen günden başlayan n iş günlük izin: ilk izin günü, son izin günü, işe dönüş */
export function izinBlogu(bas, n) {
  let d = bas;
  while (S.isWeekend(d)) d = S.addDays(d, 1);
  const ayrilis = d;
  for (let kalan = n - 1; kalan > 0; ) { d = S.addDays(d, 1); if (!S.isWeekend(d)) kalan--; }
  let donus = S.addDays(d, 1);
  while (S.isWeekend(donus)) donus = S.addDays(donus, 1);
  return { ayrilis, son: d, donus };
}

/** Listelerde gösterilen son izin günü (araya giren hafta sonu yazılmaz) */
export function sonIzinGunu(k) {
  let d = S.addDays(k.donus, -1);
  if (k.gecmis) return d;                    // eski kayıt: tablodaki tarih aynen gösterilir
  while (d > k.ayrilis && S.isWeekend(d)) d = S.addDays(d, -1);
  return d;
}

/* ---------------- Kurs ---------------- */

/** Bir asistanın tamamladığı ve planladığı kurslar */
export function kursDurumu(kurs, kayitlar, r, bugun) {
  const kendi = kayitlar.filter((k) => k.r === r && k.tur === 'kurs' && onayDurumu(k, kurs.onaylayanlar) !== 'red');
  const tamam = new Map();
  (kurs.gecmis[r] || []).forEach((ad) => tamam.set(ad, null));          // tarihi bilinmeyen eski kayıt
  kendi.filter((k) => k.kursBit < bugun && gecerli(k, kurs.onaylayanlar)).forEach((k) => tamam.set(k.kurs, k));
  const planlanan = kendi.filter((k) => k.kursBit >= bugun).sort((a, b) => a.kursBas.localeCompare(b.kursBas));
  return { tamam, planlanan, sayi: kurs.kurslar.filter((ad) => tamam.has(ad)).length };
}
