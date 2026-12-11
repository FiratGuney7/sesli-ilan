// PROTOTIP (8 Ara 2026): mock/static/app.js kopyasi. Degisiklikler "PROTO" notuyla isaretli; uc tasarim (A, B, C)
// <html data-tasarim> ile secilir, ayni mantigi paylasir.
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
  // PROTO: etkin tasarim ve kaydirma (uygulama telefon cercevesinin icinde kendi kaydirmasina sahip)
  var V = function () { return document.documentElement.getAttribute("data-tasarim") || "a"; };
  function kaydirBasa() { var u = $("uygulama"); if (u) u.scrollTop = 0; window.scrollTo(0, 0); }
  function etkYaz(id, m) { var b = $(id), e = b && b.querySelector(".etk"); if (e) e.textContent = m; else if (b) b.textContent = m; }
  function ikinci(sn) { sn = Math.max(0, Math.floor(sn)); return Math.floor(sn / 60) + ":" + ("0" + (sn % 60)).slice(-2); }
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
    yzDil();
  }
  function dilSec(d, sakla) {
    DIL = d === "tr" ? "tr" : "en";
    if (sakla) { try { localStorage.setItem("ilan_dil", DIL); } catch (e) {} }
    dilUygula();
    if (S) { izinKarti(); anaEkranCiz(); turKutuCiz(); if (S.ozGruplar) ozelliklerCiz(); adimCiz(); alanlariCiz(S.alanlar); if (S.taslak) taslakGovdeCiz(); if ($("a-soru-ozet")) sorulariGuncelle(); }
  }
  // PROTO: tekce.com ile ayni tur agaci. Ana tur zorunlu, alt tur istege bagli.
  var TURLER = {
    "Daire": { en: "Apartment", ik: "daire", alt: [["Bahçe katı", "Ground floor"], ["Ara kat", "Middle floor"], ["Penthouse", "Penthouse"], ["Dubleks", "Duplex"]] },
    "Ev": { en: "House", ik: "villa", alt: [["Bungalov", "Bungalow"], ["Müstakil villa", "Detached villa"], ["İkiz villa", "Semi-detached villa"], ["Sıra ev", "Townhouse"], ["Malikane", "Mansion"], ["Şato", "Chateau"], ["Köy evi", "Country house"], ["Bina", "Building"], ["Yalı", "Yali"]] },
    "Ticari": { en: "Commercial", ik: "dukkan", alt: [["Dükkan", "Shop"], ["Bar", "Bar"], ["Fabrika", "Factory"], ["Restoran", "Restaurant"], ["İş merkezi", "Business centre"], ["Otel", "Hotel"], ["Ofis", "Office"], ["Kafe", "Cafe"]] },
    "Arsa": { en: "Land", ik: "arsa", alt: [["Tarla", "Farm"], ["Konut arsası", "Residential"], ["Ticari arsa", "Commercial"], ["İmarsız arsa", "Undeveloped"]] }
  };
  var TUR_EN = { "Villa": "Villa", "Dükkan": "Shop", "Penthouse": "Penthouse", "Müstakil Ev": "Detached house" };  // eski kayitlar icin
  Object.keys(TURLER).forEach(function (k) { TUR_EN[k] = TURLER[k].en; TURLER[k].alt.forEach(function (a) { TUR_EN[a[0]] = a[1]; }); });
  function turAd(tur, alt) { var k = alt || tur || ""; return T(k, TUR_EN[k] || k); }
  var S = { gid: null, tur: null, altTur: null, altSinir: 0, foto: 0, konum: null, akis: null, sesAkisi: null, aktif: false,
            kayicilar: [], sesSira: 0, vRec: null, vSira: 0, vBekleyen: null, wake: null, zamanlar: [],
            kareSayi: 0, kareTik: 0, kareEn: null, kareSonIz: null, kareZaman: null,
            kesinti: false, videoDevam: false, aciliyor: false, gizlendi: 0, adres: null,
            bitiyor: false, alanlar: {}, sorulan: [], kalan: [], soruMetin: {}, icSon: "",
            fotolar: [], ozAra: "", ozKapali: {}, ozSekme: null, ozOneri: {}, taslak: null, taslakEski: false, gonderRed: null };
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
    // PROTO: gecersiz ya da suresi dolmus jeton -> partner sayfasi (canlida duz "403 Yetkisiz")
    return fetch(yol, { method: opt.method || "GET", headers: h, body: opt.govde }).then(function (r) { if (r.status === 403) yetkisizAc(); return r; });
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
          return r.json().then(function (d) { yanitIsle(o.tur, d); S.sonYukleme = Date.now(); return kuyrukSil(o.id); }).then(kuyrukListe).then(bagliCiz).then(sonraki);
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
  // PROTO B: Bitir sonrasi dort adim yerine TEK ekran (e-b): ilanin kendisi, yerinde duzenlenir.
  function ekran(ad) {
    if (V() === "c") return cEkran(ad);
    // PROTO A: gonderim sonucu ayri ekran degil, Ilan ekraninin ustunde durur (orijinalde de 6 ekran var).
    if (ad === "sonuc" && V() === "a") ad = "taslak";
    if (V() === "b" && S.gonderildi && ADIMLAR.indexOf(ad) >= 0) ad = "sonuc";
    var bIlan = V() === "b" && ADIMLAR.indexOf(ad) >= 0;
    ["baslangic", "kayit", "bilgiler", "ozellik", "not", "taslak", "sonuc", "b"].forEach(function (e) {
      $("e-" + e).classList.toggle("gizli", bIlan ? e !== "b" : e !== ad);
    });
    if (V() === "a" && S.gonderildi && ad === "taslak") $("e-sonuc").classList.remove("gizli");
    var degisti = S.adim !== ad;
    S.adim = ad;
    document.documentElement.setAttribute("data-ekran", bIlan ? "ilan" : ad);
    document.documentElement.toggleAttribute("data-gonderildi", !!S.gonderildi);
    $("taslak-bos").classList.toggle("gizli", !!S.taslak);
    $("taslak-dolu").classList.toggle("gizli", !S.taslak);
    // B ilan ekrani adimCiz'den once acik sayilir: A'nin metin adimindan B'ye gecince ilan bos kalmasin.
    var oncekiB = S.bIlanAcik; S.bIlanAcik = bIlan;
    adimCiz();
    if (degisti && !(bIlan && oncekiB)) kaydirBasa();
    if (bIlan && !S.taslak && !S.bTaslakIstek) { S.bTaslakIstek = true; taslakGetir(false).then(function () { S.bTaslakIstek = false; }); }
  }
  function adimIsaret(ad) {
    if (ad === "bilgiler") { var n = (S.kalan || []).filter(function (x) { return x !== "para_birimi" || S.kalan.indexOf("fiyat") < 0; }).length; return n ? ["eksik", String(n)] : ["tamam", "✓"]; }
    if (ad === "taslak" && S.fotoZorunlu && S.foto < S.fotoZorunlu) return ["eksik", S.foto + "/" + S.fotoZorunlu];
    if (ad === "taslak" && S.taslak && S.taslak.sizinti) return ["eksik", "!"];
    if (ad === "taslak" && S.taslak && !S.taslakEski) return ["tamam", "✓"];
    if (ad === "ozellik" && S.ozGruplar) { var e = ozEksikGruplar().length; return e ? ["eksik", String(e)] : ["tamam", "✓"]; }
    return null;
  }
  function adimCiz() {
    var i = ADIMLAR.indexOf(S.adim), k = $("adimlar"), son = i === ADIMLAR.length - 1;
    if (V() === "c") { k.classList.add("gizli"); $("adim-alt").classList.add("gizli"); $("hazirlik").classList.add("gizli"); cCiz(); return; }
    if (V() === "b") {   // B: adim seridi yok; ilan ekrani kendi alt cubugunu cizer
      k.classList.add("gizli"); $("adim-alt").classList.add("gizli"); $("hazirlik").classList.add("gizli");
      if (S.bIlanAcik && i >= 0) bCiz();
      return;
    }
    k.classList.toggle("gizli", i < 0); $("adim-alt").classList.toggle("gizli", i < 0);
    $("hazirlik").classList.toggle("gizli", i < 0);
    if (i < 0) return;
    hazirlikCiz();
    k.textContent = "";
    aAkisCiz(i, k);
    $("b-geri").classList.remove("gizli");
    $("b-geri").disabled = i === 0;
    $("b-ileri").classList.toggle("gizli", son);
    $("b-gonder").classList.toggle("gizli", !son);
    var sonra = ADIMLAR[i + 1];
    $("b-ileri").textContent = i === ADIMLAR.length - 2 ? T("İlanı göster", "Show the listing")
      : V() === "a" && sonra ? T(ADIM_AD[sonra][0], ADIM_AD[sonra][1]) : T("İleri", "Next");
  }
  // PROTO A v5 (iOS): gezinme cubugunda geri ("< onceki adim") ve kaydirinca beliren kucuk baslik; icerikte buyuk
  // baslik, altinda "Adim n / 4 · durum", altinda dort parcali ilerleme. Parcaya dokununca o adima gidilir.
  function aAkisCiz(i, k) {
    var ad = ADIMLAR[i], x = hazirlik().filter(function (y) { return y.id === ad; })[0];
    if (ad === "taslak") {   // Ilan adiminda durum gonderime engel olanlarin toplami
      var n = hazirlik().filter(function (y) { return !y.tamam && y.id !== "ozellik"; }).length;
      x = { tamam: !n, not: n ? T(n + " sorun gönderimi engelliyor", n + (n > 1 ? " problems block sending" : " problem blocks sending")) : T("Gönderime hazır", "Ready to send") };
    }
    aNavCiz(i);
    k.appendChild(el("h1", T(ADIM_AD[ad][0], ADIM_AD[ad][1]), "a-baslik"));
    var alt = el("div", "", "a-alt");
    alt.appendChild(el("span", T("Adım " + (i + 1) + " / " + ADIMLAR.length, "Step " + (i + 1) + " of " + ADIMLAR.length), "a-kas"));
    alt.appendChild(el("span", aGorev(ad), "a-durum"));
    k.appendChild(alt);
    var seg = el("div", "", "a-seg");
    ADIMLAR.forEach(function (a, j) {
      var im = adimIsaret(a), ek = im && im[0] === "eksik";
      var b = el("button", "", "seg" + (j === i ? " simdi" : "") + (ek ? " eksik" : "") + (j < i && !ek ? " gecti" : "") + (im && im[0] === "tamam" ? " tamam" : ""));
      b.type = "button"; b.appendChild(el("span", "", "cubuk"));
      var e = el("span", T(ADIM_AD[a][0], ADIM_AD[a][1]), "ad"); if (ek) e.appendChild(el("span", im[1], "im")); b.appendChild(e);
      if (j === i) b.setAttribute("aria-current", "step");
      b.onclick = function () { adimaGit(a); };
      seg.appendChild(b);
    });
    k.appendChild(seg);
  }
  // A v6: her adimin alt satiri yalniz o ekranda yapilacak isi soyler; durum ekranin icinde bir kez gorunur.
  function aGorev(ad) {
    if (ad === "bilgiler") {
      var n = (S.kalan || []).filter(function (x) { return x !== "para_birimi" || S.kalan.indexOf("fiyat") < 0; }).length;
      return n ? T("Konuşmada geçmeyen " + n + " bilgiyi girin.", "Fill in the " + n + " details you did not mention.") : T("Zorunlu bilgilerin hepsi tamam.", "All required details are in.");
    }
    if (ad === "ozellik") return T("İlanda görünecek özellikleri işaretleyin.", "Tick the features the listing should show.");
    if (ad === "not") return T("Yalnız ofis görür. İsteğe bağlı.", "Only the office sees this. Optional.");
    return T("Müşterinin göreceği ilan. Okuyup gönderin.", "The listing the customer will see. Read it, then send.");
  }
  function aNavCiz(i) {
    var u = document.querySelector(".ust-serit"), g = $("a-nav-geri"), b = $("a-nav-baslik");
    if (!g) {
      g = el("button", "", "a-nav-geri a-yalniz"); g.id = "a-nav-geri"; g.type = "button"; u.insertBefore(g, u.firstChild);
      b = el("span", "", "a-nav-baslik a-yalniz"); b.id = "a-nav-baslik"; b.setAttribute("aria-hidden", "true"); u.appendChild(b);
      $("uygulama").addEventListener("scroll", aNavKaydir, { passive: true });
    }
    var o = ADIMLAR[i - 1];
    g.textContent = o ? T(ADIM_AD[o][0], ADIM_AD[o][1]) : ""; g.classList.toggle("gizli", !o);
    g.setAttribute("aria-label", o ? T("Geri: ", "Back: ") + g.textContent : "");
    g.onclick = function () { if (o) adimaGit(o); };
    b.textContent = T(ADIM_AD[ADIMLAR[i]][0], ADIM_AD[ADIMLAR[i]][1]);
    setTimeout(aNavKaydir, 0);
  }
  function aNavKaydir() {
    var h = document.querySelector("#adimlar .a-baslik"), u = document.querySelector(".ust-serit");
    var kucuk = !!(h && h.offsetParent && h.getBoundingClientRect().bottom < u.getBoundingClientRect().bottom + 2);
    document.documentElement.toggleAttribute("data-a-kucuk", kucuk);
  }
  // PROTO: gonderim oncesi kontrol listesi. Her satir neyin eksik oldugunu ve nereye gidilecegini soyler.
  function hazirlik() {
    var l = [], nb = (S.kalan || []).filter(function (x) { return x !== "para_birimi" || S.kalan.indexOf("fiyat") < 0; });
    l.push({ id: "bilgiler", ad: T("Zorunlu bilgiler", "Required details"), tamam: !nb.length,
      not: nb.length ? T(nb.length + " bilgi eksik", nb.length + " missing") : T("Hepsi girildi", "All filled in") });
    var oe = S.ozGruplar ? ozEksikGruplar() : [];
    l.push({ id: "ozellik", ad: T("Özellikler", "Features"), tamam: !oe.length,
      not: oe.length ? T(oe.length + " başlıkta seçim yok", oe.length + " groups with nothing selected") : T(Object.keys(S.ozSecili || {}).length + " özellik seçili", Object.keys(S.ozSecili || {}).length + " features selected") });
    var fz = S.fotoZorunlu || 5;
    l.push({ id: "foto", ad: T("Fotoğraflar", "Photos"), tamam: S.foto >= fz, uyari: S.foto >= fz && S.foto < S.altSinir,
      not: S.foto + " / " + S.altSinir + (S.foto < fz ? T(" · en az " + fz + " gerekli", " · at least " + fz + " required") : S.foto < S.altSinir ? T(" · daha fazlası önerilir", " · more recommended") : "") });
    l.push({ id: "taslak", ad: T("İlan metni", "Listing text"), tamam: !!S.taslak && !S.taslak.sizinti && !S.taslakEski,
      not: !S.taslak ? T("Henüz oluşturulmadı", "Not created yet") : S.taslak.sizinti ? T("Sızıntı denetimi engelliyor", "Blocked by the leak check") : S.taslakEski ? T("Bilgiler değişti, güncelleyin", "Details changed; update it") : T("Hazır", "Ready") });
    return l;
  }
  function bosMu(v) { return v === null || v === undefined || v === ""; }
  function hazirlikGit(id) {
    if (id === "foto") return devamEt({ gezi_id: S.gid });
    if (id === "taslak") { if (S.taslak && S.taslak.sizinti && S.adim === "taslak") return $("engel").scrollIntoView({ behavior: "smooth" }); return taslakGetir(!!S.taslak && S.taslakEski); }
    adimaGit(id);
  }
  function hazirlikCiz() {
    var l = hazirlik(), n = l.filter(function (x) { return x.tamam; }).length, k = $("hazirlik");
    k.textContent = "";
    var ust = el("div", "", "hz-ust");
    ust.appendChild(el("strong", n === l.length ? T("Gönderime hazır", "Ready to send") : T("Hazırlık " + n + " / " + l.length, "Readiness " + n + " / " + l.length)));
    var cubuk = el("div", "", "hz-cubuk"), dolu = el("div"); dolu.style.width = Math.round(100 * n / l.length) + "%"; cubuk.appendChild(dolu); ust.appendChild(cubuk);
    k.appendChild(ust);
    var liste = el("div", "", "hz-liste");
    l.forEach(function (x) {
      var b = el("button", "", "hz-oge " + (x.tamam ? (x.uyari ? "uyari" : "tamam") : "eksik"));
      b.type = "button"; b.title = x.not; b.appendChild(el("span", x.tamam ? (x.uyari ? "!" : "✓") : "•", "hz-im")); b.appendChild(el("span", x.ad, "hz-ad"));
      b.onclick = function () { hazirlikGit(x.id); };
      liste.appendChild(b);
    });
    k.appendChild(liste);
    return l;
  }
  function adimaGit(ad) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // yazilan kutu kaydedilsin
    if (ad === "taslak") return taslakGetir(false);
    ekran(ad);
  }
  function sayacCiz() {
    var s = $("sayac"); s.textContent = S.foto + " / " + S.altSinir;
    s.className = "sayac " + (S.foto >= S.altSinir ? "tamam" : S.foto >= (S.fotoZorunlu || 5) ? "yeter" : "eksik");
    var r = s.closest(".rozet"), oran = Math.min(1, S.foto / (S.altSinir || 20)); if (r) r.style.setProperty("--oran", oran);
    $("e-kayit").style.setProperty("--oran", oran);
  }
  var ALAN_EN = { alt_tur: "Subtype", ulke: "Country", il: "Province", ilce: "District", mahalle: "Neighbourhood", fiyat: "Sale price", para_birimi: "Currency",
                  oda: "Bedrooms", banyo: "Bathrooms", brut_m2: "Gross m²", arsa_m2: "Plot m²", binadaki_daire_sayisi: "Flats in building",
                  balkon_sayisi: "Balconies", bina_kat_sayisi: "Building floors", kat: "Floor",
                  yapim_yili: "Year built", havuz: "Pool", aidat: "Service charge" };
  var SORU_EN = { alt_tur: "Which subtype is it?", ulke: "Which country is the property in?", il: "Which province or region?", ilce: "Which district?",
                  fiyat: "Sale price", para_birimi: "Currency", oda: "How many bedrooms?", banyo: "How many bathrooms?",
                  brut_m2: "How many square metres is the living area?", arsa_m2: "How many square metres is the plot?",
                  binadaki_daire_sayisi: "How many flats are in the building?", bina_kat_sayisi: "How many floors does the building have?",
                  kat: "Which floor is the property on?" };
  function etiket(n) { return (DIL === "tr" ? ALAN_ETIKET[n] : ALAN_EN[n]) || n; }
  // Ozellik adlarinin Turkcesi CMS'in kendi cevirisidir (property-features, list_taxonomy, 3 Eki 2026:
  // PROJECTS/CMS/PERI_ARAMA_F1/CMS_SINIFLAMALAR.json). Yalniz ekranda cevrilir; kaydedilen ve CMS'e giden ad Ingilizce kalir.
  var OZ_TR = {"Air Conditioning":"Klima","Airport (0-50 Km)":"Havalimanı (0-50 Km)","Airport (100+ Km)":"Havalimanı (100+ Km)","Airport (50-100 Km)":"Havalimanı (50-100 Km)","Apart Kitchen":"Ayrı Mutfak","Balcony":"Balkon","Barbeque":"Barbekü","Bars / Restaurants":"Bar / Restoran","Basketball Field":"Basketbol Sahası","Bathtub":"Küvet","Beach (0-500 M)":"Plaj (0-500 M)","Beach (1-5 Km)":"Plaj (1-5 Km)","Beach (500-1000 M)":"Plaj (500-1000 M)","Beach Front":"Sahile Sıfır","Beautiful Nature View":"Doğa Manzaralı","Blinds":"Panjur","Bus Station":"Otobüs Terminali","Car Park":"Açık Otopark","Car Park (Closed)":"Kapalı Otopark","Caretaker":"Kapıcı","Cellar":"Kiler","Central Heating":"Merkezi Isıtma Sistemi","City View":"Şehir Manzaralı","Communal Garden":"Ortak Bahçe","Communal Pool":"Yüzme Havuzu","Concierge Service":"Resepsiyon Hizmetleri","Dressing Room":"Giyinme Odası","EV Charge Station":"Elektrikli Araç Şarj İstasyonu","East":"Doğu","En-Suite Bathroom":"Ebeveyn Banyosu","Fan Coil":"Fancoil Ünitesi","Fireplace":"Şömine","Fitness":"Spor Salonu","Football Field":"Futbol Sahası","Forest View":"Orman Manzaralı","Furnished":"Mobilyalı","Game Room":"Oyun Odası","Gas Combi":"Doğalgaz","Generator":"Jeneratör","Geothermal":"Jeotermal","Golden Horn View":"Haliç Manzaralı","Golf View":"Golf Manzaralı","Heat Share Meter":"Isı Pay Ölçer","In A Complex":"Site İçinde","Kitchen Appliances":"Ankastre Set","Lake (1-5 Km)":"Göl (1-5 Km)","Lake View":"Göl Manzaralı","Laundry Room":"Çamaşır Odası","Lift":"Asansör","Metro":"Metro","Metrobus":"Metrobüs","Mountain View":"Dağ Manzaralı","North":"Kuzey","North-East":"Kuzey Doğu","North-West":"Kuzey Batı","Open-Plan Kitchen":"Amerikan Mutfak","Playground":"Çocuk Parkı","Private Garden":"Müstakil Bahçe","Private Pool":"Özel Yüzme Havuzu","Rental Management":"Kira ve Kiracı Yönetimi","SPA":"SPA","Satellite TV":"Merkezi Uydu Sistemi","Sauna":"Sauna","Sea (0-1 Km)":"Deniz (0-1 Km)","Sea (1-5 Km)":"Deniz (1-5 Km)","Sea Front":"Denize Sıfır","Sea View":"Deniz Manzaralı","Security 7/24":"7/24 Güvenlik","Security Camera":"Güvenlik Kamerası","Shower":"Duşakabin","Smart-Home System":"Akıllı Ev Sistemi","Social Club":"Sosyal Kulüp","Solar Energy":"Güneş Enerjisi","Solarium":"Solaryum","South":"Güney","South-East":"Güney Doğu","South-West":"Güney Batı","Storage Room":"Depo","Stores / Shopping Mall":"Mağaza ve Alışveriş Merkezi","Tennis Court":"Tenis Kortu","Terrace":"Teras","Train Station":"Tren İstasyonu","Turkish Bath":"Türk Hamamı","Underfloor Cooling":"Yerden Soğutma","Underfloor Heating":"Yerden Isıtma","Volleyball Field":"Voleybol Sahası","West":"Batı","Wheelchair Friendly":"Engelliye Uygun","White Goods":"Beyaz Eşya"};
  function ozAd(a) { return (DIL === "tr" && OZ_TR[a]) || a; }
  var ALAN_ETIKET = { alt_tur: "Alt tür", ulke: "Ülke", il: "İl", ilce: "İlçe", mahalle: "Mahalle", fiyat: "Satış fiyatı", para_birimi: "Para birimi",
                      oda: "Oda", banyo: "Banyo", brut_m2: "Brüt m²",
                      arsa_m2: "Arsa m²", binadaki_daire_sayisi: "Binadaki daire", balkon_sayisi: "Balkon",
                      bina_kat_sayisi: "Bina kat sayısı", kat: "Bulunduğu kat",
                      yapim_yili: "Yapım yılı", havuz: "Havuz", aidat: "Aidat" };   // PROTO: canlida ham anahtar gorunuyordu
  // PROTO: degerler okunur bicimde (fiyat binlik ayracli ve birimli, m², Turkiye, zemin kat).
  function degerBicim(n, v, a) {
    a = a || S.alanlar || {};
    if (n === "fiyat") return sayiBicim(v) + (a.para_birimi ? " " + a.para_birimi : "");
    if (n === "alt_tur") return T(v, TUR_EN[v] || v);
    if (n === "brut_m2" || n === "arsa_m2") return sayiBicim(v) + " m²";
    if (n === "ulke") return DIL === "tr" ? ({ Turkey: "Türkiye", Spain: "İspanya", Cyprus: "Kıbrıs" }[v] || v) : ({ "Türkiye": "Turkey" }[v] || v);
    if (n === "havuz") return T({ Ortak: "Ortak havuz", "Özel": "Özel havuz" }[v] || v, { Ortak: "Communal", "Özel": "Private" }[v] || v);
    if (n === "kat") return String(v) === "0" ? T("Zemin", "Ground") : String(v) === "-1" ? T("Bodrum", "Basement") : String(v);
    if (n === "mahalle") return String(v).replace(/ Mahallesi$/, "");
    return String(v);
  }
  // Genelden ozele: once konum (ulke > il > ilce > mahalle), sonra bina, sonra mulkun kendisi, en son fiyat.
  var ALAN_SIRA = ["alt_tur", "ulke", "il", "ilce", "mahalle", "bina_kat_sayisi", "binadaki_daire_sayisi", "yapim_yili", "kat", "brut_m2", "arsa_m2", "oda", "banyo", "balkon_sayisi", "havuz", "fiyat", "aidat"];
  var ALAN_GRUP = [[1, "Mülk türü", "Property type"], [5, "Konum", "Location"], [8, "Bina", "Building"], [15, "Mülk", "Property"], [17, "Fiyat", "Price"]];
  function aYakalananCiz(n) {
    var h = document.querySelector("#alanlar2") && document.querySelector("#alanlar2").previousElementSibling; if (!h) return;
    var kart = h.parentNode;
    var b = $("a-yak-ac");
    if (!b) {
      b = el("button", "", "a-yak-ac a-yalniz"); b.id = "a-yak-ac"; b.type = "button";
      b.onclick = function () { kart.classList.toggle("a-acik"); b.setAttribute("aria-expanded", kart.classList.contains("a-acik")); };
      kart.insertBefore(b, h);
    }
    b.textContent = "";
    b.appendChild(el("span", T("Konuşmadan yakalanan bilgiler", "Details captured from the talk"), "a-ya-ad"));
    b.appendChild(el("span", n ? String(n) : "", "a-ya-say"));
    b.setAttribute("aria-expanded", kart.classList.contains("a-acik"));
  }
  function alanSirala(l, id) {   // A: listeyi genelden ozele dizer (bilinmeyenler sonda, kendi sirasinda)
    if (V() !== "a") return l;
    var k = function (x) { var i = ALAN_SIRA.indexOf(id ? id(x) : x); return i < 0 ? 99 : i; };
    return l.map(function (x, j) { return [x, j]; }).sort(function (a, b) { return k(a[0]) - k(b[0]) || a[1] - b[1]; }).map(function (a) { return a[0]; });
  }
  function alanGrup(n) { var i = ALAN_SIRA.indexOf(n); if (i < 0) return null; for (var g = 0; g < ALAN_GRUP.length; g++) if (i < ALAN_GRUP[g][0]) return ALAN_GRUP[g]; return null; }
  function alanlariCiz(a) {
    var cOnceAl = S.alanlar || {};
    if (a) S.alanlar = a;
    a = S.alanlar || {};
    if (S.ceZorunlu) canliEksikCiz(S.ceZorunlu, S.ceEksik || []);   // PROTO: liste yeni gelen alanla hemen guncellenir
    var adlar = Object.keys(a).filter(function (n) { return !bosMu(a[n]) && !(n === "para_birimi" && !bosMu(a.fiyat)); });
    adlar.sort(function (x, y) { var i = ALAN_SIRA.indexOf(x), j = ALAN_SIRA.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    ["alanlar", "alanlar2"].forEach(function (kid) {
      var k = $(kid), eski = k.dataset.adlar ? k.dataset.adlar.split(",") : []; k.textContent = "";
      var sonGrup = null;
      adlar.forEach(function (n) {
        if (V() === "a") { var g = alanGrup(n); if (g && g !== sonGrup) { k.appendChild(el("div", T(g[1], g[2]), "alan-grup a-yalniz")); sonGrup = g; } }
        var d = el("div", "", "alan" + (eski.length && eski.indexOf(n) < 0 ? " yeni" : ""));
        d.appendChild(el("span", etiket(n), "e")); d.appendChild(el("span", degerBicim(n, a[n], a), "d"));
        k.appendChild(d);
      });
      k.dataset.adlar = adlar.join(",");
      if (!k.firstChild) k.appendChild(el("div", T("Henüz bilgi yok. Gezerken konuşun: fiyat, oda, metrekare, kat...", "No details yet. Talk while you walk: price, rooms, size, floor..."), "kucuk"));
    });
    if ($("yakalanan-say")) $("yakalanan-say").textContent = adlar.length ? String(adlar.length) : "";
    if (V() === "a") aYakalananCiz(adlar.length);
    if (V() === "c") cAlanlarDegisti(cOnceAl);
  }
  // PROTO: gezi sirasinda zorunlu bilgilerden hangileri konusmada gecti, hangileri gecmedi (sunucu "zorunlu" ve
  // "eksik_zorunlu" dondurur; canlida yok, onerilen sunucu degisikligi).
  function canliEksikCiz(zorunlu, eksik) {
    var k = $("canli-eksik"); if (!zorunlu) return;
    S.ceZorunlu = zorunlu; S.ceEksik = eksik;
    var al = S.alanlar || {};
    eksik = eksik.filter(function (x) { return bosMu(al[x]); });
    var liste = zorunlu.filter(function (x) { return x !== "para_birimi"; });
    var yokMu = function (x) { return eksik.indexOf(x) >= 0 || (x === "fiyat" && eksik.indexOf("para_birimi") >= 0); };
    liste = alanSirala(liste);
    var ek = liste.filter(yokMu);
    k.classList.remove("gizli"); k.textContent = "";
    var bas = el("div", "", "ce-bas");
    bas.appendChild(el("strong", ek.length ? T("Söylemeyi unutmayın", "Remember to mention") : T("Zorunlu bilgilerin hepsi yakalandı", "All required details captured")));
    bas.appendChild(el("span", (liste.length - ek.length) + " / " + liste.length, "ce-say"));
    k.appendChild(bas);
    var c = el("div", "", "ce-cipler");
    liste.forEach(function (x) { var yok = yokMu(x); c.appendChild(el("span", etiket(x), "ce-cip " + (yok ? "yok" : "var"))); });
    k.appendChild(c);
    k.classList.toggle("bitti", !ek.length);
  }
  // Adres satiri iki yerde gorunur (kayit ekrani, Note For Agent); yazilan kutu ezilmez.
  // Adres satiri kayit ekraninda kutuda, Bitir'den sonra Note For Agent'in ilk satirinda durur; yazilan kutu ezilmez.
  function adresCiz(satir) {
    if (satir === undefined) return;
    S.adres = satir || null;
    var g = $("adres-girdi"); if (document.activeElement !== g) g.value = S.adres || "";
    icAdresYaz(); bNotDoldur();
  }
  // PROTO: adres Not ekraninda ayri kutuda; not kutusunun ilk satirina gomulmez.
  function icAdresYaz() {
    var t = $("not-adres"); if (document.activeElement === t) return;
    t.value = S.adres || "";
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
      if (d.adres) {
        var once = S.adres; adresCiz(d.adres); if (d.alanlar) { alanlariCiz(d.alanlar); if (S.taslak) S.taslakEski = true; }
        if (durumId) durumYaz(durumId, T("Adres kaydedildi.", "Address saved."));
        if (typeof kaynak !== "string") bildir(T("Anlaşılan adres: ", "Address understood: ") + d.adres, "iyi", once ? { ad: T("Geri al", "Undo"), fn: function () { adresKaydet(once, durumId); } } : null);
        if (S.adim && ADIMLAR.indexOf(S.adim) >= 0) adimCiz();
      }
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
    S.vRec.onstop = function () { kareDurdur(); if (S.vBekleyen) { videoYolla(S.vBekleyen, true); S.vBekleyen = null; } S.vRec = null; etkYaz("b-video", T("Video başlat", "Start video")); $("b-video").classList.remove("aktif"); };
    S.vRec.start(VIDEO_SLICE_MS);
    kareBaslat();
    etkYaz("b-video", T("Videoyu durdur", "Stop video")); $("b-video").classList.add("aktif");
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
    k.className = "gorulen"; k.style.cssText = "";
    k.textContent = (liste && liste.length) ? T("Videoda görülen: ", "Seen in the video: ") + liste.map(function (o) { return ozAd(o.ad); }).join(", ") : "";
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
      var url = URL.createObjectURL(b); S.fotolar.push(url); if (S.fotolar.length > 24) URL.revokeObjectURL(S.fotolar.shift());
      var sf = $("son-foto"); sf.src = url; sf.classList.remove("gizli"); sf.classList.remove("zipla"); void sf.offsetWidth; sf.classList.add("zipla");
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
    if (S.konum && (V() === "b" || V() === "c")) { k.textContent = T("Konum alındı", "Location found"); k.title = S.konum.dogruluk_m ? "±" + S.konum.dogruluk_m + " m" : ""; }
    else if (S.konum) k.textContent = T("Konum alındı", "Location found") + (S.konum.dogruluk_m ? " (±" + S.konum.dogruluk_m + " m)" : "") + ".";
    k.classList.toggle("tamam", !!S.konum);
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
    if (V() === "b" || V() === "c") $("konum-durum").textContent = T("Konum yok", "No location");
    else $("konum-durum").textContent = T("Konum alınamadı", "Location not available") + (e && e.code === 1 ? T(": izin verilmedi (tarayıcı ayarından açılabilir).", ": permission was denied (it can be turned on in the browser settings).") : ".");
    if (sonra) uyari(T("Konum alınamadı; ülke, il ve ilçeyi aşağıdan cevaplayın.", "Location not available; answer country, province and district below."));
  }

  // ---------------------------------------------------------------- bekcisi: uyari, yeniden baslatma, durum yoklamasi, ekran
  // PROTO: sayac yalniz gezide degil, her yuklemeden sonra guncellenir (canlida Bitir'den sonra donuyordu).
  function bagliCiz(l) {
    S.cKuyruk = l.length;
    $("bagli").textContent = l.length ? T("Yüklenmeyi bekleyen: ", "Waiting to upload: ") + l.length : T("Hepsi yüklendi", "All uploaded");
    $("bagli").className = l.length ? "bekliyor" : "tamam";
    bagliYer();
  }
  // A: yukleme durumu gezi ekraninda vizorun icinde, son fotografin karsisinda durur (fotograf > yuklendi mi?).
  function bagliYer() {
    var b = $("bagli"), vz = document.querySelector("#e-kayit .vizor");
    if (V() === "a" && vz) { if (b.parentNode !== vz) vz.appendChild(b); }
    else if (b.parentNode !== $("sayfa")) $("sayfa").insertBefore(b, $("adimlar"));
  }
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
      bagliCiz(l);
    });
    api("/api/gezi/" + S.gid + "/durum").then(function (r) { return r.json(); }).then(function (d) {
      alanlariCiz(d.alanlar); S.foto = Math.max(S.foto, d.foto_sayi || 0); S.altSinir = d.alt_sinir; sayacCiz();
      if (d.konum && !S.konum) { S.konum = d.konum; konumCiz(); }
      adresCiz(d.adres);
      gorulenCiz(d.gorulen);
      canliEksikCiz(d.zorunlu, d.eksik_zorunlu || []);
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
    if (!S.tur) { uyari(T("Önce mülk türünü seçin.", "Choose the property type first.")); var ilk = document.querySelector("#tur-kutular .tur-kutu, .c-tur"); if (ilk) ilk.focus(); return; }
    if (!JETON) { uyari(T("Bağlantıda jeton yok.", "The link has no access code.")); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { uyari(T("Bu tarayıcıda kamera yok ya da güvenli bağlantı (HTTPS) gerekli.", "This browser has no camera or needs a secure connection (HTTPS).")); return; }
    $("b-basla").disabled = true;
    kameraAc().then(function () { izinKarti("kamera", true); izinKarti("mikrofon", true); konumIste(); return json("/api/gezi", { tur: S.tur, alt_tur: S.altTur || null, dil: DIL }); }).then(function (r) {
      if (!r.ok) throw new Error("gezi " + r.status);
      return r.json();
    }).then(function (d) {
      kayitBaslat({ gezi_id: d.gezi_id, tur: S.tur, alt_tur: S.altTur || null, dil: d.dil, alt_sinir: d.alt_sinir, foto_sayi: 0, sonraki_ses: 0, sonraki_video: 0,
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
    S.gid = d.gezi_id; S.tur = d.tur; S.altTur = d.alt_tur || null; S.altSinir = d.alt_sinir; S.foto = d.foto_sayi || 0; S.konum = d.konum || null;
    S.sesSira = d.sonraki_ses || 0; S.vSira = d.sonraki_video || 0; S.aktif = true; S.kesinti = false; S.sesGecisOlc = 2;
    sayacCiz(); alanlariCiz(d.alanlar || {}); adresCiz(d.adres || null); konumCiz();
    // Ilan ekranindan "fotograf ekle" ile donulunce Bitir'in kapattigi dugmeler yeniden acilir
    S.bitiyor = false; ["b-bitir", "b-foto", "b-video", "b-yenile", "b-kesinti"].forEach(function (id) { $(id).disabled = false; });
    $("k-devam").classList.add("gizli"); ekran("kayit"); uyari("");
    olay(neden + " ses=" + sesMime() + " video=" + videoMime() + " sira=" + S.sesSira + " ua=" + navigator.userAgent.slice(0, 160));
    parcaBaslat(); ekraniAcikTut(); if (!S.konum) konumAl();
    clearInterval(S.bekciZaman); S.bekciZaman = setInterval(bekci, YOKLAMA_MS);
    // PROTO: kayit suresi gorunur; ilk durum yoklamasi beklemeden yapilir (canli eksik listesi hemen dolsun)
    S.kayitBas = Date.now() - (S.kayitGecen || 0); clearInterval(S.sureZaman); S.cDuyBas = Date.now();
    S.sureZaman = setInterval(function () { $("kayit-sure").textContent = "● " + ikinci((Date.now() - S.kayitBas) / 1000); }, 1000);
    setTimeout(bekci, 1200);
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
      $("devam-bilgi").textContent = turAd(g.tur, g.alt_tur) + T(", " + hhmm + " başladı, fotoğraf ", ", started " + hhmm + ", photos ") +
        g.foto_sayi + " / " + g.alt_sinir + (g.adres ? ". " + g.adres : "");
      $("k-devam").classList.remove("gizli");
      $("b-devam").onclick = function () { devamEt(g); };
      S.cAcikGezi = { tur: g.tur, alt: g.alt_tur || null, saat: hhmm, foto: g.foto_sayi, sinir: g.alt_sinir, adres: g.adres || "" };
      if (V() === "c") cCiz();
    }).catch(function () {});
  }
  // PROTO: Bitir geri donussuz gibi gorunur; once ozet ve onay sorulur.
  function bitirSor() {
    if (S.bitiyor) return;
    var ek = [].slice.call(document.querySelectorAll("#canli-eksik .ce-cip.yok")).map(function (e) { return e.textContent; });
    var m = el("div");
    // ozet iki kutuda, soylenmeyenler etiket olarak
    var oz = el("div", "", "a-ozet");
    [[T("Fotoğraf", "Photos"), S.foto + " / " + S.altSinir], [T("Süre", "Time"), $("kayit-sure").textContent.replace(/[●\s]+/, "")]].forEach(function (x) {
      var k = el("div", "", "a-stat"); k.appendChild(el("span", x[0], "a-stat-e")); k.appendChild(el("strong", x[1], "a-stat-d")); oz.appendChild(k);
    });
    m.appendChild(oz);
    if (S.foto < (S.fotoZorunlu || 5)) m.appendChild(el("p", T("En az " + (S.fotoZorunlu || 5) + " fotoğraf gerekli; şimdi çekmek sonradan geri dönmekten kolay.", "At least " + (S.fotoZorunlu || 5) + " photos are required; taking them now is easier than coming back."), "onay-uyari"));
    if (ek.length) {
      m.appendChild(el("p", T("Henüz söylenmedi. Bitir'den sonra sorulacak:", "Not mentioned yet. You will be asked after Finish:"), "kucuk a-ek-bas"));
      var c = el("div", "", "ce-cipler"); ek.forEach(function (x) { c.appendChild(el("span", x, "ce-cip")); }); m.appendChild(c);
    }
    onayGoster(T("Gezi bitsin mi?", "Finish the visit?"), m, T("Bitir", "Finish"), T("Geziye devam", "Keep going"), bitir);
  }
  function onayGoster(baslik, govde, evet, hayir, fn) {
    $("onay-baslik").textContent = baslik; var k = $("onay-metin"); k.textContent = ""; k.appendChild(govde);
    $("b-onay-evet").textContent = evet; $("b-onay-hayir").textContent = hayir;
    $("onay").classList.remove("gizli");
    $("b-onay-evet").onclick = function () { $("onay").classList.add("gizli"); fn(); };
    $("b-onay-hayir").onclick = function () { $("onay").classList.add("gizli"); };
  }
  function bitir() {
    if (S.bitiyor) return;
    S.bitiyor = true;
    clearInterval(S.sureZaman); S.kayitGecen = Date.now() - (S.kayitBas || Date.now());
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
        if (V() === "c") cBitirHata(e.message);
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
  // PROTO: dinlerken altta panel (ne dinlendigi, sure, "Bitti"); cozulurken dugme doner.
  var DINLE_AD = { "b-adres-ses": ["Adres", "Address"], "b-not-adres-ses": ["Adres", "Address"], "b-ic-ses": ["Not", "Note"], "b-duz-ses": ["Düzeltme", "Correction"],
                  "b-adres-mik": ["Adres", "Address"], "b-ic-mik": ["Not", "Note"], "b-duz-mik": ["Düzeltme", "Correction"] };
  function dinlePanel(dugme, acik) {
    var p = $("dinle"); clearInterval(S.dinleZaman);
    if (!acik) { p.classList.add("gizli"); return; }
    var ad = DINLE_AD[dugme.id] || (dugme.dataset.soru ? [etiket(dugme.dataset.soru), etiket(dugme.dataset.soru)] : ["", ""]);
    $("dinle-baslik").textContent = T("Dinliyorum", "Listening") + (ad[0] ? " · " + T(ad[0], ad[1]) : "");
    var bas = Date.now(); $("dinle-sure").textContent = "0:00";
    S.dinleZaman = setInterval(function () { $("dinle-sure").textContent = ikinci((Date.now() - bas) / 1000); }, 250);
    $("b-dinle-bitti").onclick = function () { if (dugme._k) dugme._k.rec.stop(); };
    p.classList.remove("gizli");
  }
  function kisaKayit(dugme, bitince) {
    var durum = dugme._k;
    if (durum) { durum.rec.stop(); return; }
    if (dugme.classList.contains("bekliyor")) return;
    mikAl().then(function (akis) {
      var mime = sesMime(), rec = mime ? new MediaRecorder(akis, { mimeType: mime }) : new MediaRecorder(akis), p = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) p.push(e.data); };
      rec.onstop = function () {
        dugme._k = null; dugme.innerHTML = MIK; dugme.classList.remove("kayitta"); dinlePanel(dugme, false);
        if (!p.length) return;
        var s = bitince(new Blob(p, { type: rec.mimeType || mime || "audio/webm" }));
        if (s && s.then) {
          dugme.classList.add("bekliyor");
          var son = function () { dugme.classList.remove("bekliyor"); };
          s.then(son, son);
        }
      };
      dugme._k = { rec: rec }; dugme.innerHTML = DUR; dugme.classList.add("kayitta"); rec.start(); dinlePanel(dugme, true);
    }).catch(function (e) { if (e && e.name === "NotAllowedError") izinKarti("mikrofon"); uyari(T("Mikrofon açılamadı: ", "The microphone could not open: ") + e.message); });
  }

  function govdeGonder(yol, blobYaDaMetin) {
    if (typeof blobYaDaMetin === "string") return json(yol, { metin: blobYaDaMetin });
    return api(yol, { method: "POST", tip: blobYaDaMetin.type, govde: blobYaDaMetin });
  }

  // ---------------------------------------------------------------- bitir ekrani
  function ikon(a) { return (window.IKON && window.IKON[a]) || ""; }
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
    // PROTO: hatirlatma listesi "oneri" olarak ayri gorunur; yeniden Bitir'de eski ilan metni "eski" sayilir
    S.ozOneri = {}; (d.hatirlatma || []).forEach(function (o) { S.ozOneri[o.ad] = 1; });
    S.ozSekme = null; S.ozAra = ""; $("oz-ara").value = "";
    if (S.taslak) S.taslakEski = true;
    S.ozGor = {};
    (d.gorulen || []).forEach(function (o) { S.ozGor[o.ad] = 1; });
    ozelliklerCiz();
    if (V() === "c") cBitti();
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
    var u = ozUyelik(), n = 0, ara = (S.ozAra || "").trim().toLocaleLowerCase("tr");
    var gorunur = function (g) { return g.adlar.filter(function (a) { return u[a][u[a].length - 1] === g.grup; }); };
    var gruplar = S.ozGruplar.filter(function (g) { return gorunur(g).length; });
    if (!S.ozSekme || !gruplar.some(function (g) { return g.grup === S.ozSekme; })) S.ozSekme = ozEksikGruplar()[0] || (gruplar[0] && gruplar[0].grup);
    gruplar.forEach(function (g) {
      var adlar = gorunur(g);
      var eslesen = ara ? adlar.filter(function (a) { return (ozAd(a) + " " + a).toLocaleLowerCase("tr").indexOf(ara) >= 0; }) : adlar;
      if (!eslesen.length) return;
      var kapali = !ara && S.ozKapali[g.grup] !== false;
      var kutu = el("div", "", "oz-grup" + (kapali ? " kapali" : "")), bas = el("button", "", "oz-grup-bas"), sayi = el("span", "", "sayi");
      bas.type = "button"; kutu.dataset.grup = g.grup; bas.setAttribute("aria-expanded", !kapali);
      bas.appendChild(el("span", T(GRUP_AD[g.grup][0], GRUP_AD[g.grup][1]), "gad")); bas.appendChild(sayi);
      bas.onclick = function () { S.ozKapali[g.grup] = !kapali; ozelliklerCiz(); };
      kutu.appendChild(bas);
      var govde = el("div", "", "oz-cipler");
      // secili olanlar once, sonra oneriler, sonra sozlukteki sira
      var puan = function (a) { return S.ozSecili[a] ? 2 : S.ozOneri[a] ? 1 : 0; };
      eslesen.slice().sort(function (a, b) { return puan(b) - puan(a); }).forEach(function (ad) {
        var id = "oz" + (n++), w = el("span", "", "oz" + (!S.ozSecili[ad] && S.ozOneri[ad] ? " oneri" : "")), i = document.createElement("input");
        var l = el("label", ozAd(ad));
        if (S.ozGor[ad]) l.appendChild(el("small", T("video", "video"), "rozet-v"));
        else if (S.ozOneri[ad] && !S.ozSecili[ad]) l.appendChild(el("small", T("öneri", "tip"), "rozet-o"));
        i.type = "checkbox"; i.id = id; i.checked = !!S.ozSecili[ad]; i.dataset.ad = ad; i.dataset.gruplar = u[ad].join("|"); l.htmlFor = id;
        i.onchange = function () { if (i.checked) S.ozSecili[ad] = 1; else delete S.ozSecili[ad]; if (S.taslak) S.taslakEski = true; ozSayiCiz(); ozellikKaydet(); };
        w.appendChild(i); w.appendChild(l); govde.appendChild(w);
      });
      kutu.appendChild(govde);
      k.appendChild(kutu);
    });
    if (ara && !k.firstChild) k.appendChild(el("div", T("Eşleşen özellik yok.", "No matching feature."), "kucuk"));
    if (V() === "a") aOneriCiz(u);
    ozSayiCiz();
  }
  function aOneriCiz(u) {
    var o = $("a-oneri");
    if (!o) { o = el("div", "", "a-oneri a-yalniz"); o.id = "a-oneri"; var ak = document.querySelector("#e-ozellik .ara-kutu"); ak.parentNode.insertBefore(o, ak); }
    o.textContent = "";
    var liste = Object.keys(S.ozOneri || {}).filter(function (a) { return u[a] && !S.ozSecili[a]; });
    o.classList.toggle("gizli", !liste.length);
    if (!liste.length) return;
    var ekle = function (adlar) {
      adlar.forEach(function (a) { S.ozSecili[a] = 1; }); if (S.taslak) S.taslakEski = true;
      ozelliklerCiz(); ozellikKaydet();
      bildir(T(adlar.length + " özellik eklendi", adlar.length + (adlar.length > 1 ? " features added" : " feature added")), "iyi");
    };
    var bas = el("div", "", "a-oneri-bas");
    var bm = el("div"); bm.appendChild(el("strong", T("Konuşmada geçenler", "Mentioned while talking")));
    bm.appendChild(el("span", T(liste.length + " özellik henüz seçilmedi", liste.length + " not selected yet"))); bas.appendChild(bm);
    if (liste.length > 1) { var hb = el("button", T("Hepsini ekle", "Add all"), "a-hepsi"); hb.type = "button"; hb.onclick = function () { ekle(liste); }; bas.appendChild(hb); }
    o.appendChild(bas);
    var c = el("div", "", "a-oneri-cipler");
    liste.forEach(function (a) { var b = el("button", ozAd(a), "a-oneri-cip"); b.type = "button"; b.onclick = function () { ekle([a]); }; c.appendChild(b); });
    o.appendChild(c);
  }
  // PROTO: sayac yalniz o baslikta GORUNEN secimleri sayar (canlida Klima Ic'te sayiliyor, Isitma'da gorunuyordu).
  function ozSayiCiz() {
    var eksik = ozEksikGruplar(), u = ozUyelik();
    var say = function (g) { return Object.keys(S.ozSecili).filter(function (a) { return u[a] && u[a][u[a].length - 1] === g; }).length; };
    [].slice.call(document.querySelectorAll("#ozellikler .oz-grup, #oz-sekme .sekme")).forEach(function (kutu) {
      var g = kutu.dataset.grup, n = say(g), ek = eksik.indexOf(g) >= 0;
      kutu.classList.toggle("tamam", !ek); kutu.classList.toggle("eksik", ek);
      kutu.querySelector(".sayi").textContent = kutu.classList.contains("sekme") ? (ek ? "!" : String(n)) : (ek ? T("Seçilmedi", "Not selected") : V() === "a" ? T(n + " seçili", n + " selected") : T(n + " seçili ✓", n + " selected ✓"));
    });
    durumYaz("oz-ozet", eksik.length ? T("Seçimi olmayan başlık: ", "Headings with nothing selected: ") +
      eksik.map(function (g) { return T(GRUP_AD[g][0], GRUP_AD[g][1]); }).join(", ") + T(". Her başlıkta ilana uyanları işaretleyin.", ". Tick what applies under each heading.")
      : T("Beş başlığın hepsinde seçim var.", "All five headings have a selection."), eksik.length ? "" : "");
    if (V() === "a") {
      var st = $("a-oz-stat"), n = Object.keys(S.ozSecili || {}).length, gt = (S.ozGruplar || []).length;
      if (!st) { st = el("div", "", "a-oz-stat a-yalniz"); st.id = "a-oz-stat"; $("oz-ozet").parentNode.insertBefore(st, $("oz-ozet")); }
      st.textContent = "";
      [[String(n), T("özellik seçili", "selected")], [(gt - eksik.length) + " / " + gt, T("başlık tamam", "headings done")]].forEach(function (x, j) {
        var d = el("div", "", "a-stat" + (j && eksik.length ? " eksik" : j ? " tamam" : "")); d.appendChild(el("strong", x[0], "a-stat-d")); d.appendChild(el("span", x[1], "a-stat-e")); st.appendChild(d);
      });
      $("oz-ozet").classList.toggle("gizli", !eksik.length);
    }
    adimCiz();
  }

  // Eksik alanlar dogrudan duzenlenir (Bayram, 30 Kas 2026): sayi kutusu, fiyatin yaninda para birimi, mikrofon.
  // Satir cevaplaninca KALIR ki yukleyen duzeltebilsin; degisiklik kendiliginden kaydedilir.
  function sayiBicim(v) {
    var r = String(v === null || v === undefined ? "" : v).replace(/\D/g, "");
    return r.replace(/\B(?=(\d{3})+(?!\d))/g, T(".", ","));
  }
  function sorulariCiz(sorular) {
    sorular = alanSirala(sorular, function (s) { return s.id; });
    S.sorulan = []; S.soruMetin = {};
    sorular.forEach(function (s) {
      S.soruMetin[s.id] = s.metin;
      var id = s.id === "para_birimi" ? "fiyat" : s.id;
      if (S.sorulan.indexOf(id) < 0) S.sorulan.push(id);
    });
    // Alt tur secilmis olsa da listede kalir: gezi sonunda degistirilebilsin.
    if (TURLER[S.tur] && S.sorulan.indexOf("alt_tur") < 0) S.sorulan.unshift("alt_tur");
    var k = $("sorular"); k.textContent = "";
    $("k-sorular").classList.toggle("gizli", !S.sorulan.length);
    S.sorulan.forEach(function (id) {
      var kutu = el("div", "", "soru"), ad = el("div", "", "soru-ad"), satir = el("div", "", "satir");
      kutu.dataset.id = id;
      ad.appendChild(el("span", id === "fiyat" ? T("Satış fiyatı", "Sale price") : DIL === "tr" ? (S.soruMetin[id] || etiket(id)) : (SORU_EN[id] || etiket(id))));
      ad.appendChild(el("span", "", "isaret"));
      if (id === "alt_tur") {
        satir.appendChild(altTurSecici(function (v) { alanKaydet({ alt_tur: v }, kutu); }));
        kutu.appendChild(ad); kutu.appendChild(satir); k.appendChild(kutu); return;
      }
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
      var m = el("button", "", "mik"); m.innerHTML = MIK; m.setAttribute("aria-label", T("Sesle söyle", "Say it")); m.dataset.soru = id;
      m.onclick = function () {
        var once = {}; once[id] = S.alanlar[id] === undefined ? null : S.alanlar[id]; if (id === "fiyat") once.para_birimi = S.alanlar.para_birimi || null;
        kisaKayit(m, function (b) {
          return govdeGonder("/api/gezi/" + S.gid + "/cevap?soru=" + encodeURIComponent(id), b).then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.json();
          }).then(function (d) {
            alanSonucu(d);
            // PROTO: ne anlasildigi soylenir; onceki deger varsa geri alinabilir
            var v = d && d.alanlar && d.alanlar[id];
            if (!bosMu(v)) bildir(T("Anlaşılan: ", "Understood: ") + etiket(id) + " " + degerBicim(id, v, d.alanlar), "iyi",
              !bosMu(once[id]) && String(once[id]) !== String(v) ? { ad: T("Geri al", "Undo"), fn: function () { alanKaydet(once, kutu); } } : null);
          }).catch(function () { uyari(T("Ses anlaşılamadı; kutuya yazarak girin.", "The voice was not understood; type it into the box.")); });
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
      [].forEach.call(kutu.querySelectorAll(".alt-tur"), function (b) { var s = b.dataset.alt === S.altTur; b.classList.toggle("secili", s); b.setAttribute("aria-checked", s); });
      [].slice.call(kutu.querySelectorAll("[data-alan]")).forEach(function (g) {
        if (document.activeElement === g) return;
        var v = S.alanlar[g.dataset.alan];
        g.value = v === null || v === undefined ? "" : (g.dataset.alan === "fiyat" ? sayiBicim(v) : String(v));
      });
    });
    if (V() === "a") {
      var oz = $("a-soru-ozet");
      if (!oz) { oz = el("div", "", "a-soru-ozet a-yalniz"); oz.id = "a-soru-ozet"; $("k-sorular").insertBefore(oz, $("k-sorular").firstChild); }
      var top = document.querySelectorAll("#sorular .soru").length, tm = document.querySelectorAll("#sorular .soru.tamam").length;
      oz.textContent = "";
      var sat = el("div", "", "a-oz-sat"); sat.appendChild(el("strong", tm === top ? T("Tamamlandı", "Complete") : T(tm + " / " + top + " girildi", tm + " of " + top + " filled in")));
      sat.appendChild(el("span", T("Zorunlu bilgiler", "Required details")));
      oz.appendChild(sat);
      var c = el("div", "", "a-cubuk"), d = el("i"); d.style.width = (top ? Math.round(100 * tm / top) : 0) + "%"; c.appendChild(d); oz.appendChild(c);
      oz.classList.toggle("bitti", tm === top);
    }
  }
  function alanSonucu(d) {
    if (!d) return;
    if ("alt_tur" in d) S.altTur = d.alt_tur || null;
    // Yalniz alt tur degistiyse baslik sunucudan hazir gelir: metin eskimis sayilmaz, baslik hemen degisir.
    if (d.baslik && S.taslak) {
      ["h1", "h2", "seo_title", "seo_description"].forEach(function (k) { if (d.baslik[k] !== undefined) S.taslak[k] = d.baslik[k]; });
      var es = d.baslik.eski_tur, ye = d.baslik.yeni_tur;
      if (es && ye && es !== ye) ["paragraflar", "one_cikan"].forEach(function (k) {
        if (S.taslak[k]) S.taslak[k] = S.taslak[k].map(function (p) { return String(p).split(es).join(ye); });
      });
      if (d.alanlar) alanlariCiz(d.alanlar);
      if (d.kalan_sorular) S.kalan = d.kalan_sorular.map(function (s) { return s.id; });
      sorulariGuncelle(); taslakGovdeCiz(); return;
    }
    if (S.taslak) S.taslakEski = true;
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
      durumYaz("oz-durum", r.ok ? T("Kaydedildi ✓", "Saved ✓") : T("Kaydedilemedi.", "Could not save."), r.ok ? "" : "kotu");
    }).catch(function () { durumYaz("oz-durum", T("Kaydedilemedi.", "Could not save.")); });
  }

  // Note For Agent tek kutudur: ilk satir "Adres: ..." adres satirina, kalan satirlar ic bilgiye gider; adres
  // ic bilgi dosyasina yazilmaz (ajan notu onu zaten basa koyar).
  function icParcala() {
    return { adres: $("not-adres").value.trim() || null, not: $("ic-metin").value.trim() };
  }
  function icKaydet() {
    var p = icParcala(), isler = [];
    if (p.adres && p.adres !== (S.adres || "")) isler.push(adresKaydet(p.adres));
    if (isler.length || (p.not && p.not !== S.icSon)) { if (S.taslak) S.taslakEski = true; }
    if (p.not && p.not !== S.icSon) isler.push(govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", p.not).then(function (r) {
      if (!r.ok) throw new Error(r.status); S.icSon = p.not;
    }));
    if (!isler.length) return;
    durumYaz("ic-durum", T("Kaydediliyor...", "Saving..."));
    Promise.all(isler).then(function () { durumYaz("ic-durum", T("Kaydedildi ✓", "Saved ✓")); adimCiz(); })
      .catch(function () { durumYaz("ic-durum", T("Kaydedilemedi.", "Could not save.")); });
  }

  // PROTO: ilan ekrani yeniden kuruldu. Engeller TEK kutuda ve cozum dugmeleriyle en ustte; ilan tekce.com ilan karti
  // gibi onizlenir; sizan ifade metinde isaretlenir.
  function taslakCiz(t) {
    S.taslak = t; S.taslakEski = false; S.gonderRed = null;
    S.fotoZorunlu = t.foto_zorunlu || S.fotoZorunlu; S.foto = Math.max(S.foto || 0, t.foto_sayi || 0);
    if (t.alanlar) S.alanlar = t.alanlar;
    taslakGovdeCiz();
    ekran("taslak");
  }
  function isaretle(e, metin) {
    var f = S.taslak && S.taslak.sizinti && S.taslak.sizinti_ifade, i = f ? metin.indexOf(f) : -1;
    if (i < 0) { e.textContent = metin; return e; }
    e.appendChild(document.createTextNode(metin.slice(0, i))); e.appendChild(el("mark", f)); e.appendChild(document.createTextNode(metin.slice(i + f.length)));
    S.ifadeBulundu = true;
    return e;
  }
  function taslakGovdeCiz() {
    if (V() === "c") { cCiz(); return; }
    if (V() === "b") { if (S.bIlanAcik) bCiz(); return; }
    var t = S.taslak, g = $("taslak-govde"); if (!t) return;
    g.textContent = ""; S.ifadeBulundu = false;
    var a = t.alanlar || S.alanlar || {};
    var foto = el("div", "", "ilan-foto");
    if (S.fotolar.length) { var im = document.createElement("img"); im.src = S.fotolar[0]; im.alt = ""; foto.appendChild(im); }
    else foto.appendChild(el("span", T("Fotoğraf önizlemesi", "Photo preview"), "yok"));
    var fs = el("span", "", "foto-say"); fs.innerHTML = ikon("kamera"); fs.appendChild(document.createTextNode(" " + t.foto_sayi)); foto.appendChild(fs);
    if (S.fotolar.length > 1) { var sr = el("div", "", "ilan-kucuk"); S.fotolar.slice(1, 5).forEach(function (u) { var x = document.createElement("img"); x.src = u; x.alt = ""; sr.appendChild(x); }); foto.appendChild(sr); }
    g.appendChild(foto);
    var ic = el("div", "", "ilan-ic");
    var yer = [a.ulke && degerBicim("ulke", a.ulke), a.il, a.ilce, a.mahalle && degerBicim("mahalle", a.mahalle)].filter(Boolean).join(" · ");
    ic.appendChild(el("div", yer.toLocaleUpperCase(DIL === "tr" ? "tr-TR" : "en-GB"), "ilan-yer"));
    ic.appendChild(isaretle(el("h1"), t.h1 || ""));
    var oz = el("div", "", "ilan-ozet");
    [["oda", "yatak"], ["banyo", "banyo"], ["brut_m2", "alan"], ["kat", "kat"]].forEach(function (x) {
      if (bosMu(a[x[0]])) return;
      var sp = el("span", "", "oz-ikon"); sp.innerHTML = ikon(x[1]); sp.title = etiket(x[0]); sp.appendChild(el("span", degerBicim(x[0], a[x[0]], a))); oz.appendChild(sp);
    });
    ic.appendChild(oz);
    if (!bosMu(a.fiyat)) ic.appendChild(el("div", degerBicim("fiyat", a.fiyat, a), "ilan-fiyat"));
    ic.appendChild(isaretle(el("h2"), t.h2 || ""));
    (t.paragraflar || []).forEach(function (p) { if (p) ic.appendChild(isaretle(el("p", "", "par"), p)); });
    if ((t.one_cikan || []).length) { var ul = el("ul", "", "one-cikan"); t.one_cikan.forEach(function (x) { ul.appendChild(isaretle(el("li"), x)); }); ic.appendChild(ul); }
    var ozl = t.ozellikler || {}, tum = [];
    Object.keys(GRUP_AD).forEach(function (gr) { (ozl[gr] || []).forEach(function (o) { if (tum.indexOf(o) < 0) tum.push(o); }); });
    if (tum.length) { ic.appendChild(el("h3", T("Özellikler", "Features"))); var c = el("div", "", "ilan-oz"); tum.forEach(function (o) { c.appendChild(el("span", ozAd(o), "cip")); }); ic.appendChild(c); }
    var meta = el("div", "", "ilan-meta");
    meta.appendChild(el("div", t.konum ? "✓ " + T("Harita noktası alındı", "Map point found") + " (" + t.konum.enlem + ", " + t.konum.boylam + ")" : "• " + T("Harita noktası yok", "No map point")));
    meta.appendChild(el("div", T("Ofis notundaki adres (ilanda görünmez): ", "Address in the office note (not in the listing): ") + (t.adres || T("yok", "none"))));
    ic.appendChild(meta);
    g.appendChild(ic);
    engelCiz();
  }
  function engelCiz() {
    if (V() === "c") { cCiz(); return; }
    if (V() === "b") return;
    var k = $("engel"), t = S.taslak; k.textContent = ""; if (!t) return;
    var engeller = [], uyarilar = [], fz = t.foto_zorunlu || S.fotoZorunlu;
    if (t.sizinti) {
      var f = t.sizinti_ifade;
      engeller.push({ sizinti: true, baslik: redCevir("ic bilgi ilana sizdi: " + (t.sizinti_sebep || "")),
        metin: f ? (S.ifadeBulundu ? T("Sorunlu ifade metinde sarıyla işaretli: ", "The phrase is highlighted in the text: ") + "“" + f + "”"
          : T("Denetimin bulduğu ifade: “" + f + "”. İlan metninde bu ifade görünmüyor; yanlış alarm olabilir.", "Phrase found by the check: “" + f + "”. It does not appear in the listing text; this may be a false alarm."))
          : T("Denetim hangi ifade olduğunu söylemiyor.", "The check does not say which phrase."),
        eylemler: [{ ad: T("Metni yeniden yaz", "Rewrite the text"), fn: function () { taslakGetir(true); }, ana: true },
          { ad: T("Düzelt", "Correct it"), fn: function () { $("duz-metin").scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(function () { $("duz-metin").focus(); }, 300); } },
          { ad: T("Yanlış alarm: yine de gönder", "False alarm: send anyway"), fn: itirazSor, metin: true }] });
    }
    if (fz && S.foto < fz) engeller.push({ baslik: T("En az " + fz + " fotoğraf gerekli, şu an " + S.foto + ".", "At least " + fz + " photos are required, there are " + S.foto + "."),
      eylemler: [{ ad: T("Geziye dön, fotoğraf ekle", "Back to the visit, add photos"), fn: function () { devamEt({ gezi_id: S.gid }); }, ana: true }] });
    var nb = hazirlik()[0];
    if (!nb.tamam) engeller.push({ baslik: T("Zorunlu bilgi eksik: ", "Required details missing: ") + (S.kalan || []).filter(function (x) { return x !== "para_birimi" || S.kalan.indexOf("fiyat") < 0; }).map(function (x) { return etiket(x); }).join(", "),
      eylemler: [{ ad: T("Bilgileri tamamla", "Complete the details"), fn: function () { adimaGit("bilgiler"); }, ana: true }] });
    if (S.gonderRed && !engeller.length) engeller.push({ red: true, baslik: T("Gönderilemedi: ", "Could not send: ") + redCevir(S.gonderRed), eylemler: [] });
    var oz = hazirlik()[1];
    if (!oz.tamam) uyarilar.push({ baslik: T("Özellikler: ", "Features: ") + oz.not + T(". İlan daha zayıf görünür.", ". The listing will look thinner."),
      eylemler: [{ ad: T("Özellikleri seç", "Choose features"), fn: function () { adimaGit("ozellik"); } }] });
    if (S.taslakEski) uyarilar.push({ baslik: T("Bilgiler değişti; ilan metni eski bilgilerle yazılmış.", "Details changed; the text was written from the old ones."),
      eylemler: [{ ad: T("Metni güncelle", "Update the text"), fn: function () { taslakGetir(false); } }] });
    if (!(fz && S.foto < fz) && S.foto < (t.alt_sinir || S.altSinir)) uyarilar.push({ baslik: T("Önerilen " + t.alt_sinir + " fotoğraf, şu an " + S.foto + ". Yine de gönderebilirsiniz.", t.alt_sinir + " photos are recommended, there are " + S.foto + ". You can still send."),
      eylemler: [{ ad: T("Fotoğraf ekle", "Add photos"), fn: function () { devamEt({ gezi_id: S.gid }); } }] });
    function kutu(tur, bas, liste, alt) {
      var b = el("div", "", "engel-kutu " + tur); if (bas) b.appendChild(el("div", bas, "engel-bas")); if (alt) b.appendChild(el("div", alt, "engel-alt"));
      liste.forEach(function (x) {
        var o = el("div", "", "engel-oge"); o.appendChild(el("strong", x.baslik)); if (x.metin) o.appendChild(el("p", x.metin));
        if (x.eylemler.length) { var r = el("div", "", "engel-eylem"); x.eylemler.forEach(function (e) { var d = el("button", e.ad, e.ana ? "" : e.metin ? "metin-dugme" : "ikincil"); d.type = "button"; d.onclick = e.fn; r.appendChild(d); }); o.appendChild(r); }
        b.appendChild(o);
      });
      k.appendChild(b);
    }
    aDurumCiz(k, engeller.length);
    engeller.filter(function (e) { return e.sizinti || e.red; }).forEach(function (e) { kutu("kotu a-detay", "", [e]); });
    $("b-gonder").classList.toggle("engelli", engeller.length > 0);
  }
  function aDurumCiz(k, engel) {
    var kart = el("div", "", "a-dk " + (engel ? "kotu" : "iyi"));
    var bas = el("div", "", "a-dk-bas"), m = el("div");
    bas.appendChild(el("span", "", "a-dk-im"));
    m.appendChild(el("strong", engel ? T("Henüz gönderilemez", "Cannot be sent yet") : T("Gönderime hazır", "Ready to send")));
    m.appendChild(el("span", engel ? T("Kırmızı satıra dokunup düzeltin.", "Tap a red row to fix it.") : T("Turuncu satırlar isteğe bağlı.", "Orange rows are optional.")));
    bas.appendChild(m); kart.appendChild(bas);
    hazirlik().forEach(function (x) {
      var dur = x.tamam ? (x.uyari ? "uyari" : "tamam") : (x.id === "ozellik" ? "uyari" : "eksik");
      var r = el(dur === "tamam" ? "div" : "button", "", "a-dk-oge " + dur);
      if (dur !== "tamam") { r.type = "button"; r.onclick = function () { hazirlikGit(x.id); }; }
      r.appendChild(el("span", "", "a-k-im")); r.appendChild(el("span", x.ad, "a-k-ad")); r.appendChild(el("span", x.not, "a-k-not"));
      kart.appendChild(r);
    });
    k.appendChild(kart);
  }
  function itirazSor() {
    var m = el("div");
    m.appendChild(el("p", T("İlan bu uyarıyla birlikte kaydedilir ve CMS'e aktarılmadan önce ofis yöneticisi inceler.", "The listing is saved with this warning and the office manager reviews it before it goes to the CMS.")));
    m.appendChild(el("p", T("Yalnız metinde gerçekten iç bilgi (ad, telefon, açık adres) yoksa kullanın.", "Only use this if the text really has no internal information (names, phone, full address)."), "kucuk"));
    onayGoster(T("Yanlış alarm mı?", "False alarm?"), m, T("Gönder, incelensin", "Send for review"), T("Vazgeç", "Cancel"), function () { gonderBas(true); });
  }
  function gonderBas(itiraz) {
    var bid = V() === "b" ? "b-bar-ana" : V() === "c" ? "c-ana" : "b-gonder", b = $(bid); if (b.disabled) return;
    b.disabled = true; b.dataset.gonderiyor = "1"; etkYaz(bid, T("Gönderiliyor...", "Sending..."));
    json("/api/gezi/" + S.gid + "/gonder", itiraz ? { sizinti_itiraz: true } : {}).then(function (r) { return r.json(); }).then(function (d) {
      if (d.durum === "hazir") return sonucCiz(d);
      S.gonderRed = d.red || d.hata; S.cGonderSunucu = !d.red; engelCiz();
      if (V() === "a") $("engel").scrollIntoView({ behavior: "smooth", block: "start" });
      if (V() !== "c") bildir(T("Gönderilemedi: ", "Could not send: ") + redCevir(S.gonderRed), "kotu");  // C: sebep kartta yazili
    }).catch(function () { bildir(T("Bağlantı yok; Gönder'e yeniden basın.", "No connection; press Send again."), "kotu"); })
      .then(function () { b.disabled = false; delete b.dataset.gonderiyor; if (V() === "b") bCiz(); else if (V() === "c") { $("c-ana").dataset.imza = ""; cCiz(); } else etkYaz(bid, T("Gönder", "Send")); });
  }
  function sonucCiz(d) {
    var k = $("sonuc-govde"), t = S.taslak || {}, a = S.alanlar || {}; k.textContent = "";
    var i = el("div", "", "sonuc-ikon" + (d.inceleme ? " inceleme" : "")); i.innerHTML = ikon(d.inceleme ? "saat" : "tik"); k.appendChild(i);
    k.appendChild(el("h2", d.inceleme ? T("İlan incelemeye gönderildi", "Listing sent for review") : T("İlan hazır", "Listing ready")));
    k.appendChild(el("p", d.inceleme ? T("İtirazınızla birlikte kaydedildi. Ofis yöneticisi onaylayınca CMS'e taslak olarak aktarılır.", "Saved with your objection. Once the office manager approves it, it goes to the CMS as a draft.")
      : T("İlan kaydedildi. CMS bağlantısı açılınca taslak olarak aktarılacak.", "The listing is saved. Once the CMS connection opens it will be transferred as a draft.")));
    var oz = el("div", "", "sonuc-ozet");
    if (S.fotolar.length) { var im = document.createElement("img"); im.src = S.fotolar[0]; im.alt = ""; oz.appendChild(im); }
    var y = el("div"); y.appendChild(el("strong", t.h1 || "")); y.appendChild(el("span", [a.ilce, a.il].filter(Boolean).join(", ")));
    if (!bosMu(a.fiyat)) y.appendChild(el("span", degerBicim("fiyat", a.fiyat, a), "fiyat"));
    y.appendChild(el("span", T("Fotoğraf: ", "Photos: ") + S.foto)); oz.appendChild(y); k.appendChild(oz);
    if (d.foto_uyari) k.appendChild(el("p", T("Fotoğraf: ", "Photos: ") + d.foto_uyari + ".", "onay-uyari"));
    var b = el("button", T("Yeni gezi başlat", "Start a new visit"), "ana"); b.type = "button"; b.onclick = function () { location.reload(); }; k.appendChild(b);
    S.gonderildi = d;
    ekran("sonuc");
  }
  // Sonuc ekranin ustunde serit olarak cikar (Bayram, 4 Ara 2026): kullanici o an ilan metnine bakiyor, duzeltme
  // kartindaki kucuk not gorus alaninin disinda kaliyordu. Serit birkac saniye sonra kendiliginden kapanir, dokununca da.
  // PROTO: bildirim bir eylem tasiyabilir (Geri al).
  function bildir(m, tur, eylem) {
    var e = $("bildirim"); e.textContent = ""; e.appendChild(el("span", m));
    if (eylem) { var b = el("button", eylem.ad, "bildirim-eylem"); b.type = "button"; b.onclick = function (ev) { ev.stopPropagation(); e.className = tur; eylem.fn(); }; e.appendChild(b); }
    e.className = tur + " goster";
    clearTimeout(S.bildirimZaman); S.bildirimZaman = setTimeout(function () { e.className = tur; }, eylem ? 8000 : tur === "iyi" ? 4000 : 6000);
  }
  $("bildirim").onclick = function () { clearTimeout(S.bildirimZaman); $("bildirim").className = ""; };
  function taslakGetir(yeniden) {
    isleniyor(T("İlan metni hazırlanıyor...", "Preparing the listing text..."));
    return api("/api/gezi/" + S.gid + "/taslak" + (yeniden ? "?yeniden=1" : "")).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (t) { isleniyor(""); taslakCiz(t); if (yeniden && !t.sizinti && V() !== "c") bildir(T("İlan metni yeniden yazıldı.", "The listing text was rewritten."), "iyi"); })
      .catch(function (e) { isleniyor(""); uyari(T("İlan metni alınamadı (", "The listing text could not be loaded (") + e.message + T("). Yeniden deneyin.", "). Try again.")); });
  }

  // ---------------------------------------------------------------- PROTO B · CANLI ILAN (10 Ara 2026)
  // Bitir'den sonra adim yok: ekran ilanin kendisidir ve yerinde duzenlenir. Eksik bilgi ilanin icinde kesik
  // cizgili bosluk olarak durur; dokununca alttan duzenleyici acilir (yaz ya da soyle). Alt cubuk her an TEK
  // sonraki isi soyler: "Siradaki: Fiyat" > "Metni guncelle" > "Gonder". Ofis notu ayni sayfanin en altinda, kilitli.
  var B_KONUM = ["ulke", "il", "ilce", "mahalle"];
  function bEksikAlanlar() {
    var l = [];
    (S.kalan || []).forEach(function (x) { var id = x === "para_birimi" ? "fiyat" : x; if (l.indexOf(id) < 0) l.push(id); });
    return l.sort(function (x, y) { var i = ALAN_SIRA.indexOf(x), j = ALAN_SIRA.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
  }
  function bDurum() {
    var ek = bEksikAlanlar(), fz = S.fotoZorunlu || 5, t = S.taslak;
    var fotoEksik = S.foto < fz;
    var adim = ek.length + (fotoEksik ? 1 : 0);
    var toplam = (S.sorulan || []).length + 2;   // zorunlu bilgiler + fotograf + metin
    var biten = Math.max(0, toplam - adim - (!t || t.sizinti || S.taslakEski ? 1 : 0));
    return { ek: ek, fotoEksik: fotoEksik, fz: fz, sizinti: !!(t && t.sizinti), eski: !!S.taslakEski, yok: !t, oran: toplam ? biten / toplam : 0 };
  }
  function bBosluk(metin, fn, sinif) {
    var b = el("button", "", "b-bosluk " + (sinif || "")); b.type = "button";
    b.appendChild(el("span", "", "b-arti")); b.appendChild(el("span", metin)); b.onclick = fn; return b;
  }
  function bBolum(k, baslik, alt) {
    var s = el("section", "", "b-bolum"), h = el("div", "", "b-bolum-bas");
    h.appendChild(el("h2", baslik)); if (alt) h.appendChild(alt); s.appendChild(h); k.appendChild(s); return s;
  }
  function bCiz() {
    if (V() !== "b" || !$("b-ust")) return;
    var t = S.taslak, a = Object.assign({}, S.alanlar || {}, S.altTur ? { alt_tur: S.altTur } : {}), d = bDurum(), k = $("b-ust"); k.textContent = ""; S.ifadeBulundu = false;
    // 1. fotograflar
    var kah = el("div", "", "b-kahraman");
    if (S.fotolar.length) { var im = document.createElement("img"); im.src = S.fotolar[0]; im.alt = ""; kah.appendChild(im); }
    else kah.appendChild(el("span", T("Fotoğraf yok", "No photos"), "b-yok"));
    var fp = el("span", "", "b-foto-say" + (d.fotoEksik ? " eksik" : "")); fp.innerHTML = ikon("kamera");
    fp.appendChild(el("span", d.fotoEksik ? S.foto + " / " + d.fz + T(" · en az " + d.fz, " · at least " + d.fz) : T(S.foto + " fotoğraf", S.foto + " photos")));
    kah.appendChild(fp);
    var fe = el("button", "", "b-foto-ekle"); fe.type = "button"; fe.innerHTML = ikon("arti"); fe.appendChild(el("span", T("Fotoğraf", "Photos")));
    fe.onclick = function () { devamEt({ gezi_id: S.gid }); }; kah.appendChild(fe);
    k.appendChild(kah);
    if (S.fotolar.length > 1) {
      var kr = el("div", "", "b-kareler"), fazla = S.fotolar.length - 6;
      S.fotolar.slice(1, 6).forEach(function (u, j) {
        var w = el("span", "", "b-kare"), x = document.createElement("img"); x.src = u; x.alt = ""; w.appendChild(x);
        if (j === 4 && fazla > 0) w.appendChild(el("b", "+" + fazla)); kr.appendChild(w);
      });
      k.appendChild(kr);
    }
    // 2. konum (genelden ozele), baslik, fiyat
    var ic = el("div", "", "b-kimlik"), yer = el("div", "", "b-yer");
    B_KONUM.forEach(function (n) {
      if (!bosMu(a[n])) { var s = el("button", degerBicim(n, a[n], a), "b-yer-oge"); s.type = "button"; s.onclick = function () { bDuzenle(n); }; yer.appendChild(s); }
      else if (d.ek.indexOf(n) >= 0) yer.appendChild(bBosluk(etiket(n), function () { bDuzenle(n); }, "kucuk"));
    });
    ic.appendChild(yer);
    if (t) ic.appendChild(isaretle(el("h1", "", "b-baslik"), t.h1 || ""));
    else ic.appendChild(el("div", "", "b-iskelet b-iskelet-baslik"));
    if (!bosMu(a.fiyat) && !bosMu(a.para_birimi)) { var f = el("button", degerBicim("fiyat", a.fiyat, a), "b-fiyat"); f.type = "button"; f.onclick = function () { bDuzenle("fiyat"); }; ic.appendChild(f); }
    else if (d.ek.indexOf("fiyat") >= 0 || bosMu(a.fiyat)) ic.appendChild(bBosluk(bosMu(a.fiyat) ? T("Satış fiyatı", "Sale price") : T("Para birimi", "Currency"), function () { bDuzenle("fiyat"); }, "fiyat"));
    k.appendChild(ic);
    // 3. temel bilgiler: dolu olanlar ve eksik zorunlular, genelden ozele
    var ad = Object.keys(a).filter(function (n) { return !bosMu(a[n]); }).concat(d.ek)
      .filter(function (n, i, l) { return l.indexOf(n) === i && B_KONUM.indexOf(n) < 0 && n !== "fiyat" && n !== "para_birimi"; })
      .sort(function (x, y) { var i = ALAN_SIRA.indexOf(x), j = ALAN_SIRA.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    var ekS = ad.filter(function (n) { return bosMu(a[n]); }).length;
    var bt = bBolum(k, T("Temel bilgiler", "Key facts"), ekS ? el("span", T(ekS + " eksik", ekS + " missing"), "b-rozet kirmizi") : null);
    var iz = el("div", "", "b-izgara");
    ad.forEach(function (n) {
      var bos = bosMu(a[n]), c = el("button", "", "b-hucre" + (bos ? " bos" : "")); c.type = "button";
      c.appendChild(el("span", bos ? "+" : degerBicim(n, a[n], a), "d")); c.appendChild(el("span", etiket(n), "e"));
      c.onclick = function () { bDuzenle(n); }; iz.appendChild(c);
    });
    bt.appendChild(iz);
    // 4. ozellikler: secili olanlar, oneriler (video / konusma), secilmeyen basliklar
    if (S.ozGruplar) {
      // oneriler: once videoda gorulenler, sonra konusmadan cikanlar; en fazla 6, kalani "Tumu" listesinde
      var sec = Object.keys(S.ozSecili || {}), on = Object.keys(S.ozGor || {}).concat(Object.keys(S.ozOneri || {}))
        .filter(function (x, i, l) { return l.indexOf(x) === i && !S.ozSecili[x]; });
      var onFazla = Math.max(0, on.length - 6); on = on.slice(0, 6);
      var tum = el("button", T("Tümü", "All"), "b-metin-d"); tum.type = "button"; tum.onclick = function () { bOzSayfa(); };
      var bo = bBolum(k, T("Özellikler", "Features"), tum), cp = el("div", "", "b-cipler");
      sec.forEach(function (x) { var c = el("button", ozAd(x), "b-cip secili"); c.type = "button"; c.title = T("Kaldırmak için dokunun", "Tap to remove"); c.onclick = function () { bOzDegis(x, false); }; cp.appendChild(c); });
      on.forEach(function (x) {
        var c = el("button", "", "b-cip oneri"); c.type = "button"; c.appendChild(el("span", "+ " + ozAd(x)));
        if (S.ozGor[x]) c.appendChild(el("small", T("videoda", "in video"))); c.onclick = function () { bOzDegis(x, true); }; cp.appendChild(c);
      });
      if (onFazla) { var dh = el("button", T(onFazla + " öneri daha", onFazla + " more tips"), "b-metin-d b-daha"); dh.type = "button"; dh.onclick = function () { bOzSayfa(); }; cp.appendChild(dh); }
      if (!sec.length && !on.length) cp.appendChild(el("span", T("Henüz özellik seçilmedi.", "No features chosen yet."), "b-sessiz"));
      bo.appendChild(cp);
      var eg = ozEksikGruplar();
      if (eg.length) {
        var es = el("div", "", "b-eksik-grup"); es.appendChild(el("span", T("Seçim yok:", "Nothing chosen:")));
        eg.forEach(function (g) { var x = el("button", T(GRUP_AD[g][0], GRUP_AD[g][1]), "b-metin-d"); x.type = "button"; x.onclick = function () { bOzSayfa(g); }; es.appendChild(x); });
        bo.appendChild(es);
      }
    }
    // 5. ilan metni
    var aci = $("b-aciklama"); aci.textContent = "";
    var bm = bBolum(aci, T("İlan metni", "Listing text"), t ? el("span", T("Müşteri bunu görür", "The customer sees this"), "b-bolum-not") : null);
    if (t && t.sizinti) {
      var sz = el("div", "", "b-uyari kirmizi"), sm = el("div", "", "b-uyari-m");
      sz.appendChild(el("span", "", "b-uyari-im"));
      sm.appendChild(el("strong", redCevir("ic bilgi ilana sizdi: " + (t.sizinti_sebep || "")).replace(/^[^:]+: /, "").replace(/^./, function (c) { return c.toLocaleUpperCase(DIL === "tr" ? "tr-TR" : "en-GB"); })));
      sm.appendChild(el("span", t.sizinti_ifade ? T("İşaretli ifade müşteriye gitmemeli: “", "The highlighted phrase must not reach the customer: “") + t.sizinti_ifade + "”" : T("Denetim hangi ifade olduğunu söylemiyor.", "The check does not say which phrase.")));
      var ey = el("div", "", "b-uyari-ey");
      var y1 = el("button", T("Yeniden yaz", "Rewrite"), "b-d ana"); y1.type = "button"; y1.onclick = function () { taslakGetir(true); };
      var y2 = el("button", T("Kendim düzelteyim", "I'll fix it"), "b-d"); y2.type = "button"; y2.onclick = function () { var g = $("b-duz-girdi"); g.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(function () { g.focus(); }, 300); };
      var y3 = el("button", T("Yanlış alarm", "False alarm"), "b-metin-d"); y3.type = "button"; y3.onclick = itirazSor;
      ey.appendChild(y1); ey.appendChild(y2); ey.appendChild(y3); sm.appendChild(ey);
      sz.appendChild(sm); bm.appendChild(sz);
    }
    else if (t && S.taslakEski) {
      var es2 = el("div", "", "b-uyari sari"), em = el("div", "", "b-uyari-m"); es2.appendChild(el("span", "", "b-uyari-im"));
      em.appendChild(el("strong", T("Bilgiler değişti", "Details changed"))); em.appendChild(el("span", T("Metin eski bilgilerle yazılmış.", "The text was written from the old details.")));
      es2.appendChild(em); var gu = el("button", T("Güncelle", "Update"), "b-d"); gu.type = "button"; gu.onclick = function () { taslakGetir(false); }; es2.appendChild(gu);
      bm.appendChild(es2);
    }
    var mt = el("div", "", "b-metin" + (t && S.taslakEski ? " eski" : ""));
    if (t) {
      if (t.h2) mt.appendChild(isaretle(el("h3"), t.h2));
      (t.paragraflar || []).forEach(function (p) { if (p) mt.appendChild(isaretle(el("p"), p)); });
      if ((t.one_cikan || []).length) { var ul = el("ul"); t.one_cikan.forEach(function (x) { ul.appendChild(isaretle(el("li"), x)); }); mt.appendChild(ul); }
    } else {
      ["", "", "kisa"].forEach(function (x) { mt.appendChild(el("div", "", "b-iskelet " + x)); });
      var ol = el("button", T("Metni oluştur", "Create the text"), "b-d"); ol.type = "button"; ol.onclick = function () { taslakGetir(false); }; mt.appendChild(ol);
    }
    bm.appendChild(mt);
    $("b-duz").classList.toggle("gizli", !t);
    bCubukCiz(d);
  }
  // Alt cubuk: ne kaldi (solda), siradaki tek is (sagda). Ilerleme ince cizgi olarak ustte.
  function bCubukCiz(d) {
    var b = $("b-bar-ana"), bas = $("b-bar-bas"), alt = $("b-bar-alt"), cb = $("b-bar");
    if (b.disabled && b.dataset.gonderiyor) return;
    cb.style.setProperty("--oran", d.oran);
    var n = d.ek.length + (d.fotoEksik ? 1 : 0), tur = "";
    if (n) {
      bas.textContent = T(n + " şey eksik", n + (n > 1 ? " things missing" : " thing missing"));
      alt.textContent = d.ek.map(function (x) { return x === "fiyat" ? T("Fiyat", "Price") : etiket(x); }).concat(d.fotoEksik ? [T("Fotoğraf", "Photos")] : []).join(", ");
      var ilk = d.ek[0];
      b.textContent = ilk ? T("Sıradaki: ", "Next: ") + (ilk === "fiyat" ? T("Fiyat", "Price") : etiket(ilk)) : T("Fotoğraf ekle", "Add photos");
      b.onclick = function () { if (ilk) bDuzenle(ilk); else devamEt({ gezi_id: S.gid }); }; tur = "eksik";
    } else if (d.yok) {
      bas.textContent = T("Bilgiler tamam", "Details complete"); alt.textContent = T("İlan metni bekleniyor", "Waiting for the listing text");
      b.textContent = T("Metni oluştur", "Create the text"); b.onclick = function () { taslakGetir(false); }; tur = "eksik";
    } else if (d.sizinti) {
      bas.textContent = T("Metinde iç bilgi var", "Internal info in the text"); alt.textContent = T("Göndermeden önce çıkarın", "Remove it before sending");
      b.textContent = T("Göster", "Show"); b.onclick = function () { $("b-aciklama").scrollIntoView({ behavior: "smooth", block: "start" }); }; tur = "sizinti";
    } else if (d.eski) {
      bas.textContent = T("Bilgiler değişti", "Details changed"); alt.textContent = T("Metni yeni bilgilerle yazalım", "Rewrite the text with the new details");
      b.textContent = T("Metni güncelle", "Update the text"); b.onclick = function () { taslakGetir(false); }; tur = "eksik";
    } else {
      bas.textContent = T("Gönderime hazır", "Ready to send");
      alt.textContent = S.foto < S.altSinir ? T(S.foto + " fotoğraf · " + S.altSinir + " önerilir", S.foto + " photos · " + S.altSinir + " recommended") : T("Ofis onayından sonra yayına çıkar", "Goes live after office approval");
      b.textContent = T("Gönder", "Send"); b.onclick = function () { gonderBas(false); }; tur = "hazir";
    }
    cb.className = tur;
  }

  // ---- alttan acilan sayfa (duzenleyici, ozellikler)
  function bSayfaAc(baslik, icerik, sinif) {
    var p = $("b-sayfa"); $("b-sayfa-baslik").textContent = baslik;
    var k = $("b-sayfa-govde"); k.textContent = ""; k.appendChild(icerik);
    p.className = sinif || ""; p.classList.remove("gizli");
    void p.offsetWidth; p.classList.add("acik");
  }
  function bSayfaKapat() { var p = $("b-sayfa"); p.classList.remove("acik"); setTimeout(function () { if (!p.classList.contains("acik")) p.classList.add("gizli"); }, 220); }
  function bDuzenle(n) {
    if (n === "alt_tur") {
      var ma = el("div", "", "b-duzenle"), ha = el("div", "", "b-hata");
      ma.appendChild(el("p", T("Alt tür hangisi?", "Which subtype is it?"), "b-soru"));
      ma.appendChild(altTurSecici(function (v) {
        ha.textContent = "";
        bAlanYaz({ alt_tur: v }).then(function () { var s = bEksikAlanlar()[0]; if (s && s !== n) bDuzenle(s); else bSonEksik(); bCiz(); })
          .catch(function (e) { ha.textContent = T("Kaydedilemedi: ", "Could not save: ") + e.message; });
      }));
      ma.appendChild(ha);
      bSayfaAc(etiket(n), ma, "duzenle");
      return;
    }
    var a = S.alanlar || {}, m = el("div", "", "b-duzenle"), bos = bosMu(a[n]);
    var soru = n === "fiyat" ? T("Satış fiyatı nedir?", "What is the sale price?") : DIL === "tr" ? (S.soruMetin && S.soruMetin[n]) || etiket(n) : SORU_EN[n] || etiket(n);
    m.appendChild(el("p", soru, "b-soru"));
    var g = document.createElement("input"); g.type = "text"; g.id = "b-girdi"; g.setAttribute("enterkeyhint", "done"); g.autocomplete = "off";
    if (SAYI_ALAN[n]) g.inputMode = n === "kat" ? "text" : "numeric";
    g.placeholder = n === "fiyat" ? T("Örn. 250.000", "e.g. 250,000") : n === "kat" ? T("Zemin 0, bodrum -1", "Ground 0, basement -1") : SAYI_ALAN[n] ? T("Sayı", "Number") : etiket(n);
    g.value = bos ? "" : n === "fiyat" ? sayiBicim(a[n]) : String(a[n]);
    if (n === "fiyat") g.oninput = function () { var p = g.selectionStart, u = g.value.length; g.value = sayiBicim(g.value); try { g.setSelectionRange(p + g.value.length - u, p + g.value.length - u); } catch (e) {} };
    var sat = el("div", "", "b-girdi-sat"); sat.appendChild(g);
    var mk = el("button", "", "mik"); mk.type = "button"; mk.innerHTML = MIK; mk.dataset.soru = n; mk.setAttribute("aria-label", T("Sesle söyle", "Say it"));
    sat.appendChild(mk); m.appendChild(sat);
    var para = a.para_birimi || "";
    if (n === "fiyat") {
      var sg = el("div", "", "b-segment"); sg.setAttribute("role", "radiogroup");
      PARA.forEach(function (c) {
        var x = el("button", c, c === para ? "secili" : ""); x.type = "button"; x.setAttribute("role", "radio"); x.setAttribute("aria-checked", c === para);
        x.onclick = function () { para = c; [].slice.call(sg.children).forEach(function (y) { y.classList.toggle("secili", y === x); y.setAttribute("aria-checked", y === x); }); };
        sg.appendChild(x);
      });
      m.appendChild(sg);
    }
    if (["ulke", "il", "ilce"].indexOf(n) >= 0) {
      var kn = el("button", "", "b-d b-konum-al"); kn.type = "button"; kn.innerHTML = ikon("pin"); kn.appendChild(el("span", T("Telefonun konumundan doldur", "Fill in from the phone's location")));
      kn.onclick = function () { bSayfaKapat(); konumAl(alanSonucu); }; m.appendChild(kn);
    }
    var hata = el("div", "", "b-hata"); m.appendChild(hata);
    var digerEk = bEksikAlanlar().filter(function (x) { return x !== n; });
    var kd = el("button", digerEk.length ? T("Kaydet · sıradaki", "Save · next") : T("Kaydet", "Save"), "b-d ana b-kaydet"); kd.type = "button";
    m.appendChild(kd);
    function kaydet() {
      var v = !SAYI_ALAN[n] ? g.value.trim() : n === "kat" ? g.value.trim().replace(/[^\d-]|(?!^)-/g, "") : g.value.replace(/\D/g, "");
      if (v === "") { hata.textContent = T("Bir değer yazın ya da söyleyin.", "Type or say a value."); g.focus(); return; }
      if (n === "fiyat" && !para) { hata.textContent = T("Para birimini seçin.", "Choose the currency."); return; }
      var o = {}; o[n] = v; if (n === "fiyat") o.para_birimi = para;
      kd.disabled = true; hata.textContent = "";
      bAlanYaz(o).then(function () {
        var sonraki = bEksikAlanlar()[0];
        if (sonraki && sonraki !== n) bDuzenle(sonraki); else bSonEksik();
      }).catch(function (e) { hata.textContent = T("Kaydedilemedi: ", "Could not save: ") + e.message; kd.disabled = false; });
    }
    kd.onclick = kaydet;
    g.onkeydown = function (e) { if (e.key === "Enter") kaydet(); };
    mk.onclick = function () {
      kisaKayit(mk, function (b) {
        return govdeGonder("/api/gezi/" + S.gid + "/cevap?soru=" + encodeURIComponent(n), b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (d) {
            alanSonucu(d); var v = d && d.alanlar && d.alanlar[n];
            if (!bosMu(v)) { bildir(T("Anlaşılan: ", "Understood: ") + etiket(n) + " " + degerBicim(n, v, d.alanlar), "iyi"); var s2 = bEksikAlanlar()[0]; if (s2) bDuzenle(s2); else bSonEksik(); }
            else hata.textContent = T("Anlaşılamadı; yazarak girin.", "Not understood; type it in.");
          }).catch(function () { hata.textContent = T("Ses anlaşılamadı; yazarak girin.", "The voice was not understood; type it in."); });
      });
    };
    bSayfaAc(n === "fiyat" ? T("Satış fiyatı", "Sale price") : etiket(n), m, "duzenle");
    setTimeout(function () { try { g.focus({ preventScroll: true }); } catch (e) {} }, 250);
  }
  // Son eksik de girilince metin yeni bilgilerle kendiliginden yeniden yazilir: ajan "Metni guncelle" aramaz.
  function bSonEksik() {
    bSayfaKapat();
    if (S.taslak && S.taslakEski && !bEksikAlanlar().length) setTimeout(function () { taslakGetir(false).then(function () { if (S.taslak && !S.taslak.sizinti) bildir(T("Bilgiler tamam; ilan metni güncellendi.", "Details complete; the listing text was updated."), "iyi"); }); }, 250);
  }
  function bAlanYaz(o) {
    return json("/api/gezi/" + S.gid + "/alan", { alanlar: o }).then(function (r) {
      return r.json().then(function (d) { if (!r.ok) throw new Error(redCevir(d.hata) || r.status); return d; });
    }).then(alanSonucu);
  }
  // ozellikler: tek kaynak S.ozSecili; her degisiklik butun gruplariyla kaydedilir
  function bOzKaydet() {
    var u = ozUyelik(), secili = [];
    Object.keys(S.ozSecili || {}).forEach(function (a) { (u[a] || []).forEach(function (g) { secili.push({ grup: g, ad: a }); }); });
    return json("/api/gezi/" + S.gid + "/ozellik", { secili: secili }).catch(function () { bildir(T("Özellikler kaydedilemedi.", "Features could not be saved."), "kotu"); });
  }
  function bOzDegis(ad, acik) {
    if (acik) S.ozSecili[ad] = 1; else delete S.ozSecili[ad];
    if (S.taslak) S.taslakEski = true;
    bOzKaydet(); bCiz();
    if ($("b-oz-liste")) bOzListeCiz();
  }
  function bOzSayfa(grup) {
    var m = el("div", "", "b-ozler"), ara = document.createElement("input");
    ara.type = "search"; ara.id = "b-oz-ara"; ara.placeholder = T("Ara: havuz, deniz, asansör...", "Search: pool, sea, lift..."); ara.setAttribute("enterkeyhint", "search");
    ara.oninput = bOzListeCiz; m.appendChild(ara);
    var l = el("div", "", ""); l.id = "b-oz-liste"; m.appendChild(l);
    var bt = el("button", T("Bitti", "Done"), "b-d ana b-kaydet"); bt.type = "button"; bt.onclick = bSonEksik; m.appendChild(bt);
    bSayfaAc(T("Özellikler", "Features"), m, "ozler");
    bOzListeCiz();
    if (grup) setTimeout(function () { var h = document.querySelector('#b-oz-liste [data-grup="' + grup + '"]'); if (h) h.scrollIntoView({ block: "start", behavior: "smooth" }); }, 260);
  }
  function bOzListeCiz() {
    var l = $("b-oz-liste"); if (!l) return; l.textContent = "";
    var u = ozUyelik(), ara = ($("b-oz-ara").value || "").trim().toLocaleLowerCase("tr"), eg = ozEksikGruplar();
    (S.ozGruplar || []).forEach(function (g) {
      var adlar = g.adlar.filter(function (a) { return u[a][u[a].length - 1] === g.grup && (!ara || (ozAd(a) + " " + a).toLocaleLowerCase("tr").indexOf(ara) >= 0); });
      if (!adlar.length) return;
      var n = adlar.filter(function (a) { return S.ozSecili[a]; }).length;
      var h = el("div", "", "b-oz-grup" + (eg.indexOf(g.grup) >= 0 ? " bos" : "")); h.dataset.grup = g.grup;
      h.appendChild(el("span", T(GRUP_AD[g.grup][0], GRUP_AD[g.grup][1]))); h.appendChild(el("small", n ? String(n) : T("seçim yok", "none")));
      l.appendChild(h);
      var c = el("div", "", "b-cipler");
      adlar.forEach(function (a) {
        var x = el("button", ozAd(a), "b-cip" + (S.ozSecili[a] ? " secili" : S.ozOneri[a] || S.ozGor[a] ? " oneri" : "")); x.type = "button";
        x.setAttribute("aria-pressed", !!S.ozSecili[a]); x.onclick = function () { bOzDegis(a, !S.ozSecili[a]); };
        c.appendChild(x);
      });
      l.appendChild(c);
    });
    if (!l.firstChild) l.appendChild(el("p", T("Eşleşen özellik yok.", "No matching feature."), "b-sessiz"));
  }
  // ofis notu: adres ve not ayri kutular, dokunmadan kaydedilir
  function bNotDoldur() {
    var ad = $("b-adres"); if (ad && document.activeElement !== ad) ad.value = S.adres || "";
  }
  function bNotKaydet() {
    var adr = $("b-adres").value.trim(), not = $("b-ic").value.trim(), isler = [];
    if (adr && adr !== (S.adres || "")) isler.push(adresKaydet(adr));
    if (not !== (S.icSon || "") && not) isler.push(govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", not).then(function (r) { if (!r.ok) throw new Error(r.status); S.icSon = not; }));
    if (!isler.length) return;
    if (S.taslak) S.taslakEski = true;
    durumYaz("b-not-durum", T("Kaydediliyor...", "Saving..."));
    Promise.all(isler).then(function () { durumYaz("b-not-durum", T("Kaydedildi", "Saved"), "iyi"); bCiz(); })
      .catch(function () { durumYaz("b-not-durum", T("Kaydedilemedi.", "Could not save."), "kotu"); });
  }
  function bDuzeltGonder(kaynak) {
    var b = $("b-duz-gonder");
    b.disabled = true; durumYaz("b-duz-durum", T("Düzeltiyorum...", "Correcting..."));
    return govdeGonder("/api/gezi/" + S.gid + "/duzelt", kaynak).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (t) { $("b-duz-girdi").value = ""; durumYaz("b-duz-durum", ""); duzeltmeUygula(t); })
      .catch(function () { durumYaz("b-duz-durum", T("Düzeltme yapılamadı, yeniden deneyin.", "The correction failed; try again."), "kotu"); })
      .then(function () { b.disabled = false; });
  }
  $("b-sayfa-kapat").onclick = bSayfaKapat;
  $("b-sayfa").addEventListener("click", function (e) { if (e.target === this) bSayfaKapat(); });
  $("b-adres").onchange = bNotKaydet; $("b-ic").onchange = bNotKaydet;
  $("b-adres").onkeydown = function (e) { if (e.key === "Enter") $("b-adres").blur(); };
  $("b-adres-mik").onclick = function () { kisaKayit($("b-adres-mik"), function (b) { return adresKaydet(b, "b-not-durum").then(bNotDoldur); }); };
  $("b-ic-mik").onclick = function () {
    kisaKayit($("b-ic-mik"), function (b) {
      return govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
        var t = $("b-ic"); if (d.metin) t.value = (t.value ? t.value.replace(/\s+$/, "") + "\n" : "") + d.metin;
        S.icSon = t.value.trim(); if (S.taslak) S.taslakEski = true; durumYaz("b-not-durum", T("Kaydedildi", "Saved"), "iyi"); bCiz();
      }).catch(function () { durumYaz("b-not-durum", T("Ses anlaşılamadı; yazarak girin.", "The voice was not understood; type it in."), "kotu"); });
    });
  };
  [].slice.call(document.querySelectorAll("#b-not .b-hizli button")).forEach(function (c) {
    c.onclick = function () {
      var t = $("b-ic"), ek = DIL === "tr" ? c.dataset.ek : c.dataset.ekEn;
      t.value = (t.value.replace(/\s+$/, "") ? t.value.replace(/\s+$/, "") + "\n" : "") + ek; t.focus(); t.setSelectionRange(t.value.length, t.value.length);
    };
  });
  $("b-duz-gonder").onclick = function () { var m = $("b-duz-girdi").value.trim(); if (!m) return $("b-duz-girdi").focus(); bDuzeltGonder(m); };
  $("b-duz-girdi").addEventListener("keydown", function (e) { if (e.key === "Enter") $("b-duz-gonder").click(); });
  $("b-duz-mik").onclick = function () { kisaKayit($("b-duz-mik"), function (b) { return bDuzeltGonder(b); }); };

  // ---------------------------------------------------------------- baglantilar
  $("b-basla").onclick = basla;
  $("b-foto").onclick = function () { fotoCek(0); };
  $("b-konum").onclick = function () { konumAl(alanSonucu); };
  $("b-video").onclick = function () { if (S.vRec) S.vRec.stop(); else videoBaslat(); };
  $("b-bitir").onclick = function () { if (V() !== "c") bitirSor(); };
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
  $("not-adres").onchange = icKaydet;
  $("not-adres").onkeydown = function (e) { if (e.key === "Enter") $("not-adres").blur(); };
  $("b-not-adres-ses").onclick = function () { kisaKayit($("b-not-adres-ses"), function (b) { return adresKaydet(b, "ic-durum"); }); };
  [].slice.call(document.querySelectorAll(".hizli-not .cip")).forEach(function (c) {
    c.onclick = function () {
      var t = $("ic-metin"), ek = DIL === "tr" ? c.dataset.ek : c.dataset.ekEn;
      t.value = (t.value.replace(/\s+$/, "") ? t.value.replace(/\s+$/, "") + "\n" : "") + ek; t.focus(); t.setSelectionRange(t.value.length, t.value.length);
    };
  });
  $("oz-ara").oninput = function () { S.ozAra = $("oz-ara").value; ozelliklerCiz(); };
  $("b-taslak-olustur").onclick = function () { taslakGetir(false); };
  $("b-cekmece").onclick = function () { $("kayit-bilgi").classList.toggle("acik"); };
  $("b-ic-ses").onclick = function () {
    kisaKayit($("b-ic-ses"), function (b) {
      return govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
        var t = $("ic-metin"); if (d.metin) t.value = (t.value ? t.value.replace(/\s+$/, "") + "\n" : "") + d.metin;
        S.icSon = icParcala().not; durumYaz("ic-durum", T("Kaydedildi ✓", "Saved ✓"));
        if (d.metin) bildir(T("Nota eklendi: ", "Added to the note: ") + d.metin, "iyi");
        if (S.taslak) S.taslakEski = true;
      }).catch(function () { uyari(T("Ses anlaşılamadı; kutuya yazarak girin.", "The voice was not understood; type it into the box.")); });
    });
  };
  $("b-geri").onclick = function () { var i = ADIMLAR.indexOf(S.adim); if (i > 0) adimaGit(ADIMLAR[i - 1]); };
  $("b-ileri").onclick = function () { var i = ADIMLAR.indexOf(S.adim); if (i >= 0 && i < ADIMLAR.length - 1) adimaGit(ADIMLAR[i + 1]); };
  $("b-yeniden-yaz").onclick = function () { taslakGetir(true); };
  // Fotograf eksikse gezi yeniden acilir (sunucu /devam Bitir'den sonra da kabul eder); Bitir yeniden hesaplar.
  $("b-foto-ekle").onclick = function () { devamEt({ gezi_id: S.gid }); };
  // Duzeltme yalniz sesle (Bayram, 4 Ara 2026): yazi kutusu ve Duzelt dugmesi yok, mikrofon yeter.
  function duzeltmeUygula(t) {
    taslakCiz(t);
    var s0 = new Date(); durumYaz("duz-durum", (V() === "a" ? "" : "✓ ") + T("Düzeltme uygulandı (", "Correction applied (") + ("0" + s0.getHours()).slice(-2) + ":" + ("0" + s0.getMinutes()).slice(-2) + ")", V() === "a" ? "iyi" : "");
    bildir(t.sizinti ? T("İlan güncellendi, ama sızıntı uyarısı sürüyor.", "Listing updated, but the leak warning remains.") : T("İlan güncellendi.", "Listing updated."), t.sizinti ? "kotu" : "iyi");
  }
  // PROTO: kucuk bir duzeltme ya da gurultulu ortam icin yazarak duzeltme.
  $("b-duz-yaz").onclick = function () {
    var m = $("duz-metin").value.trim(), b = $("b-duz-yaz");
    if (!m) { $("duz-metin").focus(); return; }
    b.disabled = true; durumYaz("duz-durum", T("Düzeltiyorum...", "Correcting..."));
    govdeGonder("/api/gezi/" + S.gid + "/duzelt", m).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (t) { $("duz-metin").value = ""; duzeltmeUygula(t); })
      .catch(function () { durumYaz("duz-durum", T("Düzeltme başarısız, yeniden deneyin.", "Correction failed; try again."), "kotu"); })
      .then(function () { b.disabled = false; });
  };
  $("duz-metin").addEventListener("keydown", function (e) { if (e.key === "Enter") $("b-duz-yaz").click(); });
  $("b-duz-ses").onclick = function () {
    if (!$("b-duz-ses")._k) durumYaz("duz-durum", T("Dinliyorum; bitince mikrofona yeniden basın.", "Listening; press the microphone again when you are done."));
    kisaKayit($("b-duz-ses"), function (b) {
      durumYaz("duz-durum", T("Düzeltiyorum...", "Correcting..."));
      return govdeGonder("/api/gezi/" + S.gid + "/duzelt", b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(duzeltmeUygula)
        .catch(function () {
          durumYaz("duz-durum", T("Düzeltme başarısız. Mikrofona basıp yeniden söyleyin.", "Correction failed. Press the microphone and say it again."), "kotu");
          bildir(T("Düzeltme yapılamadı. Mikrofona basıp yeniden söyleyin.", "The correction could not be applied. Press the microphone and say it again."), "kotu");
        });
    });
  };
  [].slice.call(document.querySelectorAll("button.mik")).forEach(function (b) { b.innerHTML = MIK; });
  $("b-gonder").onclick = function () { gonderBas(false); };
  // Sunucunun red ve hata metni makine metnidir (ASCII Turkce); ekranda iki dilde duzgun yazilir, alan adlari etiketlenir.
  function redCevir(r) {
    r = String(r || ""); var m;
    if (r === "taslak yok") return T("Henüz taslak yok.", "No draft yet.");
    if ((m = /^ic bilgi ilana sizdi: (.*)$/.exec(r))) {
      var SEB = { "acik adres ilana sizdi: kapi numarasi": ["kapı numarası ilan metninde", "the door number is in the listing text"],
        "acik adres ilana sizdi: ic kapi numarasi": ["daire (iç kapı) numarası ilan metninde", "the flat number is in the listing text"],
        "acik adres ilana sizdi: bina adi": ["bina adı ilan metninde", "the building name is in the listing text"],
        "acik adres ilana sizdi: sokak adi": ["sokak adı ilan metninde", "the street name is in the listing text"],
        "ic bilgideki bir sayi ilanda": ["Ofis notundaki bir sayı ilan metninde", "a number from the office note is in the listing text"],
        "ic bilgideki bir ozel ad ilanda": ["Ofis notundaki bir ad ilan metninde", "a name from the office note is in the listing text"],
        "ic bilgideki bir ifade ilanda": ["Ofis notundaki bir cümle ilan metninde", "a phrase from the office note is in the listing text"] };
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
  // PROTO: mulk turu acilir liste yerine dokunulan kutular (gizli <select> app.js icin kalir).
  var TUR_IKON = { "Villa": "villa", "Dükkan": "dukkan", "Penthouse": "penthouse", "Müstakil Ev": "ev" };
  Object.keys(TURLER).forEach(function (k) { TUR_IKON[k] = TURLER[k].ik; });
  function turSecenek() { return [].slice.call($("tur").options).filter(function (o) { return o.value; }); }
  function turSec(v) { if ($("tur").value !== v) S.altTur = null; $("tur").value = v; uyari(""); turKutuCiz(); }
  // Ana tur secilince altinda alt turler: istege bagli, tek secim, ikinci dokunus kaldirir. Satir sarar (yana kaydirma yok).
  function altTurCiz(k, onSecim) {
    k.textContent = ""; var ana = TURLER[$("tur").value];
    k.classList.toggle("gizli", !ana); if (!ana) return;
    var bas = el("p", "", "alt-tur-bas"); bas.id = k.id ? k.id + "-bas" : "alt-tur-bas-c";
    bas.appendChild(el("span", T("Alt tür", "Subtype"))); bas.appendChild(el("span", T("şimdi ya da göndermeden önce", "now or before sending"), "alt-tur-istege")); k.appendChild(bas);
    var l = el("div", "", "alt-tur-liste"); l.setAttribute("role", "group"); l.setAttribute("aria-labelledby", bas.id);
    ana.alt.forEach(function (a) {
      var sec = S.altTur === a[0], b = el("button", T(a[0], a[1]), "alt-tur" + (sec ? " secili" : "")); b.type = "button";
      b.setAttribute("aria-pressed", sec); b.dataset.odak = "alt-" + a[0];
      b.onclick = function () { S.altTur = sec ? null : a[0]; if (onSecim) onSecim(); else altTurCiz(k); var x = k.querySelector('[data-odak="alt-' + a[0] + '"]'); if (x) x.focus(); };
      l.appendChild(b);
    });
    k.appendChild(l);
  }
  // Gonderim oncesi alt tur sorusu (A, B, C): tek dokunusla secilir ve hemen kaydedilir.
  function altTurSecici(onSec) {
    var ana = TURLER[S.tur || $("tur").value], l = el("div", "", "alt-tur-liste alt-tur-soru"); l.setAttribute("role", "radiogroup");
    if (!ana) return l;
    ana.alt.forEach(function (a) {
      var sec = S.altTur === a[0], b = el("button", T(a[0], a[1]), "alt-tur" + (sec ? " secili" : "")); b.type = "button";
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", sec); b.dataset.alt = a[0];
      b.onclick = function () {
        [].forEach.call(l.children, function (x) { x.classList.toggle("secili", x === b); x.setAttribute("aria-checked", x === b); });
        onSec(a[0], b);
      };
      l.appendChild(b);
    });
    return l;
  }
  function turKutuCiz() {
    var k = $("tur-kutular"); if (!k) return; k.textContent = "";
    if ($("alt-turler")) altTurCiz($("alt-turler"));
    turSecenek().forEach(function (o) {
      var sec = o.value === $("tur").value, b = el("button", "", "tur-kutu" + (sec ? " secili" : ""));
      b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", sec);
      var i = el("span", "", "ti"); i.innerHTML = ikon(TUR_IKON[o.value]); b.appendChild(i); b.appendChild(el("span", T(o.value, TUR_EN[o.value] || o.value), "tad"));
      b.onclick = function () { turSec(o.value); };
      k.appendChild(b);
    });
  }
  // ---------------------------------------------------------------- PROTO C · SIRADAKI IS (10 Ara 2026)
  // Ekran her an TEK isi gosterir. Gezide: tam ekran kamera, henuz soylenmeyenler, "Duydum · Geri al".
  // Bitir'e basilinca siradaki is HEMEN acilir: yukleme ve okuma surerken ajan eksikleri tek tek cevaplar.
  // Ustte kunye (genelden ozele), ortada o anki is karti, altta tek ana dugme. Gonder yalniz ilan kartinda.
  // Motorun fonksiyonlari aynen kullanilir (bAlanYaz, bOzKaydet, adresKaydet, govdeGonder, taslakGetir, gonderBas,
  // itirazSor, kisaKayit, devamEt, bitir); C yalniz ekrani cizer.
  var CI = (function () {
    var s = function (d, ek) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"' + (ek || "") + ">" + d + "</svg>"; };
    return {
      tik: s('<path d="M5 12.5l4.5 4.5L19 7.5"/>', ' stroke-width="2.4"'),
      kilit: s('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'),
      kamera: s('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>'),
      pin: s('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
      agYok: s('<path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.6-2.6M14.6 10.5A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4-2.4M10.8 6a15 15 0 0 1 11.2 3.5"/><circle cx="12" cy="19.6" r=".8" fill="currentColor"/>'),
      kalem: s('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
      ok: s('<path d="M5 12h14M13 6l6 6-6 6"/>'),
      dikkat: s('<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.4v.1"/>'),
      saat: s('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
      yenile: s('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>'),
      gonder: s('<path d="M4.5 12L20 4.5 15 20l-3-6.5z"/><path d="M12 13.5l8-9"/>'),
      ara: s('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
      kapat: s('<path d="M6 6l12 12M18 6L6 18"/>'),
      arti: s('<path d="M12 5v14M5 12h14"/>'),
      kulak: s('<path d="M7 9.5a5 5 0 0 1 10 0c0 3.2-3 4-3 7a2.8 2.8 0 0 1-5.3 1.3"/><path d="M10 9.8a2 2 0 0 1 4 0"/>'),
      liste: s('<path d="M9.5 6.5h10M9.5 12h10M9.5 17.5h10"/><path d="M4.5 6.5h.1M4.5 12h.1M4.5 17.5h.1" stroke-width="2.8"/>'),
      belge: s('<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>'),
      geri: s('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>')
    };
  })();
  var C_SORU = { ulke: "Mülk hangi ülkede?", il: "Hangi ilde?", ilce: "Hangi ilçede?", fiyat: "Satış fiyatı ne kadar?", oda: "Kaç oda var?",
    banyo: "Kaç banyo var?", brut_m2: "Brüt alan kaç metrekare?", arsa_m2: "Arsa kaç metrekare?", binadaki_daire_sayisi: "Binada kaç daire var?",
    bina_kat_sayisi: "Bina kaç katlı?", kat: "Mülk kaçıncı katta?" };
  var C_SORU_EN = { fiyat: "What is the sale price?", oda: "How many rooms?", brut_m2: "What is the gross area in m²?", arsa_m2: "What is the plot size in m²?" };
  var C_KONUM = ["ulke", "il", "ilce", "mahalle"];
  DINLE_AD["c-mik-adres"] = ["Adres", "Address"]; DINLE_AD["c-mik-not"] = ["Not", "Note"]; DINLE_AD["c-mik-duz"] = ["Düzeltme", "Correction"];
  S.cBitti = []; S.cAtla = {}; S.cGirdi = {}; S.cOzAcik = {}; S.cYeni = []; S.cTaslakNo = 0;

  function cIk(ad) { var s = el("span", "", "c-ik"); s.innerHTML = CI[ad] || ""; return s; }
  function cDug(metin, sinif, ikonAd, fn) {
    var b = el("button", "", sinif || ""); b.type = "button";
    if (ikonAd) b.appendChild(cIk(ikonAd));
    if (metin) b.appendChild(el("span", metin, "etk"));
    if (fn) b.onclick = fn;
    return b;
  }
  function cAzalt() { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function cTitre(d) { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(d); } catch (e) {} } }
  function cSira(x, y) { var i = ALAN_SIRA.indexOf(x), j = ALAN_SIRA.indexOf(y); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); }
  function cDurum(id, m, tur) { var e = $(id); if (e) durumYaz(id, m, tur); }
  function cYenile(kap, imza, fn) { if (kap.dataset.imza === imza) return false; kap.dataset.imza = imza; fn(); return true; }

  // Eksik zorunlu bilgiler: Bitir'den once gezi yoklamasindan (eksik_zorunlu), sonra sunucunun kalan sorularindan;
  // her iki durumda da yazilmis alan eksik sayilmaz. Fiyat ve para birimi tek is.
  function cEksik() {
    var al = S.alanlar || {}, kaynak = (S.cBitirDurum === "bitti" || S.cKalanTaze) ? (S.kalan || []) : (S.ceEksik || []), l = [];
    kaynak.forEach(function (x) {
      if (!bosMu(al[x])) return;
      var id = x === "para_birimi" ? "fiyat" : x; if (l.indexOf(id) < 0) l.push(id);
    });
    return l.sort(cSira);
  }
  function cFotoEksik() { return S.foto < (S.fotoZorunlu || 5); }
  function cSiradaki() {
    var e = cEksik().filter(function (x) { return !S.cAtla[x]; });
    if (e.length) return e[0];
    if (S.cBitirDurum === "bitti" && cFotoEksik() && !S.cAtla.foto) return "foto";
    return "ilan";
  }
  function cAktif() {
    var o = S.cOdak;
    if (o === "foto" && !(S.cBitirDurum === "bitti" && cFotoEksik())) o = null;
    if (o && ["oz", "not", "duyulan", "ilan", "foto"].indexOf(o) >= 0) return o;
    if (o && cEksik().indexOf(o) >= 0) return o;
    return cSiradaki();
  }
  function cHazir() { return !cEksik().length && !cFotoEksik() && !!S.taslak && !S.taslak.sizinti && !S.taslakEski; }
  function cAlanYaz(o) {
    S.cSessiz = (S.cSessiz || 0) + 1;
    var bit = function () { S.cSessiz--; };
    return bAlanYaz(o).then(function () { S.cKalanTaze = true; bit(); }, function (e) { bit(); throw e; });
  }
  function cOnce(id) { var al = S.alanlar || {}, o = {}; o[id] = bosMu(al[id]) ? null : al[id]; if (id === "fiyat") o.para_birimi = al.para_birimi || null; return o; }
  function cDeger(id, ham) {
    ham = String(ham || "").trim();
    return !SAYI_ALAN[id] ? ham : id === "kat" ? ham.replace(/[^\d-]|(?!^)-/g, "") : ham.replace(/\D/g, "");
  }
  // "Anlasildi" + Geri al: yazilan da soylenen de kaydedilir, ne kaydedildigi soylenir, onceki deger geri gelir.
  function cAnlasildi(id, once, sesle) {
    if (S.cBitti.indexOf(id) < 0) S.cBitti.push(id);
    var al = S.alanlar || {};
    bildir((sesle ? T("Anlaşıldı: ", "Understood: ") : T("Kaydedildi: ", "Saved: ")) + etiket(id) + " " + degerBicim(id, al[id], al), "iyi",
      { ad: T("Geri al", "Undo"), fn: function () {
        cAlanYaz(once).then(function () { if (bosMu(once[id])) S.cBitti = S.cBitti.filter(function (x) { return x !== id; }); S.cOdak = id; cCiz(); })
          .catch(function () { bildir(T("Geri alınamadı.", "Could not undo."), "kotu"); });
      } });
    cTitre(15);
  }
  function cGit(odak) {
    var a = document.activeElement; if (a && a.blur && a !== document.body) a.blur();
    if (odak) { delete S.cAtla[odak]; }
    S.cOdak = odak; S.cDuzenle = null; S.cHata = null;
    cCiz(); kaydirBasa();
    var h = document.querySelector("#c-kart h2"); if (h) { h.setAttribute("tabindex", "-1"); try { h.focus({ preventScroll: true }); } catch (e) {} }
  }

  // ---------------------------------------------------------------- C: ekran secimi
  function cKur() {
    if ($("e-c-is")) return;
    var sy = $("sayfa");
    [["c-giris", "Yeni gezi", "New visit"], ["c-is", "Sıradaki iş", "Next task"], ["c-sonuc", "Sonuç", "Result"]].forEach(function (x) {
      var s = el("section", "", "gizli c-yalniz c-ekran"); s.id = "e-" + x[0]; s.setAttribute("aria-label", x[1]); s.dataset.enAria = x[2]; sy.appendChild(s);
    });
    var is = $("e-c-is");
    var sr = el("div", "", "c-serit gizli"); sr.id = "c-serit"; sr.setAttribute("role", "status"); sr.setAttribute("aria-live", "polite"); is.appendChild(sr);
    var ku = el("nav", "", "c-kunye"); ku.id = "c-kunye"; ku.setAttribute("aria-label", "Künye"); ku.dataset.enAria = "Checklist"; is.appendChild(ku);
    var ka = el("div", "", "c-kart"); ka.id = "c-kart"; is.appendChild(ka);
    var dok = el("div", "", "gizli c-yalniz c-dok"); dok.id = "c-dok";
    var ik = el("button", "", "c-ikinci gizli"); ik.id = "c-ikinci"; ik.type = "button";
    var an = el("button", "", "c-ana"); an.id = "c-ana"; an.type = "button";
    dok.appendChild(ik); dok.appendChild(an); $("uygulama").appendChild(dok);
    // gezi ekrani: sure, yenile, panel
    var e = $("e-kayit"), hud = e.querySelector(".hud.ust");
    var su = el("span", "", "rozet c-yalniz c-sure"); su.id = "c-sure"; su.setAttribute("role", "timer");
    su.appendChild(el("span", "", "c-kayit-nokta")); su.appendChild(el("span", "0:00", "c-sure-m")); hud.insertBefore(su, hud.firstChild);
    var yn = cDug("", "c-yalniz c-hud-d", "yenile", function () { $("b-yenile").click(); }); yn.id = "c-hud-yenile"; hud.appendChild(yn);
    var p = el("div", "", "c-yalniz c-gezi"); p.id = "c-gezi"; e.appendChild(p);
    cBitirKur();
  }
  function cEkran(ad) {
    cKur();
    if (S.gonderildi && ADIMLAR.indexOf(ad) >= 0) ad = "sonuc";
    var hedef = ad === "baslangic" ? "c-giris" : ad === "kayit" ? "kayit" : ad === "sonuc" ? "c-sonuc" : "c-is";
    ["kayit", "c-giris", "c-is", "c-sonuc"].forEach(function (e) { $("e-" + e).classList.toggle("gizli", e !== hedef); });
    var degisti = S.adim !== ad;
    S.adim = ad;
    if (ad === "ozellik") S.cOdak = "oz"; else if (ad === "not") S.cOdak = "not"; else if (ad === "taslak") S.cOdak = "ilan";
    document.documentElement.setAttribute("data-ekran", hedef);
    document.documentElement.toggleAttribute("data-gonderildi", !!S.gonderildi);
    cCiz();
    if (degisti) kaydirBasa();
  }
  function cCiz() {
    if (V() !== "c" || S.cCiziyor) return;
    cKur();
    S.cCiziyor = true;
    try {
      var h = document.documentElement.getAttribute("data-ekran");
      if (h === "c-giris") cGirisCiz();
      else if (h === "kayit") cGeziCiz();
      else if (h === "c-is") cIsCiz();
      else if (h === "c-sonuc") cSonucCiz();
      cDokCiz(h);
    } finally { S.cCiziyor = false; }
  }
  // Alt dugmeler kalicidir (gonderBas "c-ana"yi kilitler); icerik yalniz degisince yenilenir.
  function cDokCiz(h) {
    var d = $("c-dok"), ana = $("c-ana"), ik = $("c-ikinci");
    var gorunur = (h === "c-giris" || h === "c-is" || h === "c-sonuc") && !!S.cDok;
    d.classList.toggle("gizli", !gorunur);
    if (!gorunur) return;
    var a = S.cDok.ana, i = S.cDok.ikinci;
    var mesgul = ana.dataset.gonderiyor || [].some.call(ana.querySelectorAll(".c-mik-i"), function (x) { return x._k || x.classList.contains("bekliyor"); });
    if (!mesgul) {
      var imza = [DIL, a.metin, a.ikon, a.mik, !!a.kapali, a.sinif].join("|");
      if (ana.dataset.imza !== imza) {
        ana.dataset.imza = imza; ana.textContent = ""; ana.className = "c-ana" + (a.sinif ? " " + a.sinif : "");
        if (a.mik) {
          var sp = el("span", "", "c-mik-i"); sp.innerHTML = MIK; sp.dataset.soru = a.mik; ana.appendChild(sp);
          ana.appendChild(el("span", a.metin, "etk c-etk-bos"));
          ana.appendChild(el("span", T("Bitti", "Done"), "c-etk-kayit"));
          ana.appendChild(el("span", T("Anlaşılıyor…", "Understanding…"), "c-etk-bekle"));
        } else { if (a.ikon) ana.appendChild(cIk(a.ikon)); ana.appendChild(el("span", a.metin, "etk")); }
      }
      ana.onclick = a.mik ? function () { a.fn(ana.querySelector(".c-mik-i")); } : a.fn;
      ana.disabled = !!a.kapali;
    }
    ik.classList.toggle("gizli", !i);
    if (i) {
      var im2 = [DIL, i.metin, i.ikon].join("|");
      if (ik.dataset.imza !== im2) { ik.dataset.imza = im2; ik.textContent = ""; if (i.ikon) ik.appendChild(cIk(i.ikon)); ik.appendChild(el("span", i.metin, "etk")); }
      ik.onclick = i.fn;
    }
  }

  // ---------------------------------------------------------------- C: baslangic
  function cGirisCiz() {
    var k = $("e-c-giris"), devam = !$("k-devam").classList.contains("gizli"), tur = $("tur").value;
    var bekle = $("b-basla").disabled, dbekle = $("b-devam").disabled, ae = !$("ana-ekran").classList.contains("gizli");
    S.cDok = devam ? { ana: { metin: dbekle ? T("Kamera açılıyor…", "Opening the camera…") : T("Kaldığı yerden devam", "Continue where you left off"), ikon: "kamera", kapali: dbekle, fn: function () { $("b-devam").click(); } },
                       ikinci: { metin: T("Yeni gezi", "New visit"), fn: function () { $("b-yeni").click(); } } }
                   : { ana: { metin: bekle ? T("Kamera açılıyor…", "Opening the camera…") : (tur ? T("Geziyi başlat · ", "Start the visit · ") + turAd(tur, S.altTur) : T("Geziyi başlat", "Start the visit")), ikon: "kamera", kapali: bekle, fn: function () { basla(); } } };
    cYenile(k, [DIL, devam, $("devam-bilgi").textContent, tur, S.altTur, ae, $("b-ana-ekran").classList.contains("gizli")].join("|"), function () {
      var odak = document.activeElement && k.contains(document.activeElement) && document.activeElement.dataset.odak;
      k.textContent = "";
      var bas = el("div", "", "c-giris-bas");
      bas.appendChild(el("h1", T("Bir gezi, bir ilan.", "One visit, one listing.")));
      bas.appendChild(el("p", T("Kamera açıkken odaları dolaşın, bilgileri yüksek sesle söyleyin. Bitirince eksik kalanı tek tek sorarız.",
        "Walk through the rooms with the camera on and say the details out loud. When you finish, we ask for whatever is missing, one at a time.")));
      k.appendChild(bas);
      if (devam) {
        var dk = el("section", "", "c-devam"); dk.setAttribute("aria-labelledby", "c-devam-bas");
        var di = el("span", "", "c-devam-ik"); di.innerHTML = CI.saat; dk.appendChild(di);
        var y = el("div"), h = el("h2", T("Yarım kalan gezi", "Unfinished visit")); h.id = "c-devam-bas"; y.appendChild(h);
        var ag = S.cAcikGezi;
        if (ag) {
          y.appendChild(el("p", turAd(ag.tur, ag.alt) + T(" · " + ag.saat + " başladı · " + ag.foto + " / " + ag.sinir + " fotoğraf", " · started " + ag.saat + " · " + ag.foto + " / " + ag.sinir + " photos")));
          if (ag.adres) y.appendChild(el("p", cAdresSira(ag.adres), "c-devam-adres"));
        } else y.appendChild(el("p", $("devam-bilgi").textContent));
        y.appendChild(el("p", T("Kayıt kaldığı yerden sürer; çekilen fotoğraflar ve söylenenler korunur.", "Recording picks up where it stopped; photos and everything said are kept."), "c-ipucu"));
        dk.appendChild(y); k.appendChild(dk);
      }
      var tl = el("h2", devam ? T("Ya da yeni gezi: mülk türü", "Or a new visit: property type") : T("Mülk türü", "Property type"), "c-bolum-bas"); tl.id = "c-tur-bas"; k.appendChild(tl);
      var g = el("div", "", "c-turler"); g.setAttribute("role", "radiogroup"); g.setAttribute("aria-labelledby", "c-tur-bas");
      turSecenek().forEach(function (o) {
        var sec = o.value === tur, b = el("button", "", "c-tur" + (sec ? " secili" : "")); b.type = "button";
        b.setAttribute("role", "radio"); b.setAttribute("aria-checked", sec); b.dataset.odak = "tur-" + o.value; b.tabIndex = sec ? 0 : -1;
        var i = el("span", "", "c-tur-ik"); i.innerHTML = ikon(TUR_IKON[o.value]); b.appendChild(i); b.appendChild(el("span", T(o.value, TUR_EN[o.value] || o.value), "c-tur-ad"));
        b.onclick = function () { turSec(o.value); if (devam) $("b-yeni").click(); cCiz(); var x = k.querySelector('[data-odak="tur-' + o.value + '"]'); if (x) x.focus(); };
        b.onkeydown = function (e) {
          var l = turSecenek(), j = l.indexOf(o), n = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
          if (!n) return; e.preventDefault(); turSec(l[(j + n + l.length) % l.length].value); cCiz();
          var x = k.querySelector('[data-odak="tur-' + $("tur").value + '"]'); if (x) x.focus();
        };
        g.appendChild(b);
      });
      k.appendChild(g);
      var at = el("div", "", "c-alt-turler"); altTurCiz(at, function () { cCiz(); }); k.appendChild(at);
      var ol = el("ol", "", "c-nasil");
      [[T("Gezin, söyleyin", "Walk and talk"), T("Fiyat, oda, metrekare, kat: duyduğumuz an ekranda belirir.", "Price, rooms, size, floor: it shows on screen the moment we hear it.")],
       [T("En az 5 fotoğraf", "At least 5 photos"), T("20 önerilir; dikey de olur.", "20 recommended; upright is fine.")],
       [T("Eksikleri cevaplayın", "Answer what is missing"), T("Yükleme sürerken tek tek sorarız, sonra ilanı görüp gönderirsiniz.", "One at a time while the upload runs; then you check the listing and send it.")]].forEach(function (x, j) {
        var li = el("li"); li.appendChild(el("span", String(j + 1), "c-nasil-no")); var y = el("div"); y.appendChild(el("strong", x[0])); y.appendChild(el("span", x[1])); li.appendChild(y); ol.appendChild(li);
      });
      k.appendChild(ol);
      k.appendChild(el("p", T("Başlayınca kamera, mikrofon ve konum izni istenir; bir kez vermeniz yeter.", "Starting asks for camera, microphone and location permission; once is enough."), "c-ipucu c-izin-not"));
      if (ae) {
        var a = el("div", "", "c-ana-ekran"); a.appendChild(el("strong", T("Ana ekrana ekleyin", "Add it to your home screen"))); a.appendChild(el("p", $("ana-ekran-metin").textContent));
        var r = el("div", "", "c-satir-d");
        if (!$("b-ana-ekran").classList.contains("gizli")) r.appendChild(cDug(T("Ana ekrana ekle", "Add to home screen"), "c-ikincil-d", "arti", function () { $("b-ana-ekran").click(); }));
        r.appendChild(cDug(T("Şimdi değil", "Not now"), "c-metin-d", null, function () { $("b-ana-ekran-gec").click(); }));
        a.appendChild(r); k.appendChild(a);
      }
      if (odak) { var x = k.querySelector('[data-odak="' + odak + '"]'); if (x) x.focus(); }
    });
  }

  // ---------------------------------------------------------------- C: gezi (tam ekran kamera)
  function cSureYaz() { var s = $("c-sure"); if (s && S.kayitBas) s.lastChild.textContent = ikinci((Date.now() - S.kayitBas) / 1000); }
  setInterval(function () { if (V() === "c" && S.aktif) cSureYaz(); }, 1000);
  function cGeziCiz() {
    $("c-hud-yenile").setAttribute("aria-label", T("Kamera karardıysa yenile", "Refresh if the camera went dark"));
    $("c-sure").setAttribute("aria-label", T("Kayıt süresi", "Recording time"));
    cSureYaz();
    var p = $("c-gezi"), ae = document.activeElement;
    var u = $("uyari"), um = u.style.display === "block" ? u.textContent : "", ek = cEksik();
    var imza = [DIL, um, navigator.onLine, S.cKuyruk || 0, !!S.ceZorunlu, ek.join(), S.cGeziYaz].join("|");
    var odakGirdi = ae && ae.id === "c-gezi-girdi";
    cYenile(p, imza, function () {
      p.textContent = "";
      if (um || !navigator.onLine) {
        var d = el("div", "", "c-gezi-durum" + (um ? " kotu" : "")); d.setAttribute("role", "status");
        d.appendChild(cIk(um ? "dikkat" : "agYok"));
        d.appendChild(el("span", um || (T("Bağlantı yok; kayıt sürüyor", "No connection; still recording") + (S.cKuyruk ? T(" · " + S.cKuyruk + " parça telefonda bekliyor", " · " + S.cKuyruk + " pieces waiting on the phone") : ""))));
        p.appendChild(d);
      }
      var pn = el("div", "", "c-gezi-panel");
      if (!S.ceZorunlu) pn.appendChild(el("p", T("Dinliyorum. Fiyatı, odaları, metrekareyi ve katı yüksek sesle söyleyin.", "Listening. Say the price, rooms, size and floor out loud."), "c-gezi-ipucu"));
      else if (!ek.length) { var ok = el("p", "", "c-gezi-tamam"); ok.appendChild(cIk("tik")); ok.appendChild(el("span", T("Zorunlu bilgilerin hepsi duyuldu.", "All required details heard."))); pn.appendChild(ok); }
      else {
        var bas = el("div", "", "c-gezi-bas"); bas.appendChild(el("strong", T("Henüz söylenmedi", "Not said yet")));
        bas.appendChild(el("span", T(ek.length + " bilgi", ek.length + (ek.length > 1 ? " details" : " detail")), "c-gezi-say")); pn.appendChild(bas);
        var c = el("div", "", "c-gezi-cipler");
        ek.forEach(function (id) {
          var b = el("button", "", "c-gezi-cip" + (S.cGeziYaz === id ? " secili" : "")); b.type = "button";
          b.appendChild(el("span", "", "c-halka")); b.appendChild(el("span", etiket(id)));
          b.setAttribute("aria-label", T(etiket(id) + ": söyleyin ya da yazmak için dokunun", etiket(id) + ": say it, or tap to type"));
          b.setAttribute("aria-expanded", S.cGeziYaz === id);
          b.onclick = function () { S.cGeziYaz = S.cGeziYaz === id ? null : id; S.cGeziDeger = ""; cGeziCiz(); var g = $("c-gezi-girdi"); if (g) g.focus(); };
          c.appendChild(b);
        });
        pn.appendChild(c);
        var yid = S.cGeziYaz && ek.indexOf(S.cGeziYaz) >= 0 ? S.cGeziYaz : null;
        if (yid) {
          var f = el("form", "", "c-gezi-yaz"); f.onsubmit = function (e) { e.preventDefault(); cGeziKaydet(yid); };
          var g = document.createElement("input"); g.id = "c-gezi-girdi"; g.type = "text"; g.autocomplete = "off"; g.setAttribute("enterkeyhint", "done");
          g.setAttribute("aria-label", etiket(yid)); g.placeholder = etiket(yid); if (SAYI_ALAN[yid]) g.inputMode = yid === "kat" ? "text" : "numeric";
          g.value = S.cGeziDeger || ""; g.oninput = function () { S.cGeziDeger = g.value; };
          f.appendChild(g);
          if (yid === "fiyat") {
            var s = document.createElement("select"); s.id = "c-gezi-para"; s.setAttribute("aria-label", T("Para birimi", "Currency"));
            PARA.forEach(function (x) { s.appendChild(el("option", x)).value = x; }); s.value = (S.alanlar || {}).para_birimi || "EUR"; f.appendChild(s);
          }
          var kb = cDug(T("Kaydet", "Save"), "c-gezi-kaydet", null, null); kb.type = "submit"; f.appendChild(kb);
          var kp = cDug("", "c-gezi-kapat", "kapat", function () { S.cGeziYaz = null; cGeziCiz(); }); kp.setAttribute("aria-label", T("Kapat", "Close")); f.appendChild(kp);
          pn.appendChild(f);
        } else pn.appendChild(el("p", T("Yüksek sesle söyleyin; yazmak için dokunun.", "Say it out loud, or tap to type."), "c-gezi-ipucu"));
      }
      var fz = S.fotoZorunlu || 5;
      if (S.foto < fz) { var fs = el("p", "", "c-gezi-foto"); fs.appendChild(cIk("kamera")); fs.appendChild(el("span", T("Fotoğraf " + S.foto + " / " + fz + " gerekli", "Photos " + S.foto + " / " + fz + " needed"))); pn.appendChild(fs); }
      p.appendChild(pn);
      if (odakGirdi && $("c-gezi-girdi")) $("c-gezi-girdi").focus();
    });
  }
  function cGeziKaydet(id) {
    var g = $("c-gezi-girdi"), v = cDeger(id, g && g.value);
    if (!v) { if (g) g.focus(); return; }
    var o = {}; o[id] = v; if (id === "fiyat") o.para_birimi = $("c-gezi-para").value;
    var once = cOnce(id);
    cAlanYaz(o).then(function () { S.cGeziYaz = null; S.cGeziDeger = ""; if (g) g.blur(); cAnlasildi(id, once, false); cCiz(); })
      .catch(function (e) { bildir(cHataMetni(e), "kotu"); });
  }
  // Gezide yeni duyulan bilgi: kisa bildirim + titresim + Geri al. Konumdan gelenler geri alinmaz (adres oradan).
  function cAlanlarDegisti(once) {
    if (V() !== "c") return;
    if (S.adim === "kayit" && S.aktif && !S.cSessiz && S.cDuyBas && Date.now() - S.cDuyBas > 1500) {
      var al = S.alanlar || {};
      var yeni = Object.keys(al).filter(function (n) { return n !== "para_birimi" && !bosMu(al[n]) && bosMu(once[n]); }).sort(cSira);
      if (yeni.length) {
        var konumdan = yeni.every(function (n) { return C_KONUM.indexOf(n) >= 0; });
        var m = (konumdan ? T("Konumdan: ", "From location: ") : T("Duydum: ", "Heard: ")) + yeni.map(function (n) { return etiket(n) + " " + degerBicim(n, al[n], al); }).join(", ");
        bildir(m, "iyi", konumdan ? null : { ad: T("Geri al", "Undo"), fn: function () {
          var o = {}; yeni.forEach(function (n) { o[n] = null; });
          cAlanYaz(o).then(function () { bildir(T("Geri alındı; yeniden söyleyebilirsiniz.", "Undone; you can say it again."), "notr"); cCiz(); });
        } });
        cTitre([20, 60, 20]);
      }
    }
    cCiz();
  }
  // Bitir: basili tutunca dogrudan biter (fotograf eksikse bir kez sorar); dokununca ozet acilir.
  function cBitirKur() {
    var b = $("b-bitir"), zaman = null, tutuldu = false;
    b.addEventListener("pointerdown", function (e) {
      if (V() !== "c" || b.disabled || e.button > 0) return;
      tutuldu = false; b.classList.add("c-basili");
      zaman = setTimeout(function () { zaman = null; tutuldu = true; b.classList.remove("c-basili"); cTitre(30); cBitirGit(); }, 900);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { b.addEventListener(ev, function () { if (zaman) { clearTimeout(zaman); zaman = null; } b.classList.remove("c-basili"); }); });
    b.addEventListener("contextmenu", function (e) { if (V() === "c") e.preventDefault(); });
    b.onclick = function () { if (V() !== "c") return bitirSor(); if (tutuldu) { tutuldu = false; return; } cBitirOzet(); };
  }
  function cBitirOzet() {
    if (S.bitiyor) return;
    var m = el("div", "", "c-ozet"), ek = cEksik(), st = el("div", "", "c-ozet-sayi");
    [[T("Süre", "Time"), ikinci((Date.now() - (S.kayitBas || Date.now())) / 1000)], [T("Fotoğraf", "Photos"), S.foto + " / " + S.altSinir]].forEach(function (x) {
      var d = el("div"); d.appendChild(el("span", x[0])); d.appendChild(el("strong", x[1])); st.appendChild(d);
    });
    m.appendChild(st);
    if (cFotoEksik()) m.appendChild(el("p", T("Göndermek için en az " + (S.fotoZorunlu || 5) + " fotoğraf gerekli; şu an " + S.foto + ".", "At least " + (S.fotoZorunlu || 5) + " photos are needed to send; there are " + S.foto + "."), "c-ozet-uyari"));
    if (ek.length) {
      m.appendChild(el("p", T("Söylenmeyenler bitirince tek tek sorulur:", "What was not said is asked one at a time after you finish:")));
      var c = el("div", "", "c-ozet-cipler"); ek.forEach(function (x) { var s = el("span", "", "c-ozet-cip"); s.appendChild(el("span", "", "c-halka")); s.appendChild(el("span", etiket(x))); c.appendChild(s); }); m.appendChild(c);
    } else if (S.ceZorunlu) m.appendChild(el("p", T("Zorunlu bilgilerin hepsi duyuldu.", "All required details were heard.")));
    m.appendChild(el("p", T("İpucu: Bitir'i basılı tutarsanız bu pencere açılmaz.", "Tip: hold Finish to skip this window."), "c-ipucu"));
    var bl = $("bildirim"); if (bl) bl.classList.remove("goster");
    if (cFotoEksik()) {
      onayGoster(T("Gezi bitsin mi?", "Finish the visit?"), m, T("Fotoğraf çekmeye dön", "Back to taking photos"), T("Yine de bitir", "Finish anyway"), function () {});
      $("b-onay-hayir").onclick = function () { $("onay").classList.add("gizli"); cBitir(); };
    } else onayGoster(T("Gezi bitsin mi?", "Finish the visit?"), m, T("Bitir", "Finish"), T("Geziye devam", "Keep going"), cBitirGit);
  }
  function cBitirGit() {
    if (S.bitiyor) return;
    if (cFotoEksik()) {
      var m = el("div");
      m.appendChild(el("p", T("Şu an " + S.foto + " fotoğraf var; ilanı göndermek için en az " + (S.fotoZorunlu || 5) + " gerekli. Buradayken çekmek, sonra geri gelmekten kolay.",
        "There are " + S.foto + " photos; at least " + (S.fotoZorunlu || 5) + " are needed to send. Taking them now is easier than coming back.")));
      onayGoster(T("Fotoğraf eksik", "Photos missing"), m, T("Fotoğraf çekmeye dön", "Back to taking photos"), T("Yine de bitir", "Finish anyway"), function () {});
      $("b-onay-hayir").onclick = function () { $("onay").classList.add("gizli"); cBitir(); };
      return;
    }
    cBitir();
  }
  function cBitir() {
    if (S.bitiyor) return;
    S.cBitirDurum = "suruyor"; S.cOdak = null; S.cAtla = {}; S.cGeziYaz = null; S.cBitirHata = "";
    bitir();
    ekran("bilgiler");   // siradaki is hemen acilir; okuma ustteki seritte surer
  }
  function cBitti() {
    S.cBitirDurum = "bitti";
    api("/api/gezi/" + S.gid + "/durum").then(function (r) { return r.json(); }).then(function (d) {
      if (d.eksik_zorunlu) S.kalan = d.eksik_zorunlu;
      if (d.alanlar) alanlariCiz(d.alanlar); else cCiz();
    }).catch(function () {});
    cCiz();
  }
  function cBitirHata(m) { S.cBitirDurum = "hata"; S.cBitirHata = m || ""; uyari(""); cCiz(); }

  // ---------------------------------------------------------------- C: siradaki is
  function cIsCiz() { cSeritCiz(); cKunyeCiz(); cKartCiz(); }
  function cSeritCiz() {
    var s = $("c-serit"); if (!s) return;
    var isl = !$("isleniyor").classList.contains("gizli"), m = $("isleniyor-metin").textContent, cub = $("isleniyor-cubuk");
    var oran = isl && !cub.classList.contains("gizli") ? cub.firstChild.style.width : "";
    var hata = S.cBitirDurum === "hata" && !S.bitiyor, ag = !navigator.onLine;
    var imza = [DIL, isl, m, oran, hata, ag, S.cKuyruk || 0, cAktif()].join("|");
    if (s.dataset.imza === imza) return; s.dataset.imza = imza;
    s.textContent = ""; s.className = "c-serit";
    if (ag) { s.classList.add("kotu"); s.appendChild(cIk("agYok")); s.appendChild(el("span", T("Bağlantı yok", "No connection") + (S.cKuyruk ? T(" · " + S.cKuyruk + " parça telefonda; bağlantı gelince gider", " · " + S.cKuyruk + " pieces on the phone; they go when the connection is back") : T("; yazdıklarınız bağlantı gelince kaydedilir", "; what you type is saved once it is back")), "c-serit-m")); return; }
    if (hata) {
      s.classList.add("kotu"); s.appendChild(cIk("dikkat"));
      s.appendChild(el("span", T("Okuma başlatılamadı; kayıtlar telefonda duruyor.", "Reading could not start; the recordings are safe on the phone."), "c-serit-m"));
      s.appendChild(cDug(T("Yeniden dene", "Try again"), "c-serit-d", "yenile", function () { S.cBitirDurum = "suruyor"; bitir(); cCiz(); }));
      return;
    }
    if (isl) {
      s.appendChild(el("span", "", "c-donen"));
      var y = el("span", "", "c-serit-m"); y.appendChild(el("span", m));
      var alan = cEksik().indexOf(cAktif()) >= 0;
      if (alan && S.cBitirDurum === "suruyor") y.appendChild(el("small", T("Beklemeyin: bu arada eksikleri cevaplayın.", "No need to wait: answer the missing details meanwhile.")));
      s.appendChild(y);
      if (oran) { var c = el("span", "", "c-serit-cubuk"); var i = el("i"); i.style.width = oran; c.appendChild(i); s.appendChild(c); }
      return;
    }
    s.classList.add("gizli");
  }
  function cKunyeCiz() {
    var k = $("c-kunye"), al = S.alanlar || {}, ek = cEksik(), aktif = cAktif(), hazir = cHazir();
    var yer = C_KONUM.filter(function (n) { return !bosMu(al[n]); }).map(function (n) { return degerBicim(n, al[n], al); });
    var foto = S.cBitirDurum === "bitti" && cFotoEksik();
    var imza = [DIL, S.tur, S.altTur, yer.join(), ek.join(), S.cBitti.join(), aktif, hazir, foto, S.foto, !!S.ozGruplar, Object.keys(S.ozSecili || {}).length, !!S.taslak, S.taslak && S.taslak.sizinti, S.taslakEski].join("|");
    cYenile(k, imza, function () {
      var odak = document.activeElement && k.contains(document.activeElement) && document.activeElement.dataset.odak;
      k.textContent = ""; k.setAttribute("aria-label", T("Künye", "Checklist"));
      var ust = el("div", "", "c-kunye-ust");
      var ti = el("span", "", "c-kunye-ik"); ti.innerHTML = ikon(TUR_IKON[S.tur] || "daire"); ust.appendChild(ti);
      var yz = el("div", "", "c-kunye-yaz");
      yz.appendChild(el("strong", turAd(S.tur, S.altTur)));
      yz.appendChild(el("span", yer.length ? yer.join(" › ") : T("Konum henüz yok", "No location yet"), "c-kunye-yer"));
      ust.appendChild(yz);
      var n = ek.length + (foto ? 1 : 0);
      var red = !n && S.gonderRed && hazir, siz = !n && !red && S.taslak && S.taslak.sizinti;
      ust.appendChild(el("span", n ? T(n + " eksik", n + " missing") : red ? T("Gönderilemedi", "Not sent") : siz ? T("Metinde sorun", "Text issue") : hazir ? T("Gönderime hazır", "Ready to send") : T("Eksik yok", "Nothing missing"), "c-kunye-say " + (n || red || siz ? "eksik" : "tamam")));
      k.appendChild(ust);
      var c = el("div", "", "c-cipler");
      // eksik kalmayinca girilenler tek tek durmaz; hepsi Duyulanlar'da
      var alanlar = ek.length || foto ? ek.concat(S.cBitti.filter(function (x) { return ek.indexOf(x) < 0; })).sort(cSira) : [];
      alanlar.forEach(function (id) {
        var yok = ek.indexOf(id) >= 0;
        c.appendChild(cCip(etiket(id), yok ? "halka" : "tik", "c-cip " + (yok ? "eksik" : "tamam"), id, aktif === id, yok ? T("eksik", "missing") : T("girildi", "filled in"), !yok ? "duyulan" : null));
      });
      if (foto) c.appendChild(cCip(T("Fotoğraf ", "Photos ") + S.foto + "/" + (S.fotoZorunlu || 5), "halka", "c-cip eksik", "foto", aktif === "foto", T("eksik", "missing")));
      if (alanlar.length || foto) c.appendChild(el("span", "", "c-cip-ayrac"));
      c.appendChild(cCip(T("Duyulanlar", "Heard"), "kulak", "c-cip bolum", "duyulan", aktif === "duyulan"));
      if (S.ozGruplar) c.appendChild(cCip(T("Özellikler", "Features") + " · " + T(Object.keys(S.ozSecili || {}).length + " seçili", Object.keys(S.ozSecili || {}).length + " chosen"), "liste", "c-cip bolum", "oz", aktif === "oz"));
      c.appendChild(cCip(T("Ofis notu", "Office note"), "kilit", "c-cip bolum", "not", aktif === "not"));
      c.appendChild(cCip(T("İlan", "Listing"), hazir ? "tik" : "belge", "c-cip ilan" + (hazir ? " hazir" : ""), "ilan", aktif === "ilan", hazir ? T("gönderime hazır", "ready to send") : ""));
      k.appendChild(c);
      if (odak) { var x = k.querySelector('[data-odak="' + odak + '"]'); if (x) x.focus(); }
    });
  }
  function cCip(metin, ikonAd, sinif, odak, simdi, durum, hedef) {
    var b = el("button", "", sinif + (simdi ? " simdi" : "")); b.type = "button"; b.dataset.odak = "cip-" + odak;
    if (ikonAd === "halka") b.appendChild(el("span", "", "c-halka")); else b.appendChild(cIk(ikonAd));
    b.appendChild(el("span", metin));
    if (durum) b.setAttribute("aria-label", metin + ", " + durum);
    if (simdi) b.setAttribute("aria-current", "step");
    b.onclick = function () { cGit(hedef || odak); };
    return b;
  }
  function cKartImza(aktif) {
    var t = S.taslak; if (t && !t._c) t._c = ++S.cTaslakNo;
    return JSON.stringify([aktif, DIL, cEksik(), S.foto, S.fotoZorunlu, S.cBitirDurum, t ? t._c : 0, S.taslakEski, S.gonderRed, S.cTaslakIstek, S.cTaslakHata,
      S.cDuzeltiyor, S.cDuzDurum, S.cDuzenle, S.cYeni, S.cHata, S.cYenidenDenendi, Object.keys(S.ozSecili || {}).sort(), !!S.ozGruplar, S.adres, S.icSon, S.cOzAcik, S.cNotDurum,
      aktif === "duyulan" ? S.alanlar : 0, S.cPara, S.cKaydediyor, S.fotolar.length]);
  }
  function cKartCiz() {
    var k = $("c-kart"), aktif = cAktif(), ae = document.activeElement, imza = cKartImza(aktif);
    var yaziyor = ae && k.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName);
    if (k.dataset.imza === imza) return;
    if ((yaziyor || [].some.call(k.querySelectorAll(".c-mik-i"), function (x) { return x._k || x.classList.contains("bekliyor"); })) && k.dataset.aktif === aktif) return;
    var odak = ae && k.contains(ae) && ae.dataset && ae.dataset.odak, yeniKart = k.dataset.aktif !== aktif;
    k.dataset.imza = imza; k.dataset.aktif = aktif;
    k.textContent = ""; k.className = "c-kart c-kart-" + (cEksik().indexOf(aktif) >= 0 ? "alan" : aktif) + (yeniKart && !cAzalt() ? " c-giris-anim" : "");
    S.cDok = null;
    if (aktif === "foto") cFotoKart(k); else if (aktif === "duyulan") cDuyulanKart(k); else if (aktif === "oz") cOzKart(k);
    else if (aktif === "not") cNotKart(k); else if (aktif === "ilan") cIlanKart(k); else cAlanKart(k, aktif);
    if (odak) { var x = [].filter.call(k.querySelectorAll("[data-odak]"), function (y) { return y.dataset.odak === odak; })[0]; if (x) x.focus({ preventScroll: true }); }
  }
  // "Sokak, Mahalle, PK Ilce / Il" -> "Il › Ilce › Mahalle › Sokak" (genelden ozele); taninmazsa oldugu gibi
  function cAdresSira(a) {
    var p = a.split(/,\s*/); if (p.length < 2) return a;
    var son = p.pop().replace(/^\d{5}\s*/, "").split(/\s*\/\s*/).reverse();
    // sokak ve numara yalniz ofis notunda: baslangic ekrani musteriye gorunebilir
    return son.concat(p.slice(1).reverse()).filter(Boolean).join(" › ");
  }
  // C: teknik hata metni ajana gosterilmez; ne oldugu ve ne yapacagi yazilir
  function cHataMetni(e) {
    var ag = !navigator.onLine || (e && /fetch|network|ag|zaman/i.test(e.message || ""));
    return ag ? T("Kaydedilemedi: bağlantı yok. Cevabınız duruyor; çekim gelince yeniden basın.", "Not saved: no connection. Your answer is kept; press again when you have signal.")
              : T("Kaydedilemedi. Cevabınız duruyor; yeniden deneyin.", "Not saved. Your answer is kept; try again.");
  }
  function cUstYazi(k, m) { k.appendChild(el("div", m, "c-ust-yazi")); }
  function cBaslik(k, m) { var h = el("h2", m, "c-soru"); h.id = "c-soru"; k.appendChild(h); return h; }

  // --- eksik alan karti
  function cAlanKart(k, id) {
    var ek = cEksik(), i = ek.indexOf(id), al = S.alanlar || {};
    var kn = ek.length + (S.cBitirDurum === "bitti" && cFotoEksik() ? 1 : 0);
    cUstYazi(k, T("Eksik · " + kn + " kaldı", "Missing · " + kn + " left"));
    cBaslik(k, DIL === "tr" ? (C_SORU[id] || S.soruMetin[id] || etiket(id)) : (C_SORU_EN[id] || SORU_EN[id] || etiket(id)));
    if (id === "alt_tur") {
      var sc = altTurSecici(function (v) {
        var once = { alt_tur: S.altTur };
        cAlanYaz({ alt_tur: v }).then(function () { S.cOdak = null; S.cHata = null; cCiz(); bildir(T("Alt tür: ", "Subtype: ") + T(v, TUR_EN[v] || v), "iyi"); })
          .catch(function (e) { S.altTur = once.alt_tur; cHataGoster(id, cHataMetni(e)); });
      });
      sc.setAttribute("aria-labelledby", "c-soru"); k.appendChild(sc);
      var hc = el("p", S.cHata && S.cHata.id === id ? S.cHata.m : "", "c-hata"); hc.id = "c-hata"; hc.setAttribute("role", "status"); k.appendChild(hc);
      k.appendChild(el("p", T("tekce.com'da alıcılar alt türe göre arar; seçilmezse ilan yalnız “Tümü” altında çıkar.", "On tekce.com buyers filter by subtype; without one the listing only shows under “All”."), "c-ipucu"));
      S.cDok = { ana: { metin: T("Söyle", "Say it"), mik: id, fn: function (sp) {
                   kisaKayit(sp, function (bl) {
                     return govdeGonder("/api/gezi/" + S.gid + "/cevap?soru=alt_tur", bl).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
                       .then(function (d) { S.cKalanTaze = true; alanSonucu(d); if (!d.alt_tur) throw new Error("bos"); S.cHata = null; bildir(T("Anlaşılan: ", "Understood: ") + T(d.alt_tur, TUR_EN[d.alt_tur] || d.alt_tur), "iyi"); })
                       .catch(function () { S.cHata = { id: id, m: T("Anlaşılamadı; listeden seçin.", "Not understood; pick from the list.") }; })
                       .then(function () { setTimeout(cCiz, 0); });
                   });
                 } },
                 ikinci: { metin: T("Sonra", "Later"), fn: function () { S.cAtla[id] = 1; cGit(null); } } };
      return;
    }
    var sat = el("div", "", "c-girdi-sat");
    var g = document.createElement("input"); g.id = "c-girdi"; g.type = "text"; g.className = "c-girdi"; g.dataset.odak = "girdi"; g.autocomplete = "off";
    g.setAttribute("aria-labelledby", "c-soru"); g.setAttribute("aria-describedby", "c-hata c-ipucu"); g.setAttribute("enterkeyhint", "done");
    if (SAYI_ALAN[id]) g.inputMode = id === "kat" ? "text" : "numeric";
    g.placeholder = id === "fiyat" ? T("Örn. 250.000", "e.g. 250,000") : id === "kat" ? T("Zemin 0, bodrum -1", "Ground 0, basement -1") : SAYI_ALAN[id] ? T("Sayı", "Number") : T("Yazın", "Type it");
    g.value = S.cGirdi[id] !== undefined ? S.cGirdi[id] : "";
    g.oninput = function () { S.cGirdi[id] = g.value; if (S.cHata) { S.cHata = null; $("c-hata").textContent = ""; } cAlanDok(id); cDokCiz("c-is"); };
    g.onblur = function () { if (id === "fiyat" && g.value) { g.value = sayiBicim(g.value); S.cGirdi[id] = g.value; } };
    g.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); cKaydet(id); } };
    sat.appendChild(g);
    if (id === "brut_m2" || id === "arsa_m2") sat.appendChild(el("span", "m²", "c-birim"));
    k.appendChild(sat);
    if (id === "fiyat") {
      var pb = el("div", "", "c-para"); pb.setAttribute("role", "radiogroup"); pb.setAttribute("aria-label", T("Para birimi", "Currency"));
      var secili = S.cPara || al.para_birimi || "";
      PARA.forEach(function (p) {
        var b = el("button", p, "c-para-d" + (p === secili ? " secili" : "")); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", p === secili); b.dataset.odak = "para-" + p;
        b.onclick = function () { S.cPara = p; [].forEach.call(pb.children, function (x) { x.classList.toggle("secili", x === b); x.setAttribute("aria-checked", x === b); }); if (S.cHata) { S.cHata = null; $("c-hata").textContent = ""; } };
        pb.appendChild(b);
      });
      k.appendChild(pb);
    }
    if (["ulke", "il", "ilce"].indexOf(id) >= 0) {
      var kb = cDug(T("Konumu telefondan al", "Use the phone's location"), "c-ikincil-d c-konum-d", "pin", function () {
        kb.disabled = true; kb.querySelector(".etk").textContent = T("Konum alınıyor…", "Getting location…");
        konumAl(function (d) { S.cKalanTaze = true; alanSonucu(d); S.cOdak = null; cCiz(); });
      });
      k.appendChild(kb);
    }
    var h = el("p", S.cHata && S.cHata.id === id ? S.cHata.m : "", "c-hata"); h.id = "c-hata"; h.setAttribute("role", "status"); k.appendChild(h);
    var ip = el("p", T("Yazın ya da Söyle'ye basıp konuşun. Yanlış anlaşılırsa bildirimdeki Geri al'a basın.", "Type it, or press Say it and talk. If it is misheard, press Undo in the notice."), "c-ipucu"); ip.id = "c-ipucu"; k.appendChild(ip);
    cAlanDok(id);
  }
  function cAlanDok(id) {
    var g = $("c-girdi"), dolu = g && g.value.trim();
    S.cDok = { ana: dolu ? { metin: T("Kaydet · sıradaki", "Save · next"), ikon: "ok", kapali: S.cKaydediyor, fn: function () { cKaydet(id); } }
                         : { metin: T("Söyle", "Say it"), mik: id, fn: function (sp) { cSesCevap(id, sp); } },
               ikinci: { metin: T("Sonra", "Later"), fn: function () { S.cAtla[id] = 1; delete S.cGirdi[id]; cGit(null); } } };
  }
  function cHataGoster(id, m) { S.cHata = { id: id, m: m }; var h = $("c-hata"); if (h) h.textContent = m; var g = $("c-girdi"); if (g) g.focus(); }
  function cKaydet(id) {
    var g = $("c-girdi"), v = cDeger(id, g && g.value);
    if (!v) return cHataGoster(id, T("Önce bir değer yazın ya da söyleyin.", "Type or say a value first."));
    var o = {}; o[id] = v;
    if (id === "fiyat") { var p = S.cPara || (S.alanlar || {}).para_birimi; if (!p) return cHataGoster(id, T("Para birimini seçin.", "Choose the currency.")); o.para_birimi = p; }
    var once = cOnce(id);
    S.cKaydediyor = true; cAlanDok(id); cDokCiz("c-is");
    cAlanYaz(o).then(function () {
      delete S.cGirdi[id]; S.cPara = null; S.cOdak = null; S.cHata = null; S.cKaydediyor = false;
      if (g) g.blur(); cAnlasildi(id, once, false); cCiz();
      var y = $("c-girdi"); if (y) y.focus();
    }).catch(function (e) { S.cKaydediyor = false; cAlanDok(id); cDokCiz("c-is"); cHataGoster(id, cHataMetni(e)); });
  }
  function cSesCevap(id, sp) {
    var once = cOnce(id);
    kisaKayit(sp, function (b) {
      return govdeGonder("/api/gezi/" + S.gid + "/cevap?soru=" + encodeURIComponent(id), b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) {
          S.cKalanTaze = true; S.cSessiz = (S.cSessiz || 0) + 1; alanSonucu(d); S.cSessiz--;
          if (bosMu(d.alanlar && d.alanlar[id])) throw new Error("bos");
          S.cOdak = null; delete S.cGirdi[id]; S.cHata = null; cAnlasildi(id, once, true);
        })
        .catch(function () { S.cHata = { id: id, m: T("Ses anlaşılamadı; kutuya yazın ya da yeniden söyleyin.", "The voice was not understood; type it or say it again.") }; })
        .then(function () { setTimeout(function () { cCiz(); if (S.cHata) { var g = $("c-girdi"); if (g) g.focus(); } }, 0); });
    });
  }

  // --- fotograf karti
  function cFotoDon() { devamEt({ gezi_id: S.gid }); }
  function cFotoKart(k) {
    var fz = S.fotoZorunlu || 5;
    cUstYazi(k, T("Gönderim için gerekli", "Needed to send"));
    cBaslik(k, T("Fotoğraf eksik", "Photos missing"));
    var b = el("div", "", "c-buyuk-sayi"); b.appendChild(el("strong", String(S.foto))); b.appendChild(el("span", " / " + fz)); k.appendChild(b);
    k.appendChild(el("p", T("En az " + fz + " fotoğraf gerekli. Kamera aynı geziye döner; çekilenler ve söylenenler korunur.", "At least " + fz + " photos are needed. The camera returns to the same visit; what you took and said is kept."), "c-metin"));
    if (S.fotolar.length) { var g = el("div", "", "c-kucukler"); S.fotolar.slice(-8).forEach(function (u) { var im = document.createElement("img"); im.src = u; im.alt = ""; g.appendChild(im); }); k.appendChild(g); }
    S.cDok = { ana: { metin: T("Fotoğraf çek", "Take photos"), ikon: "kamera", fn: cFotoDon },
               ikinci: { metin: T("Sonra", "Later"), fn: function () { S.cAtla.foto = 1; cGit(null); } } };
  }

  // --- duyulanlar karti: gezide yakalanan her bilgi, genelden ozele, dokununca duzeltilir
  function cDuyulanKart(k) {
    cUstYazi(k, T("Gezide duyulan ve konumdan gelen", "Heard on the visit or taken from the location"));
    cBaslik(k, T("Duyulanlar", "Heard details"));
    var al = Object.assign({}, S.alanlar || {}, S.altTur ? { alt_tur: S.altTur } : {}), adlar = Object.keys(al).filter(function (n) { return n !== "para_birimi" && !bosMu(al[n]); }).sort(cSira), son = null, liste = null;
    if (!adlar.length) k.appendChild(el("p", T("Henüz bilgi yok. Gezide söyledikleriniz burada görünür.", "Nothing yet. What you say on the visit shows up here."), "c-metin"));
    adlar.forEach(function (n) {
      var g = alanGrup(n);
      if (g !== son || !liste) { k.appendChild(el("h3", g ? T(g[1], g[2]) : T("Diğer", "Other"), "c-grup")); liste = el("ul", "", "c-satirlar"); k.appendChild(liste); son = g; }
      var li = el("li", "", "c-satir");
      if (S.cDuzenle === n && n === "alt_tur") {
        var f = el("div", "", "c-sat-form"); f.appendChild(el("p", etiket(n), "c-etiket"));
        f.appendChild(altTurSecici(function (v) {
          cAlanYaz({ alt_tur: v }).then(function () { S.cDuzenle = null; bildir(T("Alt tür: ", "Subtype: ") + T(v, TUR_EN[v] || v), "iyi"); cCiz(); })
            .catch(function (e2) { bildir(cHataMetni(e2), "kotu"); cCiz(); });
        }));
        var bt0 = el("div", "", "c-satir-d"); bt0.appendChild(cDug(T("Vazgeç", "Cancel"), "c-metin-d", null, function () { S.cDuzenle = null; cCiz(); })); f.appendChild(bt0);
        li.appendChild(f);
      }
      else if (S.cDuzenle === n) li.appendChild(cSatirDuzenle(n));
      else if (n === "mahalle") {
        var d = el("div", "", "c-satir-ic"); d.appendChild(el("span", etiket(n), "c-satir-e")); d.appendChild(el("span", degerBicim(n, al[n], al), "c-satir-d"));
        d.appendChild(el("small", T("Adresten gelir; değiştirmek için ofis notundaki adresi düzeltin.", "Comes from the address; edit the address in the office note to change it."), "c-satir-not"));
        li.appendChild(d);
      } else {
        var b = el("button", "", "c-satir-ic"); b.type = "button"; b.dataset.odak = "satir-" + n;
        b.setAttribute("aria-label", etiket(n) + ": " + degerBicim(n, al[n], al) + ". " + T("Düzeltmek için dokunun", "Tap to edit"));
        b.appendChild(el("span", etiket(n), "c-satir-e")); b.appendChild(el("span", degerBicim(n, al[n], al), "c-satir-d")); b.appendChild(cIk("kalem"));
        b.onclick = function () { S.cDuzenle = n; cCiz(); var x = $("c-sat-girdi"); if (x) x.focus(); };
        li.appendChild(b);
      }
      liste.appendChild(li);
    });
    S.cDok = { ana: { metin: T("Tamam", "Done"), ikon: "tik", fn: function () { cGit(null); } } };
  }
  function cSatirDuzenle(n) {
    var al = S.alanlar || {}, f = el("form", "", "c-sat-form"); f.setAttribute("aria-label", etiket(n));
    var l = el("label", etiket(n), "c-etiket"); l.htmlFor = "c-sat-girdi"; f.appendChild(l);
    var r = el("div", "", "c-girdi-sat kucuk");
    var g = document.createElement("input"); g.id = "c-sat-girdi"; g.type = "text"; g.className = "c-girdi"; g.autocomplete = "off"; g.setAttribute("enterkeyhint", "done");
    if (SAYI_ALAN[n]) g.inputMode = n === "kat" ? "text" : "numeric";
    g.value = bosMu(al[n]) ? "" : n === "fiyat" ? sayiBicim(al[n]) : String(al[n]); r.appendChild(g);
    var s = null;
    if (n === "fiyat") { s = document.createElement("select"); s.setAttribute("aria-label", T("Para birimi", "Currency")); PARA.forEach(function (x) { s.appendChild(el("option", x)).value = x; }); s.value = al.para_birimi || "EUR"; r.appendChild(s); }
    f.appendChild(r);
    var bt = el("div", "", "c-satir-d");
    var kb = cDug(T("Kaydet", "Save"), "c-ikincil-d", "tik", null); kb.type = "submit"; bt.appendChild(kb);
    bt.appendChild(cDug(T("Vazgeç", "Cancel"), "c-metin-d", null, function () { S.cDuzenle = null; cCiz(); }));
    f.appendChild(bt);
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = cDeger(n, g.value), o = {}; o[n] = v === "" ? null : v; if (s) o.para_birimi = s.value;
      var once = cOnce(n);
      cAlanYaz(o).then(function () { S.cDuzenle = null; g.blur(); if (v) cAnlasildi(n, once, false); else bildir(T(etiket(n) + " silindi; eksik listesine döndü.", etiket(n) + " cleared; it is back on the missing list."), "notr"); cCiz(); })
        .catch(function (e2) { bildir(cHataMetni(e2), "kotu"); });
    };
    return f;
  }

  // --- ozellikler karti
  function cOzKart(k) {
    cUstYazi(k, T("İsteğe bağlı · ilanı zenginleştirir", "Optional · makes the listing richer"));
    cBaslik(k, T("Özellikler", "Features"));
    S.cDok = { ana: { metin: T("Tamam", "Done"), ikon: "tik", fn: function () { cGit(null); } } };
    if (!S.ozGruplar) { k.appendChild(el("p", T("Özellik listesi video okununca gelir.", "The feature list arrives once the video is read."), "c-metin")); return; }
    var u = ozUyelik(), n = Object.keys(S.ozSecili || {}).length, eg = ozEksikGruplar();
    k.appendChild(el("p", T(n + " özellik seçili", n + " features selected") + (eg.length ? T(" · seçimi olmayan başlık: ", " · headings with nothing selected: ") + eg.map(function (g) { return T(GRUP_AD[g][0], GRUP_AD[g][1]); }).join(", ") : ""), "c-metin"));
    var oneri = Object.keys(S.ozOneri || {}).filter(function (a) { return u[a] && !S.ozSecili[a]; });
    if (oneri.length) {
      var ob = el("div", "", "c-oneri"), bas = el("div", "", "c-oneri-bas");
      bas.appendChild(el("strong", T("Konuşmada geçti, seçilmedi", "Mentioned, not selected")));
      if (oneri.length > 1) bas.appendChild(cDug(T("Hepsini ekle", "Add all"), "c-ikincil-d kucuk", "arti", function () {
        oneri.forEach(function (a) { S.ozSecili[a] = 1; }); if (S.taslak) S.taslakEski = true; bOzKaydet(); cCiz();
        bildir(T(oneri.length + " özellik eklendi", oneri.length + " features added"), "iyi");
      }));
      ob.appendChild(bas);
      var oc = el("div", "", "c-oz-cipler"); oneri.forEach(function (a) { oc.appendChild(cOzCip(a)); }); ob.appendChild(oc);
      k.appendChild(ob);
    }
    var ak = el("div", "", "c-ara"); ak.appendChild(cIk("ara"));
    var ar = document.createElement("input"); ar.type = "search"; ar.id = "c-oz-ara"; ar.dataset.odak = "ara"; ar.value = S.cOzAra || ""; ar.setAttribute("enterkeyhint", "search");
    ar.placeholder = T("Ara: havuz, deniz, asansör", "Search: pool, sea, lift"); ar.setAttribute("aria-label", T("Özellik ara", "Search features"));
    ak.appendChild(ar); k.appendChild(ak);
    var liste = el("div", "", "c-oz-liste"); k.appendChild(liste);
    ar.oninput = function () { S.cOzAra = ar.value; cOzListe(liste); };
    cOzListe(liste);
  }
  function cOzListe(kap) {
    kap.textContent = ""; var u = ozUyelik(), ara = (S.cOzAra || "").trim().toLocaleLowerCase("tr");
    S.ozGruplar.forEach(function (g) {
      var adlar = g.adlar.filter(function (a) { return u[a][u[a].length - 1] === g.grup; });
      if (ara) adlar = adlar.filter(function (a) { return (ozAd(a) + " " + a).toLocaleLowerCase("tr").indexOf(ara) >= 0; });
      if (!adlar.length) return;
      var acik = !!ara || !!S.cOzAcik[g.grup], sec = adlar.filter(function (a) { return S.ozSecili[a]; });
      var bas = el("div", "", "c-oz-bas"); bas.appendChild(el("h3", T(GRUP_AD[g.grup][0], GRUP_AD[g.grup][1]), "c-grup"));
      bas.appendChild(el("span", sec.length ? T(sec.length + " seçili", sec.length + " selected") : T("Seçim yok", "None selected"), "c-oz-say" + (sec.length ? "" : " yok")));
      kap.appendChild(bas);
      var c = el("div", "", "c-oz-cipler");
      (acik ? adlar.slice().sort(function (a, b) { return (S.ozSecili[b] ? 1 : 0) - (S.ozSecili[a] ? 1 : 0); }) : sec).forEach(function (a) { c.appendChild(cOzCip(a)); });
      if (!ara) {
        var t = cDug(acik ? T("Daha az göster", "Show less") : T("Tümü (" + adlar.length + ")", "All (" + adlar.length + ")"), "c-oz-tum", acik ? null : "arti", function () { S.cOzAcik[g.grup] = !acik; cOzListe(kap); var x = kap.querySelector('[data-odak="tum-' + g.grup + '"]'); if (x) x.focus(); });
        t.dataset.odak = "tum-" + g.grup; t.setAttribute("aria-expanded", acik); c.appendChild(t);
      }
      kap.appendChild(c);
    });
    if (!kap.firstChild) kap.appendChild(el("p", T("Eşleşen özellik yok.", "No matching feature."), "c-metin"));
  }
  function cOzCip(a) {
    var on = !!S.ozSecili[a], b = el("button", "", "c-oz-cip" + (on ? " secili" : "") + (!on && S.ozOneri[a] ? " oneri" : "")); b.type = "button";
    b.setAttribute("aria-pressed", on); b.dataset.odak = "oz-" + a;
    if (on) b.appendChild(cIk("tik")); b.appendChild(el("span", ozAd(a)));
    if (S.ozGor[a]) b.appendChild(el("small", T("videoda", "in video"), "c-oz-etk"));
    b.onclick = function () {
      if (S.ozSecili[a]) delete S.ozSecili[a]; else S.ozSecili[a] = 1;
      if (S.taslak) S.taslakEski = true;
      bOzKaydet(); cCiz();
    };
    return b;
  }

  // --- ofis notu karti: kilitli; adres ve not ilana asla girmez
  function cNotKart(k) {
    var ust = el("div", "", "c-kilit-bas"); ust.appendChild(cIk("kilit"));
    var y = el("div"); y.appendChild(el("strong", T("Yalnız ofis görür", "Office only"))); y.appendChild(el("span", T("Buraya yazılanlar ilana asla girmez.", "Nothing here ever goes into the listing."))); ust.appendChild(y);
    k.appendChild(ust);
    cBaslik(k, T("Ofis notu", "Office note"));
    var l1 = el("label", T("Açık adres", "Full address"), "c-etiket"); l1.htmlFor = "c-adres"; k.appendChild(l1);
    var r1 = el("div", "", "c-girdi-sat kucuk");
    var a = document.createElement("input"); a.id = "c-adres"; a.type = "text"; a.className = "c-girdi"; a.dataset.odak = "adres"; a.autocomplete = "off"; a.setAttribute("enterkeyhint", "done");
    a.placeholder = T("Sokak, numara, daire", "Street, number, flat"); a.value = S.cAdresTaslak !== undefined ? S.cAdresTaslak : (S.adres || "");
    a.oninput = function () { S.cAdresTaslak = a.value; };
    a.onkeydown = function (e) { if (e.key === "Enter") a.blur(); };
    a.onchange = function () { cAdresKaydet(); };
    r1.appendChild(a); r1.appendChild(cMikDugme("c-mik-adres", T("Adresi söyle", "Say the address"), function (b) {
      return adresKaydet(b).then(function () { S.cAdresTaslak = undefined; S.cNotDurum = T("Adres kaydedildi", "Address saved"); setTimeout(cCiz, 0); });
    }));
    k.appendChild(r1);
    var l2 = el("label", T("Not", "Note"), "c-etiket"); l2.htmlFor = "c-ic"; k.appendChild(l2);
    var hz = el("div", "", "c-hizli");
    [["Mülk sahibi: ", "Owner: ", "Mülk sahibi", "Owner"], ["Telefon: ", "Phone: ", "Telefon", "Phone"], ["Anahtar: ", "Keys: ", "Anahtar", "Keys"], ["Komisyon: ", "Commission: ", "Komisyon", "Commission"]].forEach(function (x) {
      hz.appendChild(cDug(T(x[2], x[3]), "c-hizli-d", "arti", function () {
        var t = $("c-ic"), ek = T(x[0], x[1]); t.value = (t.value.replace(/\s+$/, "") ? t.value.replace(/\s+$/, "") + "\n" : "") + ek; S.cIcTaslak = t.value;
        t.focus(); t.setSelectionRange(t.value.length, t.value.length);
      }));
    });
    k.appendChild(hz);
    var r2 = el("div", "", "c-girdi-sat kucuk ust");
    var t = document.createElement("textarea"); t.id = "c-ic"; t.rows = 4; t.className = "c-girdi"; t.dataset.odak = "ic";
    t.placeholder = T("Mülk sahibi, anahtar, komisyon…", "Owner, keys, commission…"); t.value = S.cIcTaslak !== undefined ? S.cIcTaslak : (S.icSon || "");
    t.oninput = function () { S.cIcTaslak = t.value; }; t.onchange = function () { cIcKaydet(); };
    r2.appendChild(t); r2.appendChild(cMikDugme("c-mik-not", T("Notu söyle", "Say the note"), function (b) {
      return govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", b).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
        var x = $("c-ic"); if (d.metin && x) { x.value = (x.value.replace(/\s+$/, "") ? x.value.replace(/\s+$/, "") + "\n" : "") + d.metin; S.cIcTaslak = x.value; }
        if (d.metin) bildir(T("Nota eklendi: ", "Added to the note: ") + d.metin, "iyi");
        return cIcKaydet();
      }).catch(function () { S.cNotDurum = T("Ses anlaşılamadı; yazarak girin.", "The voice was not understood; type it in."); setTimeout(cCiz, 0); });
    }));
    k.appendChild(r2);
    var d = el("p", S.cNotDurum || "", "c-durum"); d.id = "c-not-durum"; d.setAttribute("role", "status"); k.appendChild(d);
    S.cDok = { ana: { metin: T("Kaydet ve dön", "Save and go back"), ikon: "tik", fn: function () {
      Promise.all([cAdresKaydet(), cIcKaydet()]).then(function () { cGit(null); });
    } } };
  }
  function cMikDugme(id, aria, bitince) {
    var b = el("button", "", "c-mik"); b.type = "button"; b.setAttribute("aria-label", aria); b.dataset.odak = id;
    var sp = el("span", "", "c-mik-i"); sp.id = id; sp.innerHTML = MIK; b.appendChild(sp);
    b.onclick = function () { kisaKayit(sp, bitince); };
    return b;
  }
  function cAdresKaydet() {
    var a = $("c-adres"); if (!a) return Promise.resolve();
    var v = a.value.trim();
    if (!v || v === (S.adres || "")) return Promise.resolve();
    S.cNotDurum = T("Adres kaydediliyor…", "Saving the address…"); cDurum("c-not-durum", S.cNotDurum);
    return adresKaydet(v).then(function () { S.cAdresTaslak = undefined; S.cNotDurum = T("Adres kaydedildi", "Address saved"); cDurum("c-not-durum", S.cNotDurum, "iyi"); });
  }
  function cIcKaydet() {
    var t = $("c-ic"); if (!t) return Promise.resolve();
    var not = t.value.trim();
    if (!not || not === (S.icSon || "")) return Promise.resolve();
    if (S.taslak) S.taslakEski = true;
    S.cNotDurum = T("Not kaydediliyor…", "Saving the note…"); cDurum("c-not-durum", S.cNotDurum);
    return govdeGonder("/api/gezi/" + S.gid + "/ic_bilgi", not).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      S.icSon = not; S.cIcTaslak = undefined; S.cNotDurum = T("Not kaydedildi", "Note saved"); cDurum("c-not-durum", S.cNotDurum, "iyi");
    }).catch(function () { S.cNotDurum = T("Not kaydedilemedi; yeniden deneyin.", "The note could not be saved; try again."); cDurum("c-not-durum", S.cNotDurum, "kotu"); });
  }

  // --- ilan karti: musterinin gorecegi ilan, engeller ve Gonder burada
  function cMetinler(t) { return t ? [t.h1, t.h2].concat(t.paragraflar || [], t.one_cikan || []).filter(Boolean) : []; }
  function cTaslak(yeniden) {
    if (S.cTaslakIstek) return Promise.resolve();
    var once = S.taslak, eski = cMetinler(once);
    S.cSizintiVardi = !!(once && once.sizinti);
    S.cTaslakIstek = true; S.cTaslakHata = false; if (yeniden) S.cYenidenDenendi = true; cCiz();
    return taslakGetir(yeniden).then(function () {
      S.cTaslakIstek = false;
      if (S.taslak === once) { S.cTaslakHata = true; uyari(""); cCiz(); return; }
      if (once) cFark(eski); else cCiz();
    });
  }
  function cFark(eski) {
    var yeni = cMetinler(S.taslak), deg = yeni.filter(function (x) { return eski.indexOf(x) < 0; });
    S.cYeni = deg; clearTimeout(S.cYeniZaman); S.cYeniZaman = setTimeout(function () { S.cYeni = []; }, 6000);
    cCiz();
    var cik = eski.filter(function (x) { return yeni.indexOf(x) < 0; }).length - deg.length, l = [];
    if (deg.length) l.push(T(deg.length + " bölüm değişti, yeşil zeminle işaretli", deg.length + (deg.length > 1 ? " parts changed" : " part changed") + ", highlighted in green"));
    var cikan = eski.filter(function (x) { return yeni.indexOf(x) < 0; });
    if (cik > 0) l.push(T(cik + " bölüm çıkarıldı", cik + (cik > 1 ? " parts removed" : " part removed")) + (cik === 1 && cikan.length === 1 ? ": “" + (cikan[0].length > 48 ? cikan[0].slice(0, 46) + "…" : cikan[0]) + "”" : ""));
    var m = l.length ? l.join(T("; ", "; ")) + "." : T("Metin değişmedi.", "The text did not change.");
    if (S.taslak.sizinti && !l.length) return;  // degisiklik yok ve uyari suruyor: bunu sizinti kutusu zaten soyluyor
    if (S.taslak.sizinti) m += T(" Sızıntı uyarısı sürüyor.", " The leak warning remains.");
    else if (S.cSizintiVardi) m = T("Sızıntı giderildi. ", "Leak cleared. ") + m;
    bildir(m, (l.length || S.cSizintiVardi) && !S.taslak.sizinti ? "iyi" : "notr");
    var x = document.querySelector("#c-kart .c-degisti"); if (x) x.scrollIntoView({ behavior: cAzalt() ? "auto" : "smooth", block: "center" });
  }
  function cDuzelt(kaynak) {
    if (typeof kaynak === "string" && !kaynak.trim()) { var g = $("c-duz"); if (g) g.focus(); return Promise.resolve(); }
    var eski = cMetinler(S.taslak); S.cSizintiVardi = !!(S.taslak && S.taslak.sizinti);
    var a = document.activeElement; if (a && a.blur && a !== document.body) a.blur();
    S.cDuzeltiyor = true; S.cDuzDurum = null; cCiz();
    return govdeGonder("/api/gezi/" + S.gid + "/duzelt", typeof kaynak === "string" ? kaynak.trim() : kaynak).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (t) { S.cDuzTaslak = ""; S.cDuzeltiyor = false; taslakCiz(t); cFark(eski); })
      .catch(function () { S.cDuzeltiyor = false; S.cDuzDurum = T("Düzeltme yapılamadı; yeniden deneyin.", "The correction failed; try again."); setTimeout(cCiz, 0); });
  }
  function cDuzOdak() { var g = $("c-duz"); if (!g) return; g.scrollIntoView({ behavior: cAzalt() ? "auto" : "smooth", block: "center" }); setTimeout(function () { g.focus({ preventScroll: true }); }, cAzalt() ? 0 : 300); }
  function cMetinEl(tag, metin, sinif) {
    var e = isaretle(el(tag, "", sinif || ""), metin);
    if ((S.cYeni || []).indexOf(metin) >= 0) e.classList.add("c-degisti");
    return e;
  }
  function cOnizleme(t) {
    var a = t.alanlar || S.alanlar || {}, kap = el("article", "", "c-ilan"); S.ifadeBulundu = false;
    kap.setAttribute("aria-label", T("İlan önizlemesi", "Listing preview"));
    var foto = el("div", "", "c-ilan-foto");
    if (S.fotolar.length) { var im = document.createElement("img"); im.src = S.fotolar[0]; im.alt = ""; foto.appendChild(im); }
    else foto.appendChild(el("span", T("Fotoğraf önizlemesi yok", "No photo preview"), "c-ilan-foto-yok"));
    var fs = el("span", "", "c-ilan-foto-say"); fs.appendChild(cIk("kamera")); fs.appendChild(el("span", String(t.foto_sayi || S.foto))); fs.setAttribute("aria-label", T((t.foto_sayi || S.foto) + " fotoğraf", (t.foto_sayi || S.foto) + " photos")); foto.appendChild(fs);
    kap.appendChild(foto);
    var ic = el("div", "", "c-ilan-ic");
    var yer = C_KONUM.filter(function (n) { return !bosMu(a[n]); }).map(function (n) { return degerBicim(n, a[n], a); });
    if (yer.length) ic.appendChild(el("div", yer.join(" › "), "c-ilan-yer"));
    ic.appendChild(cMetinEl("h3", t.h1 || "", "c-ilan-h1"));
    var oz = el("div", "", "c-ilan-oz");
    [["oda", "yatak"], ["banyo", "banyo"], ["brut_m2", "alan"], ["kat", "kat"]].forEach(function (x) {
      if (bosMu(a[x[0]])) return;
      var sp = el("span", "", "c-ilan-ozd"); var ik = el("span", "", "c-ik"); ik.innerHTML = ikon(x[1]); sp.appendChild(ik);
      sp.appendChild(el("span", degerBicim(x[0], a[x[0]], a))); sp.setAttribute("aria-label", etiket(x[0]) + ": " + degerBicim(x[0], a[x[0]], a)); oz.appendChild(sp);
    });
    ic.appendChild(oz);
    if (!bosMu(a.fiyat)) ic.appendChild(el("div", degerBicim("fiyat", a.fiyat, a), "c-ilan-fiyat"));
    if (t.h2) ic.appendChild(cMetinEl("p", t.h2, "c-ilan-h2"));
    (t.paragraflar || []).forEach(function (p) { if (p) ic.appendChild(cMetinEl("p", p, "c-ilan-p")); });
    if ((t.one_cikan || []).length) { var ul = el("ul", "", "c-ilan-one"); t.one_cikan.forEach(function (x) { ul.appendChild(cMetinEl("li", x)); }); ic.appendChild(ul); }
    var ozl = t.ozellikler || {}, tum = [];
    Object.keys(GRUP_AD).forEach(function (gr) { (ozl[gr] || []).forEach(function (o) { if (tum.indexOf(o) < 0) tum.push(o); }); });
    if (tum.length) { var c = el("div", "", "c-ilan-cipler"); tum.forEach(function (o) { c.appendChild(el("span", ozAd(o))); }); ic.appendChild(c); }
    var meta = el("div", "", "c-ilan-meta");
    var m1 = el("div"); m1.appendChild(cIk("pin")); m1.appendChild(el("span", t.konum ? T("Harita noktası alındı", "Map point found") : T("Harita noktası yok", "No map point"))); meta.appendChild(m1);
    var m2 = el("div"); m2.appendChild(cIk("kilit")); m2.appendChild(el("span", t.sizinti ? T("Açık adres ofis notunda; yukarıdaki işaretli ifade ilandan çıkmadan gönderilmez.", "The full address is in the office note; the marked phrase above must leave the listing before it is sent.") : T("Açık adres ofis notunda; ilanda görünmez.", "The full address is in the office note; it never shows in the listing."))); meta.appendChild(m2);
    ic.appendChild(meta);
    kap.appendChild(ic);
    return kap;
  }
  function cIlanKart(k) {
    var t = S.taslak, ek = cEksik(), fz = S.fotoZorunlu || 5;
    var duzelt = { metin: T("Düzelt", "Correct"), ikon: "kalem", fn: cDuzOdak };
    if (!t) {
      cUstYazi(k, T("Son adım", "Last step")); cBaslik(k, T("İlan", "Listing"));
      if (ek.length) {
        k.appendChild(el("p", T("İlan metni eksikler tamamlanınca yazılır. Kalan: ", "The listing text is written once the missing details are in. Left: ") + ek.map(etiket).join(", ") + ".", "c-metin"));
        S.cDok = { ana: { metin: T("Sıradaki: ", "Next: ") + etiket(ek[0]), ikon: "ok", fn: function () { cGit(ek[0]); } } };
      } else if (S.cBitirDurum === "suruyor") {
        k.appendChild(cIskelet(T("Video ve fotoğraflar okunuyor; ilan metni ardından kendiliğinden yazılır.", "Reading the video and photos; the listing text is written right after.")));
        S.cDok = { ana: { metin: T("Okuma sürüyor…", "Still reading…"), ikon: "saat", kapali: true, fn: function () {} }, ikinci: { metin: T("Ofis notu", "Office note"), ikon: "kilit", fn: function () { cGit("not"); } } };
      } else if (S.cTaslakHata) {
        k.appendChild(el("p", T("İlan metni alınamadı. Bilgiler kayıtlı; yeniden deneyin.", "The listing text could not be loaded. The details are saved; try again."), "c-metin c-kotu-yazi"));
        k.appendChild(el("p", T("Sunucu düzelmezse çıkabilirsiniz: gezi sunucuda kayıtlı, giriş ekranındaki “Kaldığı yerden devam” ile dönersiniz.", "If the server stays down you can leave: the visit is saved on the server; come back with “Continue where you left off” on the start screen."), "c-ipucu"));
        // kacis: gezi sunucuda kayitli; sayfa yenilenince giris ekrani yarim geziyi gosterir
        S.cDok = { ana: { metin: T("Yeniden dene", "Try again"), ikon: "yenile", fn: function () { cTaslak(false); } },
                   ikinci: { metin: T("Sonra", "Later"), fn: function () { location.reload(); } } };
      } else {
        k.appendChild(cIskelet(T("İlan metni yazılıyor…", "Writing the listing text…")));
        S.cDok = { ana: { metin: T("Yazılıyor…", "Writing…"), ikon: "saat", kapali: true, fn: function () {} } };
        if (S.cBitirDurum === "bitti" && !S.cTaslakIstek) setTimeout(function () { if (!S.taslak && !S.cTaslakIstek && cAktif() === "ilan") cTaslak(false); }, 0);
      }
      return;
    }
    var on = cOnizleme(t), bulundu = S.ifadeBulundu;
    cUstYazi(k, T("Müşterinin göreceği ilan", "The listing as the customer sees it"));
    cBaslik(k, T("İlan", "Listing"));
    // engel: tek kutu, cozumu yaninda; ana dugme her zaman ilk engeli cozer
    var engel = null;
    if (ek.length) engel = { baslik: T("Zorunlu bilgi eksik: ", "Required details missing: ") + ek.map(etiket).join(", "), ana: { metin: T("Sıradaki: ", "Next: ") + etiket(ek[0]), ikon: "ok", fn: function () { cGit(ek[0]); } } };
    else if (S.foto < fz) engel = { baslik: T("En az " + fz + " fotoğraf gerekli, şu an " + S.foto + ".", "At least " + fz + " photos are needed, there are " + S.foto + "."), ana: { metin: T("Fotoğraf çek", "Take photos"), ikon: "kamera", fn: cFotoDon } };
    else if (t.sizinti) {
      var f = t.sizinti_ifade, yanlis = !bulundu || S.cYenidenDenendi;
      engel = { sizinti: true, baslik: redCevir("ic bilgi ilana sizdi: " + (t.sizinti_sebep || "")),
        metin: (bulundu ? T("Sorunlu ifade metinde sarıyla işaretli: “" + f + "”.", "The phrase is highlighted in yellow: “" + f + "”.")
          : f ? T("Denetim “" + f + "” diyor ama bu ifade metinde yok; büyük olasılıkla yanlış alarm.", "The check names “" + f + "” but it is not in the text; most likely a false alarm.")
          : T("Denetim hangi ifade olduğunu söylemiyor.", "The check does not say which phrase.")) +
          (S.cYenidenDenendi && bulundu ? T(" Yeniden yazmak uyarıyı kaldırmadı; metinde iç bilgi yoksa yanlış alarmdır.", " Rewriting did not clear it; if the text has no internal information, it is a false alarm.") : ""),
        ana: yanlis ? { metin: T("İncelemeye gönder", "Send for review"), ikon: "gonder", fn: itirazSor } : { metin: T("Metni yeniden yaz", "Rewrite the text"), ikon: "yenile", fn: function () { cTaslak(true); } },
        yollar: [yanlis ? { metin: T("Yeniden yaz", "Rewrite"), ikon: "yenile", fn: function () { cTaslak(true); } } : { metin: T("Yanlış alarm · incelemeye gönder", "False alarm · send for review"), ikon: "gonder", fn: itirazSor },
                 bulundu ? { metin: T("İfadeyi göster", "Show the phrase"), ikon: "ok", fn: function () { var mk = document.querySelector("#e-c-is .c-ilan mark"); if (mk) { mk.scrollIntoView({ behavior: cAzalt() ? "auto" : "smooth", block: "center" }); mk.classList.add("c-vurgu"); setTimeout(function () { mk.classList.remove("c-vurgu"); }, 1600); } } } : null].filter(Boolean) };
    } else if (S.gonderRed) engel = { baslik: S.cGonderSunucu ? T("Gönderilemedi: sunucu yanıt vermedi. İlan ve bilgiler kayıtlı; yeniden gönderin.", "Not sent: the server did not respond. The listing and details are saved; send again.") : T("Gönderilemedi: ", "Could not send: ") + redCevir(S.gonderRed), ana: { metin: T("Yeniden gönder", "Send again"), ikon: "gonder", fn: function () { gonderBas(false); } } };
    if (engel) {
      var eb = el("div", "", "c-engel" + (engel.sizinti ? " sizinti" : "")); eb.setAttribute("role", "alert");
      var eu = el("div", "", "c-engel-bas"); eu.appendChild(cIk("dikkat")); eu.appendChild(el("strong", engel.baslik)); eb.appendChild(eu);
      if (engel.metin) eb.appendChild(el("p", engel.metin));
      if (engel.yollar) { var yr = el("div", "", "c-engel-yol"); engel.yollar.forEach(function (y) { yr.appendChild(cDug(y.metin, "c-ikincil-d", y.ikon, y.fn)); }); eb.appendChild(yr); }
      k.appendChild(eb);
    } else if (S.taslakEski) {
      var es = el("div", "", "c-not-satir"); es.appendChild(cIk("saat")); es.appendChild(el("span", T("Bilgiler değişti; metin eski bilgilerle yazılmıştı.", "Details changed; the text was written from the old ones.")));
      k.appendChild(es);
    }
    var u = S.ozGruplar ? ozUyelik() : {}, oneri = Object.keys(S.ozOneri || {}).filter(function (a) { return u[a] && !S.ozSecili[a]; });
    if (oneri.length && !engel) {
      var os = el("div", "", "c-not-satir"); os.appendChild(cIk("liste"));
      os.appendChild(el("span", T("Konuşmada " + oneri.length + " özellik daha geçti; seçmediğiniz için ilanda yok.", oneri.length + " more features were mentioned; they are not in the listing because you have not chosen them.")));
      os.appendChild(cDug(T("Bak", "Review"), "c-metin-d", null, function () { cGit("oz"); }));
      k.appendChild(os);
    }
    if (S.cTaslakIstek) on.classList.add("c-soluk");
    k.appendChild(on);
    // duzeltme
    var dz = el("div", "", "c-duz");
    var dl = el("label", T("Metinde neyi değiştirelim?", "What should change in the text?"), "c-etiket"); dl.htmlFor = "c-duz"; dz.appendChild(dl);
    var dr = el("div", "", "c-girdi-sat kucuk");
    var g = document.createElement("input"); g.id = "c-duz"; g.type = "text"; g.className = "c-girdi"; g.dataset.odak = "duz"; g.autocomplete = "off"; g.setAttribute("enterkeyhint", "send");
    g.placeholder = T("örn. “eşyalı olduğunu ekle”", "e.g. “add that it is furnished”"); g.value = S.cDuzTaslak || ""; g.disabled = !!S.cDuzeltiyor;
    g.oninput = function () { S.cDuzTaslak = g.value; };
    g.onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); cDuzelt(g.value); } };
    dr.appendChild(g);
    var mk = cMikDugme("c-mik-duz", T("Düzeltmeyi söyle", "Say the correction"), function (b) { return cDuzelt(b); }); mk.disabled = !!S.cDuzeltiyor; dr.appendChild(mk);
    var gb = cDug("", "c-yolla", "ok", function () { cDuzelt(g.value); }); gb.setAttribute("aria-label", T("Düzeltmeyi uygula", "Apply the correction")); gb.disabled = !!S.cDuzeltiyor; dr.appendChild(gb);
    dz.appendChild(dr);
    var dd = el("p", S.cDuzeltiyor ? T("Düzeltiliyor…", "Correcting…") : S.cDuzDurum || "", "c-durum" + (S.cDuzDurum && !S.cDuzeltiyor ? " kotu" : "")); dd.setAttribute("role", "status"); dz.appendChild(dd);
    k.appendChild(dz);
    if (engel) S.cDok = { ana: engel.ana, ikinci: engel.sizinti || S.gonderRed ? duzelt : null };
    else if (S.cTaslakIstek) S.cDok = { ana: { metin: T("Yazılıyor…", "Writing…"), ikon: "saat", kapali: true, fn: function () {} } };
    else if (S.taslakEski) S.cDok = { ana: { metin: T("Metni güncelle", "Update the text"), ikon: "yenile", fn: function () { cTaslak(false); } }, ikinci: duzelt };
    else S.cDok = { ana: { metin: T("Gönder", "Send"), ikon: "gonder", fn: function () { gonderBas(false); } }, ikinci: duzelt };
  }
  function cIskelet(m) {
    var d = el("div", "", "c-iskelet"); d.setAttribute("aria-busy", "true");
    d.appendChild(el("div", "", "c-isk-foto")); ["", "", "kisa"].forEach(function (x) { d.appendChild(el("div", "", "c-isk-sat " + x)); });
    var p = el("p", "", "c-iskelet-m"); p.appendChild(el("span", "", "c-donen")); p.appendChild(el("span", m)); d.appendChild(p);
    return d;
  }

  // ---------------------------------------------------------------- C: sonuc
  function cSonucCiz() {
    var k = $("e-c-sonuc"), d = S.gonderildi || {}, t = S.taslak || {}, a = S.alanlar || {};
    S.cDok = { ana: { metin: T("Yeni gezi başlat", "Start a new visit"), ikon: "arti", fn: function () { location.reload(); } } };
    cYenile(k, [DIL, !!d.inceleme, d.foto_uyari].join("|"), function () {
      k.textContent = "";
      var i = el("div", "", "c-sonuc-ik" + (d.inceleme ? " inceleme" : "")); i.innerHTML = CI[d.inceleme ? "saat" : "tik"]; k.appendChild(i);
      k.appendChild(el("h1", d.inceleme ? T("İncelemeye gönderildi", "Sent for review") : T("İlan gönderildi", "Listing sent")));
      k.appendChild(el("p", d.inceleme ? T("Yanlış alarm olarak işaretlendi. Ofis yöneticisi metni onaylayınca ilan CMS'e taslak olarak geçer.", "Marked as a false alarm. Once the office manager approves the text, it goes to the CMS as a draft.")
        : T("İlan kaydedildi. CMS bağlantısı açıldığında taslak olarak aktarılacak.", "The listing is saved. It goes to the CMS as a draft once the connection opens."), "c-metin"));
      var oz = el("div", "", "c-sonuc-ozet");
      if (S.fotolar.length) { var im = document.createElement("img"); im.src = S.fotolar[0]; im.alt = ""; oz.appendChild(im); }
      var y = el("div"); y.appendChild(el("strong", t.h1 || ""));
      y.appendChild(el("span", C_KONUM.slice(1, 3).filter(function (n) { return a[n]; }).map(function (n) { return a[n]; }).join(" › ")));
      if (!bosMu(a.fiyat)) y.appendChild(el("span", degerBicim("fiyat", a.fiyat, a), "c-sonuc-fiyat"));
      y.appendChild(el("span", T(S.foto + " fotoğraf", S.foto + " photos"))); oz.appendChild(y); k.appendChild(oz);
      if (d.foto_uyari) { var fu = el("p", "", "c-not-satir"); fu.appendChild(cIk("kamera")); fu.appendChild(el("span", T("En az " + S.altSinir + " fotoğraf önerilir; kalanı ofiste eklenebilir.", S.altSinir + " photos are recommended; the rest can be added at the office."))); k.appendChild(fu); }
    });
  }

  // ---------------------------------------------------------------- PARTNER: yetkisiz baglanti
  // PROTO (10 Ara 2026): jetonsuz ya da gecersiz jetonlu baglanti canlida duz "403 Yetkisiz" aciyor. Bunun yerine
  // "TEKCE is ortagimiz olun" sayfasi ve basvuru formu acilir; danisman icin de tek satirlik yol gosterilir.
  // Prototipte basvuru hicbir yere gitmez.
  var YZ_KOD = "AF93 AL355 DZ213 AD376 AO244 AG1 AR54 AM374 AU61 AT43 AZ994 BS1 BH973 BD880 BB1 BY375 BE32 BZ501 BJ229 BT975 BO591 BA387 BW267 BR55 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 CF236 TD235 CL56 CN86 CO57 KM269 CG242 CD243 CR506 CI225 HR385 CU53 CY357 CZ420 DK45 DJ253 DM1 DO1 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FJ679 FI358 FR33 GA241 GM220 GE995 DE49 GH233 GR30 GD1 GT502 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IL972 IT39 JM1 JP81 JO962 KZ7 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MR222 MU230 MX52 FM691 MD373 MC377 MN976 ME382 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NZ64 NI505 NE227 NG234 KP850 MK389 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 QA974 RO40 RU7 RW250 KN1 LC1 VC1 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TO676 TT1 TN216 TR90 TM993 TV688 UG256 UA380 AE971 GB44 US1 UY598 UZ998 VU678 VA39 VE58 VN84 YE967 ZM260 ZW263"
    .split(" ").map(function (s) { return { k: s.slice(0, 2), t: s.slice(2) }; }).concat([{ k: "XN", t: "90" }]);
  var YZ_OFIS = ["TR", "ES", "CY", "XN", "SE", "AE"];  // TEKCE ofislerinin bulundugu ulkeler (tekce.com)
  var YZ = { acik: false, dokunuldu: {}, ulkeElle: false, gonderiliyor: false, bitti: null };
  function yzUlkeAd(k) {
    if (k === "XN") return T("Kuzey Kıbrıs", "North Cyprus");
    try { return new Intl.DisplayNames([DIL], { type: "region" }).of(k) || k; } catch (e) { return k; }
  }
  function yzSecenekler() {
    var sira = YZ_KOD.slice().sort(function (a, b) { return yzUlkeAd(a.k).localeCompare(yzUlkeAd(b.k), DIL); });
    var ofis = YZ_OFIS.map(function (k) { return YZ_KOD.filter(function (x) { return x.k === k; })[0]; });
    function doldur(sec, bas, bicim) {
      var eski = sec.value; sec.innerHTML = "";
      var b = el("option", bas); b.value = ""; b.disabled = true; sec.appendChild(b);
      [[T("TEKCE ofisi olan ülkeler", "Countries with a TEKCE office"), ofis], [T("Bütün ülkeler", "All countries"), sira]].forEach(function (g) {
        var og = document.createElement("optgroup"); og.label = g[0];
        g[1].forEach(function (x) { var o = el("option", bicim(x)); o.value = x.k; og.appendChild(o); });
        sec.appendChild(og);
      });
      sec.value = eski || "";
      if (!sec.value) sec.selectedIndex = 0;
    }
    doldur($("yz-kod"), T("Kod", "Code"), function (x) { return yzUlkeAd(x.k) + " (+" + x.t + ")"; });
    doldur($("yz-ulke"), T("Ülke seçin", "Choose a country"), function (x) { return yzUlkeAd(x.k); });
    yzKodGoster(); yzUlkeRenk();
  }
  function yzKodGoster() {
    var k = $("yz-kod").value, x = YZ_KOD.filter(function (y) { return y.k === k; })[0], g = $("yz-kod-gor");
    g.innerHTML = ""; g.classList.toggle("bos", !x);
    if (!x) { g.textContent = T("Kod", "Code"); return; }
    g.appendChild(el("small", k === "XN" ? "KKTC" : k)); g.appendChild(document.createTextNode("+" + x.t));
  }
  function yzUlkeRenk() { $("yz-ulke").classList.toggle("bos", !$("yz-ulke").value); }
  function yzVarsayilanKod() {
    var l = (navigator.languages && navigator.languages[0]) || navigator.language || "", m = /-([A-Z]{2})$/i.exec(l);
    var k = DIL === "tr" ? "TR" : m ? m[1].toUpperCase() : "";  // Turkce sayfada +90; otekinde tarayici bolgesi
    return YZ_KOD.some(function (x) { return x.k === k; }) ? k : "";
  }
  function yzKontrol(ad) {
    var v = function (id) { return ($(id).value || "").trim(); };
    if (ad === "ad") { var a = v("yz-ad"); return !a ? T("Adınızı ve soyadınızı yazın.", "Enter your full name.") : a.length < 3 ? T("Ad soyad en az 3 harf olmalı.", "Your name needs at least 3 letters.") : ""; }
    if (ad === "tel") {
      var r = v("yz-tel").replace(/\D/g, "");
      if (!$("yz-kod").value) return T("Ülke kodunu seçin.", "Choose the country code.");
      return !r ? T("Cep telefonunuzu yazın.", "Enter your mobile number.") : (r.length < 6 || r.length > 14) ? T("Numara 6–14 rakam olmalı.", "The number should have 6–14 digits.") : "";
    }
    if (ad === "eposta") { var e = v("yz-eposta"); return !e ? T("E-posta adresinizi yazın.", "Enter your email address.") : !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/.test(e) ? T("Bu e-posta adresi eksik görünüyor; örn. ad@sirket.com", "This email looks incomplete, e.g. name@company.com") : ""; }
    if (ad === "ulke") return v("yz-ulke") ? "" : T("Çalıştığınız ülkeyi seçin.", "Choose the country you work in.");
    if (ad === "izin") return $("yz-izin").checked ? "" : T("Devam etmek için onay kutusunu işaretleyin.", "Tick the box to continue.");
    return "";
  }
  var YZ_ALAN = { ad: "yz-ad", tel: "yz-tel", eposta: "yz-eposta", ulke: "yz-ulke", izin: "yz-izin" };
  function yzAlanCiz(ad) {
    var h = YZ.dokunuldu[ad] ? yzKontrol(ad) : "", kap = document.querySelector('#e-yetkisiz [data-alan-ad="' + ad + '"]');
    kap.classList.toggle("hatali", !!h);
    $(YZ_ALAN[ad] + "-h").textContent = h;
    $(YZ_ALAN[ad]).setAttribute("aria-invalid", h ? "true" : "false");
    if (ad === "tel") { var kodYok = !!h && !$("yz-kod").value; $("yz-kod").setAttribute("aria-invalid", kodYok ? "true" : "false"); $("yz-tel").setAttribute("aria-invalid", h && !kodYok ? "true" : "false"); }
    return h;
  }
  function yzSayac() { $("yz-not-say").textContent = ($("yz-not").value || "").length + " / 500"; }
  function yzTamamCiz() {
    if (!YZ.bitti) return;
    var ilk = YZ.bitti.ad.split(/\s+/)[0];
    $("yz-tamam-bas").textContent = T("Teşekkürler, " + ilk + ".", "Thank you, " + ilk + ".");
    $("yz-tamam-metin").textContent = T("Başvurunuz bize ulaştı. Partner ekibimiz sizinle iletişime geçecek.", "We have your application. Our partner team will contact you.");
  }
  function yzDil() {
    if (!$("e-yetkisiz") || !YZ) return;
    $("yz-dil-tr").classList.toggle("secili", DIL === "tr"); $("yz-dil-en").classList.toggle("secili", DIL === "en");
    $("yz-dil-tr").setAttribute("aria-pressed", DIL === "tr"); $("yz-dil-en").setAttribute("aria-pressed", DIL === "en");
    if (!YZ.acik) return;
    document.title = T("TEKCE Sesli İlan · İş ortaklarına özel", "TEKCE Voice Listing · Partners only");
    yzSecenekler();
    Object.keys(YZ_ALAN).forEach(yzAlanCiz);
    if (!YZ.gonderiliyor) $("yz-gonder").querySelector(".yz-gonder-metin").textContent = T("Başvuruyu gönder", "Send application");
    yzTamamCiz();
  }
  function yetkisizAc() {
    if (YZ.acik) return;
    YZ.acik = true;
    document.documentElement.classList.add("yetkisiz");
    document.documentElement.setAttribute("data-ekran", "yetkisiz");
    $("e-yetkisiz").classList.remove("gizli");
    [].slice.call(document.querySelectorAll("#e-yetkisiz .yz-logo, #e-yetkisiz .yz-logo-k")).forEach(function (e) { e.innerHTML = window.TEKCE_LOGO || "TEKCE"; });
    yzDil();
    $("yz-kod").value = yzVarsayilanKod(); yzKodGoster();
    if (!YZ.ulkeElle && $("yz-kod").value) { $("yz-ulke").value = $("yz-kod").value; yzUlkeRenk(); }
    kaydirBasa();
  }
  function yzGonder(ev) {
    ev.preventDefault();
    if (YZ.gonderiliyor) return;
    var ilk = null;
    Object.keys(YZ_ALAN).forEach(function (ad) { YZ.dokunuldu[ad] = true; if (yzAlanCiz(ad) && !ilk) ilk = ad; });
    if (ilk) {
      var g = $(YZ_ALAN[ilk]); g.focus({ preventScroll: true });
      g.closest(".yz-alan").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      return;
    }
    YZ.gonderiliyor = true;
    var d = $("yz-gonder"); d.setAttribute("aria-busy", "true"); d.querySelector(".yz-gonder-metin").textContent = T("Gönderiliyor…", "Sending…");
    // Prototip: istek yok. Canlida partner ekibinin CRM'ine ya da partner@tekce.com'a gider.
    setTimeout(function () {
      YZ.gonderiliyor = false; d.removeAttribute("aria-busy");
      YZ.bitti = { ad: $("yz-ad").value.trim(), eposta: $("yz-eposta").value.trim() };
      $("yz-form").classList.add("gizli"); $("yz-tamam").classList.remove("gizli");
      yzTamamCiz();
      $("yz-form-kart").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      $("yz-tamam").focus({ preventScroll: true });
    }, 1100);
  }
  (function () {
    $("yz-dil-tr").onclick = function () { dilSec("tr", true); };
    $("yz-dil-en").onclick = function () { dilSec("en", true); };
    $("yz-form").addEventListener("submit", yzGonder);
    Object.keys(YZ_ALAN).forEach(function (ad) {
      var g = $(YZ_ALAN[ad]);
      g.addEventListener("blur", function () { if (g.value || ad === "izin") { YZ.dokunuldu[ad] = true; yzAlanCiz(ad); } });
      g.addEventListener(ad === "ulke" || ad === "izin" ? "change" : "input", function () { if (YZ.dokunuldu[ad]) yzAlanCiz(ad); });
    });
    $("yz-kod").addEventListener("change", function () {
      yzKodGoster();
      if (!YZ.ulkeElle) { $("yz-ulke").value = $("yz-kod").value; yzUlkeRenk(); if (YZ.dokunuldu.ulke) yzAlanCiz("ulke"); }
      if (YZ.dokunuldu.tel) yzAlanCiz("tel");
    });
    $("yz-ulke").addEventListener("change", function () { YZ.ulkeElle = true; yzUlkeRenk(); });
    $("yz-not").addEventListener("input", yzSayac);
    document.querySelector("#e-yetkisiz .yz-kapak-dugme").addEventListener("click", function (e) {
      e.preventDefault();
      $("yz-form-kart").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      setTimeout(function () { $("yz-ad").focus({ preventScroll: true }); }, 450);
    });
  })();

  // ---------------------------------------------------------------- C: baglantilar
  cKur();
  (function () {
    var gozcu = new MutationObserver(function (l) {
      var yalnizSerit = l.every(function (m) { return $("isleniyor").contains(m.target); });
      clearTimeout(S.cGozZaman);
      S.cGozZaman = setTimeout(function () { if (V() !== "c") return; if (yalnizSerit && document.documentElement.getAttribute("data-ekran") === "c-is") cSeritCiz(); else cCiz(); }, 0);
    });
    [["uyari", { attributes: true, childList: true, characterData: true, subtree: true }], ["isleniyor", { attributes: true, childList: true, characterData: true, subtree: true }],
     ["k-devam", { attributes: true }], ["devam-bilgi", { childList: true, characterData: true, subtree: true }], ["b-basla", { attributes: true }], ["b-devam", { attributes: true }],
     ["ana-ekran", { attributes: true }], ["b-ana-ekran", { attributes: true }]].forEach(function (x) { gozcu.observe($(x[0]), x[1]); });
  })();
  window.addEventListener("online", function () { cCiz(); });
  window.addEventListener("offline", function () { cCiz(); });
  if (V() === "c") cEkran("baslangic");

  window.PROTO_YENILE = function () {
    bagliYer(); alanlariCiz();
    turKutuCiz(); adimCiz();
    if (S.ozGruplar) ozelliklerCiz();
    if (S.taslak) taslakGovdeCiz();
    if (S.adim) ekran(S.adim);
    else if (V() === "c") cEkran("baslangic");
    else ["kayit", "c-giris", "c-is", "c-sonuc"].forEach(function (e) { if (e !== "kayit") $("e-" + e).classList.add("gizli"); });
  };
  turKutuCiz();
  dilUygula();
  window.addEventListener("online", akit);
  if (!JETON) yetkisizAc(); else { acikGeziSor(); izinYokla(); }
  anaEkranCiz();
  $("b-ana-ekran").onclick = function () { if (S.kurIstek) { S.kurIstek.prompt(); S.kurIstek = null; } anaEkranCiz(); };
  $("b-ana-ekran-gec").onclick = function () { try { localStorage.setItem("ana_ekran_gec", "1"); } catch (e) {} anaEkranCiz(); };
})();
