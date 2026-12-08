#!/usr/bin/env python3
"""Kurs ve izin takibi Excel'i (bağımlılıksız). Kaynak: data/kurs.json + data/schedule.json.
   python3 tools/make-xlsx.py <çıktı.xlsx> [--bugun YYYY-MM-DD]"""
import json, sys, zipfile, datetime as dt, pathlib
from xml.sax.saxutils import escape

KOK = pathlib.Path(__file__).resolve().parent.parent
kurs = json.loads((KOK / 'data/kurs.json').read_text())
db = json.loads((KOK / 'data/schedule.json').read_text())
cikti = sys.argv[1]
bugun = dt.date.fromisoformat(sys.argv[sys.argv.index('--bugun') + 1]) if '--bugun' in sys.argv else dt.date.today()
isim = {r['id']: r['name'] for r in db['residents']}
sira = [r['id'] for r in db['residents']]

def seri(d): return (d - dt.date(1899, 12, 30)).days
def d(s): return dt.date.fromisoformat(s)
def is_gunu(a, b):  # a..b dahil, Pzt-Cum
    return sum(1 for i in range((b - a).days + 1) if (a + dt.timedelta(i)).weekday() < 5)
def kol(n):
    s = ''
    while n:
        n, r = divmod(n - 1, 26); s = chr(65 + r) + s
    return s

# stil indeksleri
BASLIK, DIK, METIN, EVET, HAYIR, BOS, TARIH, SAYI, BUYUK, NOT = range(1, 11)

def hucre(ref, v=None, s=METIN, f=None):
    st = f' s="{s}"'
    if f is not None:
        cached = '' if v is None else f'<v>{v}</v>'
        return f'<c r="{ref}"{st}><f>{escape(f)}</f>{cached}</c>'
    if v is None:
        return f'<c r="{ref}"{st}/>'
    if isinstance(v, (int, float)):
        return f'<c r="{ref}"{st}><v>{v}</v></c>'
    return f'<c r="{ref}"{st} t="inlineStr"><is><t xml:space="preserve">{escape(str(v))}</t></is></c>'

def sayfa(satirlar, genislik, don=None, yuk=None, secim=None):
    cols = ''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(genislik, 1))
    pane = ''
    if don:
        c, r = don  # sol sütun sayısı, üst satır sayısı
        attrs = (f' xSplit="{c}"' if c else '') + (f' ySplit="{r}"' if r else '')
        pane = f'<pane{attrs} topLeftCell="{kol(c+1)}{r+1}" activePane="bottomRight" state="frozen"/>'
    rows = ''
    for i, cells in enumerate(satirlar, 1):
        h = f' ht="{yuk[i]}" customHeight="1"' if yuk and i in yuk else ''
        rows += f'<row r="{i}"{h}>{"".join(cells)}</row>'
    dv = ''
    if secim:  # açılır listeler: [(hücre aralığı, kaynak)]
        dv = f'<dataValidations count="{len(secim)}">' + ''.join(
            f'<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="{alan}"><formula1>{escape(kaynak)}</formula1></dataValidation>'
            for alan, kaynak in secim) + '</dataValidations>'
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f'<sheetViews><sheetView workbookViewId="0">{pane}</sheetView></sheetViews>'
            f'<sheetFormatPr defaultRowHeight="16"/><cols>{cols}</cols><sheetData>{rows}</sheetData>{dv}'
            '<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>'
            '<pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/></worksheet>')

TR = 'abcçdefgğhıijklmnoöpqrsştuüvwxyz'
def tr_sira(s):
    return [TR.find(c) for c in s.replace('I', 'ı').replace('İ', 'i').lower()]
hocalar = sorted(kurs['hocalar'], key=lambda h: tr_sira(h['ad']))
HOCA = f'Hocalar!$A$2:$A${len(hocalar) + 1}'
SERTIFIKA = '"Sertifikalı,Sertifikasız"'
ONAY = '"Onay,Red"'

# ---------- 1) Kurs Takibi (matris) ----------
K = kurs['kurslar']; n = len(K)
s1 = [[hucre('A1', 'Asistan Temel Kurs Katılımları', BUYUK)],
      [hucre('A2', 'Asistan', BASLIK)] + [hucre(f'{kol(i+2)}2', ad, BASLIK) for i, ad in enumerate(K)]
      + [hucre(f'{kol(n+2)}2', 'Katıldığı', BASLIK), hucre(f'{kol(n+3)}2', 'Eksik', BASLIK)]]
