// Kurslar ve İzinler ekranları — herkesin gördüğü listeler.
import * as S from './schedule.js';
import * as K from './kayit.js';
import { settings } from './store.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DURUM = { kontrol: 'Belge eklendi · kontrol bekliyor', onayli: 'Onaylandı', red: 'Reddedildi', bekliyor: 'Onay bekliyor' };

const kisi = (db, id) => db.residents.find((x) => x.id === id);
const sertifikaAdi = (k) => (k.sertifika ? 'Sertifikalı' : 'Sertifikasız');

// Servis bağlıyken ekranlar tablodan gelen ortak listeyi gösterir (K.ortakMi);
// değilse önizleme: kayıtlar yalnız bu cihazda, onay dokunarak taklit edilir.
function basHTML(baslik, alt, dugme, tur, { deneme, listeHatasi } = {}) {
  const not_ = !K.ortakMi()
    ? `<p class="preview-note">Önizleme: başvurular yalnız bu cihazda saklanır, hiçbir yere gönderilmez.
        ${deneme ? '<button type="button" data-deneme-sil>Deneme kayıtlarını sil</button>' : ''}</p>`
    : listeHatasi ? '<p class="preview-note">Liste güncellenemedi; son bilinen hâli gösteriliyor.</p>' : '';
  return `
    <header class="page-head">
      <p class="eyebrow">${esc(alt)}</p>
      <h1 class="display">${esc(baslik)}</h1>
    </header>
    <button class="btn-primary btn-apply" data-basvuru="${tur}">+ ${esc(dugme)}</button>
    ${not_}`;
}

/** Onay bekleyen bir kayıt varken nasıl onaylanacağı */
const onayIpucu = () => `<p class="preview-note">${K.ortakMi()
  ? 'Onaylamak için kendi adınıza dokunun; kodunuz sorulur.'
  : 'Önizleme: isimlere dokunarak onayı taklit edebilirsin. Canlıda herkes yalnız kendi onayını verecek.'}</p>`;

function kimlik(r) {
  return `<span class="mono" style="--rh:${r.hue}">${esc(r.initials)}</span>`;
}

/** Üç onaylayanın durumu. Dokununca onay ekranı açılır (önizlemede taklit eder). */
function onaySatiri(k, onaylayanlar) {
  const o = k.onaylar || {};
  const benimKodlarim = (K.ortakMi() && settings().onayKodlari) || {};
  return `<div class="onaylar">${onaylayanlar.map((x) => {
    const d = o[x.id] || 'bos';
    const isaret = d === 'onay' ? '✓' : d === 'red' ? '✕' : '…';
    return `<button type="button" class="onay" data-onay="${x.id}" data-id="${esc(k.id)}" data-d="${d}"${benimKodlarim[x.id] ? ' data-benim' : ''}
      aria-label="${esc(x.ad)}: ${d === 'onay' ? 'onayladı' : d === 'red' ? 'reddetti' : 'bekliyor'}">
      <b>${isaret}</b> ${esc(x.ad)}</button>`;
  }).join('')}</div>`;
}

/** Sekmenin en üstündeki "Onay bekleyen" bölümü */
function bekleyenBolumu(liste, kart) {
  if (!liste.length) return '';
  return `<div class="section-title"><h2>Onay bekleyen</h2><span class="eyebrow">${liste.length}</span></div>
    ${onayIpucu()}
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
  else if (k.belgeVar) belge = '<span class="chip" data-s="haftaSonu">Belge ekli</span>';
  else if (K.onayGerekir(k) && d === 'onayli') {
    belge = `<button type="button" class="belge-ekle" data-belge-ekle="${esc(k.id)}">Resmi izin belgesini ekle</button>`;
  }
  return `<span class="chip" data-d="${d}">${metin}</span>${belge}`;
}

const KALEM = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

/** Herkese görünür; kodu yalnız başvurunun sahibi bilir (onay ve belge düğmeleri gibi) */
const duzenleDugmesi = (k) => (K.duzenlenebilir(k)
  ? `<button type="button" class="duzenle" data-duzenle="${esc(k.id)}" aria-label="Başvuruyu düzenle">${KALEM}Düzenle</button>` : '');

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
        ${k.sponsor ? `<div><dt>Sponsor</dt><dd>${esc(k.sponsor)}</dd></div>` : ''}
        ${typeof k.sertifika === 'boolean' ? `<div><dt>Sertifika</dt><dd>${sertifikaAdi(k)}</dd></div>` : ''}
      </dl>
      ${K.onayGerekir(k) ? onaySatiri(k, onaylayanlar) : ''}
      <div class="rec-foot">
        ${durumHTML(k, onaylayanlar)}
        ${k.deneme ? '<span class="chip" data-s="haftaSonu">Deneme</span>' : ''}
        ${duzenleDugmesi(k)}
      </div>
    </article>`;
}

