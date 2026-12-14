// Uygulama yonlendirme + olay baglama
import { load, db, opts, hospitalsOrdered, yenile, kursVerisi, kayitlar, ortakCek, listeHatasi } from './data.js';
import { settings, update } from './store.js';
import * as S from './schedule.js';
import * as UI from './ui.js';
import * as Sheet from './sheet.js';
import { renderKurslar, renderIzinler, renderToplanti } from './pages.js';
import { openBasvuru, openBelgeEkle, openDuzenle } from './basvuru.js';
import { openOnay } from './onay.js';
import * as Kayit from './kayit.js';
import { KULLANIM_KAYDI } from './config.js';

const params = new URLSearchParams(location.search);
const BOOT_AT = performance.now();
let surumNo = '';

// Emniyet: bir şey ters giderse açılış ekranı ekranı kilitlemesin
setTimeout(() => {
  const el = document.getElementById('launch');
  if (el && !el.hidden) { el.setAttribute('data-out', ''); el.hidden = true; }
}, 4000);

/** Açılış ekranı: marka en az bu kadar görünsün, sonra çözülsün */
function dismissLaunch() {
  const el = document.getElementById('launch');
  if (!el || el.dataset.gone) return;
  el.dataset.gone = '1';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = reduce ? 0 : Math.max(0, 620 - (performance.now() - BOOT_AT));
  setTimeout(() => {
    el.setAttribute('data-out', '');
    setTimeout(() => { el.hidden = true; }, reduce ? 0 : 460);
  }, wait);
}

/** Bugün — ?d=YYYY-MM-DD ile test için değiştirilebilir */
function today() {
  const forced = params.get('d');
  return /^\d{4}-\d{2}-\d{2}$/.test(forced || '') ? forced : S.iso(new Date());
}

let panels = [];      // hastane sayfalari
let active = -1;      // gorunur sayfa
let timer = null;
let onDayScreen = false;
let tab = 'panel';            // alt sekme
let kursSekme = 'genel';      // Kurslar ekranındaki görünüm
let bekleyenAcik = false;     // Kurslar ekranında "onay bekleyen" açık mı

const pager = () => document.getElementById('pager');

/* ---------------- Kim kullanıyor ---------------- */

/**
 * Kullanan kişiler listesine bir kez bildir.
 * Giriş kaydı TUTULMAZ — kim ne zaman açtı yazılmaz. Yalnızca ad + hastane,
 * ve yalnızca bunlar ilk kez belirlendiğinde ya da değiştiğinde gönderilir.
 * Yanıt okunmaz (no-cors); servis kapalıysa panel normal çalışır.
 */
function kullananBildir() {
  const ad = (settings().kullanan || '').trim();
  const hid = settings().homeHospitalId;
  if (!ad || !hid || !KULLANIM_KAYDI) return;
  // Yerel denemeler gerçek "Kullanıcılar" tablosuna yazmasın
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return;

  const h = db().hospitals.find((x) => x.id === hid);
  const imza = `${ad}|${hid}`;
  const anahtar = 'asistan-panel/bildirildi';
  try {
    if (localStorage.getItem(anahtar) === imza) return;   // değişmediyse tekrar gönderme
  } catch { /* gizli sekme */ }

  fetch(KULLANIM_KAYDI, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ad, hastane: h ? h.name : '' }),
    keepalive: true
  })
    .then(() => { try { localStorage.setItem(anahtar, imza); } catch { /* yoksay */ } })
    .catch(() => { /* ulaşılamadıysa bir dahaki açılışta yine denenir */ });
}

/** İsim sorulmadıysa önce onu sor; kaydedince devam et */
function isimSor(devam) {
  UI.showScreen('who');
  const form = document.getElementById('who-form');
  const alan = document.getElementById('who-name');
  if (!form || !alan) { devam(); return; }
  form.onsubmit = (e) => {
    e.preventDefault();
    const ad = alan.value.trim().replace(/\s+/g, ' ');
    if (ad.length < 2) { alan.focus(); return; }
    update({ kullanan: ad });
    devam();
    kullananBildir();
  };
  setTimeout(() => { try { alan.focus(); } catch { /* yoksay */ } }, 500);
}

