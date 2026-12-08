// Kurslar ve İzinler ekranları — herkesin gördüğü listeler.
import * as S from './schedule.js';
import * as K from './kayit.js';
import { servisAcik } from './gonder.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DURUM = { kontrol: 'Belge eklendi · kontrol bekliyor', onayli: 'Onaylandı', red: 'Reddedildi', bekliyor: 'Onay bekliyor' };

const kisi = (db, id) => db.residents.find((x) => x.id === id);
const sertifikaAdi = (k) => (k.sertifika ? 'Sertifikalı' : 'Sertifikasız');

function basHTML(baslik, alt, dugme, tur, deneme) {
  return `
    <header class="page-head">
      <p class="eyebrow">${esc(alt)}</p>
      <h1 class="display">${esc(baslik)}</h1>
    </header>
    <button class="btn-primary btn-apply" data-basvuru="${tur}">+ ${esc(dugme)}</button>
    <p class="preview-note">${servisAcik()
      ? 'Başvuru tabloya, izin ekran görüntüsü Drive klasörüne gider. Onaylar şimdilik tabloda veriliyor; buradaki onay düğmeleri yalnız deneme.'
      : 'Önizleme: başvurular yalnız bu cihazda saklanır, hiçbir yere gönderilmez.'}
      ${deneme ? '<button type="button" data-deneme-sil>Deneme kayıtlarını sil</button>' : ''}</p>`;
}

function kimlik(r) {
  return `<span class="mono" style="--rh:${r.hue}">${esc(r.initials)}</span>`;
}

/** Üç onaylayanın durumu. Önizlemede dokunarak taklit edilir. */
function onaySatiri(k, onaylayanlar) {
  const o = k.onaylar || {};
  return `<div class="onaylar">${onaylayanlar.map((x) => {
    const d = o[x.id] || 'bos';
    const isaret = d === 'onay' ? '✓' : d === 'red' ? '✕' : '…';
    return `<button type="button" class="onay" data-onay="${x.id}" data-id="${k.id}" data-d="${d}"
      aria-label="${esc(x.ad)}: ${d === 'onay' ? 'onayladı' : d === 'red' ? 'reddetti' : 'bekliyor'}">
      <b>${isaret}</b> ${esc(x.ad)}</button>`;
  }).join('')}</div>`;
}

/** Sekmenin en üstündeki "Onay bekleyen" bölümü */
function bekleyenBolumu(liste, kart) {
  if (!liste.length) return '';
  return `<div class="section-title"><h2>Onay bekleyen</h2><span class="eyebrow">${liste.length}</span></div>
    ${liste.some((k) => k.deneme) ? '<p class="preview-note">Önizleme: isimlere dokunarak onayı taklit edebilirsin. Canlıda herkes yalnız kendi onayını verecek.</p>' : ''}
    <div class="stack">${liste.map(kart).join('')}</div>`;
}

/** Durum etiketi + (onaylananlarda) resmi izin belgesi */
function durumHTML(k, onaylayanlar) {
  const d = K.onayDurumu(k, onaylayanlar);
  let metin = DURUM[d];
  if (K.onayGerekir(k)) {
    const sayi = onaylayanlar.filter((x) => (k.onaylar || {})[x.id] === 'onay').length;
    if (d === 'bekliyor') metin = `Onay bekliyor · ${sayi}/${onaylayanlar.length}`;
  }
  let belge = '';
  if (k.belge) belge = `<img class="belge-mini" src="${k.belge.onizleme}" alt="İzin belgesi">`;
  else if (K.onayGerekir(k) && d === 'onayli') {
    belge = `<button type="button" class="belge-ekle" data-belge-ekle="${k.id}">Resmi izin belgesini ekle</button>`;
  }
  return `<span class="chip" data-d="${d}">${metin}</span>${belge}`;
}