for j, r in enumerate(sira):
    sat = j + 3
    var = kurs['gecmis'].get(r)
    cells = [hucre(f'A{sat}', isim[r])]
    for i, ad in enumerate(K):
        ref = f'{kol(i+2)}{sat}'
        if var is None: cells.append(hucre(ref, None, BOS))
        else: cells.append(hucre(ref, 1 if ad in var else 0, EVET if ad in var else HAYIR))
    rng = f'B{sat}:{kol(n+1)}{sat}'
    say = 0 if var is None else len(var)
    cells.append(hucre(f'{kol(n+2)}{sat}', say, SAYI, f'SUM({rng})'))
    cells.append(hucre(f'{kol(n+3)}{sat}', n - say, SAYI, f'{n}-{kol(n+2)}{sat}'))
    s1.append(cells)
s1.append([hucre(f'A{len(sira)+4}', '1 = katıldı · 0 = katılmadı · boş satır: Excel’inizde satırı yoktu, doldurulacak.', NOT)])
s1_xml = sayfa(s1, [22] + [13.5] * n + [11, 8], don=(1, 2), yuk={2: 78})

# ---------- 2) Kurs Katılımları (liste) ----------
bas = ['Asistan', 'Kurs', 'Kurs başlangıcı', 'Kurs bitişi', 'Klinikten ayrılış', 'İşe dönüş', 'Mesai günü', 'Sertifika', 'Sorumlu hoca', 'Resmi izin belgesi', 'Durum']
s2 = [[hucre(f'{kol(i+1)}1', t, BASLIK) for i, t in enumerate(bas)]]
for r in sira:
    for ad in K:
        if ad in (kurs['gecmis'].get(r) or []):
            sat = len(s2) + 1
            s2.append([hucre(f'A{sat}', isim[r]), hucre(f'B{sat}', ad)] +
                      [hucre(f'{c}{sat}', None, TARIH) for c in 'CDEF'] +
                      [hucre(f'G{sat}', None, SAYI), hucre(f'H{sat}', None, SAYI), hucre(f'I{sat}', None),
                       hucre(f'J{sat}', 'yok (eski kayıt)', NOT), hucre(f'K{sat}', 'Excel’den aktarıldı', NOT)])
s2_xml = sayfa(s2, [22, 46, 15, 13, 17, 13, 11, 13, 24, 20, 20], don=(1, 1),
               secim=[(f'H2:H{len(s2)}', SERTIFIKA), (f'I2:I{len(s2)}', HOCA)])

# ---------- 4) İzin Listesi ----------
kural = kurs['izinKurali']; blok = kural['blokMesaiGunu']; yaz_ay = kural['yazAylari']
donem = lambda t: 'Yaz' if t.month in yaz_ay else 'Kış'
s4 = [[hucre(f'{kol(i+1)}1', t, BASLIK) for i, t in enumerate(['Asistan', 'İlk izin günü', 'Son izin günü', 'Mesai günü', 'Dönem', 'Yıl', 'Olağan dışı', 'Sorumlu hoca'])]]
izinler = sorted(kurs['izinler'], key=lambda x: (sira.index(x['r']), x['from']))
for x in izinler:
    sat = len(s4) + 1; a_, b_ = d(x['from']), d(x['to'])
    s4.append([hucre(f'A{sat}', isim[x['r']]), hucre(f'B{sat}', seri(a_), TARIH), hucre(f'C{sat}', seri(b_), TARIH),
               hucre(f'D{sat}', is_gunu(a_, b_), SAYI, f'NETWORKDAYS(B{sat},C{sat})'),
               hucre(f'E{sat}', donem(a_), SAYI, f'IF(AND(MONTH(B{sat})>=4,MONTH(B{sat})<=9),"Yaz","Kış")'),
               hucre(f'F{sat}', a_.year, SAYI, f'YEAR(B{sat})'),
               hucre(f'G{sat}', None, SAYI), hucre(f'H{sat}', None)])
s4_xml = sayfa(s4, [22, 15, 15, 12, 9, 8, 14, 24], don=(1, 1), secim=[(f'H2:H{len(s4)}', HOCA)])

# ---------- 3) İzinler (özet) ----------
yil = bugun.year
s3 = [[hucre('A1', f'Yıllık izin özeti · {yil}', BUYUK)],
      [hucre(f'{kol(i+1)}2', t, BASLIK) for i, t in enumerate(['Asistan', 'Yaz (gün)', 'Kış (gün)', 'Alınan (gün)', 'Kalan (gün)'])]]
