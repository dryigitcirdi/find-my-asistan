// Kurslar ve İzinler ekranları — herkesin gördüğü listeler.
import * as S from './schedule.js';
import * as K from './kayit.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DURUM = { kontrol: 'Belge eklendi · kontrol bekliyor', onayli: 'Onaylandı', red: 'Reddedildi', bekliyor: 'Onay bekliyor' };

const kisi = (db, id) => db.residents.find((x) => x.id === id);

function basHTML(baslik, alt, dugme, tur, deneme) {
  return `
    <header class="page-head">
      <p class="eyebrow">${esc(alt)}</p>
      <h1 class="display">${esc(baslik)}</h1>
    </header>
    <button class="btn-primary btn-apply" data-basvuru="${tur}">+ ${esc(dugme)}</button>
    <p class="preview-note">Önizleme: başvurular yalnız bu cihazda saklanır, hiçbir yere gönderilmez.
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
function kayitHTML(db, k, bugun, onaylayanlar) {
  const r = kisi(db, k.r);
  const g = K.gunSay(k.ayrilis, k.donus);
  const sonGun = S.addDays(k.donus, -1);
  const zaman = k.donus <= bugun ? '' : k.ayrilis <= bugun ? 'Şu an' : 'Yaklaşan';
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
        <div><dt>${k.tur === 'kongre' ? 'Kongre' : 'Kurs'}</dt><dd>${esc(K.aralik(k.kursBas, k.kursBit))}</dd></div>
        <div><dt>Klinikte yok</dt><dd>${esc(K.aralik(k.ayrilis, sonGun))}</dd></div>
        <div><dt>Süre</dt><dd><b>${g.mesai}</b> mesai günü · ${g.takvim} takvim günü</dd></div>
        <div><dt>İşe dönüş</dt><dd>${esc(S.formatLongDate(k.donus))}</dd></div>
      </dl>
      ${K.onayGerekir(k) ? onaySatiri(k, onaylayanlar) : ''}
      <div class="rec-foot">
        ${durumHTML(k, onaylayanlar)}
        ${k.deneme ? '<span class="chip" data-s="haftaSonu">Deneme</span>' : ''}
      </div>
    </article>`;
}

/* ============================ Kurslar ============================ */

