// Orijinal (mock/) ile yeni tasarimi (prototip/) yan yana gosterir ve kullanicinin bir telefonda yaptigini
// otekinde de yapar. Iki uygulamaya da dokunmaz: ayni kokenden sunuldugu icin iframe belgelerine disaridan
// dinleyici takar. Yalniz gercek kullanici olaylari (isTrusted) aktarilir; aktarilan olay geri yansimaz.
(function () {
  "use strict";
  var F = { eski: document.getElementById("f-eski"), yeni: document.getElementById("f-yeni") };
  var ADRES = { eski: "../mock/index.html", yeni: "../prototip/index.html" };
  var esleAcik = document.getElementById("esle");
  var durum = document.getElementById("durum"), durumMetin = document.getElementById("durum-metin");
  var tasarimSec = document.getElementById("tasarim"), senaryoSec = document.getElementById("senaryo");
  var AD = { eski: "orijinal", yeni: "yeni tasarım" };
  var TASARIM_AD = { a: "A · Düzenli", b: "B · Canlı ilan", c: "C · Sıradaki iş" };

  // Ayni dugme iki uygulamada farkli adla duruyorsa. null: karsiligi yok, aktarma.
  var ESLE_ID = {
    yeni: { "not-adres": "adres-girdi", "b-not-adres-ses": null, "b-duz-yaz": null, "duz-metin": null, "b-onay-hayir": null },
    eski: {}
  };
  // Yeni tasarimda onay penceresi acan dugmeler: orijinale ancak "evet"e basilinca aktarilir.
  var bekleyen = null;

  function belge(k) { try { return F[k].contentDocument; } catch (e) { return null; } }
  function pencere(k) { try { return F[k].contentWindow; } catch (e) { return null; } }
  function obur(k) { return k === "eski" ? "yeni" : "eski"; }
  function gorunur(e) { return !!(e && (e.offsetWidth || e.offsetHeight || e.getClientRects().length)); }
  function yaz(m, tur) { durumMetin.textContent = m; durum.className = tur || ""; }
  function harf(s) { return (s || "").toLocaleLowerCase("tr").replace(/[^a-zçğıöşüâîû]+/g, ""); }

  function sorgu() {
    var q = new URLSearchParams({ j: "mock", cihaz: "sahte", sizinti: senaryoSec.value, t: Date.now() });
    return q;
  }
  // Canli sunucu jetonsuz ya da gecersiz jetonlu baglantiya duz metin "Yetkisiz" (403) dondurur; soldaki telefon onu gosterir.
  var CANLI_403 = '<!doctype html><html><head><meta name="color-scheme" content="light dark"></head><body style="margin:8px"><pre style="word-wrap:break-word;white-space:pre-wrap;font:13px monospace">Yetkisiz</pre></body></html>';
  function yetkisizMi() { return senaryoSec.value === "yetkisiz"; }
  function yukle(sifirla) {
    var q = sorgu(); if (sifirla) q.set("sifirla", "1");
    q.set("tasarim", tasarimSec.value);
    try { localStorage.setItem("proto_tasarim", tasarimSec.value); } catch (e) {}
    bekleyen = null;
    if (yetkisizMi()) {
      var y = new URLSearchParams({ yetkisiz: "1", cihaz: "sahte", tasarim: tasarimSec.value, t: Date.now() });
      F.eski.removeAttribute("src"); F.eski.srcdoc = CANLI_403;
      F.yeni.src = ADRES.yeni + "?" + y.toString();
      yaz("Jetonsuz bağlantı: orijinal düz “Yetkisiz” yazısı gösteriyor, yeni tasarım partner başvuru sayfasını açıyor. Eşleme bu senaryoda kapalı.", "kapali");
      return;
    }
    q.set("yetkisiz", "0");
    F.eski.removeAttribute("srcdoc");
    F.eski.src = ADRES.eski + "?" + q.toString();
    F.yeni.src = ADRES.yeni + "?" + q.toString();
    yaz("Herhangi bir telefonda dokunun; öteki telefon da aynı adımı yapar.");
  }

  // ---------------------------------------------------------------- karsiligi bulma
  function karsilik(k, e) {
    var hedef = obur(k), d = belge(hedef); if (!d) return null;
    if (e.id && Object.prototype.hasOwnProperty.call(ESLE_ID[k], e.id)) {
      var m = ESLE_ID[k][e.id]; return m ? d.getElementById(m) : null;
    }
    if (e.id) { var ayni = d.getElementById(e.id); if (ayni) return ayni; }
    // Adim seridi: orijinalde "1. Bilgiler", yenide numara + ad + rozet. Adim adina gore eslenir.
    var serit = e.closest("#adimlar");
    if (serit) return metinle(d.getElementById("adimlar"), e, "button, .adim, [role=tab]");
    // Kimligi olan en yakin kapsayicinin icinde ayni yazili dugme.
    var kap = e.parentElement; while (kap && !kap.id) kap = kap.parentElement;
    var dkap = kap && d.getElementById(kap.id);
    return metinle(dkap || d.body, e, "button, a, [role=button]") || (dkap ? metinle(d.body, e, "button, a, [role=button]") : null);
  }
  function metinle(kok, e, secici) {
    if (!kok) return null;
    var aranan = harf(e.textContent); if (!aranan) return null;
    var adaylar = [].slice.call(kok.querySelectorAll(secici)).filter(gorunur);
    var tam = adaylar.filter(function (a) { return harf(a.textContent) === aranan; });
    if (tam.length) return tam[0];
    var kismi = adaylar.filter(function (a) { var h = harf(a.textContent); return h && (h.indexOf(aranan) >= 0 || aranan.indexOf(h) >= 0); });
    return kismi.length === 1 ? kismi[0] : null;
  }
  function ad(e) { return (e.textContent || e.getAttribute("aria-label") || e.id || "").replace(/\s+/g, " ").trim().slice(0, 40); }

  // ---------------------------------------------------------------- tur agaci
  // Orijinalde 6 duz tur (acilir liste); yenide 4 ana tur (zorunlu) + istege bagli alt tur.
  var ANA = ["Daire", "Ev", "Ticari", "Arsa"];
  var ESKI_YENI = { "Daire": ["Daire", ""], "Penthouse": ["Daire", "Penthouse"], "Villa": ["Ev", "Müstakil villa"], "Müstakil Ev": ["Ev", ""], "Dükkan": ["Ticari", "Dükkan"], "Arsa": ["Arsa", ""] };
  function yeniTurOku() {
    var d = belge("yeni"), alt = d && d.querySelector(".alt-tur[aria-pressed=true]");
    return [d ? d.getElementById("tur").value : "", alt ? alt.dataset.odak.slice(4) : ""];
  }
  function eskiyeCevir(t) {
    if (t[0] === "Daire") return t[1] === "Penthouse" ? "Penthouse" : "Daire";
    if (t[0] === "Ev") return /villa/.test(t[1]) ? "Villa" : "Müstakil Ev";
    if (t[0] === "Ticari") return "Dükkan";
    return t[0];
  }
  function yeniyeUygula(eskiDeger) {
    var d = belge("yeni"), t = ESKI_YENI[eskiDeger]; if (!d || !t) return;
    if (d.getElementById("tur").value !== t[0]) {
      var l = [].slice.call(d.querySelectorAll("#tur-kutular .tur-kutu, .c-tur")).filter(gorunur), b = l[ANA.indexOf(t[0])];
      if (b) b.click();
    }
    setTimeout(function () {
      var acik = d.querySelector(".alt-tur[aria-pressed=true]"), hedef = t[1] && d.querySelector('.alt-tur[data-odak="alt-' + t[1] + '"]');
      if (hedef && hedef !== acik) hedef.click(); else if (!t[1] && acik) acik.click();
    }, 0);
  }

  // ---------------------------------------------------------------- aktarma
  function tikla(k, e) {
    var hedef = obur(k), d = belge(hedef);
    // Tur secimi yenide (ana tur kutusu ya da alt tur) -> orijinaldeki acilir liste.
    if (k === "yeni" && e.closest(".tur-kutu, .c-tur, .alt-tur")) {
      setTimeout(function () {
        var deger = eskiyeCevir(yeniTurOku()), s = d.getElementById("tur");
        if (deger && s.value !== deger) { s.value = deger; s.dispatchEvent(new Event("change", { bubbles: true })); }
        if (deger) yaz("Tür: orijinalde “" + deger + "” seçildi (orijinalde alt tür yok).");
      }, 30);
      return;
    }
    // Orijinalde baslatinca yenide tur bossa orijinaldeki tur uygulanir, sonra baslatilir.
    if (k === "eski" && e.id === "b-basla") {
      yeniyeUygula(belge("eski").getElementById("tur").value);
      setTimeout(function () { var b = d.getElementById("b-basla"); if (b) b.click(); yaz("“" + ad(e) + "” → yeni tasarımda da yapıldı."); }, 40);
      return;
    }
    // Onay penceresine cevap (yalniz yeni tasarimda var).
    if (k === "yeni" && e.id === "b-onay-evet") {
      if (bekleyen && bekleyen.e) { bekleyen.e.click(); yaz("Onaylandı: “" + bekleyen.ad + "” orijinalde de yapıldı."); }
      bekleyen = null; return;
    }
    if (k === "yeni" && e.id === "b-onay-hayir") { bekleyen = null; yaz("Vazgeçildi; orijinalde bir şey yapılmadı."); return; }

    var k2 = karsilik(k, e);
    if (k === "yeni") {
      // Yeni tasarimda bu dugme once onay soruyorsa orijinali onaya kadar beklet.
      setTimeout(function () {
        var onay = belge("yeni").getElementById("onay");
        if (onay && !onay.classList.contains("gizli") && gorunur(onay)) {
          bekleyen = { e: k2, ad: ad(e) };
          yaz("Yeni tasarım önce onay soruyor (“" + ad(e) + "”). Orijinalde onay yok; “evet” deyince orada da yapılacak.", "yok");
        } else if (k2 && k2.id === "b-basla" && !belge("yeni").getElementById("tur").value) {
          yaz("Yeni tasarımda önce mülk türü seçilmeli; orijinal başlatılmadı.", "yok");
        } else if (k2) { k2.click(); yaz("“" + ad(e) + "” → orijinalde de yapıldı."); }
        else yaz("“" + ad(e) + "” yalnız yeni tasarımda var; orijinalde karşılığı yok.", "yok");
      }, 60);
      return;
    }
    if (!k2) { yaz("“" + ad(e) + "” orijinalde var; yeni tasarımda aynı yerde karşılığı yok.", "yok"); return; }
    k2.click();
    // Orijinalde dogrudan olan bir is yenide onay soruyorsa (orn. Bitir) onu da onayla.
    setTimeout(function () {
      var onay = d.getElementById("onay");
      if (onay && !onay.classList.contains("gizli") && gorunur(onay)) d.getElementById("b-onay-evet").click();
    }, 120);
    yaz("“" + ad(e) + "” → yeni tasarımda da yapıldı.");
  }

  function deger(k, e, olay) {
    var hedef = obur(k), d = belge(hedef), k2 = null;
    if (e.dataset && e.dataset.alan) k2 = d.querySelector('[data-alan="' + e.dataset.alan + '"]');
    else if (e.type === "checkbox" && e.dataset && e.dataset.ad) k2 = d.querySelector('input[type=checkbox][data-ad="' + CSS.escape(e.dataset.ad) + '"]');
    else if (e.id && Object.prototype.hasOwnProperty.call(ESLE_ID[k], e.id)) { var m = ESLE_ID[k][e.id]; k2 = m && d.getElementById(m); }
    else if (e.id) k2 = d.getElementById(e.id);
    if (!k2) { if (olay === "change") yaz("Bu alan yalnız " + AD[k] + " tarafta var.", "yok"); return; }
    if (e.type === "checkbox") { if (olay !== "change" || k2.checked === e.checked) return; k2.checked = e.checked; }
    else k2.value = e.value;
    k2.dispatchEvent(new Event(olay, { bubbles: true }));
    if (olay === "change") yaz("Değer " + AD[hedef] + " tarafa da yazıldı.");
  }

  // ---------------------------------------------------------------- dinleyiciler
  function bagla(k) {
    var d = belge(k), w = pencere(k); if (!d || !w) return;
    if (k === "yeni") {
      // Ust cubuk ve yan panel bu sayfada; iframe icinde gizlenir.
      var st = d.createElement("style");
      st.textContent = "#proto-cubuk,#proto-panel{display:none!important}";
      d.head.appendChild(st);
      var dugme = d.querySelector('#proto-cubuk .pc-segment button[data-t="' + tasarimSec.value + '"]'); if (dugme) dugme.click();
    }
    d.addEventListener("click", function (ev) {
      if (!ev.isTrusted || !esleAcik.checked || yetkisizMi()) return;
      var t = ev.target;
      if (t.closest("label, input, select, textarea")) return; // degerler change ile aktarilir
      var e = t.closest("button, a, [role=button], .tur-kutu, .adim");
      if (!e || e.disabled) return;
      tikla(k, e);
    }, true);
    ["input", "change"].forEach(function (olay) {
      d.addEventListener(olay, function (ev) {
        if (!ev.isTrusted || !esleAcik.checked || yetkisizMi()) return;
        var e = ev.target;
        if (e.id === "tur") { // orijinaldeki acilir liste -> yenideki kutular
          if (olay !== "change") return;
          yeniyeUygula(e.value);
          var t = ESKI_YENI[e.value] || [e.value, ""];
          yaz("Tür: " + e.value + " → yeni tasarımda " + t[0] + (t[1] ? " · " + t[1] : "") + " seçildi."); return;
        }
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName)) deger(k, e, olay);
      }, true);
    });
  }
  F.eski.addEventListener("load", function () { bagla("eski"); });
  F.yeni.addEventListener("load", function () { bagla("yeni"); });

  // ---------------------------------------------------------------- ust cubuk
  esleAcik.onchange = function () {
    yaz(esleAcik.checked ? "Eşleme açık: bir telefonda yapılan, ötekinde de yapılır." : "Eşleme kapalı: telefonlar birbirinden bağımsız.", esleAcik.checked ? "" : "kapali");
  };
  tasarimSec.onchange = function () {
    document.getElementById("yeni-ad").textContent = TASARIM_AD[tasarimSec.value];
    var d = belge("yeni"), b = d && d.querySelector('#proto-cubuk .pc-segment button[data-t="' + tasarimSec.value + '"]');
    if (b) b.click(); else yukle(false);
    yaz("Yeni tasarım: " + TASARIM_AD[tasarimSec.value] + ". Gezi olduğu yerden devam ediyor.");
  };
  var oncekiSenaryo = senaryoSec.value;
  senaryoSec.onchange = function () {
    // Yetkisiz senaryo sayfa acilisinda belli olur: girip cikarken iki telefon da yeniden yuklenir.
    var gecis = yetkisizMi() || oncekiSenaryo === "yetkisiz"; oncekiSenaryo = senaryoSec.value;
    if (!yetkisizMi()) { try { sessionStorage.setItem("mock_sizinti", senaryoSec.value); } catch (e) {} }
    if (gecis) { yukle(false); return; }
    var s = { "1": "adres", "ad": "ad" }[senaryoSec.value] || "";
    ["eski", "yeni"].forEach(function (k) { var w = pencere(k); if (w && w.MOCK) w.MOCK.ayar.sizinti = s; });
    var p = belge("yeni") && belge("yeni").getElementById("pc-senaryo"); if (p) p.value = senaryoSec.value;
    yaz("Senaryo değişti; İlan adımında geçerli olur.");
  };
  document.getElementById("bastan").onclick = function () {
    ["eski", "yeni"].forEach(function (k) { var w = pencere(k); try { if (w && w.MOCK) w.MOCK.sifirla(); } catch (e) {} });
    yukle(true);
  };

  // Dil secilmemisse Turkce baslar (iki uygulama ayni anahtari paylasir).
  try { if (!localStorage.getItem("ilan_dil")) localStorage.setItem("ilan_dil", "tr"); } catch (e) {}
  // Iki telefon ekrana sigsin diye olcek.
  function olcekle() {
    var ust = document.querySelector("header").offsetHeight + document.getElementById("durum").offsetHeight + 80;
    var o = Math.min(1, (innerHeight - ust) / 880, (innerWidth - 60) / (2 * 420 + 40));
    document.documentElement.style.setProperty("--olcek", Math.max(0.45, o).toFixed(3));
  }
  addEventListener("resize", olcekle); olcekle();
  try { var t = localStorage.getItem("proto_tasarim"); if (TASARIM_AD[t]) { tasarimSec.value = t; document.getElementById("yeni-ad").textContent = TASARIM_AD[t]; } } catch (e) {}
  try { var sz = sessionStorage.getItem("mock_sizinti"); if (sz) senaryoSec.value = sz; } catch (e) {}
  yukle(true);
})();
