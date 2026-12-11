// SAHTE SUNUCU (mock) - TEKCE Sesli ilan, list.tekce.com kopyasi.
// Bu dosya app.js'ten ONCE yuklenir ve tarayicinin fetch'ini /api/* icin ele gecirir: hicbir istek gercek
// sunucuya gitmez. app.js orijinalle bayt bayt aynidir; davranis farki yalniz bu dosyadadir.
//
// Adres cubugu ayarlari (bir kez verilir, oturum boyunca hatirlanir):
//   ?j=...           erisim jetonu; verilmezse "mock" konur (orijinal jetonsuz sayfayi 403 "Yetkisiz" ile acar)
//   &cihaz=sahte     kamera, mikrofon ve konum yerine sahte goruntu/ses/konum (gercek cihaz: &cihaz=gercek)
//   &gecikme=300     her API cevabinin ms cinsinden gecikmesi (yapay zeka adimlari bunun katlari surer)
//   &sizinti=1       ilk ilan metni "acik adres sizdi" hatasiyla gelir (yeniden yaz / duzelt akisini gormek icin)
//   &sizinti=ad      canlidaki yanlis alarm: "ic bilgideki bir ozel ad ilanda"; yeniden yaz ve duzeltme engeli KALDIRMAZ
//   &hata=bitir      verilen ucu 500 ile dusurur (orn. bitir, taslak, konum, alan, gonder, duzelt)
//   &sifirla=1       kayitli butun sahte gezileri siler
// Konsoldan: MOCK.durum(), MOCK.sifirla(), MOCK.ayar
(function () {
  "use strict";

  // ------------------------------------------------------------------ ayarlar
  var q = new URLSearchParams(location.search);
  function ayarOku(ad, vars) {
    var v = q.get(ad);
    try { if (v !== null) sessionStorage.setItem("mock_" + ad, v); else v = sessionStorage.getItem("mock_" + ad); } catch (e) {}
    return v === null || v === undefined ? vars : v;
  }
  var AYAR = {
    cihaz: ayarOku("cihaz", "sahte"),
    gecikme: +ayarOku("gecikme", "300") || 0,
    sizinti: { "1": "adres", "ad": "ad" }[ayarOku("sizinti", "0")] || "",
    hata: (ayarOku("hata", "") || "").split(",").filter(Boolean)
  };
  // PROTO: &yetkisiz=1 jetonsuz baglantiyi taklit eder (partner sayfasi acilir); adreste j varsa senaryo kapanir.
  if (q.get("j") && q.get("yetkisiz") === null) { try { sessionStorage.removeItem("mock_yetkisiz"); } catch (e) {} }
  AYAR.yetkisiz = ayarOku("yetkisiz", "0") === "1";
  if (AYAR.yetkisiz) {
    try { sessionStorage.removeItem("j"); } catch (e) {}
    if (q.get("j")) { q.delete("j"); history.replaceState(null, "", location.pathname + "?" + q.toString() + location.hash); }
  }
  // app.js jetonu adres cubugundan okur: yoksa sahte jeton eklenir (sayfa yeniden yuklenmez).
  else if (!q.get("j")) {
    var vardi = null; try { vardi = sessionStorage.getItem("j"); } catch (e) {}
    if (!vardi) { q.set("j", "mock"); history.replaceState(null, "", location.pathname + "?" + q.toString() + location.hash); }
  }

  var DEPO = "proto_geziler_v1";  // prototip: mock kopyasindan ayri depo
  if (q.get("sifirla") === "1") { try { localStorage.removeItem(DEPO); } catch (e) {} }
  function yukle() { try { return JSON.parse(localStorage.getItem(DEPO)) || {}; } catch (e) { return {}; } }
  function kaydet(g) { try { localStorage.setItem(DEPO, JSON.stringify(g)); } catch (e) {} }
  var GEZILER = yukle();

  function log() { var a = [].slice.call(arguments); a.unshift("%c[mock]", "color:#1a7f4b;font-weight:700"); console.log.apply(console, a); }

  // ------------------------------------------------------------------ sahte veri
  var ALT_SINIR = 20, FOTO_ZORUNLU = 5, ACIK_SAAT = 12;
  var KONUM = { enlem: 36.8841, boylam: 30.6548, dogruluk_m: 12 };
  var KONUM_ALAN = { ulke: "Turkey", il: "Antalya", ilce: "Konyaaltı", mahalle: "Liman Mahallesi" };  // canli: ters kodlama Ingilizce ulke adi, "... Mahallesi"
  var ADRES = "27. Sokak, Liman Mahallesi, 07130 Konyaaltı / Antalya";  // canli bicim: "Sokak, Mahalle, PK Ilce / Il"
  var ADRES_SES = "Liman Mah. 27. Sokak No: 14 D: 6, Konyaaltı/Antalya";

  // Ture gore zorunlu alanlar. Daire canlida dogrulandi (8 Ara 2026): arsa_m2 ve binadaki_daire_sayisi de soruluyor.
  // Diger turler tahmin.
  var KONUM_Z = ["ulke", "il", "ilce"], FIYAT_Z = ["fiyat", "para_birimi"];
  var ZORUNLU = {
    "Daire": KONUM_Z.concat(FIYAT_Z, ["oda", "banyo", "brut_m2", "arsa_m2", "binadaki_daire_sayisi", "bina_kat_sayisi", "kat"]),
    "Penthouse": KONUM_Z.concat(FIYAT_Z, ["oda", "banyo", "brut_m2", "arsa_m2", "binadaki_daire_sayisi", "bina_kat_sayisi", "kat"]),
    "Villa": KONUM_Z.concat(FIYAT_Z, ["oda", "banyo", "brut_m2", "arsa_m2"]),
    "Müstakil Ev": KONUM_Z.concat(FIYAT_Z, ["oda", "banyo", "brut_m2", "arsa_m2"]),
    "Arsa": KONUM_Z.concat(FIYAT_Z, ["arsa_m2"]),
    "Dükkan": KONUM_Z.concat(FIYAT_Z, ["brut_m2", "kat"])
  };
  ZORUNLU["Ev"] = ZORUNLU["Villa"]; ZORUNLU["Ticari"] = ZORUNLU["Dükkan"];  // PROTO: tekce.com ana turleri
  // Gezerken konusulan sesin her 20 sn'lik parcasindan "yakalanan" bilgiler (sira numarasina gore).
  var SES_SENARYO = {
    "Daire": [{ oda: "3+1", banyo: 2 }, { brut_m2: 145, balkon_sayisi: 2 }, { bina_kat_sayisi: 8, binadaki_daire_sayisi: 16, yapim_yili: 2018, aidat: "Aylık yaklaşık 4000 TRY" }],  // canli: oda sesten "2+1" metni; yapim_yili, aidat ham anahtarla gelir
    "Penthouse": [{ oda: 4, banyo: 3 }, { brut_m2: 260, balkon_sayisi: 3 }, { bina_kat_sayisi: 10 }],
    "Villa": [{ oda: 4, banyo: 3 }, { brut_m2: 280 }, { arsa_m2: 600 }],
    "Müstakil Ev": [{ oda: 3, banyo: 2 }, { brut_m2: 180 }, { arsa_m2: 400 }],
    "Arsa": [{ arsa_m2: 1200 }],
    "Dükkan": [{ brut_m2: 90 }, { banyo: 1 }]
  };
  SES_SENARYO["Ev"] = SES_SENARYO["Villa"]; SES_SENARYO["Ticari"] = SES_SENARYO["Dükkan"];
  // Sesle cevapta (mikrofon dugmesi) "anlasilan" deger.
  var SES_CEVAP = { ulke: { ulke: "Türkiye" }, il: { il: "Antalya" }, ilce: { ilce: "Konyaaltı" },
    fiyat: { fiyat: 285000, para_birimi: "EUR" }, para_birimi: { para_birimi: "EUR" }, oda: { oda: 3 }, banyo: { banyo: 2 },
    brut_m2: { brut_m2: 145 }, arsa_m2: { arsa_m2: 600 }, binadaki_daire_sayisi: { binadaki_daire_sayisi: 16 },
    bina_kat_sayisi: { bina_kat_sayisi: 8 }, kat: { kat: 3 } };
  var SORU_TR = { ulke: "Mülk hangi ülkede?", il: "Hangi il ya da bölge?", ilce: "Hangi ilçe?", fiyat: "Satış fiyatı", para_birimi: "Para birimi",
    oda: "Kaç yatak odası var?", banyo: "Kaç banyo var?", brut_m2: "Kullanım alanı kaç metrekare?", arsa_m2: "Arsa kaç metrekare?",
    binadaki_daire_sayisi: "Binada kaç daire var?", bina_kat_sayisi: "Bina kaç katlı?", kat: "Mülk binanın kaçıncı katında?",
    alt_tur: "Alt tür hangisi?" };
  // PROTOTIP ONERISI (11 Ara 2026): alt tur baslangicta istege bagli, gondermeden once zorunlu (tekce.com alt ture gore filtreler).
  // Alan degil, gezinin kendi bilgisi: alanlar listesinde gorunmez, kalan sorularda ve zorunlu listede en basta durur.
  var SES_ALT = { Daire: "Ara kat", Ev: "Müstakil villa", Ticari: "Dükkan", Arsa: "Konut arsası" };
  function zorunluListe(g) { return ["alt_tur"].concat(ZORUNLU[g.tur] || ZORUNLU.Daire); }
  var SORU_SIRA = ["alt_tur", "ulke", "il", "ilce", "fiyat", "para_birimi", "oda", "banyo", "brut_m2", "arsa_m2", "binadaki_daire_sayisi", "bina_kat_sayisi", "kat"];  // canlidaki sira
  var SAYI = { fiyat: 1, oda: 1, banyo: 1, brut_m2: 1, arsa_m2: 1, binadaki_daire_sayisi: 1, balkon_sayisi: 1, kat: 1, bina_kat_sayisi: 1 };
  var ALAN_ADLARI = ["ulke", "il", "ilce", "mahalle", "havuz", "yapim_yili", "aidat", "fiyat", "para_birimi", "oda", "banyo", "brut_m2", "arsa_m2", "binadaki_daire_sayisi", "balkon_sayisi", "bina_kat_sayisi", "kat"];
  var PARA = ["EUR", "TRY", "USD", "GBP"];

  // CMS "property-features" sozlugu: canli /bitir yanitindaki gruplar ve sira (8 Ara 2026).
  var GRUPLAR = [
    { grup: "Interior", adlar: ["Shower", "Balcony", "Open-Plan Kitchen", "Kitchen Appliances", "Air Conditioning", "En-Suite Bathroom", "Satellite TV", "Terrace", "Smart-Home System", "Blinds", "Dressing Room", "Storage Room", "Laundry Room", "Apart Kitchen", "Bathtub", "Barbeque", "White Goods", "Cellar", "Solarium", "Generator", "Furnished", "Fireplace"] },
    { grup: "Exterior", adlar: ["Car Park", "Security Camera", "In A Complex", "Lift", "Communal Garden", "Communal Pool", "Car Park (Closed)", "Private Garden", "Security 7/24", "Wheelchair Friendly", "Playground", "Private Pool", "Fitness", "Game Room", "Social Club", "Sauna", "Concierge Service", "SPA", "Basketball Field", "Caretaker", "EV Charge Station", "Tennis Court", "Volleyball Field", "Football Field", "Turkish Bath", "Rental Management"] },
    { grup: "Location", adlar: ["Bars / Restaurants", "Airport (0-50 Km)", "Stores / Shopping Mall", "Sea View", "City View", "Beautiful Nature View", "Bus Station", "Beach (1-5 Km)", "Sea (1-5 Km)", "Mountain View", "Airport (50-100 Km)", "Sea (0-1 Km)", "Forest View", "Beach (0-500 M)", "Airport (100+ Km)", "Beach Front", "Sea Front", "Golf View", "Train Station", "Lake (1-5 Km)", "Metro", "Golden Horn View", "Metrobus", "Beach (500-1000 M)", "Lake View"] },
    { grup: "Heating", adlar: ["Air Conditioning", "Underfloor Heating", "Gas Combi", "Central Heating", "Solar Energy", "Heat Share Meter", "Fan Coil", "Geothermal", "Underfloor Cooling"] },
    { grup: "Orientation", adlar: ["South", "West", "North", "East", "South-West", "South-East", "North-West", "North-East"] }
  ];
  // Videodan "gorulen" ozellikler: gonderilen kare sayisi arttikca listeye eklenir.
  var GORULEN = [{ grup: "Interior", ad: "Balcony", kare: 1 }, { grup: "Interior", ad: "Open-Plan Kitchen", kare: 3 },
    { grup: "Heating", ad: "Air Conditioning", kare: 5 }, { grup: "Location", ad: "Sea View", kare: 8 }, { grup: "Interior", ad: "Kitchen Appliances", kare: 12 }];
  // Sesten cikarilan ozellikler (Bitir'de isaretli gelir) ve hatirlatma (isaretsiz onerilir).
  var SESTEN_OZ = [{ grup: "Exterior", ad: "In A Complex" }, { grup: "Exterior", ad: "Communal Pool" }, { grup: "Orientation", ad: "South" }];
  // Canlida hatirlatma listesi uzun (12 oge); ayni ogeler.
  var HATIRLATMA = [{ grup: "Interior", ad: "Open-Plan Kitchen" }, { grup: "Exterior", ad: "Car Park" }, { grup: "Interior", ad: "En-Suite Bathroom" },
    { grup: "Exterior", ad: "Security Camera" }, { grup: "Location", ad: "Bars / Restaurants" }, { grup: "Interior", ad: "Satellite TV" },
    { grup: "Location", ad: "Airport (0-50 Km)" }, { grup: "Location", ad: "Stores / Shopping Mall" }, { grup: "Interior", ad: "Terrace" },
    { grup: "Exterior", ad: "Lift" }, { grup: "Orientation", ad: "West" }, { grup: "Orientation", ad: "North" }];

  // Canli sebepler: "ic bilgideki bir ozel ad ilanda" 8 Ara 2026 sesli testte goruldu (ilan metninde ad yokken).
  var SIZINTI_SEBEP = { adres: "acik adres ilana sizdi: sokak adi", ad: "ic bilgideki bir ozel ad ilanda" };
  var IC_SES = { tr: "Mülk sahibi Ahmet Bey, anahtar kapıcıda. Komisyon %2.", en: "Owner is Mr Ahmet, the keys are with the caretaker. Commission 2%." };

  // ------------------------------------------------------------------ yardimcilar
  function simdi() { return Math.floor(Date.now() / 1000); }
  function yeniId() { return "mock-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6); }
  function bos(v) { return v === null || v === undefined || v === ""; }
  function kopya(o) { return JSON.parse(JSON.stringify(o)); }
  function alanlarGoster(g) { var a = {}; ALAN_ADLARI.forEach(function (n) { if (!bos(g.alanlar[n])) a[n] = g.alanlar[n]; }); return a; }
  function kalanSorular(g) {
    var z = zorunluListe(g);
    return SORU_SIRA.filter(function (id) { return z.indexOf(id) >= 0 && (id === "alt_tur" ? bos(g.alt_tur) : bos(g.alanlar[id])); })
      .map(function (id) { return { id: id, metin: SORU_TR[id] }; });
  }
  function gorulenListe(g) { return GORULEN.filter(function (o) { return g.kare >= o.kare; }).map(function (o) { return { grup: o.grup, ad: o.ad }; }); }
  function geziAl(id) { return GEZILER[id] || null; }
  function sakla() { kaydet(GEZILER); }

  function cevap(durum, govde) {
    return new Response(JSON.stringify(govde === undefined ? {} : govde), { status: durum, headers: { "Content-Type": "application/json; charset=utf-8" } });
  }
  function bekle(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function govdeOku(init) {
    var b = init && init.body;
    if (b === undefined || b === null) return Promise.resolve({ tur: "bos" });
    if (typeof b === "string") { try { return Promise.resolve({ tur: "json", veri: JSON.parse(b) }); } catch (e) { return Promise.resolve({ tur: "bozuk" }); } }
    if (b instanceof Blob) return Promise.resolve({ tur: "blob", boyut: b.size, tip: b.type });
    return Promise.resolve({ tur: "diger" });
  }
  function basliklar(init) {
    var h = (init && init.headers) || {};
    if (h instanceof Headers) return { jeton: h.get("X-Jeton") };
    return { jeton: h["X-Jeton"] };
  }

  // ------------------------------------------------------------------ ilan metni
  function fiyatYaz(g, dil) {
    if (bos(g.alanlar.fiyat)) return "";
    var s = String(g.alanlar.fiyat).replace(/\B(?=(\d{3})+(?!\d))/g, dil === "tr" ? "." : ",");
    return s + " " + (g.alanlar.para_birimi || "");
  }
  // Kat konumu alt turleri baslikta "daire" olarak yazilir; TR basliklar her kelime buyuk harfle.
  function turBaslik(g) {
    var tur = g.alt_tur || ({ "Ev": "Ev", "Ticari": "İşyeri" })[g.tur] || g.tur;
    return ({ "Bahçe katı": "Bahçe Katı Daire", "Ara kat": "Daire" })[tur] || tur.split(" ").map(function (w) { return w.charAt(0).toLocaleUpperCase("tr") + w.slice(1); }).join(" ");
  }
  // Metin icindeki tur adi (kucuk harf): alt tur degisince govdede de degistirilir.
  function turMetin(g) { var t = turBaslik(g); return g.dil === "tr" ? t.toLocaleLowerCase("tr") : (TUR_EN_M[t] || t).toLowerCase(); }
  function taslakUret(g) {
    var a = g.alanlar, tr = g.dil === "tr", tur = turBaslik(g), TUR_EN = TUR_EN_M;
    return taslakKur(g, a, tr, tur, TUR_EN);
  }
  var TUR_EN_M = { "Daire": "Apartment", "Villa": "Villa", "Arsa": "Plot of Land", "Dükkan": "Shop", "Penthouse": "Penthouse", "Müstakil Ev": "Detached House",
      "Ev": "House", "İşyeri": "Commercial Property", "Bahçe Katı Daire": "Ground Floor Apartment", "Dubleks": "Duplex", "Bungalov": "Bungalow",
      "Müstakil Villa": "Detached Villa", "İkiz Villa": "Semi-Detached Villa", "Sıra Ev": "Townhouse", "Malikane": "Mansion", "Şato": "Chateau", "Köy Evi": "Country House",
      "Bina": "Building", "Yalı": "Yali", "Bar": "Bar", "Fabrika": "Factory", "Restoran": "Restaurant", "İş Merkezi": "Business Centre", "Otel": "Hotel", "Ofis": "Office",
      "Kafe": "Cafe", "Tarla": "Farm Land", "Konut Arsası": "Residential Plot", "Ticari Arsa": "Commercial Plot", "İmarsız Arsa": "Undeveloped Land" };
  function taslakKur(g, a, tr, tur, TUR_EN) {
    // oda sesten "3+1" metni, elle sayi olarak gelebilir (canlida ikisi de goruldu).
    var odaS = bos(a.oda) ? "" : (/\+/.test(String(a.oda)) ? String(a.oda) : a.oda + "+1");
    var odaN = bos(a.oda) ? null : parseInt(a.oda, 10);
    var yer = [a.mahalle, a.ilce, a.il].filter(Boolean);
    var denizVar = g.secili.some(function (o) { return o.ad === "Sea View"; });
    var havuz = g.secili.some(function (o) { return o.ad === "Communal Pool"; });
    var site = g.secili.some(function (o) { return o.ad === "In A Complex"; });
    var h1, h2, p = [], one = [];
    if (tr) {
      // Canli bicim: "Deniz Manzaralı Site İçinde Daire, Antalya Konyaaltı" / "Ortak Havuzlu 2 Odalı Satılık Daire, Antalya Konyaaltı Pınarbaşı"
      var ilIlce = [a.il, a.ilce].filter(Boolean).join(" ");
      h1 = (denizVar ? "Deniz Manzaralı " : "") + (site ? "Site İçinde " : "") + tur + (ilIlce ? ", " + ilIlce : "");
      h2 = (havuz ? "Ortak Havuzlu " : "") + (bos(a.oda) ? "" : odaN + " Odalı ") + "Satılık " + tur + (ilIlce ? ", " + ilIlce + (a.mahalle ? " " + a.mahalle.replace(/ Mahallesi$/, "") : "") : "");
      p.push((a.mahalle ? a.mahalle.replace(/ Mahallesi$/, "") + " Mahallesi'nde" : "Bölgenin sevilen bir noktasında") + " yer alan bu " + tur.toLocaleLowerCase("tr") + (bos(a.brut_m2) ? "" : ", " + a.brut_m2 + " m² brüt kullanım alanı") + (bos(a.oda) ? "" : " ve " + odaN + " yatak odası") + " sunuyor.");
      if (!bos(a.kat)) p.push((a.bina_kat_sayisi ? a.bina_kat_sayisi + " katlı binanın " : "Binanın ") + a.kat + ". katında konumlanan daire, gün boyu ışık alıyor" + (denizVar ? " ve geniş deniz manzarasına sahip." : "."));
      p.push((havuz ? "Ortak yüzme havuzu, " : "") + (site ? "güvenlikli site yaşamı ve " : "") + "plaja, restoranlara ve alışveriş noktalarına yakınlığıyla hem oturum hem yatırım için uygun bir seçenek.");
      if (g.sizinti === "adres") p.push("Mülk 27. Sokak üzerinde, kolay ulaşılabilir bir konumda.");
      if (odaS) one.push(odaS + ", " + (a.banyo || 1) + " banyo");
      if (!bos(a.brut_m2)) one.push(a.brut_m2 + " m² brüt alan");
      if (!bos(a.arsa_m2)) one.push(a.arsa_m2 + " m² arsa");
      if (denizVar) one.push("Deniz manzarası");
      if (havuz) one.push("Ortak yüzme havuzu");
      if (fiyatYaz(g, "tr")) one.push("Fiyat: " + fiyatYaz(g, "tr"));
    } else {
      var te = TUR_EN[tur] || tur;
      h1 = (denizVar ? "Sea View " : "") + (odaS ? odaS + " " : "") + te + " for Sale" + (a.ilce ? " in " + a.ilce : "");
      h2 = (bos(a.brut_m2) ? "" : a.brut_m2 + " m² ") + te.toLowerCase() + (site ? " in a complex" : "") + (yer.length ? " in " + yer.join(", ") : "");
      p.push("Located in " + (a.mahalle ? a.mahalle.replace(/ Mahallesi$/, "") : "a popular area") + ", this " + te.toLowerCase() + " offers" + (bos(a.brut_m2) ? "" : " " + a.brut_m2 + " m² of gross living space") + (bos(a.oda) ? "" : " and " + odaN + " bedrooms") + ".");
      if (!bos(a.kat)) p.push("Set on floor " + a.kat + (a.bina_kat_sayisi ? " of an " + a.bina_kat_sayisi + "-storey building" : "") + ", the flat enjoys daylight all day" + (denizVar ? " and wide sea views." : "."));
      p.push((havuz ? "A communal pool, " : "") + (site ? "a secure complex and " : "") + "easy access to the beach, restaurants and shops make it a fit for living or investment.");
      if (g.sizinti === "adres") p.push("The property is on 27th Street, easy to reach.");
      if (odaS) one.push(odaS + ", " + (a.banyo || 1) + " bathrooms");
      if (!bos(a.brut_m2)) one.push(a.brut_m2 + " m² gross area");
      if (!bos(a.arsa_m2)) one.push(a.arsa_m2 + " m² plot");
      if (denizVar) one.push("Sea view");
      if (havuz) one.push("Communal pool");
      if (fiyatYaz(g, "en")) one.push("Price: " + fiyatYaz(g, "en"));
    }
    if (g.duzeltmeler) p.push(tr ? "Mutfak yeni yenilenmiş olup ankastre beyaz eşyalar mülkle birlikte teslim edilecektir." : "The kitchen has just been renovated; built-in appliances come with the property.");
    // Canli yanit bicimi (8 Ara 2026): alanlar, seo_*, gruplu ozellikler de doner; sizinti_sebep yoksa null.
    var ozellikler = {};
    g.secili.forEach(function (o) { (ozellikler[o.grup] = ozellikler[o.grup] || []).push(o.ad); });
    return {
      alanlar: alanlarGoster(g), h1: h1, h2: h2, paragraflar: p, one_cikan: one,
      seo_title: h1, seo_description: h2 + "." + (fiyatYaz(g, g.dil) ? (tr ? " Fiyat: " : " Price: ") + fiyatYaz(g, g.dil) + "." : ""),
      ozellikler: ozellikler,
      sizinti: !!g.sizinti, sizinti_sebep: SIZINTI_SEBEP[g.sizinti] || null,
      // PROTOTIP ONERISI: denetim sizan ifadeyi de dondurur; arayuz onu metinde isaretler.
      sizinti_ifade: g.sizinti === "adres" ? (tr ? "27. Sokak" : "27th Street") : g.sizinti === "ad" ? "Liman" : null,
      foto_sayi: g.foto, alt_sinir: ALT_SINIR, foto_zorunlu: FOTO_ZORUNLU,
      konum: g.konum, adres: g.adres
    };
  }

  // ------------------------------------------------------------------ uc noktalari
  var D = function () { return AYAR.gecikme; };
  function yonlendir(yol, ara, yontem, govde) {
    var m;
    if (yol === "/api/acik_gezi" && yontem === "GET") {
      var acik = Object.keys(GEZILER).map(function (k) { return GEZILER[k]; })
        .filter(function (g) { return !g.gonderildi && simdi() - g.olusturma < ACIK_SAAT * 3600; })
        .sort(function (x, y) { return y.olusturma - x.olusturma; })[0];
      return [200, { gezi: acik ? { gezi_id: acik.id, tur: acik.tur, alt_tur: acik.alt_tur || null, olusturma: acik.olusturma, foto_sayi: acik.foto, alt_sinir: ALT_SINIR, adres: acik.adres } : null }];
    }
    if (yol === "/api/gezi" && yontem === "POST") {
      if (govde.tur !== "json") return [400, { hata: "json gecersiz" }];
      var tur = govde.veri.tur, altTur = govde.veri.alt_tur || null, dil = govde.veri.dil === "tr" ? "tr" : "en";
      if (!ZORUNLU[tur]) return [400, { hata: "alan gecersiz: tur" }];
      var id = yeniId();
      GEZILER[id] = { id: id, tur: tur, alt_tur: altTur, dil: dil, olusturma: simdi(), foto: 0, ses: 0, video: 0, kare: 0, konum: null, adres: null,
        alanlar: {}, secili: [], ic: "", olaylar: [], bitti: false, gonderildi: false, sizinti: false, duzeltmeler: 0 };
      sakla();
      return [200, { gezi_id: id, dil: dil, alt_sinir: ALT_SINIR }];
    }
    if (!(m = /^\/api\/gezi\/([^\/]+)\/(\w+)$/.exec(yol))) return [404, { hata: "bulunamadi" }];
    var g = geziAl(decodeURIComponent(m[1])), uc = m[2];
    if (!g) return [404, { hata: "gezi yok" }];
    var veri = govde.tur === "json" ? govde.veri : null;

    switch (uc) {
      case "olay":
        g.olaylar.push([simdi(), veri && veri.mesaj]); g.olaylar = g.olaylar.slice(-200); sakla();
        log("olay:", veri && veri.mesaj);
        return [200, { ok: true }];
      case "devam":
        if (g.gonderildi) return [409, { hata: "gezi gonderilmis" }];
        g.bitti = false; sakla();
        return [200, { gezi_id: g.id, tur: g.tur, alt_tur: g.alt_tur || null, dil: g.dil, alt_sinir: ALT_SINIR, foto_sayi: g.foto, sonraki_ses: g.ses, sonraki_video: g.video,
          konum: g.konum, alanlar: alanlarGoster(g), adres: g.adres }];
      case "ses":
        var sira = +ara.get("sira") || 0;
        g.ses = Math.max(g.ses, sira + 1);
        var parca = (SES_SENARYO[g.tur] || [])[sira];
        if (parca) Object.keys(parca).forEach(function (k) { if (bos(g.alanlar[k])) g.alanlar[k] = parca[k]; });
        sakla(); log("ses parcasi", sira, govde.boyut + " bayt", parca ? "-> " + JSON.stringify(parca) : "");
        return [200, { ok: true, alanlar: alanlarGoster(g) }];
      case "video":
        g.video = Math.max(g.video, (+ara.get("sira") || 0) + 1); sakla();
        return [200, { ok: true }];
      case "kare":
        g.kare++; sakla();
        return [200, { ok: true }];
      case "foto":
        g.foto++; sakla(); log("foto", g.foto, ara.get("dikey") === "1" ? "dikey" : "yatay", govde.boyut + " bayt");
        return [200, { ok: true, foto_sayi: g.foto, alt_sinir: ALT_SINIR }];
      case "konum":
        if (!veri || typeof veri.enlem !== "number") return [400, { hata: "json gecersiz" }];
        g.konum = { enlem: +veri.enlem.toFixed(6), boylam: +veri.boylam.toFixed(6), dogruluk_m: veri.dogruluk || null };
        Object.keys(KONUM_ALAN).forEach(function (k) { if (bos(g.alanlar[k])) g.alanlar[k] = KONUM_ALAN[k]; });
        if (!g.adres) g.adres = ADRES;
        sakla();
        return [200, { konum: g.konum, alanlar: alanlarGoster(g), adres: g.adres, kalan_sorular: g.bitti ? kalanSorular(g) : undefined }];
      case "durum":
        // PROTOTIP ONERISI: gezi sirasinda zorunlu alanlar ve henuz yakalanmayanlar da doner (canli kontrol listesi icin).
        return [200, { alanlar: alanlarGoster(g), foto_sayi: g.foto, alt_sinir: ALT_SINIR, konum: g.konum, adres: g.adres, gorulen: gorulenListe(g), eksik_sira: [],
          alt_tur: g.alt_tur || null, zorunlu: zorunluListe(g), eksik_zorunlu: kalanSorular(g).map(function (s) { return s.id; }) }];
      case "adres":
        if (veri) { if (!veri.metin || !String(veri.metin).trim()) return [200, { adres: null }]; g.adres = String(veri.metin).trim(); }
        else g.adres = ADRES_SES;
        // PROTOTIP ONERISI: adres duzeltilince mahalle de adresten guncellenir (canlida guncellenmiyor).
        var mh = /([A-Za-zÇĞİÖŞÜçğıöşü]+)\s+Mah(?:allesi|\.)?/.exec(g.adres);
        if (mh) g.alanlar.mahalle = mh[1] + " Mahallesi";
        sakla();
        return [200, { adres: g.adres, alanlar: alanlarGoster(g) }];
      case "bitir":
        g.bitti = true;
        // Canli: ortak havuz gorulunce alanlar'a ham "havuz: Ortak" anahtari eklenir (arayuzde cevrilmeden gorunur).
        if (gorulenListe(g).concat(SESTEN_OZ).some(function (o) { return o.ad === "Communal Pool"; })) g.alanlar.havuz = "Ortak";
        var isaretli = gorulenListe(g).concat(SESTEN_OZ);
        // Ilk Bitir'de isaretliler videodan ve sesten gelir; sonrakilerde (foto ekleyip yeniden Bitir) kullanicinin secimi kalir.
        if (!g.secimYapildi) {
          g.secili = isaretli.slice(); g.secimYapildi = true;
          // Klima iki gruptadir (Interior ve Heating); app.js isaretlenince ikisiyle birlikte kaydeder.
          if (g.secili.some(function (o) { return o.ad === "Air Conditioning"; })) g.secili.push({ grup: "Interior", ad: "Air Conditioning" });
        }
        sakla();
        return [200, { alanlar: alanlarGoster(g), adres: g.adres, sorular: kalanSorular(g), foto_zorunlu: FOTO_ZORUNLU, foto_sayi: g.foto,
          ozellik_gruplari: kopya(GRUPLAR), ozellik_isaretli: kopya(g.secili), hatirlatma: kopya(HATIRLATMA), gorulen: gorulenListe(g) }];
      case "alan":
        if (!veri || !veri.alanlar || typeof veri.alanlar !== "object") return [400, { hata: "json gecersiz" }];
        var gelen = veri.alanlar;
        if ("alt_tur" in gelen) {
          var eskiTur = turMetin(g);
          g.alt_tur = bos(gelen.alt_tur) ? null : String(gelen.alt_tur); delete gelen.alt_tur;
          // PROTOTIP ONERISI: alt tur degisince baslik (h1, h2, SEO) hemen yeniden kurulur; govde metni olduğu gibi kalir.
          if (!Object.keys(gelen).length) {
            sakla();
            var yb = g.bitti && g.alt_tur ? taslakUret(g) : null;
            return [200, { alanlar: alanlarGoster(g), alt_tur: g.alt_tur, kalan_sorular: kalanSorular(g),
              baslik: yb ? { h1: yb.h1, h2: yb.h2, seo_title: yb.seo_title, seo_description: yb.seo_description, eski_tur: eskiTur, yeni_tur: turMetin(g) } : undefined }];
          }
        }
        var adlar = Object.keys(gelen);
        if (!adlar.length) return [400, { hata: "alanlar bos" }];
        for (var i = 0; i < adlar.length; i++) {
          var n = adlar[i], v = gelen[n];
          if (ALAN_ADLARI.indexOf(n) < 0) return [400, { hata: "alan gecersiz: " + n }];
          if (n === "para_birimi" && !bos(v) && PARA.indexOf(v) < 0) return [400, { hata: "para birimi gecersiz" }];
          if (SAYI[n] && !bos(v) && !/^-?\d+$/.test(String(v))) return [400, { hata: n + " sayi degil" }];
        }
        adlar.forEach(function (n) { var v = gelen[n]; g.alanlar[n] = bos(v) ? null : (SAYI[n] ? +v : v); });
        sakla();
        return [200, { alanlar: alanlarGoster(g), alt_tur: g.alt_tur || null, kalan_sorular: kalanSorular(g) }];
      case "cevap":
        var soru = ara.get("soru"), c = SES_CEVAP[soru] || {};
        if (soru === "alt_tur") g.alt_tur = SES_ALT[g.tur] || null;
        Object.keys(c).forEach(function (k) { g.alanlar[k] = c[k]; });
        sakla();
        return [200, { alanlar: alanlarGoster(g), alt_tur: g.alt_tur || null, kalan_sorular: kalanSorular(g) }];
      case "ozellik":
        if (!veri || !Array.isArray(veri.secili)) return [400, { hata: "json gecersiz" }];
        g.secili = veri.secili.map(function (o) { return { grup: o.grup, ad: o.ad }; }); g.secimYapildi = true; sakla();
        return [200, { ok: true }];
      case "ic_bilgi":
        if (veri) { g.ic = String(veri.metin || ""); sakla(); return [200, { ok: true }]; }
        var metin = IC_SES[g.dil] || IC_SES.tr;
        g.ic = (g.ic ? g.ic + "\n" : "") + metin; sakla();
        return [200, { metin: metin }];
      case "taslak":
        if (!g.bitti) return [409, { hata: "taslak yok" }];
        if (ara.get("yeniden") === "1") { if (g.sizinti !== "ad") g.sizinti = false; }
        else if (AYAR.sizinti && !g.sizintiGosterildi) { g.sizinti = AYAR.sizinti; g.sizintiGosterildi = true; }
        sakla();
        return [200, taslakUret(g)];
      case "duzelt":
        if (g.sizinti !== "ad") g.sizinti = false;  // canli: "ozel ad" alarmi duzeltmeyle kalkmadi
        g.duzeltmeler++; sakla();
        return [200, taslakUret(g)];
      case "gonder":
        // Canli: hazir olmus geziye yeniden Gonder yine { durum: "hazir" } doner (hata yok).
        // Canli (8 Ara 2026): red yaniti yalniz { red: "..." }, "durum" alani yok; basari { durum: "hazir" }.
        if (g.foto < FOTO_ZORUNLU) return [200, { red: "foto az: " + g.foto + " / " + FOTO_ZORUNLU }];
        var eksik = kalanSorular(g).map(function (s) { return s.id; });
        if (eksik.length) return [200, { red: "zorunlu alan eksik: " + eksik.join(", ") }];
        // PROTOTIP ONERISI: ajan "yanlis alarm" derse ilan gonderilir ama incelemeye duser.
        var itiraz = veri && veri.sizinti_itiraz === true;
        if (g.sizinti && !itiraz) return [200, { red: "ic bilgi ilana sizdi: " + SIZINTI_SEBEP[g.sizinti] }];
        g.gonderildi = true; g.itiraz = !!(g.sizinti && itiraz); sakla();
        return [200, { durum: "hazir", inceleme: g.itiraz || undefined, foto_uyari: g.foto < ALT_SINIR ? "önerilen en az " + ALT_SINIR + ", şu an " + g.foto : undefined }];
    }
    return [404, { hata: "bulunamadi" }];
  }
  // Yapay zeka adimlari daha uzun surer (gercekte konusma cozumu ve dil modeli calisir).
  var AGIR = { bitir: 8, taslak: 5, duzelt: 5, cevap: 3, adres: 3, ic_bilgi: 3 };

  var gercekFetch = window.fetch.bind(window);
  window.fetch = function (girdi, init) {
    var url;
    try { url = new URL(typeof girdi === "string" ? girdi : girdi.url, location.href); } catch (e) { return gercekFetch(girdi, init); }
    if (url.origin !== location.origin || url.pathname.indexOf("/api/") !== 0) return gercekFetch(girdi, init);
    var yontem = ((init && init.method) || "GET").toUpperCase();
    var uc = (url.pathname.match(/\/(\w+)$/) || [])[1];
    var bekleme = (uc === "durum" || uc === "acik_gezi" || uc === "olay") ? Math.min(D(), 150) : D() * (AGIR[uc] || 1);
    return govdeOku(init).then(function (govde) {
      return bekle(bekleme).then(function () {
        if (!basliklar(init).jeton) return cevap(403, { hata: "yetkisiz" });
        if (AYAR.hata.indexOf(uc) >= 0) { log("HATA zorlandi:", yontem, url.pathname); return cevap(500, { hata: "sahte sunucu hatasi" }); }
        var r = yonlendir(url.pathname, url.searchParams, yontem, govde);
        if (uc !== "durum" && uc !== "olay") log(yontem, url.pathname + url.search, "->", r[0], r[1]);
        return cevap(r[0], r[1]);
      });
    });
  };

  // ------------------------------------------------------------------ sahte cihazlar (cihaz=sahte)
  if (AYAR.cihaz === "sahte") {
    var ses = null;
    function sesBaglami() {
      if (!ses) ses = new (window.AudioContext || window.webkitAudioContext)();
      if (ses.state === "suspended") ses.resume();
      return ses;
    }
    // Cok kisik gurultu + ton: kaydedici bos parca uretmesin (app.js 1000 baytin altini "bos" sayar).
    function sahteSes() {
      var c = sesBaglami(), hedef = c.createMediaStreamDestination();
      var o = c.createOscillator(), k = c.createGain();
      o.frequency.value = 180; k.gain.value = 0.02; o.connect(k); k.connect(hedef); o.start();
      var n = c.createBufferSource(), b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.01;
      n.buffer = b; n.loop = true; n.connect(hedef); n.start();
      return hedef.stream.getAudioTracks();
    }
    // Hareketli "oda" goruntusu: kareler birbirinden farkli ve yeterince parlak olsun (karanlik/ayni kare elenir).
    function sahteGoruntu() {
      var cv = document.createElement("canvas"); cv.width = 720; cv.height = 1280;
      var x = cv.getContext("2d"), t0 = performance.now();
      var ODALAR = ["Salon", "Mutfak", "Yatak odası", "Banyo", "Balkon", "Koridor"];
      (function ciz() {
        var t = (performance.now() - t0) / 1000, oda = ODALAR[Math.floor(t / 6) % ODALAR.length], kay = (t * 40) % 720;
        var gr = x.createLinearGradient(0, 0, 0, 1280);
        gr.addColorStop(0, "hsl(" + ((t * 8) % 360) + ",35%,72%)"); gr.addColorStop(1, "hsl(" + ((t * 8 + 40) % 360) + ",30%,45%)");
        x.fillStyle = gr; x.fillRect(0, 0, 720, 1280);
        x.fillStyle = "rgba(255,255,255,.85)"; x.fillRect(80 - kay / 4, 260, 300, 420);          // pencere
        x.strokeStyle = "#5b4636"; x.lineWidth = 10; x.strokeRect(80 - kay / 4, 260, 300, 420);
        x.fillStyle = "#7b5b43"; x.fillRect(420 - kay / 3, 820, 260, 160);                        // mobilya
        x.fillStyle = "#3d5a80"; x.fillRect(0, 1040, 720, 240);                                    // zemin
        for (var i = 0; i < 12; i++) { x.fillStyle = i % 2 ? "#2f4866" : "#46668f"; x.fillRect(((i * 80 - kay) % 960 + 960) % 960 - 120, 1040, 80, 240); }
        x.fillStyle = "#133461"; x.font = "bold 64px system-ui,sans-serif"; x.fillText(oda, 40, 120);
        x.font = "28px system-ui,sans-serif"; x.fillText("SAHTE KAMERA · " + new Date().toLocaleTimeString(), 40, 170);
        requestAnimationFrame(ciz);
      })();
      return cv.captureStream(30).getVideoTracks();
    }
    var md = navigator.mediaDevices || (navigator.mediaDevices = {});
    md.getUserMedia = function (k) {
      return bekle(250).then(function () {
        var izler = [];
        if (k && k.video) izler = izler.concat(sahteGoruntu());
        if (k && k.audio) izler = izler.concat(sahteSes());
        log("sahte getUserMedia", JSON.stringify(k));
        return new MediaStream(izler);
      });
    };
    var sahteKonum = {
      getCurrentPosition: function (ok) {
        setTimeout(function () { ok({ coords: { latitude: KONUM.enlem, longitude: KONUM.boylam, accuracy: KONUM.dogruluk_m, altitude: null, altitudeAccuracy: null, heading: null, speed: null }, timestamp: Date.now() }); }, 700);
      },
      watchPosition: function () { return 0; }, clearWatch: function () {}
    };
    try { Object.defineProperty(navigator, "geolocation", { value: sahteKonum, configurable: true }); } catch (e) {}
    if (navigator.permissions && navigator.permissions.query) {
      var gercekSor = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = function (o) {
        if (o && /^(geolocation|camera|microphone)$/.test(o.name)) return Promise.resolve({ state: "granted", name: o.name, onchange: null });
        return gercekSor(o);
      };
    }
    log("sahte cihaz modu: kamera, mikrofon ve konum taklit ediliyor");
  }

  // ------------------------------------------------------------------ izin reddi (cihaz=reddet)
  // Telefonun kamera, mikrofon ve konum iznini reddettigi durum: izin karti ve uyarilar gorunur.
  if (AYAR.cihaz === "reddet") {
    var red = function () { var e = new Error("Permission denied"); e.name = "NotAllowedError"; return e; };
    var md2 = navigator.mediaDevices || (navigator.mediaDevices = {});
    md2.getUserMedia = function () { return bekle(200).then(function () { throw red(); }); };
    try { Object.defineProperty(navigator, "geolocation", { configurable: true, value: {
      getCurrentPosition: function (ok, hata) { setTimeout(function () { hata({ code: 1, message: "User denied Geolocation" }); }, 200); },
      watchPosition: function () { return 0; }, clearWatch: function () {} } }); } catch (e) {}
    if (navigator.permissions && navigator.permissions.query) {
      var gercekSor2 = navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query = function (o) {
        if (o && /^(geolocation|camera|microphone)$/.test(o.name)) return Promise.resolve({ state: "denied", name: o.name, onchange: null });
        return gercekSor2(o);
      };
    }
    log("izin reddi modu: kamera, mikrofon ve konum reddediliyor");
  }

  window.MOCK = {
    ayar: AYAR,
    durum: function () { return kopya(GEZILER); },
    sifirla: function () { GEZILER = {}; kaydet(GEZILER); log("butun sahte geziler silindi"); }
  };
  log("sahte sunucu hazir", AYAR);
})();
