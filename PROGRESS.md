# Find My Asistan — İlerleme Takibi

> Bu dosya **oturum kesilirse kaldığı yerden devam** edebilmek için var.
> Yeni bir Claude Code oturumu açıldığında önce `CLAUDE.md` + bu dosya okunur.

## Haftalık senkron: çevrimdışı mod (15.12.2026) — görev talimatı güncellendi
14.12 sabahı ilk pazartesi çalışması, Wi-Fi'da 22. port kapalı olduğu için `git fetch`te düşüp hiçbir şey yapmadan durmuştu.
Kullanıcı hotspot'ta "Run now" dedi, akşam çalıştı (v47: Can Eser Aralık Atakent nöbeti 24→23.12); 15.12'de kaynak yeniden
okundu, değişiklik yok. Kullanıcı onayıyla `find-my-asistan-sync` talimatı değişti:
- `git fetch` **ağ hatasıyla** düşerse (zaman aşımı, bağlantı reddi, ad çözülemedi…) görev durmaz: E-Tabloları okur, içe aktarır,
  veri değiştiyse `main`de yerelde commit eder (sürüm artışı dahil), **push denemez**; rapor "ÇEVRİMDIŞI" diye başlar.
  Başka fetch hatasında (kimlik doğrulama vb.) eskisi gibi durur; ağ kısıtını aşmaya çalışmaz (tünel/HTTPS yok).
- Bekleyen commit, bağlı bir ağda görev yeniden çalışınca ("Run now") ya da elle `git push origin main` ile gider.
- **Bekleyen sync commit'i varken özellik push'lama:** önce ana klasörden onu push et, sonra worktree'yi `origin/main`e rebase et;
  yoksa `main` ile `origin/main` ayrışır (ana klasörde `git merge --ff-only` reddedilir) ve `sw.js` VERSION aynı numarayı iki kez üretir.
- `fetch` artık `GIT_SSH_COMMAND='ssh -o ConnectTimeout=15'` ile çalışır (kapalı ağda dakikalarca beklemesin); normal ağda fark yok.
- Uygulamanın bildirdiği: çalışma sırasında verilen araç onayları göreve kaydedilir ve sonraki çalışmalara uygulanır
  (14.12'de görev bir izin için durmuştu, kullanıcı onayladı).

## Başvuruyu düzenle (14.12.2026, sw v46) — CANLI (Apps Script @6 + push, 14.12 akşamı)
Kullanıcı (sponsor yayınlanınca): "canın başvurusu mevcut, şu an ondaki sorumlu hocasını değiştirebilir olsun;
başvuruyu düzenle gibi bir seçenek olması lazım." Can Eser'in başvurusu canlıda bir **yıllık izin** (hoca: Yiğit Umur Cırdı,
1/3 onaylı) olduğu için düzenleme izinde de çalışır.
- Her başvuru kartının alt şeridinde sağda **Düzenle** düğmesi (herkese görünür, kodu yalnız sahibi bilir: onay ve
  belge düğmeleri gibi). Eski Excel kaydı ve tabloya elle yazılmış satırda (numarası `d` + 10–16 rakam değil) çıkmaz.
- Pencere (`openDuzenle`, `app/basvuru.js`): **yalnız sorumlu hoca (izinde "Belirtilmedi" de) ve kurs/toplantıda sponsor**
  değişir; kayıttaki değerler işaretli gelir, listede olmayan hoca adı "kayıttaki ad" olarak başa eklenir (kaybolmasın).
  Değişiklik yoksa Kaydet kapalı. Kişisel kod başvurunun SAHİBİNİN kodu (pencere "X adına" diye söyler).
  Hoca/sponsor alanları ana formla ortak parçalardan (`HOCA_ALANI`, `SPONSOR_ALANI`) çiziliyor.
- **Onaylar, tarihler, kurs adı, belge DOKUNULMAZ** (kasıtlı: hoca/sponsor onay ölçütü değil; Can'ın 1/3'ü kaybolmasın).
  Kurs adı / tarih düzeltmesi uygulamadan YOK — istenirse ayrı iş: değişince onayları sıfırlamak gerekir.