/* ---------------- Alt sekmeler: Panel · İzinler · Kurslar ---------------- */

function sekmeIsaretle() {
  const bar = document.getElementById('tabbar');
  if (!bar) return;
  bar.hidden = false;
  bar.querySelectorAll('[data-tab]').forEach((b) => b.toggleAttribute('data-on', b.dataset.tab === tab));

  // Onay bekleyen başvurular, türüne göre sekme rozetinde
  const onaylayanlar = kursVerisi().onaylayanlar;
  const bekleyen = kayitlar().filter((k) => Kayit.onayDurumu(k, onaylayanlar) === 'bekliyor');
  const sayi = { kurslar: bekleyen.filter((k) => k.tur === 'kurs').length,
                 toplanti: bekleyen.filter((k) => k.tur === 'toplanti').length,
                 izinler: bekleyen.filter((k) => k.tur === 'yillik').length };
  bar.querySelectorAll('[data-rozet]').forEach((r) => {
    const n = sayi[r.dataset.rozet] || 0;
    r.hidden = !n;
    r.textContent = n;
  });
}

function sayfaCiz() {
  const ctx = { db: db(), kurs: kursVerisi(), kayitlar: kayitlar(), bugun: today(), sekme: kursSekme,
    bekleyenAcik, listeHatasi: listeHatasi() };
  if (tab === 'izinler') renderIzinler(document.getElementById('izinler-root'), ctx);
  else if (tab === 'kurslar') renderKurslar(document.getElementById('kurslar-root'), ctx);
  else if (tab === 'toplanti') renderToplanti(document.getElementById('toplanti-root'), ctx);
}

/** Ortak liste değiştiyse görünen ekranı ve rozetleri yeniden çiz */
function listeyiTazele(zorla) {
  ortakCek(zorla).then((gerekli) => {
    if (!gerekli) return;
    // Ad/hastane sorulan ilk açılış ekranlarında çubuk gizli kalmalı
    if (!document.getElementById('tabbar').hidden) sekmeIsaretle();
    if (tab !== 'panel') sayfaCiz();
    else if (onDayScreen) goDay(panels[active] ? panels[active].h.id : settings().homeHospitalId);
  });
}

function goTab(ad) {
  tab = ad;
  sekmeIsaretle();
  listeyiTazele();
  if (ad === 'panel') {
    const h = settings().homeHospitalId;
    if (db().hospitals.some((x) => x.id === h)) goDay(h); else goHospitals();
    return;
  }
  onDayScreen = false;
  stopTicking();
  sayfaCiz();
  UI.setTone('pick', null);
  UI.showScreen(ad);
}

function basvuruAc(tur) {
  openBasvuru({
    db: db(), kurs: kursVerisi(), kayitlar: kayitlar(), bugun: today(), tur,
    onSaved: (secilen) => {
      yenile();                              // yeni başvuru onay bekleyenlerde görünür
      if (secilen === 'kurs') bekleyenAcik = true;
      goTab({ kurs: 'kurslar', toplanti: 'toplanti', yillik: 'izinler' }[secilen]);
    }
  });
}

/* ---------------- Hastane seçim ekranı ---------------- */

function goHospitals() {
  tab = 'panel'; sekmeIsaretle();
  onDayScreen = false;
  stopTicking();
  // Ana hastane yalnızca ilk açılışta burada belirlenir; sonrasında Ayarlar'dan.
  // Izgaraya sonradan girmek sadece o hastaneye bakmak demek, seçimi değiştirmez.
  UI.renderHospitals(db(), today(), opts(), (id) => {
    if (!settings().homeHospitalId) { update({ homeHospitalId: id }); kullananBildir(); }
    goDay(id);
  }, hospitalsOrdered(), settings().homeHospitalId);
  UI.setTone('pick', null);
  UI.showScreen('hospitals');
}

/* ---------------- Yatay kaydırmalı hastane sayfaları ---------------- */

