# Find My Asistan

iPhone ana ekranına kısayol olarak eklenebilen, tek sayfalık (PWA) asistan nöbet/izin paneli.
Yerel klasör `asistan-panel`, GitHub deposu `find-my-asistan` (isim sonradan değişti).
Acıbadem Üniversitesi Ortopedi ve Travmatoloji — 4 hastane, 6 asistan.

**Her oturumun başında `PROGRESS.md` dosyasını oku**, hangi fazda kalındığını oradan öğren ve
iş bitirdikçe oradaki kutucukları güncelle.

## İkon ve marka
Konum işareti: eş merkezli halkalar + ortada tombul fildişi bir kemik (ortopedi göndermesi),
arkasında kehribar hale. `node tools/make-icons.js` 180/192/512 PNG üretir — bağımlılık yok,
geometri `bone` nesnesinden ayarlanır.

Kemik oranlarını değiştirirken üç kuralı bozma, yoksa kemik okunmaz hale gelir:
- **Orta boşluk:** `halfSpan - lobeR > lobeR` (iki uç birbirine yapışmasın)
- **Bel:** `2*shaftH / (2*(lobeDy+lobeR))` ≈ 0.35–0.45 (gövde topuzlardan belirgin ince olsun)
- **Topuz çentiği:** `lobeDy / lobeR` ≈ 0.65–0.75 (uçtaki iki topuz ayrışsın ama sertleşmesin)
Fazla tombullaştırınca (kısa + kalın gövde) şekil buluta dönüyor — bir kez oldu.

Kemiğin yanına alet (matkap/tornavida) eklemek denendi ve **vazgeçildi**: bir matkabın
silueti gövde–sap birleşiminden tanınır, çapraz düzende orayı kemik kapatıyor ve
180 pikselde tanınmaz bir lekeye dönüyor. Üreticide `--variant=screw|screwring|tools`
seçenekleri duruyor ama yüklü sürüm `rings` (halka + kemik). Tekrar denemeye gerek yok.
Uygulama içindeki küçük işaret `index.html`'de satır içi SVG; küçük boyda okunurluk için
sadeleştirilmiş (tek halka + daha büyük kemik). İkonun iki hali kasıtlı olarak farklı.

## Kurallar
- **Derleme adımı yok.** Saf HTML + CSS + ES modülleri. Framework, bundler, npm bağımlılığı ekleme.
- Animasyonlar yalnızca `transform` ve `opacity` üzerinden — 60fps korunmalı.
- `prefers-reduced-motion` her animasyonda dikkate alınmalı.
- Arayüz dili Türkçe.
- Tıbbi klişe görsel yok (stok doktor, mavi-yeşil hastane teması vb.).

## Haftalık bardaki renk dili
Kutu = bir günün mesaisi, dikey olarak 08:00 (alt) → 18:00 (üst).
- **Düz yeşil** — tam gün mesaide
- **Yeşil + üstte sarı şerit** — o gün burada ama nöbet çıkışı nedeniyle erken gidiyor.
  Şeridin yüksekliği çıkamadığı sürenin oranı (`--duty-gap`, 08–18 / 16:00 → %20),
  mesai saatleri değişirse kendiliğinden uyar.
- **Düz sarı** — hafta sonu nöbeti: rutin mesai yok, tüm gün nöbette
- **Kırmızı** — o gün yok (nöbet ertesi). Kliniği en çok etkileyen durum, en uyarıcı renk.
- Taralı — yıllık izin / dış rotasyon

Nöbetin hangi hastanede olduğu barda **gösterilmez**: gözlemci için önemli olan
"burada mı, kaçta çıkıyor". Nöbet yeri asistan kartının metninde yazıyor.
Eskiden sarı çerçeve + gri iç kullanılıyordu; "o gün yok" izlenimi verdiği için kaldırıldı.

## Hastane sırası
Ana hastane **yalnızca ilk açılışta** sorulur (seçim ekranı), sonrasında yalnızca
Ayarlar'dan değişir. Sonradan ızgaraya girip başka hastaneye bakmak seçimi değiştirmez.
Her sayfada çıkan "X ana hastanem olsun" önerisi kaldırıldı: tekrar eden, bilgi taşımayan
bir satırdı.