- Apps Script `islem: 'duzenle'` (`basvuruDuzenle`): asistan kodu + satırın o asistana ait olması; kursta hoca ve sponsor
  boş olamaz; izinde sponsor gönderilse bile yazılmaz; metinler `metin()` ile (formül koruması, 60 karakter).
  Her değişiklik tabloya **21. sütun (U) "Düzenleme geçmişi"**ne `gg.aa.yyyy ss:dd · Sorumlu hoca: A → B · Sponsor: C → D`
  olarak, en yenisi üstte (en çok 10 satır) yazılır; onaylayanlar sonradan değişikliği oradan görür. Değişiklik yoksa tabloya
  dokunulmaz. U de T gibi **bilerek en sonda**, halka açık listede YOK (`liste()` 20 sütun okur). `ekSutunlar()` var olan
  tabloda T ve U başlıklarını ilk yazımda kendiliğinden açar (elle değiştirilmiş başlığa dokunmaz).
- Test (oturum dosyaları, kalıcı değil): servis 68 + düzenleme 50 kontrol, sayfa 12 + 14; 10 bilinçli hatanın (sahiplik, formül,
  izinde sponsor, onay silme, geçmiş…) hepsi yakalandı (biri başta kaçtı: boş test, düzeltildi). Tarayıcıda 393/320 px,
  sahte servis: izin ve kurs düzenleme, yanlış/başka kişinin kodu, boş firma adı, değişiklik yok, listede olmayan hoca,
  servissiz önizleme modu, ana formun gerileme denemesi.
- **Yayınlandı** (kullanıcı "push" dedi, hotspot): uzaktaki betik önceki yayınla karşılaştırıldı (fark yok), `clasp push --force` +
  `update-deployment` → **@6**; canlı liste değişmeden döndü, dağıtılan kod commit'teki kodla birebir aynı (`clasp pull` + diff),
  sonra `git push origin kurs-izin:main` + ana klasör ff. Canlı serviste Düzenle'nin kendisi DENENMEDİ (asistan kodu gerekir:
  kodlar yalnız Script Properties'te); ilk gerçek düzenleme Can'ınki olacak. U başlığı ve T başlığı canlı tabloda ilk YAZIMDA açılır.
  Sıra kuralı: önce Apps Script, SONRA push (ters sırada Düzenle "Bilinmeyen işlem" der).

## Başvuruda sponsor (14.12.2026, sw v45) — CANLI (Apps Script @5 + d1859f9, 14.12 ~17:15)
Kullanıcı "bağlandım push" deyince yayınlandı: önce uzaktaki betik yerelle kıyaslandı (fark yok), `clasp push` +
`update-deployment` (@5), canlı liste sponsor alanını döndürdü, sonra `git push origin kurs-izin:main` + ana klasör ff.
Not: T başlığı canlı tabloda İLK YAZIMDA açılır (`liste()` `sayfa()`yı çağırmaz). Kullanıcı: "sorumlu hoca altına sponsor olarak ayrı bir segment ekleyelim; hoca ön ayak olan hoca olacak,
sponsorda asistanlar bazen kendi parasıyla gidiyor, 'kendim' seçeneği de olsun."
- Kurs ve toplantı formunda Sorumlu hoca listesinin altında **Sponsor**: `[Kendim] [Firma / kurum]`;
  firma seçilince ad yazılır (daha önce yazılanlar öneri olarak çıkar). **Kurs ve toplantıda zorunlu**, izinde sorulmaz.
  "Kendim" sheet'e ve listeye `Kendi imkânıyla` (`K.KENDI_IMKANI`) olarak gider. Hoca etiketinin altına
  "Başvuruda ön ayak olan hoca" ipucu kondu.
- Apps Script: tabloya **20. sütun (T) "Sponsor"** eklendi, **bilerek sona** (onay sütunları P/Q/R ve Durum formülü
  S yerinde kalsın; canlı onay akışı kaymasın). `sayfa()` var olan tabloda başlığı ve sütunu kendiliğinden açar,
  `liste()` boş sütunlar silinmiş tabloda da çökmez. Sponsor halka açık listede (`acikKayit`) sorumlu hoca ile aynı
  kitleye görünür. Eski uygulama sponsor göndermezse başvuru yine alınır (alan boş kalır).
