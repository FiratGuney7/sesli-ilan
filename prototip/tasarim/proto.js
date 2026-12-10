// PROTOTIP KATMANI: tasarim degistirme cubugu, telefon cercevesi, TEKCE logosu ve ikonlar.
// Uygulamanin kendisi degil; gercek uygulamaya tasinmaz (yalniz IKON ve logo tasinabilir).
(function () {
  "use strict";
  var cizgi = function (d, ek) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' + (ek || "") + ">" + d + "</svg>"; };
  window.IKON = {
    kamera: cizgi('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>'),
    video: cizgi('<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10.5l5-3v9l-5-3z"/>'),
    bitir: cizgi('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    tik: cizgi('<path d="M5 12.5l4.5 4.5L19 7.5"/>', ' stroke-width="2.6"'),
    saat: cizgi('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', ' stroke-width="2.2"'),
    bilgi: cizgi('<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
    yildiz: cizgi('<path d="M12 3.8l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L12 16.4 6.9 19.2 8 13.6 3.8 9.7l5.7-.7z"/>'),
    kalem: cizgi('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>'),
    belge: cizgi('<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h6"/>'),
    yatak: cizgi('<path d="M3 18V7M3 14h18v4M21 14v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11" r="1.8"/>'),
    banyo: cizgi('<path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M6 12V6a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>'),
    alan: cizgi('<path d="M4 4h16v16H4z"/><path d="M4 9h5M15 20v-5M9 4v5"/>'),
    kat: cizgi('<path d="M4 20h16M6 20V8l6-4 6 4v12M10 20v-4h4v4M9 11h6"/>'),
    yenile: cizgi('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>'),
    daire: cizgi('<path d="M5 21V4h10v17M15 9h4v12M3 21h18"/><path d="M8 7h1M11 7h1M8 10h1M11 10h1M8 13h1M11 13h1M8 16h1M11 16h1"/>'),
    villa: cizgi('<path d="M3 11l9-7 9 7M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/><path d="M2 20h20"/>'),
    arsa: cizgi('<path d="M3 17l5-9 5 6 3-4 5 7z"/><path d="M3 20h18"/>'),
    dukkan: cizgi('<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M9 20v-6h6v6"/>'),
    penthouse: cizgi('<path d="M6 21V9h12v12M3 21h18M8 9V6l4-2 4 2v3"/><path d="M9 12h1M14 12h1M9 15h1M14 15h1M9 18h1M14 18h1"/>'),
    arti: cizgi('<path d="M12 5v14M5 12h14"/>', ' stroke-width="2.2"'),
    pin: cizgi('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    ev: cizgi('<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>')
  };
  var LOGO = '<svg viewBox="0 0 222.643 53" aria-hidden="true" fill="currentColor"><path d="M97.829,16.6h29.064v7.24H116.551V49.044h-8.427V23.838H97.829Z" transform="translate(-38.05 -6.456)"/><path d="M156.483,16.6h25.473v6.843H164.91v5.915H179.13v5.915H164.91V42.2h17.045v6.843H156.483Z" transform="translate(-60.863 -6.456)"/><path d="M227.089,32.27l13.55,16.775H230.2L219.955,36.022H217.7V49.044h-8.427V16.6H217.7V29.4h1.724l9.72-12.8h10.007Z" transform="translate(-81.397 -6.456)"/><path d="M269.353,32.478a9.251,9.251,0,0,0,.694,3.576,8.612,8.612,0,0,0,1.963,2.914,9.5,9.5,0,0,0,3.016,1.965,9.932,9.932,0,0,0,3.855.728,11.086,11.086,0,0,0,4.908-1.060,12.673,12.673,0,0,0,3.807-2.826l6.559,4.5a18.9,18.9,0,0,1-5.961,4.745,21.411,21.411,0,0,1-4.261,1.611,19.412,19.412,0,0,1-5,.618,20.4,20.4,0,0,1-7.400-1.300,17.569,17.569,0,0,1-5.793-3.576,16.462,16.462,0,0,1-3.782-5.319,15.9,15.9,0,0,1-1.365-6.577A15.49,15.49,0,0,1,262,25.922a17.107,17.107,0,0,1,3.855-5.363,17.847,17.847,0,0,1,5.746-3.6,19.286,19.286,0,0,1,7.134-1.3,19,19,0,0,1,8.475,1.854,17.34,17.34,0,0,1,6.224,5.033l-6.751,4.282a12.963,12.963,0,0,0-3.328-2.560,9.5,9.5,0,0,0-4.621-1.060,9.386,9.386,0,0,0-6.751,2.759,9.046,9.046,0,0,0-1.939,2.936,9.255,9.255,0,0,0-.694,3.576" transform="translate(-101.355 -6.091)"/><path d="M322.671,16.6h25.472v6.843H331.1v5.915h14.22v5.915H331.1V42.2h17.045v6.843H322.671Z" transform="translate(-125.501 -6.456)"/><path d="M0,0V53H18.622V49.534H3.466V3.463H49.537V49.534H34.38V53H53V0Z"/><path d="M36.044,16.606H16.468v9.539h.582Q17.572,18,24.319,18h3.564V49.046l10.008-4.6V16.608H36.044Z" transform="translate(-6.405 -6.459)"/><path d="M64.012,26.145h.581V16.607H55.738V18h1q6.748,0,7.271,8.142" transform="translate(-21.679 -6.459)"/></svg>';
  window.TEKCE_LOGO = LOGO;

  var TASARIMLAR = {
    a: { ad: "A · Düzenli", baslik: "A · Düzenli (evrim)",
      ozet: "Orijinaldeki 6 ekran aynen korunur: Başlangıç, Gezi, Bilgiler, Özellikler, Not, İlan. Gönderim sonucu ayrı ekran değil, İlan ekranında görünür. En hızlı devreye alınabilecek seçenek.",
      maddeler: ["Bir ekran, bir iş, bir durum mesajı, bir ana düğme; aynı bilgi iki kez görünmez", "Başlık altında tek cümle: bu ekranda ne yapılacak", "İlerleme dört ince çizgi; rozet ve sayaç yok", "Gezide yalnız süre, fotoğraf ve henüz söylenmeyenler; sorun yoksa durum göstergesi yok", "Yakalanan bilgiler ve özellik başlıkları kapalı gelir, istenince açılır", "İlan ekranında tek durum kartı: dört satır, dokun ve düzelt", "Sol üstte önceki adımın adıyla geri; altta tek ana düğme"] },
    b: { ad: "B · Canlı ilan", baslik: "B · Canlı ilan",
      ozet: "Bitir'den sonra adım yok: ekran ilanın kendisidir ve yerinde düzenlenir. Eksik bilgi ilanın içinde boş kutu olarak görünür; dokununca alttan düzenleyici açılır. Alttaki çubuk her an tek bir sonraki işi söyler.",
      maddeler: ["Üç ekran: Başlangıç, Gezi (tam ekran kamera), İlan. Gönderince sonuç ekranı", "İlan metni Bitir'den hemen sonra yazılır; ajan formu değil, müşterinin göreceği ilanı düzeltir",
        "Eksik zorunlu bilgi ilanda kesik çizgili kutu: dokun, yaz ya da söyle, \"Kaydet · sıradaki\" bir sonraki eksiğe geçer", "Alt çubuk: \"Sıradaki: Fiyat\" → \"Metni güncelle\" → \"Gönder\". Tek iş, tek düğme",
        "Özellikler çip: seçili dolu, videoda görülen ve öneriler kesik çizgili tek dokunuşla eklenir; \"Tümü\" aramalı liste açar", "Sızıntı metnin içinde işaretli, çözümü hemen üstünde: Yeniden yaz · Kendim düzelteyim · Yanlış alarm",
        "Ofis notu aynı sayfanın dibinde, kilitli bölüm: adres ve not ilana asla girmez"] },
    c: { ad: "C · Sıradaki iş", baslik: "C · Sıradaki iş",
      ozet: "Ekran her an tek işi gösterir. Bitir'e basınca bekleme yok: yükleme ve okuma üstteki şeritte sürerken eksik bilgiler tek tek sorulur. Üstte künye (ne var, ne eksik), ortada o anki iş, altta tek ana düğme.",
      maddeler: ["Gezi tam ekran kamera; henüz söylenmeyenler altta çip, dokununca yazılır. Duyulan her bilgi \"Duydum · Geri al\" ile görünür",
        "Bitir'i basılı tutmak doğrudan bitirir, dokunmak özet açar; fotoğraf azsa bir kez \"Fotoğraf çekmeye dön\" denir",
        "Bitir'den hemen sonra sıradaki iş açılır: \"Eksik bilgi 1/3 · Satış fiyatı ne kadar?\" Yaz ya da Söyle, Kaydet · sıradaki",
        "Künye: tür ve yer genelden özele, eksikler boş halka, girilenler tik; her çip ilgili işe atlar",
        "İlan kartı müşterinin göreceği ilandır; engel tek kutu, ana düğme her zaman ilk engeli çözer, en sonda Gönder",
        "Düzeltme sonrası değişen bölümler işaretlenir; sızıntıda yeniden yazma işe yaramazsa ana düğme \"İncelemeye gönder\" olur",
        "Ofis notu kilitli kart: adres ve not ilana asla girmez"] }
  };
  var SENARYO = [["0", "Normal akış"], ["1", "Sızıntı: sokak adı metinde"], ["ad", "Yanlış alarm (canlıdaki gibi)"], ["yetkisiz", "Yetkisiz bağlantı: partner sayfası"]];

  var kok = document.documentElement;
  var t0 = "a"; try { t0 = localStorage.getItem("proto_tasarim") || new URLSearchParams(location.search).get("tasarim") || "a"; } catch (e) {}
  if (!TASARIMLAR[t0]) t0 = "a";
  kok.setAttribute("data-tasarim", t0);
  kok.classList.add("proto");

  // ---- arac cubugu ve yan panel
  var cubuk = document.createElement("div"); cubuk.id = "proto-cubuk";
  var h = '<span class="pc-logo">' + LOGO + '</span><span class="pc-ad">Sesli İlan <b>Prototip</b></span><div class="pc-segment" role="tablist" aria-label="Tasarım">';
  Object.keys(TASARIMLAR).forEach(function (k) { h += '<button type="button" role="tab" data-t="' + k + '">' + TASARIMLAR[k].ad + "</button>"; });
  h += '</div><label class="pc-senaryo">Senaryo <select id="pc-senaryo">';
  SENARYO.forEach(function (s) { h += '<option value="' + s[0] + '">' + s[1] + "</option>"; });
  h += '</select></label><button type="button" id="pc-sifirla" title="Bütün sahte gezileri siler ve sayfayı yeniler">Baştan başlat</button>';
  cubuk.innerHTML = h;
  var panel = document.createElement("aside"); panel.id = "proto-panel";
  document.body.insertBefore(cubuk, document.body.firstChild);
  document.body.appendChild(panel);

  function panelCiz(k) {
    var t = TASARIMLAR[k];
    panel.innerHTML = '<div class="pp-etiket">Etkin tasarım</div><h2>' + t.baslik + "</h2><p>" + t.ozet + "</p><ul>" +
      t.maddeler.map(function (m) { return "<li>" + m + "</li>"; }).join("") + '</ul><div class="pp-not">Klavye: <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> tasarım değiştirir. ' +
      "Sahte kamera ve sahte sunucu; hiçbir istek gerçek sisteme gitmez.</div>";
  }
  function sec(k) {
    if (!TASARIMLAR[k]) return;
    kok.setAttribute("data-tasarim", k);
    try { localStorage.setItem("proto_tasarim", k); } catch (e) {}
    [].slice.call(cubuk.querySelectorAll(".pc-segment button")).forEach(function (b) { b.setAttribute("aria-selected", b.dataset.t === k); });
    panelCiz(k);
    if (window.PROTO_YENILE) window.PROTO_YENILE();
  }
  cubuk.querySelector(".pc-segment").onclick = function (e) { var b = e.target.closest("button"); if (b) sec(b.dataset.t); };
  document.addEventListener("keydown", function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = { "1": "a", "2": "b", "3": "c" }[e.key]; if (k) sec(k);
  });
  var sn = document.getElementById("pc-senaryo");
  var yzAcik = false;
  try { yzAcik = sessionStorage.getItem("mock_yetkisiz") === "1"; sn.value = yzAcik ? "yetkisiz" : (sessionStorage.getItem("mock_sizinti") || "0"); } catch (e) {}
  sn.onchange = function () {
    // Yetkisiz baglanti sayfa acilisinda belli olur: bu senaryoya girip cikmak sayfayi yeniler.
    if (sn.value === "yetkisiz") { location.href = location.pathname + "?yetkisiz=1"; return; }
    if (yzAcik) { location.href = location.pathname + "?j=mock&yetkisiz=0&sizinti=" + encodeURIComponent(sn.value); return; }
    try { sessionStorage.setItem("mock_sizinti", sn.value); } catch (e) {}
    if (window.MOCK) window.MOCK.ayar.sizinti = { "1": "adres", "ad": "ad" }[sn.value] || "";
  };
  document.getElementById("pc-sifirla").onclick = function () { if (window.MOCK) window.MOCK.sifirla(); location.reload(); };
  sec(t0);

  // ---- logo ve data-ikon yerlestirme
  [].slice.call(document.querySelectorAll(".ust-serit .logo")).forEach(function (e) { e.innerHTML = LOGO; });
  [].slice.call(document.querySelectorAll("[data-ikon]")).forEach(function (e) { e.innerHTML = window.IKON[e.dataset.ikon] || ""; });
})();
