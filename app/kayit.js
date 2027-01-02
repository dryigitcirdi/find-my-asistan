// Kurs, toplantı ve izin kayıtları — veri katmanı.
//
// Servis bağlıyken yeni başvurular ve onaylar Drive'daki tablodadır; uygulama oradan okur
// ("ortak liste", son hâli cihazda da saklanır). Servis adresi boşsa ÖNİZLEME: başvurular
// yalnız bu cihazda (localStorage) tutulur, onay dokunarak taklit edilir.
//
// KURALLAR
// - Yıllık izin: yılda 14 gün (iş günü olarak 10) = yazın 5 + kışın 5 gün, bölünmez.
//   Olağan dışı durumda bölünebilir: gerekçe + onay ister.
// - HER başvuru (izin, kurs, toplantı) üç onay ister: Özer, Yiğit, Serkan. Onaylanmayan
//   başvuru panele ve sayımlara girmez. Biri reddederse reddedilir.
// - Resmi izin belgesi: kurs ve izinde başvuruda zorunlu, toplantıda onaydan sonra eklenir.
// - Kurs ve toplantıda sertifika durumu, sorumlu hoca (başvuruda ön ayak olan hoca) ve sponsor
//   zorunlu; izinde hoca isteğe bağlı, sponsor sorulmaz.
// - Başvuru sahibi, kendi başvurusunun sorumlu hocasını (kurs/toplantıda sponsorunu da) sonradan
//   değiştirebilir; onaylar, tarihler ve belge korunur. Başka alan uygulamadan düzenlenmez.
import * as S from './schedule.js';

/** Masrafı asistan kendisi karşılıyorsa sponsor alanına yazılan değer (formda “Kendim”) */
export const KENDI_IMKANI = 'Kendi imkânıyla';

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

/* ---------------- Ortak liste (tablodan) ---------------- */

const ORTAK = 'asistan-panel/ortak';
let ortak = null;   // null: önizleme, cihazdaki deneme kayıtları geçerli

export function ortakBaslat() {
  try { ortak = JSON.parse(localStorage.getItem(ORTAK) || '[]'); } catch { ortak = []; }
}
export function ortakAyarla(liste) {
  ortak = liste;
  try { localStorage.setItem(ORTAK, JSON.stringify(liste)); } catch { /* gizli sekme */ }
}
export const ortakMi = () => ortak !== null;
export const ortakHam = () => JSON.stringify(ortak);

/** Tabloya elle yazılmış satırda etkinlik tarihi boş olabilir: izin aralığı esas alınır */
function tamamla(k) {
  if (k.tur === 'yillik') return k;
  return { ...k, kurs: k.kurs || 'Adsız', kursBas: k.kursBas || k.ayrilis, kursBit: k.kursBit || S.addDays(k.donus, -1) };
}

/* ---------------- Onay ---------------- */

/** Eski tablodan gelen kayıtlar hariç her başvuru onay ister */
export const onayGerekir = (k) => !k.gecmis;

/** Uygulamayla açılmış başvuru düzenlenebilir; eski Excel kaydı ve tabloya elle yazılmış satır (numarası farklı) değil */
export const duzenlenebilir = (k) => /^d\d{10,16}$/.test(String(k.id));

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
  return [...eski, ...(ortak ? ortak.map(tamamla) : denemeKayitlari())];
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

/* ---------------- Katılım: kim hangi kursa, toplantıya gitti ---------------- */


/* Aynı kurs her yıl aynı adla yazılsın: sıra numarası (XII. · 12'nci) ve yıl addan ayrılır,
   karşılaştırma büyük/küçük harf, Türkçe harf ve noktalama farkına bakmaz. */