/** Tek bir başvuru/kayıt satırı */
function kayitHTML(db, kurs, k, bugun) {
  const onaylayanlar = kurs.onaylayanlar;
  const r = kisi(db, k.r);
  const g = K.gunSay(k.ayrilis, k.donus);
  const sonGun = S.addDays(k.donus, -1);
  // "Şu an / Yaklaşan" yalnız onaylanmış başvuruda anlamlı
  const zaman = !K.gecerli(k, onaylayanlar) || k.donus <= bugun ? '' : k.ayrilis <= bugun ? 'Şu an' : 'Yaklaşan';
  return `
    <article class="rec" style="--rh:${r.hue}">
      <div class="rec-top">
        ${kimlik(r)}
        <div class="rec-main">
          <p class="rec-title">${esc(k.kurs)}</p>
          <p class="p-sub"><span>${esc(r.name)}</span></p>
        </div>
        ${zaman ? `<span class="chip" data-s="${zaman === 'Şu an' ? k.tur : 'haftaSonu'}">${zaman}</span>` : ''}
      </div>
      <dl class="rec-grid">
        <div><dt>${k.tur === 'toplanti' ? 'Toplantı' : 'Kurs'}</dt><dd>${esc(K.aralik(k.kursBas, k.kursBit))}</dd></div>
        <div><dt>Klinikte yok</dt><dd>${esc(K.aralik(k.ayrilis, sonGun))}</dd></div>
        <div><dt>Süre</dt><dd><b>${g.mesai}</b> mesai günü · ${g.takvim} takvim günü</dd></div>
        <div><dt>İşe dönüş</dt><dd>${esc(S.formatLongDate(k.donus))}</dd></div>
        ${k.hoca ? `<div><dt>Sorumlu hoca</dt><dd>${esc(K.hocaUnvanli(kurs, k.hoca))}</dd></div>` : ''}
        ${typeof k.sertifika === 'boolean' ? `<div><dt>Sertifika</dt><dd>${sertifikaAdi(k)}</dd></div>` : ''}
      </dl>
      ${K.onayGerekir(k) ? onaySatiri(k, onaylayanlar) : ''}
      <div class="rec-foot">
        ${durumHTML(k, onaylayanlar)}
        ${k.deneme ? `<span class="chip" data-s="haftaSonu">${k.gonderildi ? 'Tabloda' : 'Deneme'}</span>` : ''}
      </div>
    </article>`;
}

/* ============================ Kurslar ============================ */

export function renderKurslar(root, { db, kurs, kayitlar, bugun, sekme }) {
  const toplam = kurs.kurslar.length;
  const kursKayit = kayitlar.filter((k) => k.tur === 'kurs')
    .sort((a, b) => b.ayrilis.localeCompare(a.ayrilis));
  const bekleyen = kursKayit.filter((k) => K.onayDurumu(k, kurs.onaylayanlar) === 'bekliyor');
  const kararli = kursKayit.filter((k) => K.onayDurumu(k, kurs.onaylayanlar) !== 'bekliyor');

  const asistanlar = db.residents.map((r) => {
    const d = K.kursDurumu(kurs, kayitlar, r.id, bugun);
    const eksik = kurs.kurslar.filter((ad) => !d.tamam.has(ad));
    const digerleri = [...d.tamam.keys()].filter((ad) => !kurs.kurslar.includes(ad));
    const listede = !kurs.excelde_yok.includes(r.id);
    const satirlar = [...d.tamam.entries()].map(([ad, k]) => {
      const detay = k ? [K.aralik(k.kursBas, k.kursBit), `${K.gunSay(k.ayrilis, k.donus).mesai} mesai günü`,
        typeof k.sertifika === 'boolean' ? sertifikaAdi(k).toLocaleLowerCase('tr') : '', k.hoca].filter(Boolean).join(' · ') : '';
      return `<li><span class="tick">✓</span><span>${esc(ad)}${detay ? `<small>${esc(detay)}</small>` : ''}</span></li>`;
    }).join('');
    return `
      <article class="card acard">
        <div class="acard-top">
          ${kimlik(r)}
          <div class="rec-main">
            <p class="p-name">${esc(r.name)}</p>
            <p class="p-sub"><span><b class="num">${d.sayi}</b> / ${toplam} temel kurs${listede ? '' : ' · Excel’de satırı yok'}</span></p>
          </div>
        </div>
        <div class="progress"><i style="width:${(d.sayi / toplam) * 100}%;--rh:${r.hue}"></i></div>
        ${d.planlanan.map((k) => {
          const bek = K.onayDurumu(k, kurs.onaylayanlar) === 'bekliyor';
          return `<p class="planned${bek ? ' planned--bek' : ''}">${bek ? 'Onay bekliyor' : 'Planlanan'}: <b>${esc(k.kurs)}</b> · ${esc(K.aralik(k.kursBas, k.kursBit))}${k.hoca ? ` · ${esc(k.hoca)}` : ''}</p>`;
        }).join('')}
        ${satirlar ? `<ul class="done">${satirlar}</ul>` : '<p class="p-sub">Henüz kayıtlı kurs yok.</p>'}
        ${digerleri.length ? `<p class="p-sub">Liste dışı: ${digerleri.map(esc).join(', ')}</p>` : ''}
        <details class="missing">
          <summary>Eksik ${eksik.length} kurs</summary>
          <ul>${eksik.map((ad) => `<li>${esc(ad)}</li>`).join('')}</ul>
        </details>
      </article>`;
  }).join('');

  const liste = kararli.length
    ? kararli.map((k) => kayitHTML(db, kurs, k, bugun)).join('')
    : `<div class="card empty-state"><p class="eyebrow">Henüz tarihli kayıt yok</p>
       <p>Excel’deki eski katılımların tarihi yok; “Asistanlar” sekmesinde görünürler.
       Onaylanan başvurular burada tarihleriyle listelenir.</p></div>`;

  const kursaGore = kurs.kurslar.map((ad) => {
    const gidenler = db.residents.filter((r) => K.kursDurumu(kurs, kayitlar, r.id, bugun).tamam.has(ad));
    return `
      <article class="card ccard">
        <div class="ccard-top"><p class="rec-title">${esc(ad)}</p><span class="num">${gidenler.length}/${db.residents.length}</span></div>
        <div class="who-row">${db.residents.map((r) => {
          const var_ = gidenler.includes(r);
          return `<span class="who-tag"${var_ ? ' data-on' : ''} style="--rh:${r.hue}">${esc(r.short)}</span>`;
        }).join('')}</div>
      </article>`;
  }).join('');

  const sekmeler = [['asistan', 'Asistanlar'], ['liste', 'Tarih listesi'], ['kurs', 'Kurslar']];
  root.innerHTML = `
    ${basHTML('Kurslar', 'Asistan eğitimi', 'Kurs başvurusu', 'kurs', kayitlar.some((k) => k.deneme))}
    ${bekleyenBolumu(bekleyen, (k) => kayitHTML(db, kurs, k, bugun))}
    <div class="seg" role="tablist">${sekmeler.map(([v, ad]) =>
      `<button type="button" role="tab" data-sekme="${v}"${sekme === v ? ' data-on' : ''}>${ad}</button>`).join('')}</div>
    <div class="stack">${sekme === 'liste' ? liste : sekme === 'kurs' ? kursaGore : asistanlar}</div>
    ${sekme === 'asistan' ? '<p class="foot">Altında tarih yazmayan katılımlar Excel’den geldi; tarihleri kayıtlı değil.</p>' : ''}`;
}