`hospitalsOrdered()` (app/data.js) ana hastaneyi listenin başına alır. Hem seçim ekranı
hem yatay kaydırma bunu kullanır — sıra ikisinde aynı olmalı, yoksa noktalar şaşırtıyor.
Ana hastane kartında kısaltma yerine "ANA" yazar.

## Kim kullanıyor listesi
Panel herkese açık, şifre yok, kimse engellenmiyor — amaç kısıtlamak değil görünürlük.
İlk açılışta ad sorulur (`data-screen="who"`), ardından hastane seçilir, sonra normal açılır.

**Giriş kaydı tutulmaz** — kim ne zaman açtı, kaç kez açtı yazılmaz. Kullanıcının açık
isteği bu. Gönderim yalnızca ad+hastane ilk kez belirlendiğinde ya da değiştiğinde olur
(`localStorage['asistan-panel/bildirildi']` imzasıyla). Sonuç: kişi başına tek satır —
Ad | Hastane | Eklendiği tarih.

**Kayıt tablosu:** Drive › Asistan Takip Programı › **Kullanıcılar**
(`1ywW-nBeF2FnZhSDCpLrbKBlsX9gr5j1m_ZsJHjCgc1M`), ilk sayfasına yazılır.

⚠️ **Script'in kendisi bir tablonun içinde yaşıyor:** clasp `create-script --type sheets`
ile kurulduğu için bir Sheets dosyasına bağlı. O dosya artık veri tutmuyor ama
**silinirse script de silinir**. Kazara silinmesin diye aynı klasöre taşındı ve adı
**"KOD — SİLMEYİN (Find My Asistan kayıt servisi)"** yapıldı
(`145eCjwdqu6Tm6_Xoc0TYdoflXse9g9bgjB-fwn-X-KY`).

Klasörün son hali — Drive › Asistan Takip Programı:
- `Kullanıcılar` — veriler buraya yazılır
- `KOD — SİLMEYİN (...)` — script bunun içinde, boş durur

- Uç nokta `app/config.js` içinde; sync görevi buraya dokunmaz.
- Gönderim `mode:'no-cors'`, yanıt okunmaz. Servis kapalıysa panel normal çalışır.
- Script kaynağı `usage-log/`. Güncellemek için:
  `cd usage-log && npx @google/clasp@3.0.6-alpha push && ... create-deployment`
- **Not:** Apps Script, API'den oluşturulan dağıtımlarda "Herkes" erişimini kendiliğinden
  uygulamıyor; sahibinin bir kez editörden Deploy etmesi gerekiyor.
- Uç nokta herkese açık olduğu için teorik olarak sahte kayıt gönderilebilir; risk düşük,
  tabloda göze çarpar ve silinir.

## Ayarlarda ne var, ne yok
Değiştirilebilen tek şey **ana hastane**. Mesai saatleri, kadro, rotasyon ve asistan
sorumluları kaldırıldı: hepsi Drive'dan okunuyor ve herkes aynı veriyi görmeli.
Ayrıca localStorage'daki düzenleme yalnızca o telefonu etkiliyordu, yani paylaşılan
bir panelde yanıltıcıydı. Ayarlar sayfası şimdi ana hastane seçimi + okunur veri
özeti + "Veriyi şimdi yenile" (önbelleği temizleyip yeniden yükler).

## Kadro mu, misafir mi
Hastane sayfası **yalnızca o hastanenin kadrosunu** listeler ve haftalık bar da yalnızca
kadroyu gösterir. Nöbet için gelen başka hastanenin asistanı ana listeye girmez;
"Bu gece burada nöbetçi" diye ayrı, sönük bir satırda görünür.

Gerekçe: hoca kendi asistanını arıyor. Maslak sayfasında Metehan ve Tarık'ın çıkması
(çünkü orada nöbetleri var) "Maslak'ın asistanı kim?" sorusunu bulanıklaştırıyordu.
Üstteki durum satırı da kadro odaklı: misafir nöbetçi buradan değil kendi hastanesinden
16:00'da çıkar, o yüzden onun adı durum satırında geçmez.

## Ekran düzeni — neden böyle
Panel, **asistan kartıyla başlar**. Kullanıcılar (18 hoca) kendi hastanesinin tek-iki
asistanını görmek için açıyor; toplam sayaç onları aşağı itiyordu. Üstteki büyük sayaç
kartı tek satırlık duruma indirildi. Kartın kendisi dört soruyu sırayla cevaplar:
bugün nerede / kaçta çıkar → yarın ne olacak → bu hafta hangi gün yok.