const ROMA = { I: 1, V: 5, X: 10, L: 50 };
const romaSayi = (x) => [...x].reduce((t, h, i) => t + (ROMA[h] < ROMA[x[i + 1]] ? -ROMA[h] : ROMA[h]), 0);
const SIRA = /^(?:(\d{1,3})(?:\s*\.|['’](?:inci|ıncı|üncü|uncu|nci|ncı|ncü|ncu)\.?)|([IVXL]+|[ivxl]+)\s*\.|([IVXL]{2,}))(?=\s|\p{L}{3})\s*/u;
const KISALTMA = ['AO', 'ÇOD', 'TOD', 'TUSYAD', 'TOTBİD', 'TOTDER', 'ODCD', 'AOSSM', 'ESSKA', 'EFORT', 'ISAKOS'];

export function adAyir(ham) {
  let taban = ham.trim().replace(/\s+/g, ' ').replace(/(^|\s)20\d\d(?=\s|$)/g, '').trim();
  let sira = 0;
  const m = taban.match(SIRA);
  if (m) {
    sira = m[1] ? Number(m[1]) : romaSayi((m[2] || m[3]).toUpperCase());
    taban = taban.slice(m[0].length).trim();
  }
  return { sira, taban };
}

const duz = (x) => x.toLocaleLowerCase('tr').replace(/ı/g, 'i')
  .normalize('NFD').replace(/\p{M}/gu, '').replace(/&/g, ' ve ').replace(/[^a-z0-9]+/g, ' ').trim();
export const adAnahtari = (ad) => duz(adAyir(ad).taban);

/** Tamamı küçük ya da tamamı büyük yazılmış yeni adı başlık düzenine getirir. */
function baslik(x) {
  if (x !== x.toLocaleLowerCase('tr') && x !== x.toLocaleUpperCase('tr')) return x;
  return x.split(' ').map((k, i) => {
    const kisa = KISALTMA.find((a) => duz(a) === duz(k));
    if (kisa) return kisa;
    const kucuk = k.toLocaleLowerCase('tr');
    if (i && ['ve', 'ile'].includes(kucuk)) return kucuk;
    return kucuk.charAt(0).toLocaleUpperCase('tr') + kucuk.slice(1);
  }).join(' ');
}

/** Yazılan adı daha önce kullanılan yazıma çevirir; bilinenler öncelik sırasıyla verilir. */
export function standartAd(ham, bilinenler) {
  const { sira, taban } = adAyir(ham);
  if (!taban) return ham.trim();
  const eski = bilinenler.find((x) => adAnahtari(x) === duz(taban));
  const ad = eski ? adAyir(eski).taban : baslik(taban);
  return sira ? `${sira}. ${ad}` : ad;
}

// Her kursta geçen sözcükler benzerlik sayılmaz.
const GENEL = new Set('ve ile kursu kurs kurslari toplantisi toplanti egitim temel ileri cerrahisi cerrahi uygulamali kongresi kongre'.split(' '));
const sozcukler = (ad) => new Set(adAnahtari(ad).split(' ').filter((x) => x && !GENEL.has(x)));

/** Birebir aynı olmayan ama aynı kurs olabilecek adlar (kişi seçer, kendiliğinden değişmez). */
export function benzerAdlar(ham, bilinenler) {
  const yazilan = sozcukler(ham);
  const anahtar = adAnahtari(ham);
  if (!yazilan.size || bilinenler.some((x) => adAnahtari(x) === anahtar)) return [];
  const gorulen = new Set();
  return bilinenler.map((x) => {
    const diger = sozcukler(x);
    // Ekler yüzünden kaçmasın: “diz” ile “dizde” aynı sayılır.
    const ortak = [...yazilan].filter((k) => [...diger].some((d) => d === k
      || (Math.min(d.length, k.length) >= 3 && (d.startsWith(k) || k.startsWith(d))))).length;
    return { ad: adAyir(x).taban, ortak, oran: ortak / Math.min(yazilan.size, diger.size || 1) };
  }).filter((x) => x.ortak && x.oran >= 0.6 && !gorulen.has(duz(x.ad)) && gorulen.add(duz(x.ad)))
    .sort((a, b) => b.oran - a.oran || b.ortak - a.ortak).slice(0, 3).map((x) => x.ad);
}

/** Listedeki kurslar, sonra eski kayıtlar ve başvurular (ilk gönderilen önde). */
export const bilinenAdlar = (kurs, kayitlar, tur) => [
  ...(tur === 'kurs' ? [...kurs.kurslar, ...Object.values(kurs.gecmis).flat()] : []),
  ...[...kayitlar].filter((k) => k.tur === tur && k.kurs).sort((a, b) => String(a.id).localeCompare(String(b.id))).map((k) => k.kurs),
];
const ONCELIK = { tamam: 3, plan: 2, bek: 1 };

/**
 * Satır = bir kurs (ada göre) ya da toplantı (ad + yıl: yıllık kongreler ayrı satır).
 * kisiler[asistan] = { d, k, hepsi: [{ d, k }] }; d en ileri durum, hepsi her katılım.
 * tamam: yapıldı (eski Excel kaydında k yok) · plan: onaylı, henüz bitmedi · bek: onay bekliyor.
 * Reddedilen başvuru görünmez.
 */
export function katilim(kurs, kayitlar, bugun) {
  const satirlar = new Map();
  const satir = (tur, ad, yil = '') => {
    const anahtar = adAnahtari(ad);
    const id = `${tur}|${anahtar}|${yil}`;
    if (!satirlar.has(id)) {
      const temel = tur === 'kurs' && kurs.kurslar.some((x) => adAnahtari(x) === anahtar);
      satirlar.set(id, { tur, ad: adAyir(ad).taban, yil, temel, son: '', kisiler: {} });
    }
    return satirlar.get(id);
  };
  const ekle = (s, r, d, k) => {
    const x = s.kisiler[r] || (s.kisiler[r] = { d, k, hepsi: [] });
    if (ONCELIK[d] > ONCELIK[x.d]) Object.assign(x, { d, k });
    else if (ONCELIK[d] === ONCELIK[x.d] && !x.k) x.k = k;
    if (!k) return;
    x.hepsi.push({ d, k });
    if (k.kursBas > s.son) s.son = k.kursBas;
  };
  kurs.kurslar.forEach((ad) => satir('kurs', ad));
  Object.entries(kurs.gecmis).forEach(([r, adlar]) => adlar.forEach((ad) => ekle(satir('kurs', ad), r, 'tamam', null)));
  kayitlar.filter((k) => k.tur !== 'yillik').forEach((k) => {
    const onay = onayDurumu(k, kurs.onaylayanlar);
    if (onay === 'red') return;
    const d = onay !== 'onayli' ? 'bek' : k.kursBit < bugun ? 'tamam' : 'plan';
    ekle(satir(k.tur, k.kurs, k.tur === 'toplanti' ? k.kursBas.slice(0, 4) : ''), k.r, d, k);
  });
  return [...satirlar.values()];
}