function goDay(hospitalId) {
  tab = 'panel'; sekmeIsaretle();
  const d = db();
  const sirali = hospitalsOrdered();
  const index = Math.max(0, sirali.findIndex((h) => h.id === hospitalId));

  panels = UI.renderPager(d, today(), opts(), {
    onPerson: (rid) => Sheet.openResident(db(), rid, today(), opts()),
    onSettings: openSettings,
    onGoto: (i) => scrollToPage(i, true)
  }, sirali);

  onDayScreen = true;
  UI.showScreen('day');

  // Başlık/nokta/ton kaydırma konumuna bakmadan doğrudan ayarlanır.
  // (Yerleşim hazır değilken scrollLeft okunamıyor; buna güvenmek ekranı "—" bırakıyordu.)
  active = index;
  UI.setActivePage(panels, index);
  settleScroll(index);

  bindPagerScroll();
  startTicking();
}

/** Yerleşim hazır olana kadar kaydırma konumunu ayarlamayı dener */
function settleScroll(index, tries = 0) {
  const el = pager();
  if (!el) return;
  if (!el.clientWidth) {
    if (tries < 60) requestAnimationFrame(() => settleScroll(index, tries + 1));
    return;
  }
  el.scrollTo({ left: index * el.clientWidth, behavior: 'auto' });
}

function scrollToPage(i, smooth) {
  const el = pager();
  if (!el || !el.clientWidth) return;
  el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
}

let scrollFrame = 0;
function bindPagerScroll() {
  const el = pager();
  if (!el || el.dataset.bound) return;
  el.dataset.bound = '1';
  el.addEventListener('scroll', () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; syncActive(); });
  }, { passive: true });
  window.addEventListener('resize', () => { if (onDayScreen && active >= 0) settleScroll(active); });
}

function syncActive() {
  const el = pager();
  if (!el || !el.clientWidth) return;
  const i = Math.round(el.scrollLeft / el.clientWidth);
  if (i === active || !panels[i]) return;
  active = i;
  UI.setActivePage(panels, i);
}

function openSettings() {
  Sheet.openSettings(db(), today(), () => {
    kullananBildir();
    if (onDayScreen) goDay(panels[active] ? panels[active].h.id : settings().homeHospitalId);
    else goHospitals();
  });
}

/* ---- Canlı saat + "şu an" imleci ---- */
function startTicking() {
  stopTicking();
  const tick = () => {
    const wd = db().meta.workday;
    const np = UI.nowPercent(wd);
    document.querySelectorAll('.now').forEach((n) => { n.style.left = `${np.value}%`; });
    const saat = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    document.querySelectorAll('[data-clock]').forEach((n) => {
      n.textContent = np.inside ? saat : 'mesai dışı';
    });
  };
  tick();
  timer = setInterval(tick, 30000);
}

function stopTicking() {
  if (timer) clearInterval(timer);
  timer = null;
}

/* ---- Başlat ---- */
/**
 * Açılış çökerse bir kez kendini onar: önbelleği boşalt, service worker'ı kaldır,
 * yeniden yükle. Eski kabuk dosyalarıyla yeni kodun karışması (HTML eski, JS yeni)
 * uygulamayı açılış ekranında kilitliyordu. İkinci denemede de olursa hatayı göster.
 */
async function kendiniOnar(err) {
  const anahtar = 'asistan-panel/onarildi';
  let denendi = false;
  try { denendi = sessionStorage.getItem(anahtar) === '1'; } catch { /* gizli sekme */ }

  if (!denendi) {
    try { sessionStorage.setItem(anahtar, '1'); } catch { /* yoksay */ }
    try {
      for (const k of await caches.keys()) await caches.delete(k);
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    } catch { /* desteklenmiyorsa yoksay */ }
    location.reload();
    return;
  }

  dismissLaunch();
  const shell = document.querySelector('.shell');
  if (shell) {
    shell.innerHTML = `<div class="card empty-state">
      <p class="eyebrow">Açılamadı</p>
      <p>${(err && err.message) || 'Bilinmeyen hata'}</p>
      <p style="font-size:12px;margin-top:12px;color:var(--text-3)">
        İnternet bağlantını kontrol edip tekrar dene. Sürerse uygulamayı tamamen kapatıp aç.
      </p></div>`;
  }
  document.querySelectorAll('.screen').forEach((x) => x.removeAttribute('data-active'));
  const picker = document.querySelector('[data-screen="hospitals"]');
  if (picker) picker.setAttribute('data-active', '');
}