/* ============================ İzinler ============================ */

export function renderIzinler(root, { db, kurs, kayitlar, bugun }) {
  const yil = bugun.slice(0, 4);
  const kural = kurs.izinKurali;
  const blok = kural.blokMesaiGunu;
  const onaylayanlar = kurs.onaylayanlar;

  // Onaylanan gün normal, onay bekleyen gün sarı "+n"
  const hucre = (gun, bek) => !gun && !bek ? '<span class="lnum lnum--bos">—</span>'
    : `<span class="lnum">${gun || ''}${bek ? `<i class="bek">+${bek}</i>` : ''}</span>`;

  // İsmin yanında gün olarak: yaz · kış · alınan · kalan. Satıra dokununca tarihler açılır.
  const satirlar = db.residents.map((r) => {
    const o = K.izinOzeti(kayitlar, r.id, yil, kural, onaylayanlar);
    const tarihler = o.liste.map((k) => {
      const g = K.gunSay(k.ayrilis, k.donus);
      const zaman = k.donus <= bugun ? '' : k.ayrilis <= bugun ? ' · şu an izinde' : ' · yaklaşan';
      return `<li><span>${esc(K.aralik(k.ayrilis, K.sonIzinGunu(k)))}<small>${K.DONEM_ADI[K.donem(k.ayrilis, kural)]}${k.olaganDisi ? ' · olağan dışı' : ''}</small></span>
        <span>${g.mesai} gün${zaman}${k.deneme ? ' · deneme' : ''}</span></li>`;
    }).join('');
    return `
      <details class="lrow" style="--rh:${r.hue}">
        <summary>
          <span class="ldot"></span>
          <span class="lrow-name">${esc(r.short)}</span>
          ${hucre(o.yaz, o.bekleyen.yaz)}
          ${hucre(o.kis, o.bekleyen.kis)}
          <span class="lnum num">${o.toplam}</span>
          <span class="lnum lnum--kalan num">${K.gunSayisi(o.kalan)}</span>
        </summary>
        ${tarihler ? `<ul class="leaves">${tarihler}</ul>` : `<p class="p-sub">${yil} yılında izin kaydı yok.</p>`}
      </details>`;
  }).join('');

  const izinKayit = kayitlar.filter((k) => k.tur === 'yillik').sort((a, b) => a.ayrilis.localeCompare(b.ayrilis));
  const bekleyen = izinKayit.filter((k) => K.onayDurumu(k, onaylayanlar) === 'bekliyor');
  const yaklasan = izinKayit.filter((k) => K.gecerli(k, onaylayanlar) && k.donus > bugun);
  const reddedilen = izinKayit.filter((k) => K.onayDurumu(k, onaylayanlar) === 'red' && k.donus > bugun);

  const izinKarti = (k) => {
    const r = kisi(db, k.r);
    return `<article class="rec" style="--rh:${r.hue}">
      <div class="rec-top">${kimlik(r)}
        <div class="rec-main"><p class="rec-title">${esc(r.name)}</p>
        <p class="p-sub"><span>${esc(K.aralik(k.ayrilis, K.sonIzinGunu(k)))} · ${K.gunSay(k.ayrilis, k.donus).mesai} gün</span></p></div></div>
      ${k.hoca ? `<p class="gerekce">Sorumlu hoca: ${esc(K.hocaUnvanli(kurs, k.hoca))}</p>` : ''}
      ${k.olaganDisi ? `<p class="gerekce">Olağan dışı: ${esc(k.gerekce || '')}</p>` : ''}
      ${K.onayGerekir(k) ? onaySatiri(k, onaylayanlar) : ''}
      <div class="rec-foot">${durumHTML(k, onaylayanlar)}${k.deneme ? `<span class="chip" data-s="haftaSonu">${k.gonderildi ? 'Tabloda' : 'Deneme'}</span>` : ''}</div>
    </article>`;
  };

  root.innerHTML = `
    ${basHTML('İzinler', `Yıllık izin · ${yil}`, 'İzin başvurusu', 'yillik', kayitlar.some((k) => k.deneme))}
    <p class="kural">Yılda ${kural.yillikGun} gün (hafta sonları sayılmadan <b>${2 * blok} iş günü</b>):
      yazın ${blok}, kışın ${blok} gün, bölünmeden. Yaz Nisan–Eylül, kış Ekim–Mart${kural.yazAylariVarsayim ? ' (aylar onaylanacak)' : ''}.
      Her izin üç onayla geçerli olur; sarı rakam onay bekliyor.</p>
    ${bekleyenBolumu(bekleyen, izinKarti)}
    <div class="card ltable">
      <div class="lhead"><span>Asistan · gün</span><span>Yaz</span><span>Kış</span><span>Alınan</span><span>Kalan</span></div>
      ${satirlar}
    </div>
    ${yaklasan.length ? `<div class="section-title"><h2>Yaklaşan izinler</h2></div><div class="stack">${yaklasan.map(izinKarti).join('')}</div>` : ''}
    ${reddedilen.length ? `<div class="section-title"><h2>Reddedilen</h2></div><div class="stack">${reddedilen.map(izinKarti).join('')}</div>` : ''}`;
}

