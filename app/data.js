import { settings } from './store.js';
import * as K from './kayit.js';

// Veri dosyasini yukler. Kullanici duzeltmesi yok: kadro, rotasyon, nobet ve
// mesai duzeni Drive'dan geliyor ve herkes ayni veriyi gormeli.
let raw = null;
let kurs = null;

export async function load() {
  if (!raw) {
    const al = async (yol) => {
      const res = await fetch(new URL(yol, import.meta.url), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`Veri yüklenemedi (${res.status})`);
      return res.json();
    };
    [raw, kurs] = await Promise.all([al('../data/schedule.json'), al('../data/kurs.json')]);
    yenile();
  }
  return raw;
}

/** Kurs ve izin kayıtları değişince durum motorunun izin listesini yeniden kur */
export function yenile() {
  raw.leaves = K.izinSatirlari(K.tumKayitlar(kurs), kurs.onaylayanlar);
}

export const kursVerisi = () => kurs;
export const kayitlar = () => K.tumKayitlar(kurs);

export const db = () => raw;

/** Hastaneler, ana hastane en başta olacak şekilde. Hem seçim ekranı hem
 *  kaydırma sırası bunu kullanır ki noktaların sırası tutarlı kalsın. */
export function hospitalsOrdered() {
  const home = settings().homeHospitalId;
  const list = [...raw.hospitals];
  const i = list.findIndex((h) => h.id === home);
  if (i > 0) list.unshift(list.splice(i, 1)[0]);
  return list;
}
export const opts = () => ({});
export const resident = (id) => raw.residents.find((r) => r.id === id);
export const hospital = (id) => raw.hospitals.find((h) => h.id === id);