- Görünüm: kayıt kartlarında "Sorumlu hoca"nın yanında "Sponsor" (`app/pages.js`, `kayitHTML`).
- Test: servis 68 kontrol (sahte Google), sayfa 10 kontrol; form 393 px'te elle denendi (üç durum + gönderim).
  Test araçları kalıcı değil (oturum dosyaları): Kod.gs'i `vm` ile sahte SpreadsheetApp/DriveApp üzerinde çalıştırıyor.
- Yayın sırası kuralı (geçerli): önce Apps Script (geriye uyumlu), SONRA push. Ters sırada yeni form sponsoru
  gönderir ama eski servis yazmaz → sponsor sessizce kaybolur.

## Haftalık senkron (11.12.2026, sw v44)
Kullanıcı 11.12'de "nöbetler sistemde gözükmüyor, sonradan giriliyor, ayda 1 değil haftada 1 taransın" dedi.
Kaynak E-Tablo gerçekten sonradan düzenleniyormuş: Aralık nöbetleri (28 nöbet, 15 nöbet ertesi izin)
29 Kasım taramasından sonra girilmişti, uygulamada 11 Aralık'ta hiç yoktu; Kasım'da da üç nöbet takas edilmişti
(ör. 27.11 Maslak nöbeti Metehan'dan Tarık'a geçmişti).
- `find-my-asistan-sync`: **her pazartesi 09:00** (`0 9 * * 1`), geçen ay + bu ay + sonraki 3 ay taranır.
- Okuma yolu değişti: Drive `read_file_content` metni tabloyu **kırpıyor** (≈13 satır) — Ekim'in yarım gelmesinin
  ve 3 yıllık izin kaydının eksik kalmasının sebebi buydu. Artık Google Sheets `get_values` JSON'u:
  `.sync/nobet.json` (`{ "MM.YYYY": [[satırlar]] }`, aralık `'MM.YYYY'!B1:G150`) ve `.sync/izin.json`
  (Rotasyon Takvimi ▸ `'Yıllık izin'!A1:Z80`). Eski metin yolu çalışmaya devam eder ama KULLANILMAMALI.
- `tools/import-duties.js` / `import-leaves.js`: ay ay "eski → yeni" tablosu ve kişi başına nöbet sayısı yazar
  (kimin listesi henüz girilmemiş görünür). **Veri kaybı koruması:** bir ay eskisinin %60'ından (ertesi izin %50)
  ya da yıllık izin listesi eskisinin %60'ından küçülürse hiçbir şey yazılmaz, çıkış kodu 2; `--force` ile aşılır.
  Aynı veriyi tekrar işlemek dosyayı bayt bayt aynı bırakır (değişiklik yoksa commit yok).
- `tools/bump-version.js`: `sw.js` VERSION'ını artırır.
- Bu çalışmayla uygulamaya girenler: Aralık 2026, Kasım düzeltmeleri (+3 / −2 nöbet, −1 ertesi izin),
  3 yıllık izin kaydı (Müge 17–18 Eylül, Can 16 Ekim ve 6–14 Mart).
- **Açık:** Can Eser'in "06.03.26-14.03.26" izni Mart **2026** olarak girilmiş (geçmişte); liste sırasına göre
  Mart 2027 olması muhtemel — tablodaki yıl düzeltilirse bir sonraki taramada oturur.
- **Açık:** Aralık'ta T. Koray ve Müge'nin satırları boş (rotasyonda mı, henüz girilmedi mi bilinmiyor);
  Ocak–Haziran 2027 sayfaları şimdilik yalnızca isim içeriyor.