(async function boot() {
  try {
    await load();

    // Öğe yoksa sessizce geç: önbellekte eski bir index.html kalmışsa
    // tek bir eksik düğme tüm uygulamayı düşürmemeli.
    const on = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    };
    on('btn-grid', goHospitals);
    on('btn-grid-2', goHospitals);
    on('btn-settings', openSettings);

    document.querySelectorAll('#tabbar [data-tab]').forEach((b) =>
      b.addEventListener('click', () => goTab(b.dataset.tab)));
    for (const id of ['izinler-root', 'kurslar-root', 'toplanti-root']) {
      const kok = document.getElementById(id);
      if (!kok) continue;
      kok.addEventListener('click', (e) => {
        // <details> açık/kapalı bilgisi yeniden çizimde kaybolmasın
        const ozet = e.target.closest('[data-bekleyen]');
        if (ozet) { bekleyenAcik = !ozet.parentElement.open; return; }
        const basvur = e.target.closest('[data-basvuru]');
        if (basvur) { basvuruAc(basvur.dataset.basvuru); return; }
        const s = e.target.closest('[data-sekme]');
        if (s) { kursSekme = s.dataset.sekme; sayfaCiz(); return; }
        // Onay ve belge: değişiklikten sonra panel ve rozetler de tazelensin
        const tazele = () => { yenile(); sekmeIsaretle(); sayfaCiz(); };
        const onay = e.target.closest('[data-onay]');
        if (onay) {
          if (!Kayit.ortakMi()) { Kayit.onayDondur(onay.dataset.id, onay.dataset.onay); tazele(); return; }
          const kayit = kayitlar().find((k) => k.id === onay.dataset.id);
          if (kayit) openOnay({ db: db(), kurs: kursVerisi(), kayit, kim: onay.dataset.onay, onSaved: tazele });
          return;
        }
        const be = e.target.closest('[data-belge-ekle]');
        if (be) {
          const kayit = kayitlar().find((k) => k.id === be.dataset.belgeEkle);
          if (kayit) openBelgeEkle(kayit, tazele);
          return;
        }
        const du = e.target.closest('[data-duzenle]');
        if (du) {
          const kayit = kayitlar().find((k) => k.id === du.dataset.duzenle);
          if (kayit) openDuzenle({ db: db(), kurs: kursVerisi(), kayit, kayitlar: kayitlar(), onSaved: tazele });
          return;
        }
        if (e.target.closest('[data-deneme-sil]')) {
          Kayit.denemeSil(); tazele();
        }
      });
    }

    const ac = () => {
      const last = params.get('h') || settings().homeHospitalId;
      if (db().hospitals.some((h) => h.id === last)) goDay(last); else goHospitals();
    };
    if (settings().kullanan) { ac(); kullananBildir(); } else { isimSor(ac); }
    listeyiTazele(true);
  } catch (err) {
    await kendiniOnar(err);
    return;
  }
  dismissLaunch();
  try { sessionStorage.removeItem('asistan-panel/onarildi'); } catch { /* yoksay */ }

  // Sekmeye geri dönüldüğünde tarih/saat tazelensin, konum korunsun
  let lastDate = today();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    listeyiTazele();
    if (today() !== lastDate) {                 // gün değişmiş
      lastDate = today();
      if (onDayScreen) goDay(panels[active] ? panels[active].h.id : settings().homeHospitalId);
      else goHospitals();
    }
  });

  // Yüklü sürümü altbilgide göster — "telefonumda hangi sürüm var?" sorusunun cevabı
  fetch(new URL('../sw.js', import.meta.url), { cache: 'no-store' })
    .then((r) => r.text())
    .then((t) => {
      const v = (t.match(/asistan-panel-v(\d+)/) || [])[1];
      if (v) {
        surumNo = v;
        document.querySelectorAll('[data-version]').forEach((n) => { n.textContent = `· sürüm ${v}`; });
      }
    })
    .catch(() => {});

  // Çevrimdışı çalışma (yalnızca http/https üzerinden)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register(new URL('../sw.js', import.meta.url))
      .catch((e) => console.warn('Service worker kaydedilemedi:', e.message));
  }
})();