L = "'İzin Listesi'"
for j, r in enumerate(sira):
    sat = j + 3
    kendi = [x for x in kurs['izinler'] if x['r'] == r and d(x['from']).year == yil]
    yz = sum(is_gunu(d(x['from']), d(x['to'])) for x in kendi if donem(d(x['from'])) == 'Yaz')
    ks = sum(is_gunu(d(x['from']), d(x['to'])) for x in kendi if donem(d(x['from'])) == 'Kış')
    kalan = 2 * blok - yz - ks
    topla = lambda dnm: f'SUMIFS({L}!$D:$D,{L}!$A:$A,A{sat},{L}!$F:$F,{yil},{L}!$E:$E,"{dnm}")'
    s3.append([hucre(f'A{sat}', isim[r]), hucre(f'B{sat}', yz, SAYI, topla('Yaz')), hucre(f'C{sat}', ks, SAYI, topla('Kış')),
               hucre(f'D{sat}', yz + ks, SAYI, f'B{sat}+C{sat}'),
               hucre(f'E{sat}', kalan, SAYI, f'{2 * blok}-D{sat}')])
s3.append([hucre(f'A{len(sira)+4}', f'Yılda {kural["yillikGun"]} gün (iş günü olarak {2 * blok}): yazın {blok}, kışın {blok} gün. Yaz Nisan–Eylül, kış Ekim–Mart (aylar onaylanacak). İzin üç onayla geçerli.', NOT)])
s3_xml = sayfa(s3, [22, 11, 11, 13, 12], don=(1, 2))

# ---------- 5) Toplantılar: Excel'den de onaylanabilir ----------
onaylar = [x['ad'] for x in kurs['onaylayanlar']]
bk = ['Asistan', 'Toplantı', 'Sertifika', 'Sorumlu hoca', 'Başlangıç', 'Bitiş', 'Ayrılış', 'İşe dönüş', 'Mesai günü'] \
     + [f'{a_} (Onay/Red)' for a_ in onaylar] + ['Durum', 'İzin belgesi (Drive linki)']
s6 = [[hucre(f'{kol(i+1)}1', t, BASLIK) for i, t in enumerate(bk)]]
for sat in range(2, 22):
    gun = f'IF(OR(G{sat}="",H{sat}=""),"",NETWORKDAYS(G{sat},H{sat}-1))'
    durum = (f'IF(A{sat}="","",IF(OR(J{sat}="Red",K{sat}="Red",L{sat}="Red"),"Reddedildi",'
             f'IF(AND(J{sat}="Onay",K{sat}="Onay",L{sat}="Onay"),"Onaylandı","Onay bekliyor")))')
    s6.append([hucre(f'{k}{sat}', None, SAYI if k == 'C' else METIN) for k in 'ABCD'] +
              [hucre(f'{k}{sat}', None, TARIH) for k in 'EFGH'] +
              [f'<c r="I{sat}" s="{SAYI}" t="str"><f>{escape(gun)}</f><v></v></c>'] +
              [hucre(f'{k}{sat}', None, SAYI) for k in 'JKL'] +
              [f'<c r="M{sat}" s="{SAYI}" t="str"><f>{escape(durum)}</f><v></v></c>', hucre(f'N{sat}', None)])
s6_xml = sayfa(s6, [22, 34, 13, 24, 12, 12, 12, 12, 11, 17, 17, 17, 15, 24], don=(1, 1),
               secim=[('C2:C21', SERTIFIKA), ('D2:D21', HOCA), ('J2:L21', ONAY)])

# ---------- 6) Başvurular: her tür üç onay ister (uygulamadan dolacak; Excel'den de onaylanabilir) ----------
b5 = ['No', 'Gönderim zamanı', 'Asistan', 'Tür', 'Kurs / toplantı', 'Sertifika', 'Sorumlu hoca', 'Başlangıç', 'Bitiş',
      'Ayrılış', 'İşe dönüş', 'Mesai günü', 'Olağan dışı gerekçesi', 'Not', 'İzin belgesi (Drive linki)'] \
     + [f'{a_} (Onay/Red)' for a_ in onaylar] + ['Durum']
