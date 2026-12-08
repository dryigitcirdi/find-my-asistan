// Onay verme: üç onaylayan, her biri yalnız kendi koduyla.
// Kodu servis denetler; uygulamada gizli bir şey tutulmaz.
import * as K from './kayit.js';
import { open, close, closeBtn } from './sheet.js';
import { settings, update } from './store.js';
import { gonder } from './gonder.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const KARAR = { onay: 'Onayladınız', red: 'Reddettiniz' };
const TUR = { kurs: 'Kurs', toplanti: 'Toplantı', yillik: 'Yıllık izin' };

export function openOnay({ db, kurs, kayit, kim, onSaved }) {
  const onayci = kurs.onaylayanlar.find((x) => x.id === kim);
  const asistan = db.residents.find((r) => r.id === kayit.r);
  if (!onayci || !asistan) return;
  const simdiki = (kayit.onaylar || {})[kim];
  const kayitliKod = (settings().onayKodlari || {})[kim] || '';
  const sonGun = kayit.tur === 'yillik' ? K.sonIzinGunu(kayit) : null;
  const tarih = sonGun ? K.aralik(kayit.ayrilis, sonGun) : K.aralik(kayit.kursBas, kayit.kursBit);

  const sheet = open(`
    <div class="sheet-head">
      <div><h2>${esc(onayci.ad)} onayı</h2>
        <p class="p-sub"><span>${esc(asistan.name)} · ${esc(kayit.kurs || TUR[kayit.tur])} · ${esc(tarih)}</span></p></div>
      ${closeBtn}
    </div>
    <form id="basvuru" novalidate>
      ${simdiki ? `<p class="calc">Şu anki karar: <b>${KARAR[simdiki]}</b></p>` : ''}
      <label class="field"><span>${esc(onayci.ad)} için onay kodu</span>
        <input name="kod" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(kayitliKod)}">
        <small>Bu onayı yalnız ${esc(onayci.ad)} verebilir. Kod bir kez yazılır, bu cihazda kalır.</small></label>
      ${kayit.belgeVar
        ? '<button type="button" class="btn-ghost" data-gor>İzin belgesini gör</button><img class="belge-buyuk" data-belge hidden alt="İzin onayı ekran görüntüsü">'
        : '<p class="calc">Bu başvuruda henüz izin belgesi yok.</p>'}
      <div class="warns" data-uyarilar></div>
      <div class="karar">
        <button type="button" class="btn-primary" data-karar="onay">Onayla</button>
        <button type="button" class="btn-ghost btn-red" data-karar="red">Reddet</button>
      </div>
      ${simdiki ? '<button type="button" class="btn-duz" data-karar="geri">Kararımı geri al</button>' : ''}
    </form>`);

  const form = sheet.querySelector('#basvuru');
  const kodAlani = form.elements.kod;
  const uyari = form.querySelector('[data-uyarilar]');
  const dugmeler = [...form.querySelectorAll('button')];
  const kod = () => kodAlani.value.trim().toUpperCase();
  let mesgul = false;

  const kilitle = (evet) => { mesgul = evet; dugmeler.forEach((b) => { b.disabled = evet || kod().length < 6; }); };
  const hataGoster = (mesaj) => { uyari.innerHTML = `<p class="warn warn--hata">${esc(mesaj)}</p>`; };
  const kodSakla = () => update({ onayKodlari: { ...(settings().onayKodlari || {}), [kim]: kod() } });

  kodAlani.addEventListener('input', () => { uyari.innerHTML = ''; kilitle(false); });
  form.addEventListener('submit', (e) => e.preventDefault());
  kilitle(false);

  form.addEventListener('click', async (e) => {
    const gor = e.target.closest('[data-gor]');
    const karar = e.target.closest('[data-karar]');
    if (mesgul || (!gor && !karar)) return;
    const buton = gor || karar;
    const yazi = buton.textContent;
    uyari.innerHTML = '';
    kilitle(true);
    buton.textContent = gor ? 'Açılıyor…' : 'Gönderiliyor…';
    try {
      if (gor) {
        const sonuc = await gonder({ islem: 'belgeGor', kim, kod: kod(), id: kayit.id });
        if (!/^data:image\//.test(sonuc.belge || '')) throw new Error('Belge açılamadı.');
        const img = form.querySelector('[data-belge]');
        img.src = sonuc.belge;
        img.hidden = false;
        kodSakla();
      } else {
        const sonuc = await gonder({ islem: 'onay', kim, kod: kod(), id: kayit.id, karar: karar.dataset.karar });
        kodSakla();
        if (sonuc.kayitlar) K.ortakAyarla(sonuc.kayitlar);
        close();
        onSaved();
        return;
      }
    } catch (hata) {
      hataGoster(hata.message);
    }
    buton.textContent = yazi;
    kilitle(false);
  });
}