/* ============================ Kurslar ============================ */

const ISARET = { tamam: '✓', plan: '○', bek: '…' };
const KATILIM_ADI = { tamam: 'katıldı', plan: 'onaylı, yaklaşan', bek: 'onay bekliyor' };

/** "12–13 Mar 2027 · sertifikalı · Doç. Dr. … · sponsor: …"; Excel'den gelen eski katılımda tarih yok */
function katilimBilgisi(x) {
  const k = x.k;
  const parcalar = k
    ? [K.aralik(k.kursBas, k.kursBit), `${K.gunSay(k.ayrilis, k.donus).mesai} mesai günü`,
       typeof k.sertifika === 'boolean' ? sertifikaAdi(k).toLocaleLowerCase('tr') : '', k.hoca,
       k.sponsor ? `sponsor: ${k.sponsor}` : '']
    : ['tarih kayıtlı değil'];
  if (x.d !== 'tamam') parcalar.push(KATILIM_ADI[x.d]);
  return parcalar.filter(Boolean).join(' · ');
}

/** Genel bakış: sütunda asistanlar, satırda kurs ve toplantılar */
function genelHTML(db, kurs, satirlar, kayitlar, bugun) {
  const dolu = (s) => Object.keys(s.kisiler).length > 0;
  const kurslar = satirlar.filter((s) => s.tur === 'kurs' && dolu(s));
  const toplantilar = satirlar.filter((s) => s.tur === 'toplanti' && dolu(s)).sort((a, b) => b.son.localeCompare(a.son));
  const bos = satirlar.filter((s) => s.temel && !dolu(s));
  const sayi = (r, tur) => satirlar.filter((s) => s.tur === tur && s.kisiler[r.id] && s.kisiler[r.id].d === 'tamam').length;
  // Kurs ve toplantı için klinikte olmadığı mesai günü (yalnız tarihi bilinen, yapılmış katılımlar)
  const gun = (r) => kayitlar
    .filter((k) => k.r === r.id && k.tur !== 'yillik' && K.gecerli(k, kurs.onaylayanlar) && k.kursBit < bugun)
    .reduce((n, k) => n + K.gunSay(k.ayrilis, k.donus).mesai, 0);

  const satirHTML = (s) => `
    <details class="mrow">
      <summary><span class="mad">${esc(s.ad)}${s.yil ? ` <i>${s.yil}</i>` : ''}</span>${db.residents.map((r) => {
        const x = s.kisiler[r.id];
        return `<span class="mh" data-d="${x ? x.d : ''}" style="--rh:${r.hue}" role="img"
          aria-label="${esc(r.short)}: ${x ? KATILIM_ADI[x.d] : 'yok'}">${x ? ISARET[x.d] : ''}</span>`;
      }).join('')}</summary>
      <ul class="mdetay">${db.residents.filter((r) => s.kisiler[r.id]).map((r) => {
        const x = s.kisiler[r.id];
        return (x.hepsi.length ? x.hepsi : [x]).map((g) =>
          `<li style="--rh:${r.hue}"><b>${esc(r.short)}</b><span>${esc(katilimBilgisi(g))}</span></li>`).join('');
      }).join('')}</ul>
    </details>`;

  const sayiSatiri = (ad, tur) => `<div class="msayi"><span class="mad">${ad}</span>${db.residents.map((r) =>
    `<span class="num">${sayi(r, tur)}</span>`).join('')}</div>`;

  return `
    <div class="card matris">
      <div class="mhead"><span class="mad"></span>${db.residents.map((r) =>
        `<span class="mono" style="--rh:${r.hue}" title="${esc(r.name)}">${esc(r.initials)}</span>`).join('')}</div>
      ${sayiSatiri('Kurs sayısı', 'kurs')}
      ${sayiSatiri('Toplantı sayısı', 'toplanti')}
      <div class="msayi"><span class="mad">Mesai günü</span>${db.residents.map((r) =>
        `<span class="num">${gun(r) || '—'}</span>`).join('')}</div>
      <p class="mgrup">Kurslar</p>
      ${kurslar.length ? kurslar.map(satirHTML).join('') : '<p class="mbos">Henüz kurs kaydı yok.</p>'}
      <p class="mgrup">Toplantılar</p>
      ${toplantilar.length ? toplantilar.map(satirHTML).join('') : '<p class="mbos">Henüz toplantı kaydı yok.</p>'}
    </div>
    <p class="mlejant"><span data-d="tamam">✓ katıldı</span><span data-d="plan">○ onaylı, yaklaşan</span><span data-d="bek">… onay bekliyor</span></p>
    <p class="foot">Satıra dokununca tarih, sertifika, sorumlu hoca ve sponsor açılır.</p>
    ${bos.length ? `<details class="missing card mbos-liste"><summary>Henüz kimsenin gitmediği ${bos.length} temel kurs</summary>
      <ul>${bos.map((s) => `<li>${esc(s.ad)}</li>`).join('')}</ul></details>` : ''}`;
}

