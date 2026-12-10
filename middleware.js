// Vercel Routing Middleware: siteye yalniz jetonlu baglantiyla girilir.
//   https://<adres>/?erisim=<jeton>  -> jeton dogruysa 30 gunluk cerez birakir, adresi jetonsuz haline yonlendirir.
//   Cerez ya da dogru jeton yoksa her istek duz "Yetkisiz" (403) alir; canli list.tekce.com gibi.
// Jetonun kendisi burada yok, yalniz SHA-256 ozeti var. Jeton degistirmek icin yayin-hazirla.ps1 -YeniJeton.
export const config = { matcher: "/:path*" };

const OZET = "43083c594f80f360c96c29b793d1e7a5294e9e3e1db9864c81559eb0ea7f91a8";
const CEREZ = "tekce_erisim";
const GUN = 30;

async function sha256(metin) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(metin));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
}
function esit(a, b) {
  if (a.length !== b.length) return false;
  let fark = 0;
  for (let i = 0; i < a.length; i++) fark |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return fark === 0;
}
async function gecerli(jeton) { return !!jeton && esit(await sha256(jeton), OZET); }
function cerezOku(istek, ad) {
  for (const parca of (istek.headers.get("cookie") || "").split(";")) {
    const i = parca.indexOf("=");
    if (i > 0 && parca.slice(0, i).trim() === ad) {
      try { return decodeURIComponent(parca.slice(i + 1).trim()); } catch (e) { return ""; }
    }
  }
  return "";
}
const ORTAK = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
function yetkisiz() {
  return new Response("Yetkisiz", { status: 403, headers: { ...ORTAK, "Content-Type": "text/plain; charset=utf-8" } });
}

export default async function middleware(istek) {
  const url = new URL(istek.url);
  const verilen = url.searchParams.get("erisim");
  if (verilen !== null) {
    if (!(await gecerli(verilen))) return yetkisiz();
    url.searchParams.delete("erisim");
    // Ana ekran karsilastirma: kok adresle gelen dogrudan oraya gider.
    const yer = url.pathname === "/" || url.pathname === "/index.html" ? "/karsilastirma/" : url.pathname + url.search;
    return new Response(null, {
      status: 302,
      headers: {
        ...ORTAK,
        Location: yer,
        "Set-Cookie": CEREZ + "=" + encodeURIComponent(verilen) + "; Path=/; Max-Age=" + GUN * 86400 + "; HttpOnly; Secure; SameSite=Lax",
      },
    });
  }
  if (await gecerli(cerezOku(istek, CEREZ))) return; // devam: istenen dosya sunulur
  return yetkisiz();
}
