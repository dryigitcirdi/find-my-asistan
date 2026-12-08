/**
 * Find My Asistan — başvuru servisi
 * "İzin ve Kurslar" tablosuna bağlı betik (tabloda: Uzantılar › Apps Script).
 *
 * Uygulamadan gelen başvuruyu tablonun "Başvurular" sayfasına yazar, izin onayı ekran
 * görüntüsünü Drive › Asistan takip › "İzin Onay Screenshotları" klasörüne kaydeder.
 * Dosyaların paylaşımına dokunmaz: klasörü kim görüyorsa o görür. Hiçbir şey okutmaz.
 *
 * Uygulama herkese açık olduğu için her asistanın kendi kodu vardır; kodsuz hiçbir şey
 * yazılmaz. Kodlar yalnız Betik Özellikleri'nde durur, bu dosyada ve depoda yoktur.
 *
 * İLK KURULUM: editörde `kurulum` işlevini bir kez çalıştır, sonra web uygulaması olarak dağıt.
 */
const TABLO_ID = '1MWlM1HXRPbU2il_XiBJaFsHjs3xyc5gCB0W-80j-7Cg';   // İzin ve Kurslar
const KLASOR_ID = '1y3ekGpHIruUl7MNGEEr00WTxlK9YddJt';              // İzin Onay Screenshotları
const SAYFA = 'Başvurular';

const ASISTANLAR = {
  tky: 'Tahir Koray Yozgatlı', mk: 'Müge Kıraç', ma: 'Metehan Akdağ',
  moc: 'Mehmet Oğuz Çolak', ty: 'Tarık Yılmaz', ce: 'Can Eser'
};
const TURLER = { kurs: 'Kurs', toplanti: 'Toplantı', yillik: 'Yıllık izin' };
const BASLIKLAR = ['No', 'Gönderim zamanı', 'Asistan', 'Tür', 'Kurs / toplantı', 'Sertifika', 'Sorumlu hoca',
  'Başlangıç', 'Bitiş', 'Ayrılış', 'İşe dönüş', 'Mesai günü', 'Olağan dışı gerekçesi', 'Not',
  'İzin onayı ekran görüntüsü', 'Özer (Onay/Red)', 'Yiğit (Onay/Red)', 'Serkan (Onay/Red)', 'Durum'];
const BELGE_SUTUNU = 15;
const EN_BUYUK = 6 * 1024 * 1024;   // gelen isteğin üst sınırı

/* ---------------- Kurulum (editörden bir kez) ---------------- */

/** İzinleri alır, tablo sayfasını kurar, asistan kodlarını üretip günlüğe yazar */
function kurulum() {
  const klasor = DriveApp.getFolderById(KLASOR_ID);
  const s = sayfa();
  const ozel = PropertiesService.getScriptProperties();
  const kodlar = Object.keys(ASISTANLAR).map((r) => {
    let kod = ozel.getProperty('KOD_' + r);
    if (!kod) { kod = yeniKod(); ozel.setProperty('KOD_' + r, kod); }
    return ASISTANLAR[r] + ': ' + kod;
  });
  console.log('Klasör: ' + klasor.getName() + ' · Sayfa: ' + s.getName() +
    '\n\nAsistan kodları (herkese yalnız kendininkini gönder):\n' + kodlar.join('\n'));
}

function yeniKod() {
  const harf = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 0/O, 1/I/L karışmasın
  const hex = Utilities.getUuid().replace(/-/g, '');
  let kod = '';
  for (let i = 0; i < 6; i++) kod += harf[parseInt(hex.substr(i * 5, 5), 16) % harf.length];
  return kod;
}

/* ---------------- Web uygulaması ---------------- */

function doGet() {
  return cikti({ ok: true, servis: 'Find My Asistan — başvuru' });   // kayıt göstermez
}

function doPost(e) {
  try {
    const ham = (e && e.postData && e.postData.contents) || '';
    if (ham.length > EN_BUYUK) throw hata('Görsel çok büyük.');
    const v = JSON.parse(ham || '{}');
    if (!kodDogru(v.r, v.kod)) throw hata('Kod hatalı. Sana verilen kişisel kodu yaz.');

    const kilit = LockService.getScriptLock();
    kilit.waitLock(20000);
    try {
      if (v.islem === 'basvuru') return cikti(basvuruKaydet(v));
      if (v.islem === 'belge') return cikti(belgeEkle(v));
      throw hata('Bilinmeyen işlem.');
    } finally {
      kilit.releaseLock();
    }
  } catch (err) {
    console.error(err);
    return cikti({ ok: false, hata: err.kullanici ? err.message : 'Kaydedilemedi. Biraz sonra tekrar dene.' });
  }
}

function basvuruKaydet(v) {
  const s = sayfa();
  const no = basvuruNo(v.id);
  if (satirBul(s, no)) return { ok: true, tekrar: true };   // yeniden gönderim satırı çoğaltmaz

  if (!TURLER[v.tur]) throw hata('Başvuru türü geçersiz.');
  const etkinlik = v.tur !== 'yillik';
  const ayrilis = tarih(v.ayrilis);
  const donus = tarih(v.donus);
  if (!ayrilis || !donus || donus <= ayrilis || donus - ayrilis > 366 * 864e5) throw hata('Tarihler geçersiz.');
  // Kurs ve izinde belge başvuruyla birlikte, toplantıda onaydan sonra
  if (v.tur !== 'toplanti' && !v.belge) throw hata('İzin onayı ekran görüntüsü eksik.');

  const asistan = ASISTANLAR[v.r];
  const ad = etkinlik ? metin(v.ad, 120) : '';
  const dosya = v.belge ? belgeYaz(v.belge, [v.ayrilis, asistan, TURLER[v.tur], v.ad, no]) : null;

  const satir = s.getLastRow() + 1;
  s.getRange(satir, 1, 1, 18).setValues([[
    no, simdi(), asistan, TURLER[v.tur], ad,
    etkinlik ? (v.sertifika ? 'Sertifikalı' : 'Sertifikasız') : '', metin(v.hoca, 60),
    (etkinlik && tarih(v.kursBas)) || '', (etkinlik && tarih(v.kursBit)) || '',
    ayrilis, donus, mesaiGunu(ayrilis, donus), metin(v.gerekce, 300), metin(v.not, 200),
    dosya ? dosya.getUrl() : 'onaydan sonra eklenecek', '', '', ''
  ]]);
  s.getRange(satir, 19).setFormula(durumFormulu(s, satir));
  return { ok: true };
}