/** Asistan kartları: temel kurs ilerlemesi + gittiği her kurs ve toplantı */
function asistanHTML(db, kurs, satirlar) {
  const toplam = kurs.kurslar.length;
  return db.residents.map((r) => {
    const benim = satirlar.filter((s) => s.kisiler[r.id]).map((s) => ({ s, ...s.kisiler[r.id] }));
    const tamam = benim.filter((x) => x.d === 'tamam');
    const sirada = benim.flatMap((x) => x.hepsi.filter((g) => g.d !== 'tamam').map((g) => ({ s: x.s, ...g })))
      .sort((a, b) => a.k.kursBas.localeCompare(b.k.kursBas));
    const temel = tamam.filter((x) => x.s.temel).length;
    const toplanti = tamam.filter((x) => x.s.tur === 'toplanti').length;
    const eksik = kurs.kurslar.filter((ad) => !tamam.some((x) => x.s.temel && x.s.ad === ad));
    const listede = !kurs.excelde_yok.includes(r.id);
    const etiket = (s) => (s.tur === 'toplanti' ? 'toplantı' : s.temel ? '' : 'liste dışı');
    return `
      <article class="card acard">
        <div class="acard-top">
          ${kimlik(r)}
          <div class="rec-main">
            <p class="p-name">${esc(r.name)}</p>
            <p class="p-sub"><span><b class="num">${temel}</b> / ${toplam} temel kurs${toplanti ? ` · ${toplanti} toplantı` : ''}${listede ? '' : ' · Excel’de satırı yok'}</span></p>
          </div>
        </div>
        <div class="progress"><i style="width:${(temel / toplam) * 100}%;--rh:${r.hue}"></i></div>
        ${sirada.map((x) => `<p class="planned${x.d === 'bek' ? ' planned--bek' : ''}">${x.d === 'bek' ? 'Onay bekliyor' : 'Planlanan'}: <b>${esc(x.k.kurs)}</b> · ${esc(K.aralik(x.k.kursBas, x.k.kursBit))}${x.k.hoca ? ` · ${esc(x.k.hoca)}` : ''}</p>`).join('')}
        ${tamam.length ? `<ul class="done">${tamam.map((x) => {
          const yapilan = x.hepsi.filter((g) => g.d === 'tamam').map(katilimBilgisi).join(' | ');
          const detay = [etiket(x.s), yapilan].filter(Boolean).join(' · ');
          return `<li><span class="tick">✓</span><span>${esc(x.k?.kurs || x.s.ad)}${detay ? `<small>${esc(detay)}</small>` : ''}</span></li>`;
        }).join('')}</ul>` : '<p class="p-sub">Henüz kayıtlı katılım yok.</p>'}
        <details class="missing">
          <summary>Eksik ${eksik.length} temel kurs</summary>
          <ul>${eksik.map((ad) => `<li>${esc(ad)}</li>`).join('')}</ul>
        </details>
      </article>`;
  }).join('');
}

