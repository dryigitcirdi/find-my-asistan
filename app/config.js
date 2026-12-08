// Kullanım kaydı servisi (Google Apps Script web uygulaması).
// Panel açıldığında "kim kullanıyor" bilgisi buraya gönderilir.
// Kayıtlar: Drive › "Find My Asistan — Kullanım Kaydı" tablosu.
//
// Kısıtlama değil görünürlük içindir: şifre yok, kimse engellenmez.
// Servis kapalıysa panel normal çalışmaya devam eder, kayıt sessizce atlanır.
export const KULLANIM_KAYDI =
  'https://script.google.com/macros/s/AKfycbxCPBVQ_8iJ4NKQYQ7I4C8Ddr3ZRy2Hk6KEci4NciQBunCBawMabMVIvJz9tLEtoPibow/exec';

// Başvuru servisi (Google Apps Script, kaynak: basvuru-servisi/). Başvuruyu
// "İzin ve Kurslar" tablosuna, izin onayı ekran görüntüsünü Drive'daki
// "İzin Onay Screenshotları" klasörüne yazar.
// BOŞSA uygulama önizleme modundadır: hiçbir şey gönderilmez.
export const BASVURU_SERVISI =
  'https://script.google.com/macros/s/AKfycbwnl0WS9EZFK8MS4BmmNt7FRmLCEqpAtD6S_y_Tjb7xjfk8KJbKidXsAZp8fPEqZqgc0g/exec';
