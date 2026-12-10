// Sesli ilan telefon sayfasi (adim 1, dilim B). Sozlesme: sunucudaki `sesli_ilan.py` basligi ve donus dosyasi.
// Ses: kisa ARDISIK kaydedicilerle parcalanir (ayni anda tek kaydedici); her parca TEK BASINA cozulebilir.
(function () {
  "use strict";
  var SEG_MS = 20000, VIDEO_SLICE_MS = 5000, UYARI_SN = 30, YOKLAMA_MS = 10000;
  // Video kareleri (27 Kas 2026): saniyede bir kare bakilir, 3 saniyelik pencerede en net olan yollanir;
  // karanlik ve bir oncekinin aynisi olan kare gitmez. Kare 640 piksele kucultulur.
  var KARE_MS = 1000, KARE_PENCERE = 3, KARE_PX = 640, KARE_TAVAN = 240, KARANLIK = 20, AYNI = 6;
  var JETON = new URLSearchParams(location.search).get("j") || "";
  try { if (JETON) sessionStorage.setItem("j", JETON); else JETON = sessionStorage.getItem("j") || ""; } catch (e) {}

  var $ = function (id) { return document.getElementById(id); };
  // Uygulamanin dili ilanin dilidir (Bayram, 4 Ara 2026): telefon Turkceyse tr, oteki her dilde en; baslangic
  // ekranindaki secim telefonda saklanir. Gezi acilinca dil geziye baglanir, yarim gezi kendi diliyle devam eder.
  var DIL = (function () {
    try { var k = localStorage.getItem("ilan_dil"); if (k === "tr" || k === "en") return k; } catch (e) {}
    var l = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    return /^tr/i.test(l) ? "tr" : "en";
  })();
  function T(tr, en) { return DIL === "tr" ? tr : en; }
  function dilUygula() {
    document.documentElement.lang = DIL; document.title = T("Sesli ilan", "Voice listing");
    [["en", "textContent"], ["enPh", "placeholder"], ["enAria", "ariaLabel"]].forEach(function (c) {
      var anah = c[0], trAnah = "tr" + anah.slice(2);
      [].slice.call(document.querySelectorAll("[data-" + anah.replace(/[A-Z]/g, function (h) { return "-" + h.toLowerCase(); }) + "]")).forEach(function (e) {
        if (e.dataset[trAnah] === undefined) e.dataset[trAnah] = c[1] === "ariaLabel" ? e.getAttribute("aria-label") : e[c[1]];
        var v = DIL === "tr" ? e.dataset[trAnah] : e.dataset[anah];
        if (c[1] === "ariaLabel") e.setAttribute("aria-label", v); else e[c[1]] = v;
      });
    });
    $("b-dil-tr").classList.toggle("secili", DIL === "tr"); $("b-dil-en").classList.toggle("secili", DIL === "en");
  }
  function dilSec(d, sakla) {
    DIL = d === "tr" ? "tr" : "en";
    if (sakla) { try { localStorage.setItem("ilan_dil", DIL); } catch (e) {} }
    dilUygula();
    if (S) { izinKarti(); anaEkranCiz(); if (S.ozGruplar) ozelliklerCiz(); adimCiz(); }
  }
  var TUR_EN = { "Daire": "Apartment", "Villa": "Villa", "Arsa": "Land", "Dükkan": "Shop", "Penthouse": "Penthouse", "Müstakil Ev": "Detached house" };
  var S = { gid: null, tur: null, altSinir: 0, foto: 0, konum: null, akis: null, sesAkisi: null, aktif: false,
            kayicilar: [], sesSira: 0, vRec: null, vSira: 0, vBekleyen: null, wake: null, zamanlar: [],
            kareSayi: 0, kareTik: 0, kareEn: null, kareSonIz: null, kareZaman: null,
            kesinti: false, videoDevam: false, aciliyor: false, gizlendi: 0, adres: null,
            bitiyor: false, alanlar: {}, sorulan: [], kalan: [], soruMetin: {}, icSon: "" };
  // 30 Kas 2026 (Bayram): telefon gorusmesi kamera ve mikrofonu keser; iz biter ya da susar, kaydediciler bos
  // parca uretir, onizleme kararir. Sayfa bunu yakalar, kaydedicileri durdurur ve AYNI geziye yeniden baglanir.
  var BOS_PARCA = 1000, SUSMA_MS = 1500;
  // 30 Kas 2026 aksam (Bayram'in dorduncu denemesi): Bitir yuklemeyi sabit 60 sn degil ILERLEDIKCE bekler; uyari
  // yalniz yukleme TAKILMA_MS boyunca hic ilerlemezse cikar. Alanlar elle duzenlenir ve kendiliginden kaydedilir.
  var TAKILMA_MS = window.ILAN_TAKILMA_MS || 180000;   // olcum sayfasi kisaltabilir
  var MIK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z"/></svg>';
  var DUR = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>';
  var PARA = ["EUR", "TRY", "USD", "GBP"];
  var SAYI_ALAN = { fiyat: 1, oda: 1, banyo: 1, brut_m2: 1, arsa_m2: 1, binadaki_daire_sayisi: 1, balkon_sayisi: 1, kat: 1, bina_kat_sayisi: 1 };

  // ---------------------------------------------------------------- ag
  function api(yol, opt) {
    opt = opt || {};
    var h = { "X-Jeton": JETON };
    if (opt.tip) h["Content-Type"] = opt.tip;
    return fetch(yol, { method: opt.method || "GET", headers: h, body: opt.govde });
  }
  function json(yol, nesne) {
    return api(yol, { method: "POST", tip: "application/json", govde: JSON.stringify(nesne || {}) });
  }
  function uyari(m) { var u = $("uyari"); if (m) { u.textContent = m; u.style.display = "block"; } else u.style.display = "none"; }

  // ---------------------------------------------------------------- yukleme kuyrugu (BELLEKTE)
  // IndexedDB kaldirildi (26 Kas 2026): iPhone Safari kayit parcasini depoya yazmayi reddetti, hata yutuldu,
  // iki telefon denemesinde tek fotograf, ses ya da video sunucuya gitmedi; ekran yine "Hepsi yuklendi" dedi.
  // Sayfa acik kaldikca kuyruk bellekte bekler ve baglanti gelince gider.
  var bellek = [], sonId = 0, akiyor = false, sonOlay = "";
  try { if (window.indexedDB) indexedDB.deleteDatabase("sesli_ilan"); } catch (e) {}
  function kuyrugaEkle(oge) { oge.zaman = Date.now(); oge.id = ++sonId; bellek.push(oge); return Promise.resolve(); }
  function kuyrukListe() { return Promise.resolve(bellek.slice()); }
  function kuyrukSil(id) { bellek = bellek.filter(function (o) { return o.id !== id; }); return Promise.resolve(); }
  // Telefonun kendi hatasi sunucudaki gezi kaydina yazilir; ayni mesaj ust uste gitmez.
  function olay(m) {
    m = String(m).slice(0, 300);
    if (!S.gid || m === sonOlay) return;
    sonOlay = m;
    json("/api/gezi/" + S.gid + "/olay", { mesaj: m }).catch(function () {});
  }
  function gonder(oge, blob, tur, yol, yanit) {
    return kuyrugaEkle({ tur: tur, yol: yol, blob: blob, tip: blob.type || "application/octet-stream" }).then(akit);
  }
  // Kuyruk SIRAYLA bosalir; ag/5xx hatasinda durur ve 5 sn sonra yeniden dener; 4xx ogeyi dusurur (tekrar etse de duzelmez).
  // Ses one gecer (Bayram'in 7 Ara 2026 denemesi): 5 sn'lik video dilimleri sirayi uzatinca ses parcasi arkada bekliyor,
  // bekci "yuklenemiyor" diyordu. Her turun kendi icindeki sirasi (id) korunur.
  function akit() {
    if (akiyor) return Promise.resolve();
    akiyor = true;
    function sonraki() {
      return kuyrukListe().then(function (liste) {
        liste.sort(function (a, b) { return ((a.tur === "ses" ? 0 : 1) - (b.tur === "ses" ? 0 : 1)) || (a.id - b.id); });
        if (!liste.length) { akiyor = false; return; }
        var o = liste[0];
        return api(o.yol, { method: "POST", tip: o.tip, govde: o.blob }).then(function (r) {
          if (r.status >= 500) throw new Error("5xx");
          if (!r.ok) { uyari(T("Bir parça reddedildi (", "A piece was rejected (") + r.status + ")."); olay("red " + o.tur + " " + r.status + " " + (o.blob && o.blob.size)); return kuyrukSil(o.id).then(sonraki); }
          return r.json().then(function (d) { yanitIsle(o.tur, d); S.sonYukleme = Date.now(); return kuyrukSil(o.id); }).then(sonraki);
        });
      }).catch(function (e) { akiyor = false; olay("yukleme hatasi: " + (e && e.message ? e.message : e)); setTimeout(akit, 5000); });
    }
    return sonraki();
  }
  // Ag geri gelince (5G'den Wi-Fi'ye gecis gibi) 5 sn beklemeden yeniden dene.
  window.addEventListener("online", function () { akit(); });
  function yanitIsle(tur, d) {
    if (d && d.alanlar) alanlariCiz(d.alanlar);
    if (tur === "foto" && d && d.foto_sayi !== undefined) { S.foto = Math.max(S.foto, d.foto_sayi); S.altSinir = d.alt_sinir; sayacCiz(); }
  }
  function isleniyor(m, oran) {
    var o = $("isleniyor"), c = $("isleniyor-cubuk");
    if (!m) { o.classList.add("gizli"); return; }
    $("isleniyor-metin").textContent = m; o.classList.remove("gizli");
    c.classList.toggle("gizli", oran === undefined);
    if (oran !== undefined) c.firstChild.style.width = Math.round(100 * oran) + "%";
  }
  // Kuyruk bosalana kadar bekler; yalniz TAKILMA_MS boyunca tek parca bile gitmezse vazgecer ve kalani doner.
  function yuklemeyiBekle() {
    var bas = Date.now(), ilk = 0;
    return new Promise(function (ok) {
      (function dene() {
        kuyrukListe().then(function (l) {
          var n = l.length;
          if (!n) return ok(0);
          ilk = Math.max(ilk, n);
          if (Date.now() - Math.max(S.sonYukleme || 0, bas) > TAKILMA_MS) return ok(n);
          isleniyor(T("Kayıtlar yükleniyor: " + n + " parça kaldı", "Uploading recordings: " + n + " pieces left"), (ilk - n) / ilk);
          akit(); setTimeout(dene, 500);
        });
      })();
    });
  }


  // ---------------------------------------------------------------- ekranlar ve cizim
  // Bitir'den sonra adim adim: Bilgiler, Ozellikler, Not, Ilan; ust seritten ya da Geri / Ileri ile gezilir
  // (Bayram, 4 Ara 2026: "adimlar arasinda gezebilirsek isimiz kolaylasir").
  var ADIMLAR = ["bilgiler", "ozellik", "not", "taslak"];
  var ADIM_AD = { bilgiler: ["Bilgiler", "Details"], ozellik: ["Özellikler", "Features"], not: ["Not", "Note"], taslak: ["İlan", "Listing"] };
  function ekran(ad) {
    ["baslangic", "kayit", "bilgiler", "ozellik", "not", "taslak"].forEach(function (e) { $("e-" + e).classList.toggle("gizli", e !== ad); });
    S.adim = ad;
    adimCiz();
    window.scrollTo(0, 0);
  }
  function adimIsaret(ad) {
    if (ad === "bilgiler") { var n = (S.kalan || []).filter(function (x) { return x !== "para_birimi" || S.kalan.indexOf("fiyat") < 0; }).length; return n ? ["eksik", String(n)] : ["tamam", "✓"]; }
    if (ad === "taslak" && S.fotoZorunlu && S.foto < S.fotoZorunlu) return ["eksik", "📷 " + S.foto + "/" + S.fotoZorunlu];
    if (ad === "ozellik" && S.ozGruplar) { var e = ozEksikGruplar().length; return e ? ["eksik", String(e)] : ["tamam", "✓"]; }
    return null;
  }
  function adimCiz() {
    var i = ADIMLAR.indexOf(S.adim), k = $("adimlar");
    k.classList.toggle("gizli", i < 0); $("adim-alt").classList.toggle("gizli", i < 0);
    if (i < 0) return;
    k.textContent = "";
    var g = el("button", T("Gezi", "Visit")); g.disabled = true; g.appendChild(el("span", "✓", "im tamam")); k.appendChild(g);
    ADIMLAR.forEach(function (ad, j) {
      var b = el("button", (j + 1) + ". " + T(ADIM_AD[ad][0], ADIM_AD[ad][1])), im = adimIsaret(ad);
      if (im) b.appendChild(el("span", im[1], "im " + im[0]));
      if (ad === S.adim) b.className = "simdi";
      b.onclick = function () { adimaGit(ad); };
      k.appendChild(b);
    });
    $("b-geri").disabled = i === 0;
    $("b-ileri").classList.toggle("gizli", i === ADIMLAR.length - 1);
    $("b-ileri").textContent = i === ADIMLAR.length - 2 ? T("İlanı göster", "Show the listing") : T("İleri", "Next");
  }
  function adimaGit(ad) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // yazilan kutu kaydedilsin
    if (ad === "taslak") return taslakGetir();
    ekran(ad);
  }
  function sayacCiz() {
    var s = $("sayac"); s.textContent = S.foto + " / " + S.altSinir;
    s.className = "sayac " + (S.foto >= S.altSinir ? "tamam" : "eksik");
  }
  var ALAN_EN = { ulke: "Country", il: "Province", ilce: "District", mahalle: "Neighbourhood", fiyat: "Sale price", para_birimi: "Currency",
                  oda: "Bedrooms", banyo: "Bathrooms", brut_m2: "Gross m²", arsa_m2: "Plot m²", binadaki_daire_sayisi: "Flats in building",
                  balkon_sayisi: "Balconies", bina_kat_sayisi: "Building floors", kat: "Floor" };
  var SORU_EN = { ulke: "Which country is the property in?", il: "Which province or region?", ilce: "Which district?",
                  fiyat: "Sale price", para_birimi: "Currency", oda: "How many bedrooms?", banyo: "How many bathrooms?",
                  brut_m2: "How many square metres is the living area?", arsa_m2: "How many square metres is the plot?",
                  binadaki_daire_sayisi: "How many flats are in the building?", bina_kat_sayisi: "How many floors does the building have?",
                  kat: "Which floor is the property on?" };
  function etiket(n) { return (DIL === "tr" ? ALAN_ETIKET[n] : ALAN_EN[n]) || n; }
  // Ozellik adlarinin Turkcesi CMS'in kendi cevirisidir (property-features, list_taxonomy, 3 Eki 2026:
  // PROJECTS/CMS/PERI_ARAMA_F1/CMS_SINIFLAMALAR.json). Yalniz ekranda cevrilir; kaydedilen ve CMS'e giden ad Ingilizce kalir.
  var OZ_TR = {"Air Conditioning":"Klima","Airport (0-50 Km)":"Havalimanı (0-50 Km)","Airport (100+ Km)":"Havalimanı (100+ Km)","Airport (50-100 Km)":"Havalimanı (50-100 Km)","Apart Kitchen":"Ayrı Mutfak","Balcony":"Balkon","Barbeque":"Barbekü","Bars / Restaurants":"Bar / Restoran","Basketball Field":"Basketbol Sahası","Bathtub":"Küvet","Beach (0-500 M)":"Plaj (0-500 M)","Beach (1-5 Km)":"Plaj (1-5 Km)","Beach (500-1000 M)":"Plaj (500-1000 M)","Beach Front":"Sahile Sıfır","Beautiful Nature View":"Doğa Manzaralı","Blinds":"Panjur","Bus Station":"Otobüs Terminali","Car Park":"Açık Otopark","Car Park (Closed)":"Kapalı Otopark","Caretaker":"Kapıcı","Cellar":"Kiler","Central Heating":"Merkezi Isıtma Sistemi","City View":"Şehir Manzaralı","Communal Garden":"Ortak Bahçe","Communal Pool":"Yüzme Havuzu","Concierge Service":"Resepsiyon Hizmetleri","Dressing Room":"Giyinme Odası","EV Charge Station":"Elektrikli Araç Şarj İstasyonu","East":"Doğu","En-Suite Bathroom":"Ebeveyn Banyosu","Fan Coil":"Fancoil Ünitesi","Fireplace":"Şömine","Fitness":"Spor Salonu","Football Field":"Futbol Sahası","Forest View":"Orman Manzaralı","Furnished":"Mobilyalı","Game Room":"Oyun Odası","Gas Combi":"Doğalgaz","Generator":"Jeneratör","Geothermal":"Jeotermal","Golden Horn View":"Haliç Manzaralı","Golf View":"Golf Manzaralı","Heat Share Meter":"Isı Pay Ölçer","In A Complex":"Site İçinde","Kitchen Appliances":"Ankastre Set","Lake (1-5 Km)":"Göl (1-5 Km)","Lake View":"Göl Manzaralı","Laundry Room":"Çamaşır Odası","Lift":"Asansör","Metro":"Metro","Metrobus":"Metrobüs","Mountain View":"Dağ Manzaralı","North":"Kuzey","North-East":"Kuzey Doğu","North-West":"Kuzey Batı","Open-Plan Kitchen":"Amerikan Mutfak","Playground":"Çocuk Parkı","Private Garden":"Müstakil Bahçe","Private Pool":"Özel Yüzme Havuzu","Rental Management":"Kira ve Kiracı Yönetimi","SPA":"SPA","Satellite TV":"Merkezi Uydu Sistemi","Sauna":"Sauna","Sea (0-1 Km)":"Deniz (0-1 Km)","Sea (1-5 Km)":"Deniz (1-5 Km)","Sea Front":"Denize Sıfır","Sea View":"Deniz Manzaralı","Security 7/24":"7/24 Güvenlik","Security Camera":"Güvenlik Kamerası","Shower":"Duşakabin","Smart-Home System":"Akıllı Ev Sistemi","Social Club":"Sosyal Kulüp","Solar Energy":"Güneş Enerjisi","Solarium":"Solaryum","South":"Güney","South-East":"Güney Doğu","South-West":"Güney Batı","Storage Room":"Depo","Stores / Shopping Mall":"Mağaza ve Alışveriş Merkezi","Tennis Court":"Tenis Kortu","Terrace":"Teras","Train Station":"Tren İstasyonu","Turkish Bath":"Türk Hamamı","Underfloor Cooling":"Yerden Soğutma","Underfloor Heating":"Yerden Isıtma","Volleyball Field":"Voleybol Sahası","West":"Batı","Wheelchair Friendly":"Engelliye Uygun","White Goods":"Beyaz Eşya"};
  function ozAd(a) { return (DIL === "tr" && OZ_TR[a]) || a; }
  var ALAN_ETIKET = { ulke: "Ülke", il: "İl", ilce: "İlçe", mahalle: "Mahalle", fiyat: "Satış fiyatı", para_birimi: "Para birimi",
                      oda: "Oda", banyo: "Banyo", brut_m2: "Brüt m²",
                      arsa_m2: "Arsa m²", binadaki_daire_sayisi: "Binadaki daire", balkon_sayisi: "Balkon",
                      bina_kat_sayisi: "Bina kat sayısı", kat: "Bulunduğu kat" };
  function alanlariCiz(a) {
    if (a) S.alanlar = a;
    ["alanlar", "alanlar2"].forEach(function (kid) {
      var k = $(kid); k.textContent = "";
      Object.keys(a || {}).forEach(function (n) {
        if (a[n] === null || a[n] === "") return;
        var d = document.createElement("div"); d.className = "alan";
        var x = document.createElement("span"), y = document.createElement("span");
        x.textContent = etiket(n); y.textContent = String(a[n]);
        d.appendChild(x); d.appendChild(y); k.appendChild(d);
      });
      if (!k.firstChild) k.textContent = T("Henüz bilgi yok.", "No details yet.");
    });
  }
  // Adres satiri iki yerde gorunur (kayit ekrani, Note For Agent); yazilan kutu ezilmez.
  // Adres satiri kayit ekraninda kutuda, Bitir'den sonra Note For Agent'in ilk satirinda durur; yazilan kutu ezilmez.
  function adresCiz(satir) {
    if (satir === undefined) return;
    S.adres = satir || null;
    var g = $("adres-girdi"); if (document.activeElement !== g) g.value = S.adres || "";
    icAdresYaz();
  }
  function icAdresYaz() {
    var t = $("ic-metin"); if (document.activeElement === t) return;
    var sat = t.value ? t.value.split("\n") : [], ilk = S.adres ? T("Adres: ", "Address: ") + S.adres : null;
    if (/^\s*(Adres|Address)\s*:/i.test(sat[0] || "")) { if (ilk) sat[0] = ilk; else sat.shift(); }
    else if (ilk) sat.unshift(ilk);
    t.value = sat.join("\n");
  }
  function durumYaz(id, m, tur) {
    var e = $(id); e.textContent = m;
    e.classList.remove("iyi", "kotu"); if (tur) e.classList.add(tur);
  }

  function adresKaydet(kaynak, durumId) {
    var yol = "/api/gezi/" + S.gid + "/adres";
    if (typeof kaynak === "string" && !kaynak.trim()) return Promise.resolve();
    if (durumId) durumYaz(durumId, T("Adres kaydediliyor...", "Saving the address..."));
    return govdeGonder(yol, typeof kaynak === "string" ? kaynak.trim() : kaynak).then(function (r) { return r.json(); }).then(function (d) {
      if (d.adres) { adresCiz(d.adres); if (durumId) durumYaz(durumId, T("Adres kaydedildi.", "Address saved.")); }
      else { uyari(T("Adres anlaşılamadı, yazarak düzeltin.", "The address was not understood; correct it by typing.")); if (durumId) durumYaz(durumId, ""); }
    }).catch(function () { uyari(T("Adres gönderilemedi.", "The address could not be sent.")); if (durumId) durumYaz(durumId, T("Adres kaydedilemedi.", "The address could not be saved.")); });
  }


  // ---------------------------------------------------------------- ses: cakismali ardisik kaydediciler
  function sesMime() {
    var a = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/aac"];
    for (var i = 0; i < a.length; i++) if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(a[i])) return a[i];
    return "";
  }
  // 4 Ara 2026: iPhone (iOS 18.7) ayni mikrofonda ust uste binen iki kaydediciden birini BOS birakti; 8 dakikalik
  // gezide sunucuya 61 saniye ses ulasti, kat ve adres kayboldu. Artik ayni anda TEK kaydedici calisir: biri durunca
  // (onstop) yenisi hemen baslar; bos kalan parca sessizce dusmez, olay olarak yazilir.
  function parcaBaslat() {
    if (!S.aktif || S.kesinti) return;
    if (S.kayicilar.some(function (r) { return r.state !== "inactive"; })) return;
    var mime = sesMime(), rec;
    try { rec = mime ? new MediaRecorder(S.sesAkisi, { mimeType: mime }) : new MediaRecorder(S.sesAkisi); }
    catch (e) { uyari(T("Kayıt alınmıyor: ses kaydedici açılamadı.", "Not recording: the audio recorder could not start.")); olay("ses kaydedici acilamadi: " + (e && e.message)); return; }
    rec.onerror = function (e) { olay("ses kaydedici hatasi: " + (e && e.error && e.error.message)); };
    var parcalar = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) parcalar.push(e.data); };
    rec.onstop = function () {
      S.kayicilar = S.kayicilar.filter(function (r) { return r !== rec; });
      var t0 = Date.now();
      if (S.aktif && !S.kesinti) parcaBaslat();
      if (S.sesGecisOlc) { S.sesGecisOlc--; olay("ses gecis " + (Date.now() - t0) + " ms, sira " + S.sesSira); }
      if (!parcalar.length) { olay("bos ses parcasi 0 (sira " + S.sesSira + ")"); return; }
      var blob = new Blob(parcalar, { type: rec.mimeType || mime || "audio/webm" });
      if (blob.size < BOS_PARCA) { olay("bos ses parcasi " + blob.size); if (S.aktif) kesinti("bos ses parcasi"); return; }
      // sira DURDURMA aninda verilir: kaydediciler baslama sirasiyla durur, boylece numara bosluksuz ve kronolojik.
      gonder(null, blob, "ses", "/api/gezi/" + S.gid + "/ses?sira=" + (S.sesSira++));
    };
    rec.start();
    S.kayicilar.push(rec);
    S.zamanlar.push(setTimeout(function () { if (rec.state !== "inactive") { rec.durZaman = Date.now(); rec.stop(); } }, SEG_MS));
  }

  // ---------------------------------------------------------------- video: ikinci kaydedici, ses kaydedici durmaz
  function videoMime() {
    var a = ["video/webm;codecs=vp8", "video/mp4", "video/webm"];
    for (var i = 0; i < a.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(a[i])) return a[i];
    return "";
  }
  function videoYolla(blob, son) {
    return gonder(null, blob, "video", "/api/gezi/" + S.gid + "/video?sira=" + (S.vSira++) + "&son=" + (son ? 1 : 0));
  }
  function videoBaslat() {
    var v = S.akis.getVideoTracks();
    if (!v.length) return;
    var mime = videoMime();
    try { S.vRec = mime ? new MediaRecorder(new MediaStream(v), { mimeType: mime }) : new MediaRecorder(new MediaStream(v)); }
    catch (e) { S.vRec = null; uyari(T("Video kaydı açılamadı.", "Video recording could not start.")); olay("video kaydedici acilamadi: " + (e && e.message)); return; }
    S.vRec.onerror = function (e) { olay("video kaydedici hatasi: " + (e && e.error && e.error.message)); };
    S.vBekleyen = null;
    S.vRec.ondataavailable = function (e) {
      if (!e.data || e.data.size < BOS_PARCA) { if (e.data && e.data.size) olay("bos video parcasi " + e.data.size); return; }
      if (S.vBekleyen) videoYolla(S.vBekleyen, false);   // bir parca geride tutulur ki sonuncusu son=1 ile gitsin
      S.vBekleyen = e.data;
    };
    S.vRec.onstop = function () { kareDurdur(); if (S.vBekleyen) { videoYolla(S.vBekleyen, true); S.vBekleyen = null; } S.vRec = null; $("b-video").textContent = T("Video başlat", "Start video"); };
    S.vRec.start(VIDEO_SLICE_MS);
    kareBaslat();
    $("b-video").textContent = T("Videoyu durdur", "Stop video");
  }

  // ---------------------------------------------------------------- video kareleri
  // Netlik: kucuk gri goruntude Laplace farkinin varyansi (bulanik karede dusuk). Parlaklik ortalamasi karanligi,
  // 32x32 gri fark bir onceki gonderilenle ayni kareyi eler.
  function griOl(kaynak, w, h) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var x = c.getContext("2d"); x.drawImage(kaynak, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
    for (var i = 0; i < w * h; i++) g[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
    return g;
  }
  function kareOlc(kaynak) {
    var w = 96, h = Math.max(1, Math.round(96 * kaynak.height / kaynak.width)), g = griOl(kaynak, w, h);
    var top = 0, n = 0, ort = 0, kare = 0;
    for (var i = 0; i < g.length; i++) ort += g[i];
    ort /= g.length;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var j = y * w + x, l = 4 * g[j] - g[j - 1] - g[j + 1] - g[j - w] - g[j + w];
      top += l; kare += l * l; n++;
    }
    var m = n ? top / n : 0;
    return { net: n ? kare / n - m * m : 0, parlak: ort, iz: griOl(kaynak, 32, 32) };
  }
  function ayniMi(a, b) {
    if (!a || !b) return false;
    var t = 0;
    for (var i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]);
    return t / a.length < AYNI;
  }
  function kareTik() {
    var v = S.onizleme, w = v.videoWidth, h = v.videoHeight;
    if (!S.vRec || !w || !h || S.kareSayi >= KARE_TAVAN) return;
    var o = Math.min(1, KARE_PX / Math.max(w, h)), c = document.createElement("canvas");
    c.width = Math.round(w * o); c.height = Math.round(h * o);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    var m = kareOlc(c);
    if (m.parlak >= KARANLIK && (!S.kareEn || m.net > S.kareEn.net)) { m.tuval = c; S.kareEn = m; }
    if (++S.kareTik % KARE_PENCERE) return;
    var en = S.kareEn; S.kareEn = null;
    if (!en || ayniMi(en.iz, S.kareSonIz)) return;
    S.kareSonIz = en.iz;
    en.tuval.toBlob(function (b) {
      if (!b) return;
      S.kareSayi++;
      gonder(null, b, "kare", "/api/gezi/" + S.gid + "/kare");
    }, "image/jpeg", 0.7);
  }
  function kareBaslat() {
    kareDurdur();
    S.kareTik = 0; S.kareEn = null;
    S.kareZaman = setInterval(function () { try { kareTik(); } catch (e) { olay("kare: " + (e && e.message)); kareDurdur(); } }, KARE_MS);
  }
  function kareDurdur() { if (S.kareZaman) { clearInterval(S.kareZaman); S.kareZaman = null; } }
  function gorulenCiz(liste) {
    var k = $("gorulen");
    if (!k) { k = document.createElement("div"); k.id = "gorulen"; k.style.cssText = "margin-top:8px;font-size:14px"; $("alanlar").parentNode.appendChild(k); }
    k.textContent = (liste && liste.length) ? T("PERI videoda gördü: ", "PERI saw in the video: ") + liste.map(function (o) { return ozAd(o.ad); }).join(", ") : "";
  }

  // ---------------------------------------------------------------- foto
  // Dikey ve yatay kare ikisi de sayilir. Onizleme durmus ya da henuz boyut vermiyorsa (iOS'ta dondurmeden
  // sonra) once yeniden oynatilir; dugme hicbir zaman sessiz kalmaz: ya kare cekilir ya uyari cikar.
  function fotoCek(deneme) {
    if (S.bitiyor) return;
    deneme = deneme || 0;
    var v = S.onizleme, w = v.videoWidth, h = v.videoHeight;
    if (!w || !h || v.paused) {
      try { v.play(); } catch (e) {}
      if (deneme < 6) { setTimeout(function () { fotoCek(deneme + 1); }, 250); return; }
      if (!w || !h) { uyari(T("Kamera hazır değil, bir saniye sonra yeniden deneyin.", "The camera is not ready; try again in a second.")); olay("foto: kamera hazir degil"); return; }
    }
    var olcek = Math.min(1, 1920 / Math.max(w, h)), c = document.createElement("canvas");
    c.width = Math.round(w * olcek); c.height = Math.round(h * olcek);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    var dikey = h > w;
    c.toBlob(function (b) {
      if (!b) { uyari(T("Fotoğraf alınamadı, yeniden deneyin.", "The photo could not be taken; try again.")); olay("foto: kare alinamadi"); return; }
      S.foto++; sayacCiz(); flas();
      if ($("uyari").textContent.indexOf(T("Kamera hazır değil", "The camera is not ready")) === 0 || $("uyari").textContent.indexOf(T("Fotoğraf alınamadı", "The photo could not")) === 0) uyari("");
      gonder(null, b, "foto", "/api/gezi/" + S.gid + "/foto?dikey=" + (dikey ? 1 : 0));
    }, "image/jpeg", 0.85);
  }
  function flas() {
    var f = $("flas"); f.style.transition = "none"; f.style.opacity = "0.7";
    setTimeout(function () { f.style.transition = "opacity .25s"; f.style.opacity = "0"; }, 30);
    if (navigator.vibrate) { try { navigator.vibrate(30); } catch (e) {} }
  }

  // ---------------------------------------------------------------- konum: telefondan harita noktasi
  function konumCiz() {
    var k = $("konum-durum");
    if (S.konum) k.textContent = T("Konum alındı", "Location found") + (S.konum.dogruluk_m ? " (±" + S.konum.dogruluk_m + " m)" : "") + ".";
  }
  // Izinler (Bayram, 4 Ara 2026): kamera, mikrofon ve konum Basla dokunusunda art arda istenir, sonra bir daha sorulmaz.
  // Reddedilen izni site degistiremez, yalniz telefonun sahibi; o yuzden reddedilen izin adimlariyla bir kez gosterilir.
  function konumSor() {
    return new Promise(function (coz) {
      navigator.geolocation.getCurrentPosition(function (p) { coz({ p: p }); }, function (e) { coz({ e: e }); },
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    });
  }
  function konumIste() { if (navigator.geolocation && !S.konumBekle) S.konumBekle = konumSor(); }
  var IZIN_AD = { kamera: ["kamera", "camera"], mikrofon: ["mikrofon", "microphone"], konum: ["konum", "location"] };
  function izinKarti(k, var_) {
    S.izinYok = S.izinYok || {};
    if (k) { if (var_) delete S.izinYok[k]; else S.izinYok[k] = true; }
    var eksik = Object.keys(S.izinYok);
    $("izin-kart").classList.toggle("gizli", !eksik.length);
    if (!eksik.length) return;
    var adlar = eksik.map(function (x) { return IZIN_AD[x][DIL === "tr" ? 0 : 1]; }).join(", ");
    $("izin-baslik").textContent = T("Telefon şu izni vermiyor: " + adlar + ". Bir kez açın, bir daha sorulmaz.",
      "The phone is blocking: " + adlar + ". Turn it on once and you will not be asked again.");
    var adim = /iPhone|iPad|iPod/.test(navigator.userAgent) ? [
      T("Adres çubuğundaki \"aA\" düğmesine basın.", "Tap the \"aA\" button in the address bar."),
      T("\"Web Sitesi Ayarları\"nı açın.", "Open \"Website Settings\"."),
      T("Kamera, Mikrofon ve Konum için \"İzin Ver\"i seçin, sonra Tekrar dene'ye basın.", "Set Camera, Microphone and Location to \"Allow\", then tap Try again."),
      T("Konum yine gelmezse: Ayarlar > Gizlilik ve Güvenlik > Konum Servisleri > Safari Web Siteleri > \"Uygulamayı Kullanırken\".",
        "If location still fails: Settings > Privacy & Security > Location Services > Safari Websites > \"While Using the App\".")] : [
      T("Adres çubuğunun solundaki simgeye basın.", "Tap the icon to the left of the address bar."),
      T("\"İzinler\"i açın; Kamera, Mikrofon ve Konum'a izin verin.", "Open \"Permissions\" and allow Camera, Microphone and Location."),
      T("Sonra Tekrar dene'ye basın.", "Then tap Try again.")];
    $("izin-adim").innerHTML = ""; adim.forEach(function (a) { $("izin-adim").appendChild(el("li", a)); });
  }
  // Ana ekran (Bayram, 4 Ara 2026): izinlerle birlikte onerilir. iPhone'da site eklemeyi kendisi baslatamaz, adim
  // gosterilir; Android tarayicisi izin verirse tek dugmeyle eklenir, vermezse menu adimi gosterilir.
  function anaEkranCiz() {
    var gec = false, ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    try { gec = localStorage.getItem("ana_ekran_gec") === "1"; } catch (e) {}
    var icinde = navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    $("ana-ekran").classList.toggle("gizli", icinde || gec || !JETON);
    $("b-ana-ekran").classList.toggle("gizli", !S.kurIstek);
    $("ana-ekran-metin").textContent = ios
      ? T("Alttaki Paylaş düğmesine (kare ve yukarı ok) basın, \"Ana Ekrana Ekle\"yi seçin. Sonra uygulamayı simgesinden açın.",
          "Tap the Share button (square with an up arrow) and choose \"Add to Home Screen\". Then open the app from its icon.")
      : S.kurIstek ? T("Düğmeye basın; uygulama bundan sonra simgesinden açılır.", "Tap the button; from then on the app opens from its icon.")
      : T("Sağ üstteki ⋮ menüsünden \"Ana ekrana ekle\"yi seçin.", "Choose \"Add to Home screen\" from the ⋮ menu at the top right.");
  }
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); S.kurIstek = e; anaEkranCiz(); });
  function izinYokla() {
    ["geolocation", "camera", "microphone"].forEach(function (ad, i) {
      try { navigator.permissions.query({ name: ad }).then(function (r) { if (r.state === "denied") izinKarti(["konum", "kamera", "mikrofon"][i]); }, function () {}); } catch (e) {}
    });
  }
  function konumAl(sonra) {
    if (!navigator.geolocation) { $("konum-durum").textContent = T("Bu tarayıcı konum vermiyor.", "This browser does not provide location."); olay("konum: tarayici vermiyor"); return; }
    // Konumun sonucu sunucudaki gezi kaydina yazilir (4 Ara 2026: telefon konum gondermedi, sebebi gorunmuyordu).
    try { navigator.permissions.query({ name: "geolocation" }).then(function (r) { olay("konum izni: " + r.state); }, function () {}); } catch (e) {}
    var bekle = S.konumBekle || konumSor(); S.konumBekle = null;
    bekle.then(function (s) { if (s.p) konumGeldi(s.p, sonra); else konumYok(s.e, sonra); });
  }
  function konumGeldi(p, sonra) {
    izinKarti("konum", true);
    json("/api/gezi/" + S.gid + "/konum", { enlem: p.coords.latitude, boylam: p.coords.longitude, dogruluk: Math.round(p.coords.accuracy || 0) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { S.konum = d.konum; konumCiz(); alanlariCiz(d.alanlar); adresCiz(d.adres); if (sonra) sonra(d); })
      .catch(function (e) { olay("konum gonderilemedi: " + (e && e.message)); $("konum-durum").textContent = T("Konum gönderilemedi; Bitir ekranında yeniden denenebilir.", "The location could not be sent; you can try again on the Finish screen."); });
  }
  function konumYok(e, sonra) {
    if (e && e.code === 1) izinKarti("konum");
    olay("konum alinamadi: kod=" + (e && e.code) + " " + (e && e.message));
    $("konum-durum").textContent = T("Konum alınamadı", "Location not available") + (e && e.code === 1 ? T(": izin verilmedi (tarayıcı ayarından açılabilir).", ": permission was denied (it can be turned on in the browser settings).") : ".");
    if (sonra) uyari(T("Konum alınamadı; ülke, il ve ilçeyi aşağıdan cevaplayın.", "Location not available; answer country, province and district below."));
  }

  // ---------------------------------------------------------------- bekcisi: uyari, yeniden baslatma, durum yoklamasi, ekran
  function bekci() {
    if (!S.aktif) return;
    if (!S.kesinti && S.akis && S.akis.getTracks().some(function (t) { return t.readyState === "ended"; })) kesinti("bekci: iz bitti");
    if (S.kesinti) { if (document.visibilityState === "visible") yenidenAc(); }
    else kuyrukListe().then(function (l) {
      var ses = l.filter(function (o) { return o.tur === "ses"; });
      // Takildi: en eski ses parcasi UYARI_SN'den uzun bekliyor VE o surede hicbir parca yuklenmedi. Yalniz siranin
      // uzunlugu (yavas ama akan baglanti) uyari vermez; ilk basarili yuklemeyle uyari kalkar (Bayram, 7 Ara 2026).
      var simdi = Date.now();
      var takildi = ses.length && (simdi - ses[0].zaman) / 1000 > UYARI_SN && (simdi - Math.max(S.sonYukleme || 0, ses[0].zaman)) / 1000 > UYARI_SN;
      // Durdurulan parca onstop gelene kadar listede "inactive" kalir; bu kisa gecis "durdu" sayilmaz (7 Ara 2026 olcumu:
      // bekci tam o anda yoklayinca "ses kaydedici durdu" uyarisi yaniyordu, kayit kesilmemisti).
      var durdu = !S.kayicilar.some(function (r) { return r.state === "recording" || (r.durZaman && simdi - r.durZaman < 3000); });
      if (durdu) { S.zamanlar.forEach(clearTimeout); S.zamanlar = []; parcaBaslat(); }   // kaydedici durdu: yeniden baslat
      if (durdu) { uyari(T("Kayıt alınmıyor: ses kaydedici durdu, yeniden başlatılıyor.", "Not recording: the audio recorder stopped, restarting.")); S.bekciUyari = true; }
      else if (takildi) { uyari(T("Bağlantı yok: kayıt sürüyor, parçalar telefonda bekliyor ve bağlantı gelince kendiliğinden gönderilir. Sayfayı kapatmayın.", "No connection: recording continues, the pieces wait on the phone and upload by themselves when the connection is back. Do not close the page.")); S.bekciUyari = true; }
      else if (S.bekciUyari) { uyari(""); S.bekciUyari = false; }
      $("bagli").textContent = l.length ? T("Yüklenmeyi bekleyen: ", "Waiting to upload: ") + l.length : T("Hepsi yüklendi", "All uploaded");
    });
    api("/api/gezi/" + S.gid + "/durum").then(function (r) { return r.json(); }).then(function (d) {
      alanlariCiz(d.alanlar); S.foto = Math.max(S.foto, d.foto_sayi || 0); S.altSinir = d.alt_sinir; sayacCiz();
      if (d.konum && !S.konum) { S.konum = d.konum; konumCiz(); }
      adresCiz(d.adres);
      gorulenCiz(d.gorulen);
      $("kayit-durum").textContent = d.eksik_sira && d.eksik_sira.length ? T("Atlanan ses parçası: ", "Skipped audio piece: ") + d.eksik_sira.join(", ") : "";
    }).catch(function () {});
  }
  function ekraniAcikTut() {
    if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (w) { S.wake = w; }).catch(function () {});
  }
  document.addEventListener("visibilitychange", function () {
    if (!S.aktif) return;
    if (document.visibilityState !== "visible") { S.gizlendi = Date.now(); return; }
    ekraniAcikTut();
    var olu = S.akis && S.akis.getTracks().some(function (t) { return t.readyState === "ended" || t.muted; });
    if (olu) kesinti("geri donuste iz olu");
    if (S.kesinti) yenidenAc();
  });

  // ---------------------------------------------------------------- kesinti ve yeniden baglanma
  function izleriBagla(akis) {
    akis.getTracks().forEach(function (t) {
      t.onended = function () { if (akis === S.akis) kesinti("iz bitti " + t.kind); };
      t.onmute = function () { setTimeout(function () { if (akis === S.akis && t.muted) kesinti("iz sustu " + t.kind); }, SUSMA_MS); };
    });
  }
  function kesinti(sebep) {
    if (!S.aktif || S.kesinti) return;
    S.kesinti = true; S.videoDevam = !!S.vRec;
    olay("kesinti: " + sebep + (S.gizlendi ? " gizli " + Math.round((Date.now() - S.gizlendi) / 1000) + " sn" : ""));
    S.zamanlar.forEach(clearTimeout); S.zamanlar = [];
    if (S.vRec && S.vRec.state !== "inactive") S.vRec.stop();
    S.kayicilar.slice().forEach(function (r) { if (r.state !== "inactive") r.stop(); });
    $("b-kesinti").classList.remove("gizli");
    uyari(T("Kayıt durdu (telefon görüşmesi ya da başka uygulama). Kameraya dönmek için düğmeye dokunun.", "Recording stopped (a phone call or another app). Tap the button to go back to the camera."));
  }
  function kameraAc() {
    mikBirak();
    return navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: "environment" } }).then(function (akis) {
      S.akis = akis; S.sesAkisi = new MediaStream(akis.getAudioTracks()); izleriBagla(akis);
      S.onizleme = $("onizleme"); S.onizleme.srcObject = akis;
      var o = S.onizleme.play(); if (o && o.catch) o.catch(function () {});
      return akis;
    });
  }
  // Ayni gezi surer: ses numarasi ve video parcasi kaldigi yerden devam eder, sunucuda yeni gezi acilmaz.
  function yenidenAc() {
    if (!S.aktif || S.aciliyor) return;
    S.aciliyor = true;
    var eski = S.akis; S.akis = null;
    if (eski) eski.getTracks().forEach(function (t) { t.stop(); });
    kameraAc().then(function () {
      S.kesinti = false; $("b-kesinti").classList.add("gizli"); uyari("");
      olay("yeniden baglandi ses=" + S.sesSira + " video=" + S.vSira);
      parcaBaslat();
      if (S.videoDevam) videoBaslat();
      S.videoDevam = false;
    }).catch(function (e) {
      olay("yeniden acilamadi: " + (e && e.name) + " " + (e && e.message));
      if (e && e.name === "NotAllowedError") { izinKarti("kamera"); izinKarti("mikrofon"); }
      uyari(T("Kamera yeniden açılamadı (", "The camera could not reopen (") + (e && e.name || T("hata", "error")) + T("). Düğmeye yeniden dokunun.", "). Tap the button again."));
    }).then(function () { S.aciliyor = false; });
  }

  // ---------------------------------------------------------------- baslat / bitir
  function basla() {
    S.tur = $("tur").value;
    if (!JETON) { uyari(T("Bağlantıda jeton yok.", "The link has no access code.")); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { uyari(T("Bu tarayıcıda kamera yok ya da güvenli bağlantı (HTTPS) gerekli.", "This browser has no camera or needs a secure connection (HTTPS).")); return; }
    $("b-basla").disabled = true;
    kameraAc().then(function () { izinKarti("kamera", true); izinKarti("mikrofon", true); konumIste(); return json("/api/gezi", { tur: S.tur, dil: DIL }); }).then(function (r) {
      if (!r.ok) throw new Error("gezi " + r.status);
      return r.json();
    }).then(function (d) {
      kayitBaslat({ gezi_id: d.gezi_id, tur: S.tur, dil: d.dil, alt_sinir: d.alt_sinir, foto_sayi: 0, sonraki_ses: 0, sonraki_video: 0,
                    konum: null, alanlar: {}, adres: null }, "acilis");
    }).catch(function (e) {
      $("b-basla").disabled = false;
      if (e && e.name === "NotAllowedError") { izinKarti("kamera"); izinKarti("mikrofon");
        return uyari(T("Kamera ve mikrofon izni verilmedi; aşağıdaki adımlarla açın.", "Camera and microphone permission was denied; turn it on with the steps below.")); }
      uyari(T("Başlatılamadı: ", "Could not start: ") + (e && e.message ? e.message : e));
    });
  }
  function kayitBaslat(d, neden) {
    if (d.dil) dilSec(d.dil, false);
    S.gid = d.gezi_id; S.tur = d.tur; S.altSinir = d.alt_sinir; S.foto = d.foto_sayi || 0; S.konum = d.konum || null;
    S.sesSira = d.sonraki_ses || 0; S.vSira = d.sonraki_video || 0; S.aktif = true; S.kesinti = false; S.sesGecisOlc = 2;
    sayacCiz(); alanlariCiz(d.alanlar || {}); adresCiz(d.adres || null); konumCiz();
    // Ilan ekranindan "fotograf ekle" ile donulunce Bitir'in kapattigi dugmeler yeniden acilir
    S.bitiyor = false; ["b-bitir", "b-foto", "b-video", "b-yenile", "b-kesinti"].forEach(function (id) { $(id).disabled = false; });
    $("k-devam").classList.add("gizli"); ekran("kayit"); uyari("");
    olay(neden + " ses=" + sesMime() + " video=" + videoMime() + " sira=" + S.sesSira + " ua=" + navigator.userAgent.slice(0, 160));
    parcaBaslat(); ekraniAcikTut(); if (!S.konum) konumAl();
    clearInterval(S.bekciZaman); S.bekciZaman = setInterval(bekci, YOKLAMA_MS);
  }
  // Tarayici kapanip link yeniden acilinca: partnerin yarim gezisi sorulur (sunucu 12 saat tutar).
  function devamEt(g) {
    $("b-devam").disabled = true;
    kameraAc().then(function () { return json("/api/gezi/" + g.gezi_id + "/devam"); }).then(function (r) {
      if (!r.ok) throw new Error("devam " + r.status);
      return r.json();
    }).then(function (d) { kayitBaslat(d, "devam"); }).catch(function (e) {
      $("b-devam").disabled = false;
      uyari(T("Devam edilemedi: ", "Could not continue: ") + (e && e.message ? e.message : e));
    });
  }
  function acikGeziSor() {
    if (!JETON) return;
    api("/api/acik_gezi").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var g = d && d.gezi;
      if (!g || S.aktif) return;
      var saat = new Date(g.olusturma * 1000);
      var hhmm = ("0" + saat.getHours()).slice(-2) + ":" + ("0" + saat.getMinutes()).slice(-2);
      $("devam-bilgi").textContent = T(g.tur + ", " + hhmm + " başladı, fotoğraf ", (TUR_EN[g.tur] || g.tur) + ", started " + hhmm + ", photos ") +
        g.foto_sayi + " / " + g.alt_sinir + (g.adres ? ". " + g.adres : "");
      $("k-devam").classList.remove("gizli");
      $("b-devam").onclick = function () { devamEt(g); };
    }).catch(function () {});
  }
  function bitir() {
    if (S.bitiyor) return;
    S.bitiyor = true;
    ["b-bitir", "b-foto", "b-video", "b-yenile", "b-kesinti"].forEach(function (id) { $(id).disabled = true; });
    isleniyor(T("Kayıt kapanıyor...", "Closing the recording..."));
    S.aktif = false; clearInterval(S.bekciZaman); S.zamanlar.forEach(clearTimeout); S.zamanlar = [];
    if (S.vRec && S.vRec.state !== "inactive") S.vRec.stop();
    S.kayicilar.slice().forEach(function (r) { if (r.state !== "inactive") r.stop(); });
    // kaydediciler 'stop' olaylarini ateslesin, sonra kuyrugun bosalmasini bekle
    setTimeout(function () {
      yuklemeyiBekle().then(function (kalan) {
        if (kalan) { uyari(T(kalan + " parça " + Math.round(TAKILMA_MS / 60000) + " dakikadır gönderilemiyor; sayfa açık kaldıkça denenir.", kalan + " pieces have not gone through for " + Math.round(TAKILMA_MS / 60000) + " minutes; they keep retrying while the page stays open.")); olay("bitir: kuyrukta " + kalan + " parca takildi"); }
        // Bitir'de yalniz kamera kapanir; mikrofon acik kalir ki soru ve duzeltme dugmeleri telefondan yeniden izin
        // istemesin (Bayram, 4 Ara 2026: iPhone kapanan mikrofonu yeniden acarken izni yeniden sorar).
        if (S.akis) { mikBirak(); S.mik = S.sesAkisi; S.akis.getVideoTracks().forEach(function (t) { t.stop(); }); S.akis = null; }
        if (S.wake) { try { S.wake.release(); } catch (e) {} }
        isleniyor(T("Video ve fotoğraflar okunuyor, bilgiler çıkarılıyor...", "Reading the video and photos, extracting the details..."));
        return json("/api/gezi/" + S.gid + "/bitir");
      }).then(function (r) { if (!r.ok) throw new Error("sunucu " + r.status); return r.json(); }).then(function (d) {
        isleniyor(""); bitirCiz(d);
      }).catch(function (e) {
        isleniyor(""); uyari(T("Bitirilemedi: ", "Could not finish: ") + e.message + T(". Bitir'e yeniden basın.", ". Press Finish again."));
        S.bitiyor = false; $("b-bitir").disabled = false;
      });
    }, 800);
  }


  // ---------------------------------------------------------------- kisa sesle cevap (soru, ic bilgi, duzeltme)
  // Mikrofon dugmesi: bir basis kaydi baslatir, ikinci basis durdurur; cevap gelene kadar dugme doner.
  // Acik mikrofon varsa o kullanilir; yalniz kopmus ya da susturulmussa (arama, arka plan) yenisi istenir ve saklanir.
  function canli(a) { return a && a.getAudioTracks().some(function (t) { return t.readyState === "live" && !t.muted; }); }
  function mikBirak() { if (S.mik) S.mik.getTracks().forEach(function (t) { t.stop(); }); S.mik = null; }
  function mikAl() {
    if (canli(S.mik)) return Promise.resolve(S.mik);
    if (S.akis && canli(S.sesAkisi)) return Promise.resolve(S.sesAkisi);
    mikBirak();
    return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (a) { S.mik = a; return a; });
  }
  window.addEventListener("pagehide", mikBirak);
  function kisaKayit(dugme, bitince) {
    var durum = dugme._k;
    if (durum) { durum.rec.stop(); return; }
    if (dugme.classList.contains("bekliyor")) return;
    mikAl().then(function (akis) {
      var mime = sesMime(), rec = mime ? new MediaRecorder(akis, { mimeType: mime }) : new MediaRecorder(akis), p = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) p.push(e.data); };
      rec.onstop = function () {
        dugme._k = null; dugme.innerHTML = MIK; dugme.classList.remove("kayitta");
        if (!p.length) return;
        var s = bitince(new Blob(p, { type: rec.mimeType || mime || "audio/webm" }));
        if (s && s.then) {
          dugme.classList.add("bekliyor");
          var son = function () { dugme.classList.remove("bekliyor"); };
          s.then(son, son);
        }
      };
      dugme._k = { rec: rec }; dugme.innerHTML = DUR; dugme.classList.add("kayitta"); rec.start();
    }).catch(function (e) { if (e && e.name === "NotAllowedError") izinKarti("mikrofon"); uyari(T("Mikrofon açılamadı: ", "The microphone could not open: ") + e.message); });
  }

  function govdeGonder(yol, blobYaDaMetin) {
    if (typeof blobYaDaMetin === "string") return json(yol, { metin: blobYaDaMetin });
    return api(yol, { method: "POST", tip: blobYaDaMetin.type, govde: blobYaDaMetin });
  }

  // ---------------------------------------------------------------- bitir ekrani
  function el(etiket, metin, sinif) { var e = document.createElement(etiket); if (metin) e.textContent = metin; if (sinif) e.className = sinif; return e; }
  var GRUP_AD = { Interior: ["İç Özellikler", "Interior"], Exterior: ["Dış Özellikler", "Exterior"], Location: ["Konum", "Location"],
                  Heating: ["Isıtma", "Heating"], Orientation: ["Cephe", "Orientation"] };
  function bitirCiz(d) {
    if (d.alanlar) S.alanlar = d.alanlar;
    adresCiz(d.adres);
    alanlariCiz(S.alanlar);
    sorulariCiz(d.sorular || []);
    // Ozellikler sitedeki "Emlak Ozellikleri" duzeninde (Bayram, 4 Ara 2026): Ic, Dis, Konum, Isitma, Cephe; her
    // grupta ture uyan butun adlar, secimi olmayan grup kirmizi "secilmedi" der ki hepsi sorulsun.
    if (d.foto_zorunlu) { S.fotoZorunlu = d.foto_zorunlu; S.foto = Math.max(S.foto || 0, d.foto_sayi || 0); }
    S.ozGruplar = (d.ozellik_gruplari || []).map(function (g) { return { grup: g.grup, adlar: g.adlar.slice() }; });
    // isaretli ya da hatirlatilan bir ad sozlukte yoksa da ekranda kalir; yoksa sonraki kayitta sessizce silinirdi
    (d.ozellik_isaretli || []).concat(d.hatirlatma || []).forEach(function (o) {
      var g = S.ozGruplar.filter(function (x) { return x.grup === o.grup; })[0];
      if (!g) { if (!GRUP_AD[o.grup]) return; g = { grup: o.grup, adlar: [] }; S.ozGruplar.push(g);
        var sira = Object.keys(GRUP_AD); S.ozGruplar.sort(function (x, y) { return sira.indexOf(x.grup) - sira.indexOf(y.grup); }); }
      if (g.adlar.indexOf(o.ad) < 0) g.adlar.unshift(o.ad);
    });
    S.ozSecili = {};
    (d.ozellik_isaretli || []).forEach(function (o) { S.ozSecili[o.ad] = 1; });
    S.ozGor = {};
    (d.gorulen || []).forEach(function (o) { S.ozGor[o.ad] = 1; });
    ozelliklerCiz();
    ekran("bilgiler");
    durumYaz("oz-durum", T("Dokunduğunuz özellik kendiliğinden kaydedilir.", "The features you tap are saved automatically."));
  }
  // Ayni ad iki grupta olabilir (Air Conditioning: Interior ve Heating); ekranda TEK kez, son grubunda gorunur
  // (sitede Klima Isitma'da durur); isaretlenince butun gruplariyla birlikte kaydedilir.
  function ozUyelik() {
    var u = {};
    (S.ozGruplar || []).forEach(function (g) { g.adlar.forEach(function (a) { (u[a] = u[a] || []).push(g.grup); }); });
    return u;
  }
  function ozEksikGruplar() {
    var u = ozUyelik();
    return (S.ozGruplar || []).filter(function (g) {
      return !Object.keys(S.ozSecili || {}).some(function (a) { return (u[a] || []).indexOf(g.grup) >= 0; });
    }).map(function (g) { return g.grup; });
  }
  function ozelliklerCiz() {
    var k = $("ozellikler"); k.textContent = "";
    if (!S.ozGruplar) return;
    var u = ozUyelik(), n = 0;
    S.ozGruplar.forEach(function (g) {
      var adlar = g.adlar.filter(function (a) { return u[a][u[a].length - 1] === g.grup; });
      if (!adlar.length) return;
      var kutu = el("div", "", "oz-grup"), bas = el("div", "", "oz-grup-bas"), sayi = el("span", "", "sayi");
      kutu.dataset.grup = g.grup;
      bas.appendChild(el("span", T(GRUP_AD[g.grup][0], GRUP_AD[g.grup][1])));
      bas.appendChild(sayi); kutu.appendChild(bas);
      // secili olanlar once, sonra sikliga gore oneriler
      adlar.slice().sort(function (a, b) { return (S.ozSecili[b] ? 1 : 0) - (S.ozSecili[a] ? 1 : 0); }).forEach(function (ad) {
        var id = "oz" + (n++), w = el("span", "", "oz"), i = document.createElement("input");
        var l = el("label", ozAd(ad) + (S.ozGor[ad] && S.ozSecili[ad] ? T(" (videoda görüldü)", " (seen in the video)") : ""));
        i.type = "checkbox"; i.id = id; i.checked = !!S.ozSecili[ad]; i.dataset.ad = ad; i.dataset.gruplar = u[ad].join("|"); l.htmlFor = id;
        i.onchange = function () { if (i.checked) S.ozSecili[ad] = 1; else delete S.ozSecili[ad]; ozSayiCiz(); ozellikKaydet(); };
        w.appendChild(i); w.appendChild(l); kutu.appendChild(w);
      });
      k.appendChild(kutu);
    });
    ozSayiCiz();
  }
  function ozSayiCiz() {
    var eksik = ozEksikGruplar(), u = ozUyelik();
    [].slice.call(document.querySelectorAll("#ozellikler .oz-grup")).forEach(function (kutu) {
      var g = kutu.dataset.grup, say = Object.keys(S.ozSecili).filter(function (a) { return (u[a] || []).indexOf(g) >= 0; }).length;
      kutu.className = "oz-grup " + (say ? "tamam" : "eksik");
      kutu.querySelector(".sayi").textContent = say ? T(say + " seçili ✓", say + " selected ✓") : T("Seçilmedi", "Not selected");
    });
    durumYaz("oz-ozet", eksik.length ? T("Seçimi olmayan başlık: ", "Headings with nothing selected: ") +
      eksik.map(function (g) { return T(GRUP_AD[g][0], GRUP_AD[g][1]); }).join(", ") + T(". Her başlıkta ilana uyanları işaretleyin.", ". Tick what applies under each heading.")
      : T("Beş başlığın hepsinde seçim var.", "All five headings have a selection."), eksik.length ? "" : "");
    adimCiz();
  }

  // Eksik alanlar dogrudan duzenlenir (Bayram, 30 Kas 2026): sayi kutusu, fiyatin yaninda para birimi, mikrofon.
  // Satir cevaplaninca KALIR ki yukleyen duzeltebilsin; degisiklik kendiliginden kaydedilir.
  function sayiBicim(v) {
    var r = String(v === null || v === undefined ? "" : v).replace(/\D/g, "");
    return r.replace(/\B(?=(\d{3})+(?!\d))/g, T(".", ","));
  }
  function sorulariCiz(sorular) {
    S.sorulan = []; S.soruMetin = {};
    sorular.forEach(function (s) {
      S.soruMetin[s.id] = s.metin;
      var id = s.id === "para_birimi" ? "fiyat" : s.id;
      if (S.sorulan.indexOf(id) < 0) S.sorulan.push(id);
    });
    var k = $("sorular"); k.textContent = "";
    $("k-sorular").classList.toggle("gizli", !S.sorulan.length);
    S.sorulan.forEach(function (id) {
      var kutu = el("div", "", "soru"), ad = el("div", "", "soru-ad"), satir = el("div", "", "satir");
      kutu.dataset.id = id;
      ad.appendChild(el("span", id === "fiyat" ? T("Satış fiyatı", "Sale price") : DIL === "tr" ? (S.soruMetin[id] || etiket(id)) : (SORU_EN[id] || etiket(id))));
      ad.appendChild(el("span", "", "isaret"));
      var g = document.createElement("input");
      g.type = "text"; g.dataset.alan = id; g.setAttribute("enterkeyhint", "done");
      // iPhone sayi klavyesinde eksi yok: bulundugu kat bodrum (-1) yazilabilsin diye duz klavyeyle acilir.
      if (SAYI_ALAN[id]) { g.inputMode = id === "kat" ? "text" : "numeric"; g.placeholder = id === "fiyat" ? T("Örn. 250.000", "e.g. 250,000") : id === "kat" ? T("Zemin kat 0, bodrum -1", "Ground floor 0, basement -1") : T("Sayı", "Number"); }
      g.onkeydown = function (e) { if (e.key === "Enter") g.blur(); };
      g.onchange = function () {
        // Bulundugu katta bodrum eksi yazilir (Bayram, 4 Ara 2026); oteki sayi alanlari yalniz rakam.
        var v = !SAYI_ALAN[id] ? g.value.trim() : id === "kat" ? g.value.trim().replace(/[^\d-]|(?!^)-/g, "") : g.value.replace(/\D/g, "");
        var o = {}; o[id] = v === "" ? null : v; alanKaydet(o, kutu);
      };
      satir.appendChild(g);
      if (id === "fiyat") {
        var p = document.createElement("select"); p.className = "para"; p.dataset.alan = "para_birimi";
        p.appendChild(el("option", T("Birim", "Currency"))).value = "";
        PARA.forEach(function (c) { p.appendChild(el("option", c)).value = c; });
        p.onchange = function () { alanKaydet({ para_birimi: p.value || null }, kutu); };
        satir.appendChild(p);
      }
      var m = el("button", "", "mik"); m.innerHTML = MIK; m.setAttribute("aria-label", T("Sesle söyle", "Say it"));
      m.onclick = function () {
        kisaKayit(m, function (b) {
          return govdeGonder("/api/gezi/" + S.gid + "/cevap?soru=" + encodeURIComponent(id), b).then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.json();
          }).then(alanSonucu).catch(function () { uyari(T("Ses anlaşılamadı; kutuya yazarak girin.", "The voice was not understood; type it into the box.")); });
        });
      };
      satir.appendChild(m);
      kutu.appendChild(ad); kutu.appendChild(satir); k.appendChild(kutu);
    });
    S.kalan = sorular.map(function (s) { return s.id; });
    sorulariGuncelle();
  }
  function sorulariGuncelle() {
    if (ADIMLAR.indexOf(S.adim) >= 0) adimCiz();
    $("b-konum").classList.toggle("gizli", !S.kalan.some(function (s) { return s === "ulke" || s === "il" || s === "ilce"; }));
    [].slice.call(document.querySelectorAll("#sorular .soru")).forEach(function (kutu) {
      var id = kutu.dataset.id, eksik = S.kalan.indexOf(id) >= 0 || (id === "fiyat" && S.kalan.indexOf("para_birimi") >= 0);
      kutu.className = "soru " + (eksik ? "eksik" : "tamam");
      kutu.querySelector(".isaret").textContent = eksik ? "•" : "✓";
      [].slice.call(kutu.querySelectorAll("[data-alan]")).forEach(function (g) {
        if (document.activeElement === g) return;
        var v = S.alanlar[g.dataset.alan];
        g.value = v === null || v === undefined ? "" : (g.dataset.alan === "fiyat" ? sayiBicim(v) : String(v));
      });
    });
  }
  function alanSonucu(d) {
    if (!d) return;
    if (d.alanlar) alanlariCiz(d.alanlar);
    if (d.kalan_sorular) S.kalan = d.kalan_sorular.map(function (s) { return s.id; });
    sorulariGuncelle();
  }
  function alanKaydet(alanlar, kutu) {
    kutu.querySelector(".isaret").textContent = "...";
    return json("/api/gezi/" + S.gid + "/alan", { alanlar: alanlar }).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) throw new Error(redCevir(d.hata) || r.status); return d; });
    }).then(alanSonucu).catch(function (e) { uyari(T("Kaydedilemedi: ", "Could not save: ") + e.message); sorulariGuncelle(); });
  }

  function ozellikKaydet() {
    var secili = [];
    [].slice.call(document.querySelectorAll("#ozellikler input:checked")).forEach(function (i) {
      i.dataset.gruplar.split("|").forEach(function (g) { secili.push({ grup: g, ad: i.dataset.ad }); });
    });
    durumYaz("oz-durum", T("Kaydediliyor...", "Saving..."));
    json("/api/gezi/" + S.gid + "/ozellik", { secili: secili }).then(function (r) {
      durumYaz("oz-durum", r.ok ? T("Kaydedildi.", "Saved.") : T("Kaydedilemedi.", "Could not save."));
    }).catch(function () { durumYaz("oz-durum", T("Kaydedilemedi.", "Could not save.")); });
  }

  // Note For Agent tek kutudur: ilk satir "Adres: ..." adres satirina, kalan satirlar ic bilgiye gider; adres
  // ic bilgi dosyasina yazilmaz (ajan notu onu zaten basa koyar).
  function icParcala() {
    var sat = $("ic-metin").value.split("\n"), adres = null;
    if (/^\s*(Adres|Address)\s*:/i.test(sat[0] || "")) adres = sat.shift().replace(/^\s*(Adres|Address)\s*:\s*/i, "").trim();
    return { adres: adres, not: sat.join("\n").trim() };
  }
  function icKaydet() {
    var p = icParcala(), isler = [];
    if (p.adres && p.adres !== (S.adres || "")) isler.push(adresKaydet(p.adres));
    if (p.not && p.not !== S.icSon) isler.push(govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", p.not).then(function (r) {
      if (!r.ok) throw new Error(r.status); S.icSon = p.not;
    }));
    if (!isler.length) return;
    durumYaz("ic-durum", T("Kaydediliyor...", "Saving..."));
    Promise.all(isler).then(function () { durumYaz("ic-durum", T("Kaydedildi.", "Saved.")); })
      .catch(function () { durumYaz("ic-durum", T("Kaydedilemedi.", "Could not save.")); });
  }

  function taslakCiz(t) {
    var g = $("taslak-govde"); g.textContent = "";
    $("gonder-sonuc").textContent = "";
    // Sizinti gorunur ve cozumu ekrandadir (Bayram, 4 Ara 2026: "basacak bir buton da vermiyorsun"): sebep yazilir,
    // "Ilan metnini yeniden yaz" dugmesi ve sesli duzeltme ayni ekranda.
    $("b-yeniden-yaz").classList.toggle("gizli", !t.sizinti);
    if (t.sizinti) g.appendChild(el("div", T("Gönderilemez: ", "Cannot be sent: ") + redCevir("ic bilgi ilana sizdi: " + (t.sizinti_sebep || "")).replace(/^[^:]*: /, "") +
      T(". Aşağıdaki \"İlan metnini yeniden yaz\" düğmesine basın ya da sızan yeri mikrofona söyleyin.", ". Press \"Rewrite the listing text\" below, or say what to remove into the microphone."), "")).style.color = "var(--kirmizi)";
    g.appendChild(el("h1", t.h1 || ""));
    g.appendChild(el("h2", t.h2 || ""));
    (t.paragraflar || []).forEach(function (p) { if (p) g.appendChild(el("p", p, "par")); });
    if ((t.one_cikan || []).length) { var u = el("ul"); t.one_cikan.forEach(function (x) { u.appendChild(el("li", x)); }); g.appendChild(u); }
    g.appendChild(el("div", T("Fotoğraf: ", "Photos: ") + t.foto_sayi + " / " + t.alt_sinir, "alan"));
    // En az FOTO_ZORUNLU fotograf ENGELDIR (Bayram, 4 Ara 2026: "en az 5 foto zorunlu"); onerilen sayi uyaridir.
    S.fotoZorunlu = t.foto_zorunlu || S.fotoZorunlu; S.foto = Math.max(S.foto || 0, t.foto_sayi || 0); adimCiz();
    var fotoAz = t.foto_zorunlu && t.foto_sayi < t.foto_zorunlu;
    $("b-foto-ekle").classList.toggle("gizli", !fotoAz);
    if (fotoAz) g.appendChild(el("div", T("Gönderilemez: en az " + t.foto_zorunlu + " fotoğraf gerekli, şu an " + t.foto_sayi + ". Aşağıdaki \"Geziye dön, fotoğraf ekle\" düğmesiyle tamamlayın.",
      "Cannot be sent: at least " + t.foto_zorunlu + " photos are required, there are " + t.foto_sayi + ". Use \"Back to the visit, add photos\" below."), "foto-uyari")).style.color = "var(--kirmizi)";
    else if (t.foto_sayi < t.alt_sinir) g.appendChild(el("div", T("Önerilen en az " + t.alt_sinir + " fotoğraf; şu an " + t.foto_sayi + ". İlanı yine gönderebilirsiniz, daha fazla fotoğraf ilanı güçlendirir.",
      "At least " + t.alt_sinir + " photos are recommended; there are " + t.foto_sayi + ". You can still send the listing; more photos make it stronger."), "foto-uyari"));
    g.appendChild(el("div", t.konum ? T("Harita noktası: alındı (", "Map point: found (") + t.konum.enlem + ", " + t.konum.boylam + ")" : T("Harita noktası: yok", "Map point: none"), "alan"));
    g.appendChild(el("div", T("Note For Agent'a giden adres: ", "Address going to the Note For Agent: ") + (t.adres || T("yok", "none")), "alan"));
    ekran("taslak");
  }
  // Sonuc ekranin ustunde serit olarak cikar (Bayram, 4 Ara 2026): kullanici o an ilan metnine bakiyor, duzeltme
  // kartindaki kucuk not gorus alaninin disinda kaliyordu. Serit birkac saniye sonra kendiliginden kapanir, dokununca da.
  function bildir(m, tur) {
    var e = $("bildirim"); e.textContent = m; e.className = tur + " goster";
    clearTimeout(S.bildirimZaman); S.bildirimZaman = setTimeout(function () { e.className = tur; }, tur === "iyi" ? 4000 : 6000);
  }
  $("bildirim").onclick = function () { clearTimeout(S.bildirimZaman); $("bildirim").className = ""; };
  function taslakGetir(yeniden) {
    isleniyor(T("İlan metni hazırlanıyor...", "Preparing the listing text..."));
    return api("/api/gezi/" + S.gid + "/taslak" + (yeniden ? "?yeniden=1" : "")).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (t) { isleniyor(""); taslakCiz(t); if (yeniden && !t.sizinti) bildir(T("İlan metni yeniden yazıldı.", "The listing text was rewritten."), "iyi"); })
      .catch(function (e) { isleniyor(""); uyari(T("İlan metni alınamadı (", "The listing text could not be loaded (") + e.message + T("). Yeniden deneyin.", "). Try again.")); });
  }

  // ---------------------------------------------------------------- baglantilar
  $("b-basla").onclick = basla;
  $("b-foto").onclick = function () { fotoCek(0); };
  $("b-konum").onclick = function () { konumAl(alanSonucu); };
  $("b-video").onclick = function () { if (S.vRec) S.vRec.stop(); else videoBaslat(); };
  $("b-bitir").onclick = bitir;
  $("b-kesinti").onclick = yenidenAc;
  $("b-yenile").onclick = function () { kesinti("elle yenile"); yenidenAc(); };
  $("b-yeni").onclick = function () { $("k-devam").classList.add("gizli"); };
  // Ayar degisince Safari sayfanin yeniden yuklenmesini ister; acik gezi sunucuda durur ve "Kaldigi yerden devam" ile doner.
  $("b-izin").onclick = function () { if (S.aktif && Object.keys(S.izinYok || {}).join() === "konum") konumAl(); else location.reload(); };
  // Adres kutusu dugmesizdir: kutudan cikinca (ya da Enter) degistiyse kendiliginden kaydedilir.
  $("adres-girdi").onkeydown = function (e) { if (e.key === "Enter") $("adres-girdi").blur(); };
  $("adres-girdi").onchange = function () { var v = $("adres-girdi").value.trim(); if (v && v !== (S.adres || "")) adresKaydet(v, "adres-durum"); };
  $("b-adres-ses").onclick = function () { kisaKayit($("b-adres-ses"), function (b) { return adresKaydet(b, "adres-durum"); }); };
  $("ic-metin").onchange = icKaydet;
  $("b-ic-ses").onclick = function () {
    kisaKayit($("b-ic-ses"), function (b) {
      return govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
        var t = $("ic-metin"); if (d.metin) t.value = (t.value ? t.value.replace(/\s+$/, "") + "\n" : "") + d.metin;
        S.icSon = icParcala().not; durumYaz("ic-durum", T("Kaydedildi.", "Saved."));
      }).catch(function () { uyari(T("Ses anlaşılamadı; kutuya yazarak girin.", "The voice was not understood; type it into the box.")); });
    });
  };
  $("b-geri").onclick = function () { var i = ADIMLAR.indexOf(S.adim); if (i > 0) adimaGit(ADIMLAR[i - 1]); };
  $("b-ileri").onclick = function () { var i = ADIMLAR.indexOf(S.adim); if (i >= 0 && i < ADIMLAR.length - 1) adimaGit(ADIMLAR[i + 1]); };
  $("b-yeniden-yaz").onclick = function () { taslakGetir(true); };
  // Fotograf eksikse gezi yeniden acilir (sunucu /devam Bitir'den sonra da kabul eder); Bitir yeniden hesaplar.
  $("b-foto-ekle").onclick = function () { devamEt({ gezi_id: S.gid }); };
  // Duzeltme yalniz sesle (Bayram, 4 Ara 2026): yazi kutusu ve Duzelt dugmesi yok, mikrofon yeter.
  $("b-duz-ses").onclick = function () {
    if (!$("b-duz-ses")._k) durumYaz("duz-durum", T("Dinliyorum; bitince mikrofona yeniden basın.", "Listening; press the microphone again when you are done."));
    kisaKayit($("b-duz-ses"), function (b) {
      durumYaz("duz-durum", T("Düzeltiyorum...", "Correcting..."));
      return govdeGonder("/api/gezi/" + S.gid + "/duzelt", b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (t) {
          taslakCiz(t); durumYaz("duz-durum", "");
          bildir(T("İlan güncellendi.", "Listing updated."), "iyi");
        })
        .catch(function () {
          durumYaz("duz-durum", T("Düzeltme başarısız. Mikrofona basıp yeniden söyleyin.", "Correction failed. Press the microphone and say it again."), "kotu");
          bildir(T("Düzeltme yapılamadı. Mikrofona basıp yeniden söyleyin.", "The correction could not be applied. Press the microphone and say it again."), "kotu");
        });
    });
  };
  [].slice.call(document.querySelectorAll("button.mik")).forEach(function (b) { b.innerHTML = MIK; });
  $("b-gonder").onclick = function () {
    json("/api/gezi/" + S.gid + "/gonder").then(function (r) { return r.json(); }).then(function (d) {
      $("gonder-sonuc").textContent = d.durum === "hazir" ? T("İlan hazır ve kaydedildi. CMS bağlantısı henüz açılmadı; açılınca ilan taslak olarak CMS'e aktarılacak.", "The listing is ready and saved. The CMS connection is not open yet; once it is, the listing will be transferred to the CMS as a draft.")
        + (d.foto_uyari ? T(" Fotoğraf: " + d.foto_uyari + ".", " Photos: " + d.foto_uyari + ".") : "") : T("Gönderilemedi: ", "Could not send: ") + redCevir(d.red || d.hata);
      $("gonder-sonuc").style.color = d.durum === "hazir" ? "var(--yesil)" : "var(--kirmizi)";
      $("b-yeniden-yaz").classList.toggle("gizli", !/^ic bilgi ilana sizdi/.test(String(d.red || "")));
      $("b-foto-ekle").classList.toggle("gizli", !/^foto az/.test(String(d.red || "")));
    });
  };
  // Sunucunun red ve hata metni makine metnidir (ASCII Turkce); ekranda iki dilde duzgun yazilir, alan adlari etiketlenir.
  function redCevir(r) {
    r = String(r || ""); var m;
    if (r === "taslak yok") return T("Henüz taslak yok.", "No draft yet.");
    if ((m = /^ic bilgi ilana sizdi: (.*)$/.exec(r))) {
      var SEB = { "acik adres ilana sizdi: kapi numarasi": ["kapı numarası ilan metninde", "the door number is in the listing text"],
        "acik adres ilana sizdi: ic kapi numarasi": ["daire (iç kapı) numarası ilan metninde", "the flat number is in the listing text"],
        "acik adres ilana sizdi: bina adi": ["bina adı ilan metninde", "the building name is in the listing text"],
        "acik adres ilana sizdi: sokak adi": ["sokak adı ilan metninde", "the street name is in the listing text"],
        "ic bilgideki bir sayi ilanda": ["Note For Agent'taki bir sayı ilan metninde", "a number from the Note For Agent is in the listing text"],
        "ic bilgideki bir ozel ad ilanda": ["Note For Agent'taki bir ad ilan metninde", "a name from the Note For Agent is in the listing text"],
        "ic bilgideki bir ifade ilanda": ["Note For Agent'taki bir cümle ilan metninde", "a phrase from the Note For Agent is in the listing text"] };
      var sb = SEB[m[1]] || (/^ic bilgi sinifi kelime ilanda/.test(m[1]) ? ["ilan metninde komisyon, mülk sahibi ya da anahtar sözü geçiyor", "the listing text mentions commission, owner or keys"] : null);
      var adr = /^acik adres/.test(m[1]);
      return T(adr ? "Açık adres ilana sızdı: " : "İç bilgi ilana sızdı: ", adr ? "The exact address slipped into the listing: " : "Internal information slipped into the listing: ") + (sb ? T(sb[0], sb[1]) : m[1]);
    }
    if ((m = /^foto az: (\d+) \/ (\d+)$/.exec(r))) return T("En az " + m[2] + " fotoğraf gerekli, şu an " + m[1] + ".", "At least " + m[2] + " photos are required, there are " + m[1] + ".");
    if ((m = /^zorunlu alan eksik: (.*)$/.exec(r))) return T("Zorunlu bilgi eksik: ", "Required details missing: ") + m[1].split(", ").map(etiket).join(", ");
    if ((m = /^alan gecersiz: (.*)$/.exec(r))) return T("Geçersiz alan: ", "Invalid field: ") + etiket(m[1]);
    if ((m = /^(\w+) sayi degil$/.exec(r))) return etiket(m[1]) + T(" sayı olmalı", " must be a number");
    var sabit = { "alanlar bos": T("Kaydedilecek bilgi yok", "Nothing to save"), "para birimi gecersiz": T("Para birimi geçersiz", "Invalid currency"),
      "json gecersiz": T("İstek okunamadı", "The request could not be read"), "yetkisiz": T("Bağlantı geçersiz", "The link is not valid"),
      "gezi yok": T("Gezi bulunamadı", "Visit not found"), "gezi gonderilmis": T("Bu ilan zaten gönderildi", "This listing was already sent") };
    return sabit[r] || r;
  }
  $("b-dil-tr").onclick = function () { dilSec("tr", true); };
  $("b-dil-en").onclick = function () { dilSec("en", true); };
  dilUygula();
  window.addEventListener("online", akit);
  acikGeziSor(); izinYokla(); anaEkranCiz();
  $("b-ana-ekran").onclick = function () { if (S.kurIstek) { S.kurIstek.prompt(); S.kurIstek = null; } anaEkranCiz(); };
  $("b-ana-ekran-gec").onclick = function () { try { localStorage.setItem("ana_ekran_gec", "1"); } catch (e) {} anaEkranCiz(); };
})();