/** Toplantı: onaylar çıktıktan sonra eklenen belge */
function belgeEkle(v) {
  const s = sayfa();
  const no = basvuruNo(v.id);
  const satir = satirBul(s, no);
  if (!satir) throw hata('Başvuru tabloda bulunamadı.');
  const h = s.getRange(satir, 1, 1, 10).getValues()[0];
  if (h[2] !== ASISTANLAR[v.r]) throw hata('Bu başvuru başka bir asistana ait.');
  const ayrilis = Utilities.formatDate(new Date(h[9]), 'Europe/Istanbul', 'yyyy-MM-dd');
  const dosya = belgeYaz(v.belge, [ayrilis, h[2], h[3], h[4], no]);
  s.getRange(satir, BELGE_SUTUNU).setValue(dosya.getUrl());
  return { ok: true };
}

/* ---------------- Yardımcılar ---------------- */

function belgeYaz(veri, parcalar) {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(veri || ''));
  if (!m) throw hata('Görsel okunamadı.');
  const bayt = Utilities.base64Decode(m[1]);
  if ((bayt[0] & 255) !== 255 || (bayt[1] & 255) !== 216) throw hata('Görsel okunamadı.');   // JPEG imzası
  const ad = parcalar.map((p) => String(p || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 60))
    .filter(Boolean).join(' · ') + '.jpg';
  return DriveApp.getFolderById(KLASOR_ID).createFile(Utilities.newBlob(bayt, 'image/jpeg', ad));
}

function sayfa() {
  const tablo = SpreadsheetApp.openById(TABLO_ID);
  let s = tablo.getSheetByName(SAYFA);
  if (s) return s;
  s = tablo.insertSheet(SAYFA, 0);
  s.getRange(1, 1, 1, BASLIKLAR.length).setValues([BASLIKLAR])
    .setFontWeight('bold').setFontColor('#ffffff').setBackground('#2f3346').setWrap(true);
  s.setFrozenRows(1);
  s.setFrozenColumns(3);
  s.getRange('B2:B500').setNumberFormat('dd.mm.yyyy hh:mm');
  s.getRange('H2:K500').setNumberFormat('dd.mm.yyyy');
  s.getRange('P2:R500').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Onay', 'Red'], true).build());
  s.setColumnWidths(1, BASLIKLAR.length, 120);
  s.setColumnWidth(3, 170);
  s.setColumnWidth(5, 240);
  s.setColumnWidth(7, 170);
  return s;
}

/** Türkçe yerel ayarda formül ayırıcısı ";" olmalı, yoksa #ERROR! */
function durumFormulu(s, satir) {
  const a = /^tr/.test(s.getParent().getSpreadsheetLocale()) ? ';' : ',';
  const [p, q, r] = ['P', 'Q', 'R'].map((k) => k + satir);
  return `=IF(OR(${p}="Red"${a}${q}="Red"${a}${r}="Red")${a}"Reddedildi"${a}` +
    `IF(AND(${p}="Onay"${a}${q}="Onay"${a}${r}="Onay")${a}"Onaylandı"${a}"Onay bekliyor"))`;
}

function kodDogru(r, kod) {
  if (!Object.prototype.hasOwnProperty.call(ASISTANLAR, r)) return false;
  const beklenen = PropertiesService.getScriptProperties().getProperty('KOD_' + r);
  return !!beklenen && String(kod || '').trim().toUpperCase() === beklenen;
}

function basvuruNo(x) {
  const no = String(x || '');
  if (!/^d\d{10,16}$/.test(no)) throw hata('Başvuru numarası geçersiz.');
  return no;
}

function satirBul(s, no) {
  const son = s.getLastRow();
  if (son < 2) return 0;
  const i = s.getRange(2, 1, son - 1, 1).getValues().findIndex((h) => String(h[0]) === no);
  return i < 0 ? 0 : i + 2;
}

/** Hücreye yazılacak metin; = + - @ ile başlarsa formül sayılmasın */
function metin(x, uzunluk) {
  const t = String(x == null ? '' : x).replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, uzunluk);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

/** Tablonun saat dilimi ne olursa olsun İstanbul saati yazılsın */
function simdi() {
  return Utilities.formatDate(new Date(), 'Europe/Istanbul', 'dd.MM.yyyy HH:mm');
}

function tarih(x) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(x || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null;
}

function mesaiGunu(bas, donus) {
  let n = 0;
  for (const d = new Date(bas); d < donus; d.setDate(d.getDate() + 1)) if (d.getDay() % 6 !== 0) n++;
  return n;
}

function hata(mesaj) {
  const h = new Error(mesaj);
  h.kullanici = true;   // bu mesaj uygulamada gösterilir
  return h;
}

function cikti(nesne) {
  return ContentService.createTextOutput(JSON.stringify(nesne)).setMimeType(ContentService.MimeType.JSON);
}