export function renderKurslar(root, { db, kurs, kayitlar, bugun, sekme, bekleyenAcik, listeHatasi }) {
  const onaylayanlar = kurs.onaylayanlar;
  const etkinlik = kayitlar.filter((k) => k.tur !== 'yillik').sort((a, b) => b.ayrilis.localeCompare(a.ayrilis));
  const bekleyen = etkinlik.filter((k) => k.tur === 'kurs' && K.onayDurumu(k, onaylayanlar) === 'bekliyor');
  const kararli = etkinlik.filter((k) => K.onayDurumu(k, onaylayanlar) !== 'bekliyor');
  const satirlar = K.katilim(kurs, kayitlar, bugun);

  const liste = kararli.length
    ? kararli.map((k) => kayitHTML(db, kurs, k, bugun)).join('')
    : `<div class="card empty-state"><p class="eyebrow">Henüz tarihli kayıt yok</p>
       <p>Excel’deki eski katılımların tarihi yok; “Genel bakış”ta görünürler.
       Onaylanan kurs ve toplantılar burada tarihleriyle listelenir.</p></div>`;

  const sekmeler = [['genel', 'Genel bakış'], ['asistan', 'Asistanlar'], ['liste', 'Tarih listesi']];
  root.innerHTML = `
    ${basHTML('Kurslar', 'Kurs ve toplantı katılımı', 'Kurs başvurusu', 'kurs', { deneme: kayitlar.some((k) => k.deneme), listeHatasi })}
    ${bekleyen.length ? `
      <details class="bekleyen"${bekleyenAcik ? ' open' : ''}>
        <summary data-bekleyen><span>Onay bekleyen kurs</span><b class="num">${bekleyen.length}</b></summary>
        ${onayIpucu()}
        <div class="stack">${bekleyen.map((k) => kayitHTML(db, kurs, k, bugun)).join('')}</div>
      </details>` : ''}
    <div class="seg" role="tablist">${sekmeler.map(([v, ad]) =>
      `<button type="button" role="tab" data-sekme="${v}"${sekme === v ? ' data-on' : ''}>${ad}</button>`).join('')}</div>
    ${sekme === 'liste' ? `<div class="stack">${liste}</div>`
      : sekme === 'asistan' ? `<div class="stack">${asistanHTML(db, kurs, satirlar)}</div>
        <p class="foot">Altında tarih yazmayan katılımlar Excel’den geldi; tarihleri kayıtlı değil.</p>`
      : genelHTML(db, kurs, satirlar, kayitlar, bugun)}`;
}

/* ============================ İzinler ============================ */

export function renderIzinler(root, { db, kurs, kayitlar, bugun, listeHatasi }) {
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
      ${k.olaganDisi ? `<p class="gerekce">Olağan dışı${k.gerekce ? `: ${esc(k.gerekce)}` : ' durum'}</p>` : ''}
      ${K.onayGerekir(k) ? onaySatiri(k, onaylayanlar) : ''}
      <div class="rec-foot">${durumHTML(k, onaylayanlar)}${k.deneme ? '<span class="chip" data-s="haftaSonu">Deneme</span>' : ''}${duzenleDugmesi(k)}</div>
    </article>`;
  };

  root.innerHTML = `
    ${basHTML('İzinler', `Yıllık izin · ${yil}`, 'İzin başvurusu', 'yillik', { deneme: kayitlar.some((k) => k.deneme), listeHatasi })}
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

export function renderToplanti(root, { db, kurs, kayitlar, bugun, listeHatasi }) {
  const onaylayanlar = kurs.onaylayanlar;
  const sira = { bekliyor: 0, onayli: 1, red: 2 };
  const liste = kayitlar.filter((k) => k.tur === 'toplanti').sort((a, b) =>
    (sira[K.onayDurumu(a, onaylayanlar)] - sira[K.onayDurumu(b, onaylayanlar)]) || a.ayrilis.localeCompare(b.ayrilis));

  root.innerHTML = `
    ${basHTML('Toplantı', 'Toplantı ve kongreler', 'Toplantı başvurusu', 'toplanti', { deneme: kayitlar.some((k) => k.deneme), listeHatasi })}
    <p class="kural">Onay için üç kişinin de onayı gerekir: <b>${onaylayanlar.map((x) => esc(x.ad)).join(' · ')}</b>.
      Resmi izin belgesi onaydan sonra eklenir.</p>
    ${liste.some((k) => K.onayDurumu(k, onaylayanlar) === 'bekliyor') ? onayIpucu() : ''}
    <div class="stack">${liste.length ? liste.map((k) => kayitHTML(db, kurs, k, bugun)).join('')
      : '<div class="card empty-state"><p class="eyebrow">Henüz başvuru yok</p><p>Asistanların toplantı ve kongre başvuruları burada onaya sunulur.</p></div>'}</div>`;
}