## Alt sekmeler — yüzen hap (09.12.2026)
Panel · İzinler · Kurslar · Toplantı, ATAdeck'teki gibi **ortada yüzen cam bir hap** (`.tabbar` > `.dock`).
Eskiden tam genişlikte 96px'lik düz bir bant vardı: ikonların altında home göstergesi payı boş,
koyu bir şerit kalıyordu. Kullanıcı: "ekran alt kısmında ölü boşluk bırakıyor, ATAdeck'te çok daha iyiydi".
**Tam genişlikte düz bant geri getirilmesin.** Kurallar:
- `.tabbar` yalnızca şeffafa kaybolan bir geçiştir ve `pointer-events: none`; dokunuşu yalnız hap yakalar,
  böylece geçişin altındaki içeriğe dokunmak ve kaydırmak engellenmez.
- İçerik hapın arkasından kayar: `.day-screen` artık ekranın dibine uzanır, `.shell` ve `.page-inner`
  alt dolgusu `--tabh` (= güvenli alan + 80px) kullanır.
- Güvenli alan tek yerden okunur: `--sab` / `--sat` (`env(safe-area-inset-*)`). Tarayıcıda ana ekran
  uygulamasını taklit etmek için sayfaya `:root{--sab:34px}` enjekte et (iOS Simülatörü bu Mac'te
  kurulu değil: tam Xcode yok). Doğrulananlar: 393×852, 320×568, 820×1000; hap 56px, altında 42px.
- Aktif sekme amber, pasif %52 beyaz; ikonlar 21px, 2px çizgi (Feather/Lucide çizgisinde). Rozet
  (`.tab-rozet`) ikonun sağ üstünde.

## Başvuru formu: sorumlu hoca ve sponsor (14.12.2026)
Kurs/toplantı başvurusunda iki ayrı soru var, karıştırılmasın:
- **Sorumlu hoca** = başvuruda ön ayak olan hoca (kimin adına gidiliyor / kim yönlendirdi).
- **Sponsor** = katılım masrafını kim karşılıyor: `Kendim` (asistan kendi cebinden; kayda `Kendi imkânıyla`
  yazılır, sabit `K.KENDI_IMKANI`) ya da `Firma / kurum` + serbest ad. Her ikisi kurs ve toplantıda zorunlu,
  yıllık izinde sorulmaz.
- Tabloda sponsor **20. sütun (T), bilerek en sonda**: Özer/Yiğit/Serkan onay sütunları (P, Q, R) ve Durum
  formülü (S) betikte sabit numarayla okunup yazılıyor; araya sütun eklemek canlı onay akışını bozar.
  T sütununu tabloda başka yere taşıma.
- Sponsor, sorumlu hoca gibi halka açık listede görünür (kimin kendi parasıyla gittiği de). Gizlenecekse
  `acikKayit`ten çıkarılır, sheet'te kalır.

### Başvuruyu düzenle (14.12.2026)
Kartlardaki **Düzenle** düğmesi başvuru sahibine yalnız **sorumlu hoca** (izinde "Belirtilmedi" de) ve kurs/toplantıda
**sponsoru** değiştirtir (`openDuzenle`, Apps Script `islem: 'duzenle'`). Kod başvurunun sahibinin kodu.
- **Onaylar, tarihler, kurs adı, belge değişmez** ve onaylar SIFIRLANMAZ: hoca/sponsor onay ölçütü değil. Bunlardan
  biri düzenlenebilir hâle getirilecekse değişiklikte onaylar sıfırlanmalı (aksi hâlde onaylanmış başvurunun tarihi sessizce
  değişir) ve onaylayanlara haber gitmeli; şu an böyle bir bildirim yok.
- Değişiklikler tabloda **21. sütun (U) "Düzenleme geçmişi"**nde eski → yeni, en yenisi üstte durur (T gibi sütun en sonda,
  taşınmaz; halka açık listede yok). Onaylayanlar sonradan değişikliği oradan görür.
- Düğme herkese görünür (onay/belge düğmeleri gibi), kodu bilmeyen bir şey yapamaz. Numarası `d` + 10–16 rakam olmayan
  kayıtta (eski Excel, tabloya elle yazılmış satır) çıkmaz: servis de bunları reddeder.