export function renderKurslar(root, { db, kurs, kayitlar, bugun, sekme }) {
  const toplam = kurs.kurslar.length;
  const kursKayit = kayitlar.filter((k) => k.tur === 'kurs')
    .sort((a, b) => b.ayrilis.localeCompare(a.ayrilis));

  const asistanlar = db.residents.map((r) => {
    const d = K.kursDurumu(kurs, kayitlar, r.id, bugun);
    const eksik = kurs.kurslar.filter((ad) => !d.tamam.has(ad));
    const digerleri = [...d.tamam.keys()].filter((ad) => !kurs.kurslar.includes(ad));
    const listede = !kurs.excelde_yok.includes(r.id);
    const satirlar = [...d.tamam.entries()].map(([ad, k]) => {
      const detay = k ? `${K.aralik(k.kursBas, k.kursBit)} · ${K.gunSay(k.ayrilis, k.donus).mesai} mesai günü` : '';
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
        ${d.planlanan.map((k) => `<p class="planned">Planlanan: <b>${esc(k.kurs)}</b> · ${esc(K.aralik(k.kursBas, k.kursBit))}</p>`).join('')}
        ${satirlar ? `<ul class="done">${satirlar}</ul>` : '<p class="p-sub">Henüz kayıtlı kurs yok.</p>'}
        ${digerleri.length ? `<p class="p-sub">Liste dışı: ${digerleri.map(esc).join(', ')}</p>` : ''}
        <details class="missing">
          <summary>Eksik ${eksik.length} kurs</summary>
          <ul>${eksik.map((ad) => `<li>${esc(ad)}</li>`).join('')}</ul>
        </details>
      </article>`;
  }).join('');

  const liste = kursKayit.length
    ? kursKayit.map((k) => kayitHTML(db, k, bugun, kurs.onaylayanlar)).join('')
    : `<div class="card empty-state"><p class="eyebrow">Henüz tarihli kayıt yok</p>
       <p>Excel’deki eski katılımların tarihi yok; “Asistanlar” sekmesinde görünürler.
       Yeni başvurular burada tarihleriyle listelenir.</p></div>`;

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

  const hucre = (gun) => gun === 0 ? '<span class="lnum lnum--bos">—</span>'
    : gun === blok ? `<span class="lnum lnum--tam">✓</span>`
    : `<span class="lnum"${gun > blok ? ' data-eksi' : ''}>${gun} gün</span>`;

  // İsmin yanında: yaz haftası · kış haftası · kalan. Satıra dokununca tarihler açılır.
  const satirlar = db.residents.map((r) => {
    const o = K.izinOzeti(kayitlar, r.id, yil, kural, onaylayanlar);
    const tarihler = o.liste.map((k) => {
      const g = K.gunSay(k.ayrilis, k.donus);
      const zaman = k.donus <= bugun ? '' : k.ayrilis <= bugun ? ' · şu an izinde' : ' · yaklaşan';
      return `<li><span>${esc(K.aralik(k.ayrilis, S.addDays(k.donus, -1)))}<small>${K.DONEM_ADI[K.donem(k.ayrilis, kural)]}${k.olaganDisi ? ' · olağan dışı' : ''}</small></span>
        <span>${g.mesai} gün${zaman}${k.deneme ? ' · deneme' : ''}</span></li>`;
    }).join('');
    return `
      <details class="lrow" style="--rh:${r.hue}">
        <summary>
          ${kimlik(r)}
          <span class="lrow-name">${esc(r.short)}</span>
          ${hucre(o.yaz)}
          ${hucre(o.kis)}
          <span class="lnum lnum--kalan"${o.kalan < 0 ? ' data-eksi' : ''}>${esc(K.kalanMetni(o.kalan, blok))}</span>
        </summary>
        <p class="p-sub">Kullanılan ${o.toplam} / ${2 * blok} mesai günü</p>
        ${tarihler ? `<ul class="leaves">${tarihler}</ul>` : `<p class="p-sub">${yil} yılında izin kaydı yok.</p>`}
      </details>`;
  }).join('');

  const bekleyen = kayitlar.filter((k) => k.tur === 'yillik' && k.olaganDisi && K.onayDurumu(k, onaylayanlar) === 'bekliyor');
  const yaklasan = kayitlar
    .filter((k) => k.tur === 'yillik' && !k.olaganDisi && k.durum !== 'red' && k.donus > bugun)
    .concat(kayitlar.filter((k) => k.tur === 'yillik' && k.olaganDisi && K.onayDurumu(k, onaylayanlar) === 'onayli' && k.donus > bugun))
    .sort((a, b) => a.ayrilis.localeCompare(b.ayrilis));

  const izinKarti = (k) => {
    const r = kisi(db, k.r);
    return `<article class="rec" style="--rh:${r.hue}">
      <div class="rec-top">${kimlik(r)}
        <div class="rec-main"><p class="rec-title">${esc(r.name)}</p>
        <p class="p-sub"><span>${esc(K.aralik(k.ayrilis, S.addDays(k.donus, -1)))} · ${K.gunSay(k.ayrilis, k.donus).mesai} mesai günü</span></p></div></div>
      ${k.olaganDisi ? `<p class="gerekce">Olağan dışı: ${esc(k.gerekce || '')}</p>${onaySatiri(k, onaylayanlar)}` : ''}
      <div class="rec-foot">${durumHTML(k, onaylayanlar)}${k.deneme ? '<span class="chip" data-s="haftaSonu">Deneme</span>' : ''}</div>
    </article>`;
  };

  root.innerHTML = `
    ${basHTML('İzinler', `Yıllık izin · ${yil}`, 'İzin başvurusu', 'yillik', kayitlar.some((k) => k.deneme))}
    <p class="kural">Yılda ${kural.yillikGun} gün: <b>1 yaz + 1 kış haftası</b>, her biri ${blok} mesai günü, bölünmez.
      Yaz Nisan–Eylül, kış Ekim–Mart${kural.yazAylariVarsayim ? ' (aylar onaylanacak)' : ''}.</p>
    <div class="card ltable">
      <div class="lhead"><span>Asistan</span><span>Yaz</span><span>Kış</span><span>Kalan</span></div>
      ${satirlar}
    </div>
    ${bekleyen.length ? `<div class="section-title"><h2>Onay bekleyen</h2></div><div class="stack">${bekleyen.map(izinKarti).join('')}</div>` : ''}
    ${yaklasan.length ? `<div class="section-title"><h2>Yaklaşan izinler</h2></div><div class="stack">${yaklasan.map(izinKarti).join('')}</div>` : ''}`;
}

/* ============================ Kongre ============================ */

export function renderKongre(root, { db, kurs, kayitlar, bugun }) {
  const onaylayanlar = kurs.onaylayanlar;
  const sira = { bekliyor: 0, onayli: 1, red: 2 };
  const liste = kayitlar.filter((k) => k.tur === 'kongre').sort((a, b) =>
    (sira[K.onayDurumu(a, onaylayanlar)] - sira[K.onayDurumu(b, onaylayanlar)]) || a.ayrilis.localeCompare(b.ayrilis));

  root.innerHTML = `
    ${basHTML('Kongre', 'Kongre katılımı', 'Kongre önerisi', 'kongre', kayitlar.some((k) => k.deneme))}
    <p class="kural">Onay için üç kişinin de onayı gerekir: <b>${onaylayanlar.map((x) => esc(x.ad)).join(' · ')}</b>.
      Resmi izin belgesi onaydan sonra eklenir.</p>
    ${liste.some((k) => k.deneme) ? '<p class="preview-note">Önizleme: onayları aşağıdaki isimlere dokunarak taklit edebilirsin. Canlıda her onaylayan yalnız kendi onayını verecek.</p>' : ''}
    <div class="stack">${liste.length ? liste.map((k) => kayitHTML(db, k, bugun, onaylayanlar)).join('')
      : '<div class="card empty-state"><p class="eyebrow">Henüz öneri yok</p><p>Asistanların kongre önerileri burada onaya sunulur.</p></div>'}</div>`;
}
