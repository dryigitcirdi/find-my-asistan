// Kurs / yıllık izin başvuru formu. Resmi izin onayının ekran görüntüsü zorunlu.
import * as S from './schedule.js';
import * as K from './kayit.js';
import { open, close, closeBtn } from './sheet.js';
import { settings, update } from './store.js';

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

export function openBasvuru({ db, kurs, kayitlar, bugun, tur, onSaved }) {
  let secim = tur || 'kurs';
  let belge = null;

  const varsayilanR = settings().asistanId ||
    (db.residents.find((r) => (settings().kullanan || '').toLocaleLowerCase('tr')
      .includes(r.name.split(' ')[0].toLocaleLowerCase('tr'))) || {}).id || '';

  const sheet = open(`
    <div class="sheet-head">
      <div><h2>Başvuru</h2><p class="p-sub"><span>Resmi izin onayı olmadan gönderilemez</span></p></div>
      ${closeBtn}
    </div>
    <form id="basvuru" novalidate>
      <div class="seg">
        <button type="button" data-tur="kurs">Kurs</button>
        <button type="button" data-tur="yillik">Yıllık izin</button>
      </div>

      <label class="field"><span>Asistan</span>
        <select name="r"><option value="">Seç…</option>
          ${db.residents.map((r) => `<option value="${r.id}"${r.id === varsayilanR ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}
        </select></label>

      <div data-kurs-alanlari>
        <label class="field"><span>Kurs adı</span>
          <select name="kurs"><option value="">Seç…</option>
            ${kurs.kurslar.map((ad) => `<option>${esc(ad)}</option>`).join('')}
            <option value="${DIGER}">Listede yok…</option>
          </select></label>
        <label class="field" data-diger hidden><span>Kursun tam adı</span>
          <input name="diger" maxlength="100" autocomplete="off"></label>
        <div class="field-row">
          <label class="field"><span>Kurs başlangıcı</span><input type="date" name="kursBas"></label>
          <label class="field"><span>Kurs bitişi</span><input type="date" name="kursBit"></label>
        </div>
      </div>

      <div class="field-row">
        <label class="field"><span>Ayrılacağın gün</span><input type="date" name="ayrilis"><small>o gün klinikte yoksun</small></label>
        <label class="field"><span>İşe döneceğin gün</span><input type="date" name="donus"><small>klinikte olduğun ilk gün</small></label>
      </div>
      <p class="calc" data-calc></p>

      <label class="upload">
        <input type="file" name="belge" accept="image/*">
        <span data-yukle>Resmi izin onay ekran görüntüsünü ekle <b>(zorunlu)</b></span>
        <img data-onizleme hidden alt="Seçilen belge">
      </label>

      <label class="field"><span>Not (isteğe bağlı)</span><textarea name="not" rows="2" maxlength="200"></textarea></label>

      <div class="warns" data-uyarilar></div>
      <button type="submit" class="btn-primary" disabled>Başvuruyu gönder</button>
      <p class="eksik-not" data-eksik></p>
    </form>`);

  const form = sheet.querySelector('#basvuru');
  const el = (ad) => form.elements[ad];
  const q = (s) => form.querySelector(s);

  const oku = () => ({
    r: el('r').value,
    kurs: el('kurs').value === DIGER ? el('diger').value.trim() : el('kurs').value,
    kursBas: el('kursBas').value, kursBit: el('kursBit').value,
    ayrilis: el('ayrilis').value, donus: el('donus').value,
    not: el('not').value.trim()
  });

  function degerlendir() {
    const v = oku();
    const eksik = [], hata = [], uyari = [];

    q('[data-kurs-alanlari]').hidden = secim !== 'kurs';
    q('[data-diger]').hidden = el('kurs').value !== DIGER;
    form.querySelectorAll('[data-tur]').forEach((b) =>
      b.toggleAttribute('data-on', b.dataset.tur === secim));

    if (!v.r) eksik.push('asistan');
    if (secim === 'kurs') {
      if (!v.kurs) eksik.push('kurs adı');
      if (!v.kursBas) eksik.push('kurs başlangıcı');
      if (!v.kursBit) eksik.push('kurs bitişi');
      if (v.kursBas && v.kursBit && v.kursBit < v.kursBas) hata.push('Kurs bitişi başlangıçtan önce olamaz.');
    }
    if (!v.ayrilis) eksik.push('ayrılış günü');
    if (!v.donus) eksik.push('dönüş günü');
    if (!belge) eksik.push('izin ekran görüntüsü');
    if (v.ayrilis && v.donus && v.donus <= v.ayrilis) hata.push('İşe dönüş günü, ayrılış gününden sonra olmalı.');

    const gecerliAralik = v.ayrilis && v.donus && v.donus > v.ayrilis;
    let ozet = '';
    if (gecerliAralik) {
      const g = K.gunSay(v.ayrilis, v.donus);
      ozet = `<b>${g.mesai}</b> mesai günü · ${g.takvim} takvim günü klinikte yoksun`;

      if (secim === 'kurs' && v.kursBas && v.kursBit && (v.kursBas < v.ayrilis || v.kursBit >= v.donus)) {
        uyari.push('Kurs tarihleri, ayrılış–dönüş aralığının dışında kalıyor.');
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
        const cakisan = kayitlar.some((k) => k.r === v.r && k.durum !== 'red' && k.ayrilis < v.donus && v.ayrilis < k.donus);
        if (cakisan) uyari.push('Bu tarihlerde zaten bir kaydın var.');
        if (secim === 'yillik') {
          const o = K.izinOzeti(kayitlar, v.r, v.ayrilis.slice(0, 4), bugun, kurs.izinHakki);
          if (g.mesai > o.kalan) uyari.push(`Yıllık hakkı aşıyor (kalan ${o.kalan} gün).`);
        }
      }
    }

    q('[data-calc]').innerHTML = ozet;
    q('[data-uyarilar]').innerHTML =
      hata.map((x) => `<p class="warn warn--hata">${esc(x)}</p>`).join('') +
      uyari.map((x) => `<p class="warn">${esc(x)}</p>`).join('');
    const tamam = !eksik.length && !hata.length;
    q('button[type="submit"]').disabled = !tamam;
    q('[data-eksik]').textContent = eksik.length ? `Eksik: ${eksik.join(', ')}` : '';
    return tamam;
  }

  form.querySelectorAll('[data-tur]').forEach((b) =>
    b.addEventListener('click', () => { secim = b.dataset.tur; degerlendir(); }));
  form.addEventListener('input', degerlendir);
  form.addEventListener('change', degerlendir);

  el('belge').addEventListener('change', async () => {
    const dosya = el('belge').files[0];
    belge = null;
    const img = q('[data-onizleme]');
    img.hidden = true;
    if (dosya) {
      q('[data-yukle]').textContent = 'Görsel hazırlanıyor…';
      try {
        belge = await gorselHazirla(dosya);
        img.src = belge.onizleme;
        img.hidden = false;
        q('[data-yukle]').innerHTML = `✓ ${esc(belge.ad)} — <u>değiştir</u>`;
      } catch {
        q('[data-yukle]').textContent = 'Görsel okunamadı. Ekran görüntüsü (PNG/JPG) seç.';
      }
    }
    degerlendir();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!degerlendir()) return;
    const v = oku();
    try {
      K.denemeEkle({
        id: `d${Date.now()}`, r: v.r, tur: secim,
        kurs: secim === 'kurs' ? v.kurs : null,
        kursBas: secim === 'kurs' ? v.kursBas : null,
        kursBit: secim === 'kurs' ? v.kursBit : null,
        ayrilis: v.ayrilis, donus: v.donus, not: v.not,
        belge: { ad: belge.ad, onizleme: belge.onizleme },
        durum: 'kontrol', zaman: new Date().toISOString(), deneme: true
      });
    } catch {
      q('[data-eksik]').textContent = 'Kaydedilemedi: cihaz deposu dolu olabilir.';
      return;
    }
    update({ asistanId: v.r });
    close();
    onSaved(secim);
  });

  degerlendir();
}
