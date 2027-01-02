// Başvuru formu: kurs · toplantı · yıllık izin.
// Her başvuru üç onaya gider.
// Resmi izin ekran görüntüsü: kurs ve izinde zorunlu, toplantıda onaydan sonra eklenir.
// Sorumlu hoca (başvuruda ön ayak olan hoca): kurs ve toplantıda zorunlu, izinde isteğe bağlı.
// Sponsor: kurs ve toplantıda zorunlu, izinde sorulmaz. Asistan masrafı kendisi karşılıyorsa “Kendim”.
// Düzenle: başvuru sahibi kendi başvurusunun sorumlu hocasını (ve sponsorunu) sonradan değiştirir; onaylar korunur.
import * as S from './schedule.js';
import * as K from './kayit.js';
import { open, close, closeBtn } from './sheet.js';
import { settings, update } from './store.js';
import { servisAcik, gonder } from './gonder.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));


/** Ekran görüntüsünü küçült: tam hali sunucuya gidecek, küçük hali listede görünecek */
async function gorselHazirla(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, hata) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => hata(new Error('Görsel okunamadı'));
      i.src = url;
    });
    const ciz = (max, kalite) => {
      const o = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * o));
      c.height = Math.max(1, Math.round(img.naturalHeight * o));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', kalite);
    };
    return { ad: file.name, tam: ciz(1600, 0.82), onizleme: ciz(240, 0.7) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

const YUKLEME = (zorunlu) => `
  <label class="upload">
    <input type="file" name="belge" accept="image/*">
    <span data-yukle>Resmi izin onay ekran görüntüsünü ekle ${zorunlu ? '<b>(zorunlu)</b>' : ''}</span>
    <img data-onizleme hidden alt="Seçilen belge">
  </label>`;

/** Servis bağlıysa asistanın kişisel kodu: bir kez yazılır, telefonda kalır */
const KOD_ALANI = (ipucu = 'Sana verilen 6 haneli kod. Bir kez yazman yeterli.') => (servisAcik() ? `
  <label class="field"><span>Kişisel kodun</span>
    <input name="kod" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(settings().kod || '')}">
    <small>${esc(ipucu)}</small></label>` : '');

const kodDegeri = (form) => form.elements.kod.value.trim().toUpperCase();

const trSirala = (a, b) => a.localeCompare(b, 'tr');
const hocalarSirali = (kurs) => [...(kurs.hocalar || [])].sort((a, b) => trSirala(a.ad, b.ad));

/** Daha önce yazılmış sponsorlar öneri olarak çıkar: aynı firma farklı yazılmasın */
const sponsorOnerileri = (kayitlar) =>
  [...new Set(kayitlar.map((k) => k.sponsor).filter((x) => x && x !== K.KENDI_IMKANI))].sort(trSirala);

/** Sponsor seçimi → kayda yazılacak değer; '' = seçilmemiş ya da firma adı boş */
const sponsorDegeri = (tur, ad) => (tur === 'kendim' ? K.KENDI_IMKANI : tur === 'firma' ? ad : '');

/**
 * Sorumlu hoca listesi. secili: null = hiçbiri işaretli değil · '' = “Belirtilmedi” · hoca adı.
 * “Belirtilmedi” yalnız izinde görünür (formu çizen kod `data-hoca-bos` ile açıp kapatır).
 */
const HOCA_ALANI = (hocalar, secili = null) => `
  <div class="alan" role="radiogroup" aria-label="Sorumlu hoca">
    <span>Sorumlu hoca <em data-hoca-secili></em></span>
    <small data-for="etkinlik">Başvuruda ön ayak olan hoca</small>
    <div class="hoca-liste">
      <label class="hoca" data-hoca-bos><input type="radio" name="hoca" value=""${secili === '' ? ' checked' : ''}><span>Belirtilmedi</span></label>
      ${hocalar.map((h) => `<label class="hoca"><input type="radio" name="hoca" value="${esc(h.ad)}"${h.ad === secili ? ' checked' : ''}><span>${esc(h.ad)}<small>${esc(h.unvan)}</small></span></label>`).join('')}
    </div>
  </div>`;

/** Sponsor: “Kendim” ya da firma/kurum adı. secili = kayıttaki değer ('' = seçilmemiş) */
const SPONSOR_ALANI = (sponsorlar, secili = '') => {
  const kendim = secili === K.KENDI_IMKANI;
  const firma = !!secili && !kendim;
  return `
  <div data-for="etkinlik" class="alan" role="radiogroup" aria-label="Sponsor">
    <span>Sponsor</span>
    <small>Katılım masrafını kim karşılıyor</small>
    <div class="secim">
      <label><input type="radio" name="sponsorTur" value="kendim"${kendim ? ' checked' : ''}><span>Kendim</span></label>
      <label><input type="radio" name="sponsorTur" value="firma"${firma ? ' checked' : ''}><span>Firma / kurum</span></label>
    </div>
    <label class="field" data-sponsor-ad hidden><span>Firma ya da kurumun adı</span>
      <input name="sponsorAd" maxlength="60" autocomplete="off" list="sponsor-oneri" value="${firma ? esc(secili) : ''}">
      <datalist id="sponsor-oneri">${sponsorlar.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist></label>
  </div>`;
};

/** Dosya alanını bağlar; seçilen belge (ya da null) geri çağrıya verilir */
function belgeBagla(form, degisti) {
  const q = (s) => form.querySelector(s);
  form.elements.belge.addEventListener('change', async () => {
    const dosya = form.elements.belge.files[0];
    const img = q('[data-onizleme]');
    img.hidden = true;
    let sonuc = null;
    if (dosya) {
      q('[data-yukle]').textContent = 'Görsel hazırlanıyor…';
      try {
        sonuc = await gorselHazirla(dosya);
        img.src = sonuc.onizleme;
        img.hidden = false;
        q('[data-yukle]').innerHTML = `✓ ${esc(sonuc.ad)} — <u>değiştir</u>`;
      } catch {
        q('[data-yukle]').textContent = 'Görsel okunamadı. Ekran görüntüsü (PNG/JPG) seç.';
      }
    }
    degisti(sonuc);
  });
}

export function openBasvuru({ db, kurs, kayitlar, bugun, tur, onSaved }) {
  let secim = tur || 'kurs';
  let belge = null;
  let gonderiliyor = false;
  const no = `d${Date.now()}`;   // yeniden denemede aynı kalır, satır çoğalmaz
  const kural = kurs.izinKurali;
  const blok = kural.blokMesaiGunu;
  const hocalar = hocalarSirali(kurs);
  const sponsorlar = sponsorOnerileri(kayitlar);

  const varsayilanR = settings().asistanId ||
    (db.residents.find((r) => (settings().kullanan || '').toLocaleLowerCase('tr')
      .includes(r.name.split(' ')[0].toLocaleLowerCase('tr'))) || {}).id || '';

  const sheet = open(`
    <div class="sheet-head">
      <div><h2>Başvuru</h2><p class="p-sub"><span data-alt></span></p></div>
      ${closeBtn}
    </div>
    <form id="basvuru" novalidate>
      <div class="seg">
        <button type="button" data-tur="kurs">Kurs</button>
        <button type="button" data-tur="toplanti">Toplantı</button>
        <button type="button" data-tur="yillik">Yıllık izin</button>
      </div>

      <label class="field"><span>Asistan</span>
        <select name="r"><option value="">Seç…</option>
          ${db.residents.map((r) => `<option value="${r.id}"${r.id === varsayilanR ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}
        </select></label>

      <div data-for="kurs" class="grup">
        <label class="field"><span>Kurs adı</span>
          <input name="kursAdi" maxlength="100" autocomplete="off" placeholder="Kursun adını yazın"></label>
        <div class="oneri" data-oneri="kurs" hidden></div>
        <label class="field"><span>Ya da listeden seçin</span>
          <select name="kursListe"><option value="">Listeden seç…</option>
            ${kurs.kurslar.map((ad) => `<option>${esc(ad)}</option>`).join('')}
          </select></label>
      </div>
      <div data-for="toplanti" class="grup">
        <label class="field"><span>Toplantının adı</span>
          <input name="toplanti" maxlength="120" autocomplete="off" placeholder="Küçük toplantı ya da kongre"></label>
        <div class="oneri" data-oneri="toplanti" hidden></div>
      </div>
      <div data-for="etkinlik" class="field-row">
        <label class="field"><span data-etkinlik="Başlangıcı"></span><input type="date" name="etkBas"></label>
        <label class="field"><span data-etkinlik="Bitişi"></span><input type="date" name="etkBit"></label>
      </div>
      <div data-for="etkinlik" class="alan" role="radiogroup" aria-label="Sertifika">
        <span>Sertifika</span>
        <div class="secim">
          <label><input type="radio" name="sertifika" value="var"><span>Sertifikalı</span></label>
          <label><input type="radio" name="sertifika" value="yok"><span>Sertifikasız</span></label>
        </div>
      </div>

      <div data-for="yillik" class="grup">
        <label class="field" data-hafta><span>İzne çıkacağın ilk gün</span><input type="date" name="ilkgun">
          <small>Bu günden itibaren ${blok} iş günü sayılır</small></label>
        <label class="onay-kutu"><input type="checkbox" name="olagandisi">
          <span>Olağan dışı durum: ${blok} günden farklı ya da bölünmüş izin<small>Gerekçe yazman gerekir</small></span></label>
        <label class="field" data-gerekce hidden><span>Gerekçe</span><textarea name="gerekce" rows="2" maxlength="300"></textarea></label>
      </div>

      <div data-for="tarih" class="field-row">
        <label class="field"><span>Ayrılacağın gün</span><input type="date" name="ayrilis"><small>o gün klinikte yoksun</small></label>
        <label class="field"><span>İşe döneceğin gün</span><input type="date" name="donus"><small>klinikte olduğun ilk gün</small></label>
      </div>
      <p class="calc" data-calc></p>

      ${HOCA_ALANI(hocalar)}

      ${SPONSOR_ALANI(sponsorlar)}

      <div data-belge-alani>${YUKLEME(true)}</div>
      <p class="belge-sonra" data-belge-sonra hidden>Toplantıda resmi izin belgesi, üç onay verildikten sonra eklenecek.</p>

      <label class="field"><span>Not (isteğe bağlı)</span><textarea name="not" rows="2" maxlength="200"></textarea></label>
      ${KOD_ALANI()}

      <div class="warns" data-uyarilar></div>
      <button type="submit" class="btn-primary" disabled>Onaya gönder</button>
      <p class="eksik-not" data-eksik></p>
    </form>`);

  const form = sheet.querySelector('#basvuru');
  const el = (ad) => form.elements[ad];
  const q = (s) => form.querySelector(s);

  const olagan = () => secim === 'yillik' && el('olagandisi').checked;
  const haftaModu = () => secim === 'yillik' && !el('olagandisi').checked;
  const belgeSonra = () => secim === 'toplanti';            // belge onaydan sonra

  // Ad, daha önce kullanılan yazıma çevrilir (K.standartAd): aynı kurs tek satırda toplanır.
  const bilinen = (tur) => K.bilinenAdlar(kurs, kayitlar, tur);
  const kursAdi = () => K.standartAd(el('kursAdi').value, bilinen('kurs'));

  function oneriler(tur, alan) {
    const kutu = q(`[data-oneri="${tur}"]`);
    const adlar = K.benzerAdlar(el(alan).value, bilinen(tur));
    kutu.hidden = !adlar.length;
    kutu.innerHTML = adlar.length ? `<span>Bunlardan biri mi? Aynıysa dokun:</span>${adlar.map((ad) =>
      `<button type="button" data-ad="${esc(ad)}">${esc(ad)}</button>`).join('')}` : '';
  }
  const listeyiUydur = () => {
    const anahtar = K.adAnahtari(el('kursAdi').value);
    el('kursListe').value = kurs.kurslar.find((x) => K.adAnahtari(x) === anahtar) || '';
  };
  [['kurs', 'kursAdi'], ['toplanti', 'toplanti']].forEach(([tur, alan]) => {
    el(alan).addEventListener('input', () => { oneriler(tur, alan); if (tur === 'kurs') listeyiUydur(); });
    // Kutudan çıkınca standart yazım görünür: gönderilecek ad sürpriz olmasın.
    el(alan).addEventListener('change', () => {
      if (el(alan).value.trim()) el(alan).value = K.standartAd(el(alan).value, bilinen(tur));
    });
    q(`[data-oneri="${tur}"]`).addEventListener('click', (e) => {
      const b = e.target.closest('[data-ad]');
      if (!b) return;
      const { sira } = K.adAyir(el(alan).value);
      el(alan).value = sira ? `${sira}. ${b.dataset.ad}` : b.dataset.ad;
      el(alan).dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  // Listeden seçmek ad kutusunu doldurur; yazılmış sıra numarası korunur.
  el('kursListe').addEventListener('change', () => {
    if (!el('kursListe').value) return;
    const { sira } = K.adAyir(el('kursAdi').value);
    el('kursAdi').value = sira ? `${sira}. ${el('kursListe').value}` : el('kursListe').value;
    oneriler('kurs', 'kursAdi');
  });

  function oku() {
    const v = {
      r: el('r').value,
      ad: secim === 'kurs' ? kursAdi()
        : secim === 'toplanti' ? K.standartAd(el('toplanti').value, bilinen('toplanti')) : null,
      etkBas: el('etkBas').value, etkBit: el('etkBit').value,
      sertifika: el('sertifika').value, hoca: el('hoca').value,
      sponsorTur: el('sponsorTur').value, sponsorAd: el('sponsorAd').value.trim(),
      ayrilis: el('ayrilis').value, donus: el('donus').value,
      gerekce: el('gerekce').value.trim(), not: el('not').value.trim()
    };
    v.sponsor = sponsorDegeri(v.sponsorTur, v.sponsorAd);
    if (haftaModu()) {
      const ilk = el('ilkgun').value;
      const b = ilk ? K.izinBlogu(ilk, blok) : null;
      v.ayrilis = b ? b.ayrilis : '';
      v.donus = b ? b.donus : '';
    }
    return v;
  }

  function degerlendir() {
    const goster = (secici, evet) => form.querySelectorAll(secici).forEach((x) => { x.hidden = !evet; });
    goster('[data-for="kurs"]', secim === 'kurs');
    goster('[data-for="toplanti"]', secim === 'toplanti');
    goster('[data-for="etkinlik"]', secim !== 'yillik');
    goster('[data-hoca-bos]', secim === 'yillik');
    goster('[data-sponsor-ad]', secim !== 'yillik' && el('sponsorTur').value === 'firma');
    q('[data-hoca-secili]').textContent = el('hoca').value || (secim === 'yillik' ? 'isteğe bağlı' : '');
    goster('[data-for="yillik"]', secim === 'yillik');
    goster('[data-for="tarih"]', !haftaModu());
    goster('[data-hafta]', haftaModu());
    goster('[data-gerekce]', olagan());
    goster('[data-belge-alani]', !belgeSonra());
    goster('[data-belge-sonra]', belgeSonra());
    form.querySelectorAll('[data-tur]').forEach((b) => b.toggleAttribute('data-on', b.dataset.tur === secim));
    form.querySelectorAll('[data-etkinlik]').forEach((x) => {
      x.textContent = `${secim === 'toplanti' ? 'Toplantı' : 'Kurs'} ${x.dataset.etkinlik.toLocaleLowerCase('tr')}`;
    });
    sheet.querySelector('[data-alt]').textContent =
      `Üç onay gerekir: ${kurs.onaylayanlar.map((x) => x.ad).join(' · ')}`;

    const v = oku();
    const eksik = [], hata = [], uyari = [];
    if (!v.r) eksik.push('asistan');
    if (secim !== 'yillik') {
      if (!v.ad) eksik.push(secim === 'toplanti' ? 'toplantı adı' : 'kurs adı');
      if (!v.etkBas) eksik.push('başlangıç');
      if (!v.etkBit) eksik.push('bitiş');
      if (v.etkBas && v.etkBit && v.etkBit < v.etkBas) hata.push('Bitiş tarihi başlangıçtan önce olamaz.');
      if (!v.sertifika) eksik.push('sertifika durumu');
    }
    if (haftaModu()) {
      if (!v.ayrilis) eksik.push('ilk izin günü');
    } else {
      if (!v.ayrilis) eksik.push('ayrılış günü');
      if (!v.donus) eksik.push('dönüş günü');
      if (v.ayrilis && v.donus && v.donus <= v.ayrilis) hata.push('İşe dönüş günü, ayrılış gününden sonra olmalı.');
    }
    if (olagan() && v.gerekce.length < 10) eksik.push('gerekçe');
    if (secim !== 'yillik' && !v.hoca) eksik.push('sorumlu hoca');
    if (secim !== 'yillik' && !v.sponsorTur) eksik.push('sponsor');
    else if (secim !== 'yillik' && !v.sponsor) eksik.push('sponsor adı');
    if (!belgeSonra() && !belge) eksik.push('izin ekran görüntüsü');
    if (servisAcik() && kodDegeri(form).length < 6) eksik.push('kişisel kod');

    let ozet = '';
    if (v.ayrilis && v.donus && v.donus > v.ayrilis) {
      const g = K.gunSay(v.ayrilis, v.donus);
      const dnm = K.DONEM_ADI[K.donem(v.ayrilis, kural)];
      ozet = haftaModu()
        ? `<b>${esc(K.aralik(v.ayrilis, K.sonIzinGunu(v)))}</b> · ${blok} gün · ${dnm.toLocaleLowerCase('tr')} izni · işe dönüş ${esc(S.formatLongDate(v.donus))}`
        : `<b>${g.mesai}</b> mesai günü · ${g.takvim} takvim günü klinikte yoksun`;

      if (secim !== 'yillik' && v.etkBas && v.etkBit && (v.etkBas < v.ayrilis || v.etkBit >= v.donus)) {
        uyari.push('Etkinlik tarihleri, ayrılış–dönüş aralığının dışında kalıyor.');
      }
      if (v.r) {
        const nobet = db.duties.filter((d) => d.r === v.r && d.d >= v.ayrilis && d.d < v.donus);
        if (nobet.length) {
          const liste = nobet.map((d) => {
            const h = db.hospitals.find((x) => x.id === d.h);
            return `${S.parseIso(d.d).getDate()} ${K.AY_KISA[S.parseIso(d.d).getMonth()]} (${h ? h.name : d.h})`;
          }).join(', ');
          uyari.push(`Bu tarihlerde nöbetin var: ${liste}. Nöbet değişimi gerekiyor.`);
        }
        const cakisan = kayitlar.some((k) => k.r === v.r && K.onayDurumu(k, kurs.onaylayanlar) !== 'red' && k.ayrilis < v.donus && v.ayrilis < k.donus);
        if (cakisan) uyari.push('Bu tarihlerde zaten bir kaydın ya da başvurun var.');

        if (secim === 'yillik') {
          const o = K.izinOzeti(kayitlar, v.r, v.ayrilis.slice(0, 4), kural, kurs.onaylayanlar);
          const anahtar = K.donem(v.ayrilis, kural);
          const bekToplam = o.bekleyen.yaz + o.bekleyen.kis;
          if (haftaModu() && o[anahtar] > 0) {
            hata.push(`Bu yıl ${dnm.toLocaleLowerCase('tr')} izninden ${o[anahtar]} gün kullanılmış. Zorunluysa “olağan dışı durum” seçeneğini işaretle.`);
          } else if (haftaModu() && o.bekleyen[anahtar] > 0) {
            hata.push(`Bu yılın ${dnm.toLocaleLowerCase('tr')} izni için onay bekleyen başvurun var.`);
          } else if (haftaModu() && o.kalan - bekToplam < blok) {
            hata.push(`Yıllık hakkından ${Math.max(0, o.kalan - bekToplam)} gün kalmış; ${blok} günlük izin alınamıyor.`);
          } else if (olagan() && g.mesai > o.kalan) {
            uyari.push(`Yıllık hakkı aşıyor (kalan ${Math.max(0, o.kalan)} gün).`);
          }
        }
      }
    }

    q('[data-calc]').innerHTML = ozet;
    q('[data-uyarilar]').innerHTML =
      hata.map((x) => `<p class="warn warn--hata">${esc(x)}</p>`).join('') +
      uyari.map((x) => `<p class="warn">${esc(x)}</p>`).join('');
    const tamam = !eksik.length && !hata.length;
    q('button[type="submit"]').disabled = !tamam || gonderiliyor;
    q('[data-eksik]').textContent = eksik.length ? `Eksik: ${eksik.join(', ')}` : '';
    return tamam;
  }

  form.querySelectorAll('[data-tur]').forEach((b) =>
    b.addEventListener('click', () => { secim = b.dataset.tur; degerlendir(); }));
  form.addEventListener('input', degerlendir);
  form.addEventListener('change', degerlendir);
  belgeBagla(form, (b) => { belge = b; degerlendir(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (gonderiliyor || !degerlendir()) return;
    const v = oku();
    const tur = secim;
    const etkinlik = tur !== 'yillik';
    const kayit = {
      id: no, r: v.r, tur,
      kurs: etkinlik ? v.ad : null,
      kursBas: etkinlik ? v.etkBas : null, kursBit: etkinlik ? v.etkBit : null,
      ayrilis: v.ayrilis, donus: v.donus, not: v.not,
      sertifika: etkinlik ? v.sertifika === 'var' : null, hoca: v.hoca || null,
      sponsor: etkinlik ? v.sponsor : null,
      olaganDisi: olagan(), gerekce: olagan() ? v.gerekce : null,
      belge: belgeSonra() ? null : { ad: belge.ad, onizleme: belge.onizleme },
      onaylar: {}, durum: 'bekliyor', zaman: new Date().toISOString(), deneme: true
    };

    if (servisAcik()) {
      const dugme = q('button[type="submit"]');
      const kod = kodDegeri(form);
      gonderiliyor = true;
      dugme.disabled = true;
      dugme.textContent = 'Gönderiliyor…';
      let sonuc;
      try {
        sonuc = await gonder({
          islem: 'basvuru', kod, id: no, r: kayit.r, tur, ad: kayit.kurs, sertifika: kayit.sertifika,
          hoca: kayit.hoca, sponsor: kayit.sponsor, kursBas: kayit.kursBas, kursBit: kayit.kursBit, ayrilis: kayit.ayrilis,
          donus: kayit.donus, gerekce: kayit.gerekce, not: kayit.not, belge: belgeSonra() ? null : belge.tam
        });
      } catch (hata) {
        gonderiliyor = false;
        dugme.textContent = 'Onaya gönder';
        degerlendir();
        q('[data-uyarilar]').insertAdjacentHTML('afterbegin', `<p class="warn warn--hata">${esc(hata.message)}</p>`);
        return;
      }
      update({ kod });
      if (sonuc.kayitlar) K.ortakAyarla(sonuc.kayitlar);   // kayıt artık tablodan okunuyor
    } else {
      try {
        K.denemeEkle(kayit);
      } catch {
        q('[data-eksik]').textContent = 'Kaydedilemedi: cihaz deposu dolu olabilir.';
        return;
      }
    }
    update({ asistanId: v.r });
    close();
    onSaved(tur);
  });

  degerlendir();
}

/** Üç onay çıktıktan sonra resmi izin belgesini ekleme */
export function openBelgeEkle(kayit, onSaved) {
  let belge = null;
  let gonderiliyor = false;
  const id = kayit.id;
  const yolla = servisAcik() && K.ortakMi();
  const sheet = open(`
    <div class="sheet-head">
      <div><h2>İzin belgesi</h2><p class="p-sub"><span>Resmi izin onayının ekran görüntüsü</span></p></div>
      ${closeBtn}
    </div>
    <form id="basvuru" novalidate>
      ${YUKLEME(true)}
      ${yolla ? KOD_ALANI() : ''}
      <div class="warns" data-uyarilar></div>
      <button type="submit" class="btn-primary" disabled>Belgeyi kaydet</button>
    </form>`);
  const form = sheet.querySelector('#basvuru');
  const dugme = form.querySelector('button[type="submit"]');
  const uyari = form.querySelector('[data-uyarilar]');
  const degerlendir = () => { dugme.disabled = gonderiliyor || !belge || (yolla && kodDegeri(form).length < 6); };
  belgeBagla(form, (b) => { belge = b; degerlendir(); });
  form.addEventListener('input', degerlendir);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    degerlendir();
    if (dugme.disabled) return;
    if (yolla) {
      const kod = kodDegeri(form);
      gonderiliyor = true;
      uyari.innerHTML = '';
      dugme.disabled = true;
      dugme.textContent = 'Gönderiliyor…';
      let sonuc;
      try {
        sonuc = await gonder({ islem: 'belge', kod, id, r: kayit.r, belge: belge.tam });
      } catch (hata) {
        gonderiliyor = false;
        dugme.textContent = 'Belgeyi kaydet';
        degerlendir();
        uyari.innerHTML = `<p class="warn warn--hata">${esc(hata.message)}</p>`;
        return;
      }
      update({ kod });
      if (sonuc.kayitlar) K.ortakAyarla(sonuc.kayitlar);
    } else {
      K.denemeGuncelle(id, { belge: { ad: belge.ad, onizleme: belge.onizleme } });
    }
    close();
    onSaved();
  });
}

/**
 * Başvuru sahibi kendi başvurusunun sorumlu hocasını (kurs/toplantıda sponsorunu da) değiştirir.
 * Onaylar, tarihler ve belge korunur; kodu servis denetler. Tabloda eski → yeni geçmişe yazılır.
 */
export function openDuzenle({ db, kurs, kayit, kayitlar, onSaved }) {
  const asistan = db.residents.find((r) => r.id === kayit.r);
  if (!asistan) return;
  const etkinlik = kayit.tur !== 'yillik';
  const yolla = servisAcik() && K.ortakMi();
  let gonderiliyor = false;
  const ilkHoca = kayit.hoca || '';
  const ilkSponsor = etkinlik ? (kayit.sponsor || '') : '';
  const hocalar = hocalarSirali(kurs);
  // Tabloya elle yazılmış, listede olmayan bir ad da seçili görünsün; kaydedince kaybolmasın
  if (ilkHoca && !hocalar.some((h) => h.ad === ilkHoca)) hocalar.unshift({ ad: ilkHoca, unvan: 'kayıttaki ad' });
  const tarih = etkinlik ? K.aralik(kayit.kursBas, kayit.kursBit) : K.aralik(kayit.ayrilis, K.sonIzinGunu(kayit));

  const sheet = open(`
    <div class="sheet-head">
      <div><h2>Başvuruyu düzenle</h2>
        <p class="p-sub"><span>${esc(asistan.name)} · ${esc(etkinlik ? kayit.kurs : 'Yıllık izin')} · ${esc(tarih)}</span></p></div>
      ${closeBtn}
    </div>
    <form id="basvuru" novalidate>
      <p class="calc">Burada yalnız sorumlu hoca${etkinlik ? ' ve sponsor' : ''} değişir. Onaylar, tarihler ve belge olduğu gibi kalır.</p>
      ${HOCA_ALANI(hocalar, ilkHoca || (etkinlik ? null : ''))}
      ${etkinlik ? SPONSOR_ALANI(sponsorOnerileri(kayitlar), ilkSponsor) : ''}
      ${yolla ? KOD_ALANI(`Bu başvuru ${asistan.name} adına: yalnız onun kodu geçer.`) : ''}
      <div class="warns" data-uyarilar></div>
      <button type="submit" class="btn-primary" disabled>Kaydet</button>
      <p class="eksik-not" data-eksik></p>
    </form>`);

  const form = sheet.querySelector('#basvuru');
  const el = (ad) => form.elements[ad];
  const q = (s) => form.querySelector(s);

  function degerlendir() {
    const goster = (secici, evet) => form.querySelectorAll(secici).forEach((x) => { x.hidden = !evet; });
    goster('[data-for="etkinlik"]', etkinlik);
    goster('[data-hoca-bos]', !etkinlik);
    if (etkinlik) goster('[data-sponsor-ad]', el('sponsorTur').value === 'firma');
    const hoca = el('hoca').value;
    q('[data-hoca-secili]').textContent = hoca || (etkinlik ? '' : 'isteğe bağlı');
    const sponsor = etkinlik ? sponsorDegeri(el('sponsorTur').value, el('sponsorAd').value.trim()) : '';

    const eksik = [];
    if (etkinlik && !hoca) eksik.push('sorumlu hoca');
    if (etkinlik && !el('sponsorTur').value) eksik.push('sponsor');
    else if (etkinlik && !sponsor) eksik.push('sponsor adı');
    if (yolla && kodDegeri(form).length < 6) eksik.push('kişisel kod');
    const degisti = hoca !== ilkHoca || (etkinlik && sponsor !== ilkSponsor);

    q('button[type="submit"]').disabled = gonderiliyor || !degisti || eksik.length > 0;
    q('[data-eksik]').textContent = eksik.length ? `Eksik: ${eksik.join(', ')}` : degisti ? '' : 'Henüz bir şeyi değiştirmedin.';
    return { hoca, sponsor, tamam: degisti && !eksik.length };
  }

  form.addEventListener('input', degerlendir);
  form.addEventListener('change', degerlendir);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = degerlendir();
    if (gonderiliyor || !d.tamam) return;
    if (yolla) {
      const dugme = q('button[type="submit"]');
      const kod = kodDegeri(form);
      gonderiliyor = true;
      q('[data-uyarilar]').innerHTML = '';
      dugme.disabled = true;
      dugme.textContent = 'Kaydediliyor…';
      let sonuc;
      try {
        sonuc = await gonder({ islem: 'duzenle', kod, id: kayit.id, r: kayit.r, hoca: d.hoca, sponsor: etkinlik ? d.sponsor : null });
      } catch (hata) {
        gonderiliyor = false;
        dugme.textContent = 'Kaydet';
        degerlendir();
        q('[data-uyarilar]').innerHTML = `<p class="warn warn--hata">${esc(hata.message)}</p>`;
        return;
      }
      update({ kod });
      if (sonuc.kayitlar) K.ortakAyarla(sonuc.kayitlar);
    } else {
      K.denemeGuncelle(kayit.id, { hoca: d.hoca || null, ...(etkinlik ? { sponsor: d.sponsor } : {}) });
    }
    close();
    onSaved();
  });

  // Uzun listede kayıttaki hoca görünümde olsun
  const liste = q('.hoca-liste');
  const secili = liste && liste.querySelector('input:checked');
  if (secili) liste.scrollTop = Math.max(0, secili.closest('.hoca').getBoundingClientRect().top - liste.getBoundingClientRect().top + liste.scrollTop - 56);
  degerlendir();
}
