// Servisle konuşur: başvuru/onay gönderir, ortak listeyi çeker.
// Servis adresi boşsa uygulama yalnız bu cihazda çalışır (önizleme).
import { BASVURU_SERVISI } from './config.js';

export const servisAcik = () => !!BASVURU_SERVISI;

const BAGLANTI = 'Gönderilemedi. İnternet bağlantını kontrol edip tekrar dene.';

/** Tablodaki başvurular (belge, not ve gerekçe gelmez) */
export async function listeAl() {
  const dur = new AbortController();
  const sayac = setTimeout(() => dur.abort(), 20000);
  try {
    const yanit = await fetch(`${BASVURU_SERVISI}?islem=liste`, { signal: dur.signal, cache: 'no-store' });
    const sonuc = await yanit.json();
    if (!sonuc.ok || !Array.isArray(sonuc.kayitlar)) throw new Error('liste alınamadı');
    return sonuc.kayitlar;
  } finally {
    clearTimeout(sayac);
  }
}

export async function gonder(veri) {
  const dur = new AbortController();
  const sayac = setTimeout(() => dur.abort(), 60000);
  let sonuc;
  try {
    // İçerik tipi bilerek belirtilmiyor: Apps Script ön kontrol (OPTIONS) isteğini karşılamaz
    const yanit = await fetch(BASVURU_SERVISI, { method: 'POST', body: JSON.stringify(veri), signal: dur.signal });
    sonuc = await yanit.json();
  } catch {
    throw new Error(BAGLANTI);
  } finally {
    clearTimeout(sayac);
  }
  if (!sonuc.ok) throw new Error(sonuc.hata || BAGLANTI);
  return sonuc;
}
