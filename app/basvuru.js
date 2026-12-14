// Başvuru formu: kurs · toplantı · yıllık izin.
// Her başvuru üç onaya gider.
// Resmi izin ekran görüntüsü: kurs ve izinde zorunlu, toplantıda onaydan sonra eklenir.
// Sorumlu hoca (başvuruda ön ayak olan hoca): kurs ve toplantıda zorunlu, izinde isteğe bağlı.
// Sponsor: kurs ve toplantıda zorunlu, izinde sorulmaz. Asistan masrafı kendisi karşılıyorsa “Kendim”.
import * as S from './schedule.js';
import * as K from './kayit.js';
import { open, close, closeBtn } from './sheet.js';
import { settings, update } from './store.js';
import { servisAcik, gonder } from './gonder.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DIGER = '__diger';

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
const KOD_ALANI = () => (servisAcik() ? `
  <label class="field"><span>Kişisel kodun</span>
    <input name="kod" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(settings().kod || '')}">
    <small>Sana verilen 6 haneli kod. Bir kez yazman yeterli.</small></label>` : '');

const kodDegeri = (form) => form.elements.kod.value.trim().toUpperCase();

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
  const hocalar = [...(kurs.hocalar || [])].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  // Daha önce yazılmış sponsorlar öneri olarak çıkar: aynı firma farklı yazılmasın
  const sponsorlar = [...new Set(kayitlar.map((k) => k.sponsor).filter((s) => s && s !== K.KENDI_IMKANI))]
    .sort((a, b) => a.localeCompare(b, 'tr'));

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
          <select name="kurs"><option value="">Seç…</option>
            ${kurs.kurslar.map((ad) => `<option>${esc(ad)}</option>`).join('')}
            <option value="${DIGER}">Listede yok…</option>
          </select></label>
        <label class="field" data-diger hidden><span>Kursun tam adı</span>
          <input name="diger" maxlength="100" autocomplete="off"></label>
      </div>
      <div data-for="toplanti" class="grup">
        <label class="field"><span>Toplantının adı</span>
          <input name="toplanti" maxlength="120" autocomplete="off" placeholder="Küçük toplantı ya da kongre"></label>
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

      <div class="alan" role="radiogroup" aria-label="Sorumlu hoca">
        <span>Sorumlu hoca <em data-hoca-secili></em></span>
        <small data-for="etkinlik">Başvuruda ön ayak olan hoca</small>
        <div class="hoca-liste">
          <label class="hoca" data-hoca-bos><input type="radio" name="hoca" value=""><span>Belirtilmedi</span></label>
          ${hocalar.map((h) => `<label class="hoca"><input type="radio" name="hoca" value="${esc(h.ad)}"><span>${esc(h.ad)}<small>${esc(h.unvan)}</small></span></label>`).join('')}
        </div>
      </div>

      <div data-for="etkinlik" class="alan" role="radiogroup" aria-label="Sponsor">
        <span>Sponsor</span>
        <small>Katılım masrafını kim karşılıyor</small>
        <div class="secim">
          <label><input type="radio" name="sponsorTur" value="kendim"><span>Kendim</span></label>
          <label><input type="radio" name="sponsorTur" value="firma"><span>Firma / kurum</span></label>
        </div>
        <label class="field" data-sponsor-ad hidden><span>Firma ya da kurumun adı</span>
          <input name="sponsorAd" maxlength="60" autocomplete="off" list="sponsor-oneri">
          <datalist id="sponsor-oneri">${sponsorlar.map((s) => `<option value="${esc(s)}"></option>`).join('')}</datalist></label>
      </div>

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

  function oku() {
    const v = {
      r: el('r').value,
      ad: secim === 'kurs' ? (el('kurs').value === DIGER ? el('diger').value.trim() : el('kurs').value)
        : secim === 'toplanti' ? el('toplanti').value.trim() : null,
      etkBas: el('etkBas').value, etkBit: el('etkBit').value,
      sertifika: el('sertifika').value, hoca: el('hoca').value,
      sponsorTur: el('sponsorTur').value, sponsorAd: el('sponsorAd').value.trim(),
      ayrilis: el('ayrilis').value, donus: el('donus').value,
      gerekce: el('gerekce').value.trim(), not: el('not').value.trim()
    };
    v.sponsor = v.sponsorTur === 'kendim' ? K.KENDI_IMKANI : v.sponsorTur === 'firma' ? v.sponsorAd : '';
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
    goster('[data-diger]', secim === 'kurs' && el('kurs').value === DIGER);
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
