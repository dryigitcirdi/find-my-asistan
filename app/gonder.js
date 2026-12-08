// Başvuruyu servise gönderir. Servis adresi boşsa uygulama yalnız bu cihazda çalışır.
import { BASVURU_SERVISI } from './config.js';

export const servisAcik = () => !!BASVURU_SERVISI;

const BAGLANTI = 'Gönderilemedi. İnternet bağlantını kontrol edip tekrar dene.';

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