/* ============================ Toplantı ============================ */

export function renderToplanti(root, { db, kurs, kayitlar, bugun }) {
  const onaylayanlar = kurs.onaylayanlar;
  const sira = { bekliyor: 0, onayli: 1, red: 2 };
  const liste = kayitlar.filter((k) => k.tur === 'toplanti').sort((a, b) =>
    (sira[K.onayDurumu(a, onaylayanlar)] - sira[K.onayDurumu(b, onaylayanlar)]) || a.ayrilis.localeCompare(b.ayrilis));

  root.innerHTML = `
    ${basHTML('Toplantı', 'Toplantı ve kongreler', 'Toplantı başvurusu', 'toplanti', kayitlar.some((k) => k.deneme))}
    <p class="kural">Onay için üç kişinin de onayı gerekir: <b>${onaylayanlar.map((x) => esc(x.ad)).join(' · ')}</b>.
      Resmi izin belgesi onaydan sonra eklenir.</p>
    ${liste.some((k) => k.deneme) ? '<p class="preview-note">Önizleme: isimlere dokunarak onayı taklit edebilirsin. Canlıda herkes yalnız kendi onayını verecek.</p>' : ''}
    <div class="stack">${liste.length ? liste.map((k) => kayitHTML(db, kurs, k, bugun)).join('')
      : '<div class="card empty-state"><p class="eyebrow">Henüz başvuru yok</p><p>Asistanların toplantı ve kongre başvuruları burada onaya sunulur.</p></div>'}</div>`;
}
