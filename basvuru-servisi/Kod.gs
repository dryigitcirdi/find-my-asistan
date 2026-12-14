/**
 * Find My Asistan — başvuru servisi
 * "İzin ve Kurslar" tablosuna bağlı betik (tabloda: Uzantılar › Apps Script).
 *
 * Uygulamadan gelen başvuruyu tablonun "Başvurular" sayfasına yazar, izin onayı ekran
 * görüntüsünü Drive › Asistan takip › "İzin Onay Screenshotları" klasörüne kaydeder,
 * üç onaylayanın kararını tabloya işler. Dosyaların paylaşımına dokunmaz.
 *
 * KİM NEYİ GÖRÜR: uygulama herkese açık. `?islem=liste` herkese asistan, kurs/toplantı,
 * tarih, sorumlu hoca, sponsor ve onay durumunu verir; ekran görüntüsü, not ve gerekçe VERİLMEZ.
 * KİM NEYİ YAZAR: başvuruyu yalnız asistanın kendi kodu, onayı yalnız o onaylayanın kendi
 * kodu yazdırır; ekran görüntüsünü yalnız onay kodu açar. Başvuru sahibi, kendi kodu ile
 * başvurusunun sorumlu hocasını ve sponsorunu sonradan değiştirebilir (`duzenle`): onaylar,
 * tarihler ve belge korunur, eski → yeni "Düzenleme geçmişi" sütununa yazılır. Kodlar yalnız
 * Betik Özellikleri'nde durur, bu dosyada ve depoda yoktur.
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
const ONAYLAYANLAR = { ozer: 'Özer', yigit: 'Yiğit', serkan: 'Serkan' };   // sırasıyla P, Q, R sütunları
const KARARLAR = { onay: 'Onay', red: 'Red', geri: '' };
const TURLER = { kurs: 'Kurs', toplanti: 'Toplantı', yillik: 'Yıllık izin' };
const BASLIKLAR = ['No', 'Gönderim zamanı', 'Asistan', 'Tür', 'Kurs / toplantı', 'Sertifika', 'Sorumlu hoca',
  'Başlangıç', 'Bitiş', 'Ayrılış', 'İşe dönüş', 'Mesai günü', 'Olağan dışı gerekçesi', 'Not',
  'İzin onayı ekran görüntüsü', 'Özer (Onay/Red)', 'Yiğit (Onay/Red)', 'Serkan (Onay/Red)', 'Durum', 'Sponsor',
  'Düzenleme geçmişi'];
const BELGE_SUTUNU = 15;
const ILK_ONAY_SUTUNU = 16;
// Sponsor ve Düzenleme geçmişi sonradan eklendi ve SONA konuldu: onay sütunları (P, Q, R) ile Durum
// formülü (S) yerinde kalsın. Bu sütunları tabloda başka yere taşıma: betik numarayla yazar.
const SPONSOR_SUTUNU = 20;
const DUZENLEME_SUTUNU = 21;
const EN_BUYUK = 6 * 1024 * 1024;   // gelen isteğin üst sınırı

/* ---------------- Kurulum (editörden bir kez) ---------------- */

/** İzinleri alır, tablo sayfasını kurar, kodları üretip günlüğe yazar. Tekrarı kod değiştirmez. */
function kurulum() {
  const klasor = DriveApp.getFolderById(KLASOR_ID);
  const s = sayfa();
  const ozel = PropertiesService.getScriptProperties();
  const kodAl = (anahtarAdi, uzunluk) => {
    let kod = ozel.getProperty(anahtarAdi);
    if (!kod) { kod = yeniKod(uzunluk); ozel.setProperty(anahtarAdi, kod); }
    return kod;
  };
  const asistanlar = Object.keys(ASISTANLAR).map((r) => ASISTANLAR[r] + ': ' + kodAl('KOD_' + r, 6));
  const onaycilar = Object.keys(ONAYLAYANLAR).map((k) => ONAYLAYANLAR[k] + ': ' + kodAl('ONAY_' + k, 8));
  console.log('Klasör: ' + klasor.getName() + ' · Sayfa: ' + s.getName() +
    '\n\nAsistan kodları (herkese yalnız kendininkini gönder):\n' + asistanlar.join('\n') +
    '\n\nONAY kodları (yalnız ilgili kişiye; bu kodla onay verilir ve izin belgesi açılır):\n' + onaycilar.join('\n'));
}