## Kurs ve izin takibi — CANLI (v42, 09.12.2026; 08.12'de taslak olarak başladı)
Kullanıcı 09.12'de "yayınla şimdilik bakalım, eksiklikleri yavaş yavaş düzeltiriz" dedi:
`kurs-izin` dalı `main`e hızlı ileri sarmayla girdi, `sw.js` v41 → v42.
Çalışma kopyası: `~/Desktop/cod/asistan-panel-kurs` (git worktree, dal `kurs-izin`). Ana klasör
`main`de kalıyor, çünkü senkron görevi oradaki her şeyi commit'leyip yayınlıyor.
Yayın yolu: worktree'de commit → `git push origin kurs-izin:main` → ana klasörde
`git merge --ff-only origin/main` (ana klasör geride kalırsa pazartesi senkronunun push'u reddedilir).
Önizleme: `.claude/launch.json` → `asistan-kurs` (port 4174).

Yapılan: alt sekmeler (Panel · İzinler · Kurslar · Toplantı), başvuru formu (belge zorunlu,
nöbet çakışması uyarısı), panelde "Kursta/Toplantıda" durumu (mor), `data/kurs.json` (18 kurs +
Excel katılımları + 5 yıllık izin), `tools/make-xlsx.py` (taslak Excel).
Servis bağlı: başvurular ve onaylar tabloda, uygulama oradan okuyor (ortak liste, cihazda
önbellek). Kurslar sekmesi "Genel bakış": sütunda asistanlar, satırda kurs ve toplantılar,
kurs/toplantı sayısı ve mesai günü (kullanıcı 08.12: "kim hangi kurslara, toplantılara
katıldığını gösteren genel görüntü").
**Kullanıcı kuralı (08.12): kimse başkası adına onaylayamasın, üç onay şart.**

**Verilen kararlar (08.12.2026):**
- Yıllık izin yılda 14 gün: 1 yaz + 1 kış haftası (5 mesai günü), bölünmez; olağan dışı
  durumda bölünebilir (gerekçe + onay).
- **Her başvuru (yıllık izin, kurs, toplantı) üç onay ister:** Özer, Yiğit, Serkan. Onaylanmayan
  başvuru panele ve bakiyeye girmez. Biri reddederse reddedilir (varsayım).
- Eski izin kayıtları (Can'ın 12, Müge'nin yazda 7 günü dahil) **olduğu gibi kalsın**;
  doğru olabilirler. Hata/uyarı olarak işaretleme.
- Sayım ve gösterim **gün** olarak (hafta değil). Birim: iş günü, yılda 10 (= 14 günlük
  iznin hafta sonu hariç karşılığı; kullanıcıya teyit ettirilecek). Başvuruda ilk izin
  günü seçiliyor, 5 iş günü sayılıyor.

- "Kongre" yerine **"Toplantı"** (büyük kongre olması şart değil; hocanın yanında gidilen
  küçük toplantılar da var).
- Kurs ve toplantıda **Sertifikalı / Sertifikasız** seçimi.
- Başvuruda **sorumlu hoca**, kayar listeden. Liste `data/kurs.json` → `hocalar` (22 kişi).
  **Esas kaynak bölüm sayfası** (kullanıcı gösterdi, 08.12.2026):
  `acibadem.edu.tr/akademik/lisans/tip-fakultesi/bolumler/cerrahi-tip-bilimleri/ortopedi-ve-travmatoloji-ad`
  Sayfa yalnız tarayıcıda tam okunuyor (otomatik sayfa çekme listeyi görmüyor). AVESİS'teki
  kadro bu sayfayla uyuşmuyor, kullanma.

**Prototipteki varsayımlar (onay bekliyor):**
- Yaz Nisan–Eylül, kış Ekim–Mart; takvim yılı.
- Resmi izin belgesi: kurs ve izinde başvuruyla birlikte, toplantıda onaydan sonra.
- Sorumlu hoca kurs ve toplantıda zorunlu, yıllık izinde isteğe bağlı.
- Sertifikasız katılım da temel kurs sayımına giriyor.

**Hâlâ açık:** Tahir Koray'ın kursları.

### Alt sekme tasarımı — CANLI (v43, 09.12.2026)
Kullanıcı canlıda alt çubuğu beğenmedi ("imgeler kötü, ekranın altında ölü boşluk, ATAdeck'te çok
daha iyiydi"). Düz bant yerine ATAdeck'teki gibi yüzen cam hap yapıldı (`index.html` nav + `styles/app.css`
"Alt sekmeler" bloğu; karar notu `CLAUDE.md` › "Alt sekmeler"). Tarayıcıda 3 ekran boyutunda ve 4
sekmede doğrulandı; gerçek iPhone ve iOS Simülatörü denenmedi (Xcode yok). Kullanıcı önce/sonra
görselini görüp "yayınla güzel" dedi: `sw.js` VERSION 42 → 43 (altbilgide "sürüm 43" görünür), push edildi.
Telefonda (ana ekran uygulaması) gerçek görünüm kullanıcıdan teyit bekliyor.

### Başvuru servisi (`basvuru-servisi/`) — ÇALIŞIYOR, dağıtım sürüm 4 (08.12)
- Drive › Üniversite › Asistan takip: **İzin ve Kurslar** tablosu
  (`1MWlM1HXRPbU2il_XiBJaFsHjs3xyc5gCB0W-80j-7Cg`) ve **İzin Onay Screenshotları** klasörü
  (`1y3ekGpHIruUl7MNGEEr00WTxlK9YddJt`). Sahibi ve Serkan (görüntüleme) görüyor; tabloya
  yalnız sahibi yazabiliyor.
- Betik tablonun İÇİNDE (tablo silinirse betik de gider), scriptId
  `1fSik8BV2WC9OBqSusbdivi064pyXyLpqFuhsmjn-zTRlcwbUPg5px6Rj`. Güncelleme:
  `cd basvuru-servisi && npx @google/clasp@3.0.6-alpha push --force`, ardından
  `update-deployment AKfycbwnl0WS9EZFK8MS4BmmNt7FRmLCEqpAtD6S_y_Tjb7xjfk8KJbKidXsAZp8fPEqZqgc0g`
  (adres ve erişim korunuyor). clasp bazen Google yanıtını 20 dakikaya kadar bekliyor.
  (`.clasp.json` depoda yok; `pull` Kod.js kopyası indirir, silinmezse işlevler çiftlenir.)
- Kodlar yalnız Betik Özellikleri'nde: asistan 6 hane (`KOD_<id>`), onaylayan 8 hane
  (`ONAY_ozer|yigit|serkan`). `kurulum` hepsini günlüğe yazar, tekrarı kod değiştirmez.
- `?islem=liste` herkese açık: asistan, kurs/toplantı, tarih, hoca, onay durumu. Belge adresi,
  not, gerekçe verilmez. Onay (`onay`) ve belge görme (`belgeGor`) yalnız onay koduyla.
- **Tarihler tabloda göründüğü gibi okunur** (`getDisplayValues`): Date nesnesine çevirmek
  tablo (GMT) / betik (İstanbul) farkı yüzünden bir gün geri kaydırıyordu. Sahte Google bu
  davranışı taklit ediyor.
- 08.12: gerçek deneme başvurusu geçti; canlı servis listeyi doğru tarihlerle veriyor.

**Kalan (sırayla):**
1. Kullanıcı `kurulum`u bir kez daha çalıştırıp onay kodlarını alacak (her onaylayana yalnız
   kendi kodu), deneme kaydını (`d1796730258772`) kendi koduyla onaylayacak. Kod yoksa onay
   ekranı "kod yanlış" der; bu yayını engellemez.
2. Deneme satırı (Mehmet Oğuz Çolak · "Deneme" kursu) tabloda duruyor ve **yayından beri
   herkese görünüyor** (Kurslar › Onay bekleyenler). Silinecek (kullanıcı onayıyla); görseli
   Drive bağlantısı silemiyor, kullanıcı siler.
3. iPhone'da dosya seçme ve onay denemesi.
4. Yayından sonra çıkan eksikler yavaş yavaş düzeltilecek (kullanıcı 09.12).

## Durum: CANLI — https://dryigitcirdi.github.io/find-my-asistan/

Yayına alındı 13.09.2026. Güncelleme: `git push` yeterli (Pages otomatik derler).
`sw.js` içindeki `VERSION` artırılmazsa telefonlardaki önbellek eskide kalır.

| # | Faz | Durum |
|---|-----|-------|
| 1 | Drive verisinin çekilmesi ve ayrıştırılması | ✅ Bitti |
| 2 | Veri modeli + `data/schedule.json` | ✅ Bitti |
| 3 | Durum motoru (`app/schedule.js`) | ✅ Bitti |
| 4 | Arayüz: hastane seçimi + bugün paneli | ✅ Bitti |
| 5 | Haftalık bar + asistan detayı + ayarlar | ✅ Bitti |
| 6 | PWA (manifest, ikon, service worker, offline) | ✅ Bitti |
| 7 | Yayına alma (GitHub Pages / Vercel) + iPhone kısayolu | ⬜ Bekliyor |

## Yapılacaklar (sıradaki)
- [x] ~~Yayın~~ — **canlı**. Depo `dryigitcirdi/find-my-asistan`, dağıtım anahtarı ekli,
      Pages `main`/`(root)` üzerinden yayında.
- [x] ~~Kadro tablosu bekleniyor~~ — **çözüldü**: kadro rotasyon takviminin renk kodlarından
      okunuyor, 101 ay için tanımlı (2021-12 → 2030-04). `tools/import-rotation.js` ile
      yeniden üretilebilir. Detay ve tuzaklar `CLAUDE.md` içinde.

- [ ] Ekim 2026 nöbet listesi çıkınca `data/schedule.json` güncellemesi
- [ ] İsteğe bağlı: Drive'dan otomatik senkron (şu an elle aktarım)

## Yerel çalıştırma
```bash
node /Users/yigit/Desktop/cod/asistan-panel/serve.js 4173
```
Test için tarih/hastane zorlama: `?d=2026-09-16&h=maslak`

## Kaynak veri
- Drive klasörü: `Üniversite / Asistan takip`
  - `Asistan Nöbet Tarihleri` (Sheets, id `1FKxsJKmOxqE2dlPU5rRyudSZq1uXbrBR1BX3mzrODUs`)
    - Sayfa 1 = Ağustos 2026, Sayfa 2 = Eylül 2026, Sayfa 3-5 boş şablon
  - `Asistan Rotasyon Takvimi` (Sheets, id `1Wjg4AtHUv4S1BbjmmCrvQzEbmYpuR6KDM2vcLvyFVPM`)
    - 2021-01 … 2030-12 aylık dış rotasyon matrisi + yıllık izin tablosu
- Veri **elle** `data/schedule.json` içine aktarıldı (otomatik senkron henüz yok).

## Veriden çıkan bilinen sorunlar (kaynakta düzeltilmeli)
1. **TKY** `13/06/2026` → Eylül sayfasında, `13/09/2026` olarak alındı.
2. **TKY** `10/09/2026` hem Altunizade nöbeti hem de nöbet ertesi izin.
3. **MOÇ** `02/09/2026` hem Atakent nöbeti hem de nöbet ertesi izin.
4. **MOÇ** Ağustos sayfasında Eylül tarihleri yazılı → Ağustos nöbeti yok sayıldı.
5. **TY** `5/082/2026` → `05/08/2026` olarak alındı.
6. Ataşehir sütunu her iki ayda da tamamen boş.
7. Rotasyon tablosunda **Can Eser** satırı yok (sadece izin tablosunda var).

## Veride OLMAYAN, kullanıcıdan alınacak bilgiler
- Hangi asistanın hangi hastanede **günlük kadroda** olduğu → şu an nöbet dağılımından tahmin
  ediliyor (`assignments`), uygulama içi Ayarlar'dan düzeltilebilir.
- Her hastanenin **asistan sorumlusu** → boş, Ayarlar'dan seçilecek.

## v2 — gözlemci odaklı sürüm (12.09.2026)
- Hastaneler arası **yatay kaydırma** (CSS scroll-snap): ilk sayfa hatırlanan hastane,
  yana kaydırınca diğerleri. Başlık, noktalar ve arka plan tonu kaydırmayla değişir.
- Her asistan kartında **"Yarın →" şeridi**: ertesi gün nöbetçi mi, izinli mi, gelmiyor mu.
- **Metehan Akdağ Ataşehir kadrosunda** (kullanıcı düzeltmesi). Ataşehir'de nöbet
  tutulmuyor; Ataşehir asistanı nöbetlerini diğer hastanelerde tutuyor.
  → **Nöbet yeri kadroyu göstermez**; kalan 5 asistanın kadrosu hâlâ tahmin.
- Kadro doğrulanmadıysa panelde uyarı şeridi çıkar; Ayarlar'dan "doğrula" ile kapanır.
- Asistan sorumlusu alanı "isteğe bağlı" olarak geri plana alındı.
- Anonimleştirme gerekmiyor: panel 18 hoca + 6 asistan tarafından kullanılacak,
  isimler açık kalacak. `tools/anonymize.js` yine de duruyor.

## v11 — kullanan kişiler listesi (24.09.2026)
Panel yayıldı, kimlerin kullandığı bilinmiyordu. Şifre/kısıtlama istenmedi — yalnızca görünürlük.

- İlk açılışta ad soruluyor → hastane → normal açılış. Ad+hastane **bir kez** gönderiliyor.
- **Giriş kaydı tutulmuyor** (kullanıcının açık isteği): kim ne zaman açtı yazılmıyor.
- Kayıt yeri: Drive › Asistan Takip Programı › **Kullanıcılar**
  (`1ywW-nBeF2FnZhSDCpLrbKBlsX9gr5j1m_ZsJHjCgc1M`) — Ad | Hastane | Eklendiği tarih.
- Servis: Apps Script web uygulaması, kaynağı `usage-log/`, clasp ile yönetiliyor.
  Script `KOD — SİLMEYİN (...)` adlı tablonun içinde yaşıyor, o dosya silinmemeli.
- Uçtan uca doğrulandı: kayıt düşüyor, aynı kişi tekrar gönderince yeni satır açılmıyor
  (Türkçe büyük/küçük harf duyarsız), yalnızca hastanesi güncelleniyor.
- Mevcut kullanıcılar uygulamayı silmeyecek: adı olmayan herkes bir sonraki açılışta
  isim ekranını görüyor, sonra doğrudan kendi hastanesine gidiyor.

### Not
Apps Script ~3-4 sn'de yanıt veriyor; gönderim başarısızsa imza kaydedilmediği için
bir sonraki açılışta yeniden deneniyor.

## v10 — yayında ve kullanımda (13.09.2026)
Link 18 hocayla paylaşıldı. Sürüm 36.

### Sonraki tur için biriken fikirler
- Hafta sonları "Bu hafta" barı tümüyle geçmişte kalıyor; o günlerde gelecek haftayı
  öne almak mantıklı olabilir
- Yıllık izin hâlâ mavi taralı; "yok" demek olan her şeyi kırmızı ailesine almak
  düşünülebilir (kullanıcıya soruldu, karar verilmedi)
- Asistan sorumlusu alanı veride boş duruyor, arayüzden kaldırıldı
- Şifre gerekirse Netlify/Cloudflare Pages'e taşınabilir (GitHub Pages ücretsiz planda
  şifre desteklemiyor)
- Ameliyat planlaması için iki hafta yetiyor mu, aylık görünüm karta alınmalı mı

## v9 — kadro/misafir ayrımı ve sade ayarlar (13.09.2026)
- Hastane sayfası yalnızca kendi kadrosunu listeliyor; nöbet için gelen asistan
  ayrı "Bu gece burada nöbetçi" satırında.
- Ayarlardan mesai saati, kadro ve asistan sorumlusu kaldırıldı — Drive'dan okunuyor.
  Geriye ana hastane seçimi, okunur veri özeti ve "Veriyi şimdi yenile" kaldı.
- Service worker "önce ağ"a geçti; güncellemeler tek açılışta geliyor.
- Altbilgide yüklü sürüm görünüyor.

## v8 — haftalık bar renk dili sadeleşti (13.09.2026)
"Başka hastanede nöbet" sarı çerçeve + gri iç olarak gösteriliyordu ve asistan o gün
yokmuş gibi duruyordu. Oysa gün boyu burada, sadece 16:00'da çıkıyor. Artık nöbetçi
günler mesai yeşili, üstte çıkamadığı 2 saate denk gelen sarı şerit. Nöbetin hangi
hastanede olduğu bardan kaldırıldı (kart metninde duruyor). Hafta sonu nöbeti düz sarı.

## v7 — ameliyat planlama ayarları (13.09.2026)
- **Gelecek hafta barı** eklendi. Gerekçe: hoca "bugün ameliyat gelirse haftaya hangi gün
  müsait" diye bakıyor; pazar günü yalnızca geçmiş hafta görünüyordu. Kartta da
  "Gelecek hafta ..." satırı var.
- **Nöbet ertesi rengi mordan kırmızıya** çevrildi. Gerekçe: kliniği en çok etkileyen
  faktör asistanın o gün olmaması, en dikkat çekici renk onda olmalı.
- **Veri notları açılır kapanır** oldu (varsayılan kapalı, rozet sayıyı gösteriyor).
- Haftalık bar açıklaması iki karttan birine indirildi.

## v6 — otomatik senkron (13.09.2026)
- `find-my-asistan-sync` zamanlanmış görevi kuruldu: her ayın 29'u 09:00.
  Drive → içe aktar → doğrula → sw VERSION artır → commit + push.
- Nöbet ve izin verisi artık elle girilmiyor; `tools/import-duties.js` ve
  `tools/import-leaves.js` Drive metnini ayrıştırıyor. Doğrulama: ayrıştırıcı
  elle girilen Eylül verisini birebir üretti (44 nöbet, 26 ertesi izin, 0 fark).
- `tools/verify.js` yayın öncesi sağlık kontrolü yapıyor; hata varsa commit yok.
- **Ana hastane** artık kalıcı, yana kaydırmak değiştirmiyor.
- **11.12.2026:** aylıktan haftalığa çevrildi, okuma yolu Sheets `get_values`'a geçti (en üstteki "Haftalık senkron" bölümü).

## v5 — gözlemci odaklı düzen (12.09.2026)
- Panel artık **asistan kartıyla başlıyor**; büyük sayaç kartı tek satırlık duruma indi.
  Hoca uygulamayı açınca ilk ekranda kendi asistanının durumunu görüyor.
- Kartta düz cümleyle haftalık özet: "Bu hafta Çar yok · Sal ve Cum 16:00'da çıkar".
- **Pazar nöbeti → pazartesi nöbet ertesi izni** kuralı motora eklendi; kaynak listedeki
  kayıt esas, eksikse türetiliyor (kaynakta 2 pazar nöbetinin ertesi yazılmamış).

## v4 — kadro renk kodlarından okunuyor (12.09.2026)
Rotasyon takviminde gündüz kadrosu hücre dolgu rengiyle tutuluyormuş. Artık 101 ay için
kadro veride: Eylül 2026 → Müge Altunizade, Metehan Ataşehir, M. Oğuz Maslak,
Tarık Altunizade, Can Atakent, T. Koray Acil rotasyonunda. Kasım'da kadro kendiliğinden
değişiyor. Önceki tahminlerimden ikisi (M. Oğuz, Tarık) yanlışmış.
"Kadro tahmin edildi" uyarısı kaldırıldı; yerine "Bu ay klinik dışında" satırı geldi.
Can Eser'in rotasyon satırı ilk aktarımda atlanmıştı, artık var.

## v3 — açılış ekranı ve mevcut sayımı düzeltmeleri (12.09.2026)
- **Açılış ekranı:** uygulama her açılışta marka (kemik işareti + "Find My Asistan")
  gösterip panele çözülüyor. Önceden isim yalnızca seçim ekranında ve panelin
  en altında görünüyordu; kayıtlı hastaneyle açılınca hiç görünmüyordu.
- **Kaydırma hatası:** yerleşim hazır olmadan `scrollLeft` ayarlanınca sessizce iptal
  oluyor, üst bar "—" kalıyor ve ton ayarlanmıyordu. Artık başlık/nokta/ton kaydırma
  konumundan bağımsız ayarlanıyor, kaydırma ise yerleşim hazır olana kadar deneniyor.
- **Hafta sonu mevcudu:** kadrosu burada olup nöbeti başka hastanede olan kişi
  "sahada" sayılıyordu; burada nöbetçi olan misafir ise sayılmıyordu. İkisi de düzeltildi.
  Hafta sonu beklenen mevcut artık kadro değil, o günkü nöbetçi sayısı.
- Kadrodaki biri başka hastanede nöbetçiyse hero satırı bunu söylüyor.

## İkon kararı (12.09.2026)
Yüklü sürüm: **halka + ponçik kemik** (`--variant=rings`). Kemiğin yanına matkap/tornavida
eklemek denendi, vazgeçildi — gerekçe `CLAUDE.md` içinde.

## Kararlar
- **16:00 kuralı** (kullanıcı onayladı 12.09.2026): nöbetçi asistan gündüz mesaisinden
  16:00'da çıkar, geceyi nöbette geçirir, ertesi gün izinlidir.
- **Barındırma** (kullanıcı seçti): GitHub Pages, public depo, `robots.txt` + `noindex`,
  isimler tam hâliyle. Anonim sürüm isteyen olursa `node tools/anonymize.js`.