s5 = [[hucre(f'{kol(i+1)}1', t, BASLIK) for i, t in enumerate(b5)]]
for sat in range(2, 42):
    gun = f'IF(OR(J{sat}="",K{sat}=""),"",NETWORKDAYS(J{sat},K{sat}-1))'
    durum = (f'IF(C{sat}="","",IF(OR(P{sat}="Red",Q{sat}="Red",R{sat}="Red"),"Reddedildi",'
             f'IF(AND(P{sat}="Onay",Q{sat}="Onay",R{sat}="Onay"),"Onaylandı","Onay bekliyor")))')
    s5.append([hucre(f'{k}{sat}', None) for k in 'ABCDEFG'] +
              [hucre(f'{k}{sat}', None, TARIH) for k in 'HIJK'] +
              [f'<c r="L{sat}" s="{SAYI}" t="str"><f>{escape(gun)}</f><v></v></c>'] +
              [hucre(f'{k}{sat}', None) for k in 'MNO'] + [hucre(f'{k}{sat}', None, SAYI) for k in 'PQR'] +
              [f'<c r="S{sat}" s="{SAYI}" t="str"><f>{escape(durum)}</f><v></v></c>'])
s5_xml = sayfa(s5, [6, 18, 22, 11, 34, 13, 24, 12, 12, 12, 12, 11, 24, 22, 26, 17, 17, 17, 15], don=(0, 1),
               secim=[('D2:D41', '"Kurs,Toplantı,Yıllık izin"'), ('F2:F41', SERTIFIKA), ('G2:G41', HOCA), ('P2:R41', ONAY)])

# ---------- 7) Hocalar: açılır listelerin kaynağı ----------
s7 = [[hucre('A1', 'Sorumlu hoca', BASLIK), hucre('B1', 'Unvan', BASLIK)]]
for h in hocalar:
    sat = len(s7) + 1
    s7.append([hucre(f'A{sat}', h['ad']), hucre(f'B{sat}', h['unvan'])])
s7.append([hucre(f'A{len(s7) + 1}', 'Kaynak: ' + kurs['hocaKaynak'], NOT)])
s7_xml = sayfa(s7, [28, 18], don=(0, 1))

STYLES = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="5">
 <font><sz val="11"/><name val="Calibri"/></font>
 <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
 <font><b/><sz val="14"/><name val="Calibri"/></font>
 <font><i/><sz val="10"/><color rgb="FF777777"/><name val="Calibri"/></font>
 <font><b/><sz val="11"/><name val="Calibri"/></font>
</fonts>
<fills count="6">
 <fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
 <fill><patternFill patternType="solid"><fgColor rgb="FF2F3346"/></patternFill></fill>
 <fill><patternFill patternType="solid"><fgColor rgb="FF9BD7A8"/></patternFill></fill>
 <fill><patternFill patternType="solid"><fgColor rgb="FFF2A6A6"/></patternFill></fill>
 <fill><patternFill patternType="solid"><fgColor rgb="FFE4E4E8"/></patternFill></fill>
</fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>
 <border><left style="thin"><color rgb="FFC9CBD3"/></left><right style="thin"><color rgb="FFC9CBD3"/></right><top style="thin"><color rgb="FFC9CBD3"/></top><bottom style="thin"><color rgb="FFC9CBD3"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<numFmts count="1"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></numFmts>
<cellXfs count="11">
 <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
 <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
 <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="bottom" textRotation="90" wrapText="1"/></xf>
 <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
 <xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
 <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
 <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
 <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>
 <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
 <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
 <xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
</cellXfs>
</styleSheet>'''
STYLES = STYLES.replace('<numFmts count="1"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></numFmts>\n', '') \
               .replace('<fonts count="5">', '<numFmts count="1"><numFmt numFmtId="164" formatCode="dd.mm.yyyy"/></numFmts>\n<fonts count="5">')

sayfalar = [('Kurs Takibi', s1_xml), ('Kurs Katılımları', s2_xml), ('İzinler', s3_xml), ('İzin Listesi', s4_xml), ('Toplantılar', s6_xml), ('Başvurular', s5_xml), ('Hocalar', s7_xml)]
with zipfile.ZipFile(cikti, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + ''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1, len(sayfalar)+1)) + '</Types>')
    z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    z.writestr('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>' + ''.join(f'<sheet name="{escape(ad)}" sheetId="{i}" r:id="rId{i}"/>' for i, (ad, _) in enumerate(sayfalar, 1)) + '</sheets><calcPr fullCalcOnLoad="1"/></workbook>')
    z.writestr('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + ''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, len(sayfalar)+1)) + f'<Relationship Id="rId{len(sayfalar)+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
    z.writestr('xl/styles.xml', STYLES)
    for i, (_, xml) in enumerate(sayfalar, 1):
        z.writestr(f'xl/worksheets/sheet{i}.xml', xml)
print('yazıldı:', cikti)