function yeniKod(uzunluk) {
  const harf = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 0/O, 1/I/L karışmasın
  const hex = Utilities.getUuid().replace(/-/g, '');
  let kod = '';
  for (let i = 0; i < uzunluk; i++) kod += harf[parseInt(hex.substr(i * 4, 4), 16) % harf.length];
  return kod;
}

/* ---------------- Web uygulaması ---------------- */

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.islem === 'liste') return cikti({ ok: true, kayitlar: liste() });
    return cikti({ ok: true, servis: 'Find My Asistan — başvuru' });
  } catch (err) {
    console.error(err);
    return cikti({ ok: false, hata: 'Liste alınamadı.' });
  }
}

function doPost(e) {
  try {
    const ham = (e && e.postData && e.postData.contents) || '';
    if (ham.length > EN_BUYUK) throw hata('Görsel çok büyük.');
    const v = JSON.parse(ham || '{}');
    const onayIslemi = v.islem === 'onay' || v.islem === 'belgeGor';
    if (onayIslemi && !kodDogru(ONAYLAYANLAR, 'ONAY_', v.kim, v.kod)) {
      throw hata('Onay kodu hatalı. Bu onayı yalnız kodun sahibi verebilir.');
    }
    if (!onayIslemi && !kodDogru(ASISTANLAR, 'KOD_', v.r, v.kod)) {
      throw hata('Kod hatalı. Sana verilen kişisel kodu yaz.');
    }
    if (v.islem === 'belgeGor') return cikti(belgeGetir(v));   // yalnız okuma, kilit gerekmez

    const kilit = LockService.getScriptLock();
    kilit.waitLock(20000);
    try {
      let sonuc;
      if (v.islem === 'basvuru') sonuc = basvuruKaydet(v);
      else if (v.islem === 'belge') sonuc = belgeEkle(v);
      else if (v.islem === 'duzenle') sonuc = basvuruDuzenle(v);
      else if (v.islem === 'onay') sonuc = onayVer(v);
      else throw hata('Bilinmeyen işlem.');
      return cikti(Object.assign({ ok: true }, sonuc, { kayitlar: liste() }));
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
  if (satirBul(s, no)) return { tekrar: true };   // yeniden gönderim satırı çoğaltmaz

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
  // Eski uygulama sponsor göndermez: boş kalır, başvuru yine de alınır
  s.getRange(satir, SPONSOR_SUTUNU).setValue(etkinlik ? metin(v.sponsor, 60) : '');
  return {};
}

/** Toplantı: onaylar çıktıktan sonra eklenen belge */
function belgeEkle(v) {
  const s = sayfa();
  const no = basvuruNo(v.id);
  const satir = satirBul(s, no);
  if (!satir) throw hata('Başvuru tabloda bulunamadı.');
  const h = s.getRange(satir, 1, 1, 10).getDisplayValues()[0];
  if (h[2] !== ASISTANLAR[v.r]) throw hata('Bu başvuru başka bir asistana ait.');
  const dosya = belgeYaz(v.belge, [gun(h[9]), h[2], h[3], h[4], no]);
  s.getRange(satir, BELGE_SUTUNU).setValue(dosya.getUrl());
  return {};
}

/**
 * Başvuru sahibi, kendi başvurusunun sorumlu hocasını ve (kurs/toplantıda) sponsorunu değiştirir.
 * Onaylar, tarihler ve belge dokunulmaz. Her değişiklik "Düzenleme geçmişi" sütununa eski → yeni
 * olarak, en yenisi üstte yazılır: onay verenler başvurunun sonradan değiştiğini oradan görür.
 */
function basvuruDuzenle(v) {
  const s = sayfa();
  const satir = satirBul(s, basvuruNo(v.id));
  if (!satir) throw hata('Başvuru tabloda bulunamadı.');
  const h = s.getRange(satir, 1, 1, DUZENLEME_SUTUNU).getDisplayValues()[0];
  if (h[2] !== ASISTANLAR[v.r]) throw hata('Bu başvuru başka bir asistana ait.');
  const tur = Object.keys(TURLER).find((k) => TURLER[k] === String(h[3]).trim());
  if (!tur) throw hata('Başvuru türü okunamadı.');
  const etkinlik = tur !== 'yillik';
  const hoca = temiz(v.hoca, 60);
  const sponsor = etkinlik ? temiz(v.sponsor, 60) : '';
  if (etkinlik && !hoca) throw hata('Sorumlu hoca seçilmeli.');
  if (etkinlik && !sponsor) throw hata('Sponsor belirtilmeli.');

  const eskiHoca = String(h[6]).trim();
  const eskiSponsor = String(h[SPONSOR_SUTUNU - 1]).trim();
  const degisim = [];
  if (hoca !== eskiHoca) degisim.push('Sorumlu hoca: ' + (eskiHoca || '—') + ' → ' + (hoca || '—'));
  if (etkinlik && sponsor !== eskiSponsor) degisim.push('Sponsor: ' + (eskiSponsor || '—') + ' → ' + sponsor);
  if (!degisim.length) return {};   // aynı değerler: tabloya dokunma

  s.getRange(satir, 7).setValue(metin(hoca, 60));
  if (etkinlik) s.getRange(satir, SPONSOR_SUTUNU).setValue(metin(sponsor, 60));
  const gecmis = [simdi() + ' · ' + degisim.join(' · ')]
    .concat(String(h[DUZENLEME_SUTUNU - 1]).split('\n').filter(Boolean)).slice(0, 10);
  s.getRange(satir, DUZENLEME_SUTUNU).setValue(gecmis.join('\n').slice(0, 2000));
  return {};
}

/** Onaylayanın kararı kendi sütununa yazılır: onay · red · geri (boşalt) */
function onayVer(v) {
  if (!Object.prototype.hasOwnProperty.call(KARARLAR, v.karar)) throw hata('Karar geçersiz.');
  const s = sayfa();
  const satir = satirBul(s, basvuruNo(v.id));
  if (!satir) throw hata('Başvuru tabloda bulunamadı.');
  s.getRange(satir, ILK_ONAY_SUTUNU + Object.keys(ONAYLAYANLAR).indexOf(v.kim)).setValue(KARARLAR[v.karar]);
  return {};
}

/** Onaylayan karar vermeden önce izin ekran görüntüsünü görsün; klasörün paylaşımı değişmez */
function belgeGetir(v) {
  const s = sayfa();
  const satir = satirBul(s, basvuruNo(v.id));
  if (!satir) throw hata('Başvuru tabloda bulunamadı.');
  const m = /\/d\/([\w-]+)/.exec(String(s.getRange(satir, BELGE_SUTUNU).getValue()));
  if (!m) throw hata('Bu başvuruda henüz belge yok.');
  const dosya = DriveApp.getFileById(m[1]);
  const ust = dosya.getParents();
  if (!ust.hasNext() || ust.next().getId() !== KLASOR_ID) throw hata('Belge klasörde bulunamadı.');
  return { ok: true, belge: 'data:image/jpeg;base64,' + Utilities.base64Encode(dosya.getBlob().getBytes()) };
}

/* ---------------- Herkese açık liste ---------------- */

/** Ekran görüntüsü, not ve olağan dışı gerekçesi bilerek yok */
function liste() {
  const s = SpreadsheetApp.openById(TABLO_ID).getSheetByName(SAYFA);
  if (!s || s.getLastRow() < 2) return [];
  // Her hücre tabloda GÖRÜNDÜĞÜ gibi okunur (aşağıda `gun`)
  const sutun = Math.min(SPONSOR_SUTUNU, s.getMaxColumns());   // boş sütunlar silinmişse liste yine açılsın
  return s.getRange(2, 1, s.getLastRow() - 1, sutun).getDisplayValues().map(acikKayit).filter(Boolean);
}

function acikKayit(h) {
  const bul = (sozluk, deger) => Object.keys(sozluk).find((k) => sozluk[k] === String(deger).trim());
  const r = bul(ASISTANLAR, h[2]);
  const tur = bul(TURLER, h[3]);
  const ayrilis = gun(h[9]);
  const donus = gun(h[10]);
  if (!h[0] || !r || !tur || !ayrilis || !donus || donus <= ayrilis) return null;   // yarım satır gösterilmez
  const etkinlik = tur !== 'yillik';
  const onaylar = {};
  Object.keys(ONAYLAYANLAR).forEach((k, i) => {
    const d = String(h[ILK_ONAY_SUTUNU - 1 + i]).trim().toLowerCase();
    if (d === 'onay' || d === 'red') onaylar[k] = d;
  });
  return {
    id: String(h[0]), r, tur,
    kurs: etkinlik ? String(h[4]).trim() : null,
    sertifika: etkinlik && h[5] ? String(h[5]).trim() === 'Sertifikalı' : null,
    hoca: String(h[6]).trim() || null,
    sponsor: etkinlik ? String(h[SPONSOR_SUTUNU - 1] || '').trim() || null : null,
    kursBas: etkinlik ? gun(h[7]) : null,
    kursBit: etkinlik ? gun(h[8]) : null,
    ayrilis, donus,
    olaganDisi: !!String(h[12]).trim(),
    belgeVar: /^https:/.test(String(h[14])),
    onaylar
  };
}

/**
 * Hücrede görünen tarih (gg.aa.yyyy) → 'yyyy-MM-dd'. Date nesnesine çevirip biçimlemek,
 * tablo ile betiğin saat dilimleri farklı olduğu için tarihi bir gün geri kaydırıyordu.
 */
function gun(yazi) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(String(yazi).trim());
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : null;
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
  if (s) { ekSutunlar(s); return s; }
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
  s.setColumnWidth(SPONSOR_SUTUNU, 170);
  s.setColumnWidth(DUZENLEME_SUTUNU, 360);
  return s;
}

/** Sponsor ve Düzenleme geçmişi sonradan eklendi: var olan tabloda yoksa ilk yazımdan önce açılır, başlıkları yazılır */
function ekSutunlar(s) {
  if (s.getMaxColumns() < DUZENLEME_SUTUNU) s.insertColumnsAfter(s.getMaxColumns(), DUZENLEME_SUTUNU - s.getMaxColumns());
  const baslik = s.getRange(1, SPONSOR_SUTUNU, 1, 2).getValues()[0];
  [SPONSOR_SUTUNU, DUZENLEME_SUTUNU].forEach((no, i) => {
    if (String(baslik[i]).trim()) return;   // başlık zaten var (elle değiştirilmişse de dokunma)
    s.getRange(1, no).setValue(BASLIKLAR[no - 1])
      .setFontWeight('bold').setFontColor('#ffffff').setBackground('#2f3346').setWrap(true);
    s.setColumnWidth(no, no === DUZENLEME_SUTUNU ? 360 : 170);
  });
}

/** Türkçe yerel ayarda formül ayırıcısı ";" olmalı, yoksa #ERROR! */
function durumFormulu(s, satir) {
  const a = /^tr/.test(s.getParent().getSpreadsheetLocale()) ? ';' : ',';
  const [p, q, r] = ['P', 'Q', 'R'].map((k) => k + satir);
  return `=IF(OR(${p}="Red"${a}${q}="Red"${a}${r}="Red")${a}"Reddedildi"${a}` +
    `IF(AND(${p}="Onay"${a}${q}="Onay"${a}${r}="Onay")${a}"Onaylandı"${a}"Onay bekliyor"))`;
}

function kodDogru(kisiler, onEk, kim, kod) {
  if (!Object.prototype.hasOwnProperty.call(kisiler, kim)) return false;
  const beklenen = PropertiesService.getScriptProperties().getProperty(onEk + kim);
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

/** Denetim karakterleri atılmış, kırpılmış metin (hücreyle karşılaştırmak için) */
function temiz(x, uzunluk) {
  return String(x == null ? '' : x).replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, uzunluk);
}

/** Hücreye yazılacak metin; = + - @ ile başlarsa formül sayılmasın */
function metin(x, uzunluk) {
  const t = temiz(x, uzunluk);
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