## Mimari
```
index.html            tek sayfa: seçim ekranı + yatay kaydırmalı hastane sayfaları
styles/app.css        tüm stil; renkler CSS değişkeni (--accent, --ambient-*)
app/data.js           schedule.json'u yükler (kullanıcı düzenlemesi yok)
app/schedule.js       durum motoru — saf fonksiyonlar, DOM bilmez
app/ui.js             render — panelHTML() bir hastane sayfası üretir, renderPager() dördünü kurar
app/sheet.js          asistan detayı ve ayarlar alt sayfası
tools/make-icons.js   PWA ikonlarını üretir (bağımlılıksız PNG yazıcı)
app/main.js           yönlendirme + olaylar
data/schedule.json    Drive'dan aktarılan nöbet/izin/rotasyon verisi
```

## Haftalık otomatik senkron
Zamanlanmış görev: `find-my-asistan-sync` (**her pazartesi 09:00**; geçen ay + bu ay + sonraki 3 ay taranır).
Tanım: `~/.claude/scheduled-tasks/find-my-asistan-sync/SKILL.md`
11.12.2026'da aylıktan haftalığa çevrildi: nöbet listesi sonradan giriliyor ve değişiyor
(Aralık nöbetleri 29 Kasım taramasından sonra girilmişti, uygulamada hiç yoktu; Kasım'da da üç nöbet takas edilmişti).

Yaptığı: Google Sheets bağlayıcısının `get_values` aracıyla nöbet sayfalarını (`'MM.YYYY'!B1:G150`) ve
Rotasyon Takvimi ▸ `'Yıllık izin'!A1:Z80` sayfasını JSON olarak `.sync/nobet.json` / `.sync/izin.json`'a yazar,
`tools/import-duties.js` ve `tools/import-leaves.js` ile veriye işler, `tools/verify.js` ile doğrular.
**Veri değişmediyse hiçbir şey yapmaz** (commit yok, sürüm artışı yok). Değiştiyse `tools/bump-version.js` ile
`sw.js` VERSION'ını artırır, commit + push eder. Doğrulama hata verirse ya da içe aktarıcının veri kaybı
koruması tetiklenirse (çıkış kodu 2) commit etmez, durumu raporlar.

**Ağ yoksa (çevrimdışı mod, 15.12.2026'dan beri):** okul/hastane Wi-Fi'ında 22. port kapalıdır ve `git fetch` zaman aşımına
düşer. Görev bu durumda durmaz: E-Tabloları okur, içe aktarır, veri değiştiyse `main`de yerelde commit eder (sürüm artışı
dahil) ama **push etmez**; raporun ilk satırı "ÇEVRİMDIŞI" olur. Bekleyen commit, bağlı bir ağda görev yeniden çalışınca
("Run now") ya da elle `git push origin main` ile gider. Kimlik doğrulama gibi ağ dışı fetch hatalarında hâlâ durur; ağ
kısıtını aşmaya (tünel, HTTPS) çalışmaz. **Ana klasörde push edilmemiş sync commit'i varken worktree'den özellik
push'lama:** önce onu push et, sonra özelliği `origin/main`e rebase et; yoksa `main` ile `origin/main` ayrışır ve
`sw.js` VERSION çakışır.

**Kaynağı Drive `read_file_content` ile OKUMA:** metin çıktısı tabloyu ≈13 satıra kırpar ve veri sessizce
yarım gelir (Ekim 2026 böyle yarım girmişti, üç yıllık izin kaydı da böyle eksik kalmıştı).

**Veri kaybı koruması:** bir ay eskisinin %60'ından (nöbet ertesi izin %50) ya da yıllık izin listesi
eskisinin %60'ından küçülürse içe aktarıcı hiçbir şey yazmaz ve 2 koduyla çıkar. Kaynak gerçekten öyleyse `--force`.

**Kadroya ve rotasyona dokunmaz** — onlar renk kodlarından geliyor ve 2030'a kadar dolu.
Rotasyon değişirse elle: `node tools/import-rotation.js <xlsx>`

Elle çalıştırma aynı akıştır: JSON'ları `.sync/` altına yazıp
`node tools/import-duties.js .sync/nobet.json [--dry] [--force]`,
`node tools/import-leaves.js .sync/izin.json [--dry] [--force]`, `node tools/verify.js`,
değiştiyse `node tools/bump-version.js`. `--dry` yazmadan "eski → yeni" özetini gösterir.

Görev yalnızca Claude uygulaması açıkken çalışır; kapalıysa bir sonraki açılışta çalışır.

## Gündüz kadrosu nereden geliyor
Kadro, `Asistan Rotasyon Takvimi` sayfasında **yazıyla değil hücre dolgu rengiyle** tutuluyor.
Renk anahtarı sayfanın kendi içinde, 20-23. satırlarda:
yeşil `00FF00` Altunizade · teal `00FFFF` Atakent · sarı `FFFF00` Ataşehir · magenta `FF00FF` Maslak ·
kırmızı `FF0000` dış rotasyon · turuncu `FF9900` tez dönemi.

Sütun–ay hizası: **BJ(62) = 2026-01**, her yıl 12 sütun (B(2) = 2021-01).
Satır 10'daki yıl etiketleri birleştirme yüzünden bir sütun kaymış görünür — onlara güvenme,
satır 11'deki ay numaralarını ve bu hizayı kullan.

Sayfa güncellenince yeniden içe aktarma:
```bash
# Drive → Asistan Rotasyon Takvimi → Dosya → İndir → .xlsx
node tools/import-rotation.js ~/Downloads/Asistan\ Rotasyon\ Takvimi.xlsx
```
Araç, çıkardığı sayıları sayfanın kendi özet sütunlarıyla (ATZ/ATK/ATA/MAS/ROT/TEZ)
karşılaştırıp farkları bildirir. M. Oğuz ve Can Eser'de birkaç hücrelik bilinen fark var;
toplamlar tuttuğu için bunlar özet hücrelerindeki elle yazım kayması sayıldı.

### xlsx okurken iki tuzak
1. `<c .../>` biçiminde kendini kapatan hücreler ayrı ele alınmalı. Tek regex'le okunursa
   **boş-ama-renkli** hücre kendinden sonrakini yutuyor — kadro hücreleri tam da bunlar.
   Bu hata yüzünden bir tur renkler "seyrek" görünüp yanlış sonuca götürdü.
2. Birleştirilmiş hücrelerde değer ve renk yalnızca sol üst hücrede durur; TEZ blokları böyle.

## Çalışma düzeni (varsayılan, Ayarlar'dan değiştirilebilir)
- Mesai 08:00–18:00
- Nöbetçi asistan gündüz mesaisinden **16:00**'da çıkar, akşam nöbete kalır
- Nöbet ertesi gün izinli. Kaynak tablodaki liste esastır; **pazar nöbeti tutulduysa
  ertesi pazartesi izni listede olmasa da türetilir** (`postCallOn` içinde). Kaynakta
  12 pazar nöbetinin 10'unda izin yazılı, 2'si atlanmış — kural bu boşluğu kapatıyor.
- Hafta sonu gündüz mesaisi yok; o gün hastanede olan tek kişi nöbetçidir.

## Önizleme
```bash
node /Users/yigit/Desktop/cod/asistan-panel/serve.js 4173
```
ES modülleri `file://` üzerinden çalışmaz, mutlaka sunucu üzerinden aç.
Test için tarih/hastane zorlama: `?d=2026-09-16&h=maslak`

## Service worker stratejisi
**Önce ağ, sonra önbellek** (2.5 sn zaman aşımı). Önceden "önce önbellek" idi ve
her güncelleme iki kez yenileme gerektiriyordu: ilk açılışta eski sürüm geliyor,
yeni sürüm ancak ikinci açılışta görünüyordu. Panel 18 kişiyle paylaşıldığı için
bu kabul edilemezdi. Artık çevrimiçiyken her zaman güncel, çevrimdışıyken önbellekten.
İkonlar istisna: önce önbellek (hiç değişmiyorlar).

`VERSION` sabitini yine de her yayında artır — çevrimdışı önbelleği tazeleyen şey o.

## Geliştirirken dikkat
CSS/JS değişikliği tarayıcıda görünmüyorsa `VERSION`'ı artır ya da konsolda:
```js
(await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
(await caches.keys()).forEach(k => caches.delete(k));
```
