/* PAGÉO — Affiche un fichier du stockage : https://monpageo.com/media/xxxx.mp4
   Lecture par morceaux (Range) : la vidéo démarre sans être téléchargée en entier, et marche sur iPhone.
   © Pagéo. Tous droits réservés. */
export async function onRequest({ request, env, params }) {
  let cle = String(params.cle || ""), court = false;
  if (!["GET", "HEAD"].includes(request.method)) return new Response("", { status: 405 });
  if (!env.FICHIERS || !/^[0-9a-f]{64}(-(360|480|720))?\.[a-z0-9]{3,4}$/.test(cle)) return new Response("Fichier introuvable", { status: 404, headers: { "cache-control": "no-store" } });
  const u = new URL(request.url);
  /* Le lecteur vidéo de Pagéo, à ouvrir ou à intégrer dans un site de formation : /media/xxxx.mp4?lecteur=1 */
  if (u.searchParams.has("lecteur") && /^[0-9a-f]{64}\.(mp4|webm)$/.test(cle)) return lecteur(env, cle);
  /* ?q=360, 480 ou 720 : la qualité demandée ; si elle n'existe pas, la vidéo d'origine */
  const q = u.searchParams.get("q");
  if (/^(360|480|720)$/.test(q || "") && /^[0-9a-f]{64}\.(mp4|webm)$/.test(cle)) { const c = cle.replace(/\.[a-z0-9]+$/, "") + "-" + q + ".mp4"; if (await env.FICHIERS.head(c)) cle = c; else court = true; }
  const tete = request.method === "HEAD";
  let o; try { o = tete ? await env.FICHIERS.head(cle) : await env.FICHIERS.get(cle, { range: request.headers, onlyIf: request.headers }); }
  catch (e) { return new Response("", { status: 416 }); }
  if (!o) return new Response("Fichier introuvable", { status: 404, headers: { "cache-control": "no-store" } });
  const h = new Headers({ "content-type": (o.httpMetadata && o.httpMetadata.contentType) || "application/octet-stream", etag: o.httpEtag, "accept-ranges": "bytes",
    "cache-control": court ? "public, max-age=300" : "public, max-age=2592000", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'", "access-control-allow-origin": "*" });
  if (tete) { h.set("content-length", o.size); return new Response(null, { headers: h }); }
  if (!("body" in o) || !o.body) return new Response(null, { status: 304, headers: h });
  if (request.headers.get("range") && o.range) {
    const deb = o.range.suffix != null ? Math.max(0, o.size - o.range.suffix) : o.range.offset || 0, lon = o.range.suffix != null ? o.size - deb : Math.min(o.range.length ?? o.size - deb, o.size - deb);
    h.set("content-range", `bytes ${deb}-${deb + lon - 1}/${o.size}`); h.set("content-length", lon);
    return new Response(o.body, { status: 206, headers: h });
  }
  h.set("content-length", o.size);
  return new Response(o.body, { headers: h });
}

async function lecteur(env, cle) {
  const nom = cle.replace(/\.[a-z0-9]+$/, ""), l = [360, 480, 720], x = await Promise.all([env.FICHIERS.head(cle), ...l.map((q) => env.FICHIERS.head(nom + "-" + q + ".mp4"))]);
  if (!x[0]) return new Response("Vidéo introuvable", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  const dispo = l.filter((q, i) => x[i + 1]);
  return new Response(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Vidéo</title><style>html,body{margin:0;height:100%;background:#000}video{width:100%;height:100%;object-fit:contain;display:block}select{position:fixed;top:10px;right:10px;font:600 16px system-ui;padding:8px 10px;border:0;border-radius:10px;background:rgba(0,0,0,.65);color:#fff}</style></head><body><video controls playsinline preload="metadata"></video>${dispo.length ? `<select aria-label="Qualité de la vidéo"><option value="auto">Qualité : auto</option>${dispo.map((q) => `<option value="${q}">${q}p</option>`).join("")}<option value="0">Originale</option></select>` : ""}<script>(${jouer})(${JSON.stringify({ u: "/media/" + cle, l: dispo })})</script></body></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'" } });
}
/* Écrit dans la page du lecteur : choisit selon Internet, et descend tout seul d'une qualité si la vidéo se bloque */
const jouer = `function(D){var v=document.querySelector("video"),s=document.querySelector("select"),c=navigator.connection||{},auto=true,t=0,q=0,blocs=0;
function choix(){if(!D.l.length)return 0;var d=c.downlink||3,m=c.saveData||/2g/.test(c.effectiveType||"")?360:d<1.2?360:d<3?480:720;var ok=D.l.filter(function(x){return x<=m});return ok.length?ok[ok.length-1]:D.l[0]}
function mettre(n){var p=v.currentTime,j=!v.paused,neuf=!v.src;q=n;v.src=D.u+(n?"?q="+n:"");if(!neuf){v.addEventListener("loadedmetadata",function(){v.currentTime=p;if(j)v.play().catch(function(){})},{once:true})}document.documentElement.dataset.q=n}
mettre(choix());
v.addEventListener("waiting",function(){if(!auto||v.paused)return;clearTimeout(t);t=setTimeout(function(){var b=D.l.filter(function(x){return !q||x<q});if(b.length)mettre(b[b.length-1])},2500)});
v.addEventListener("playing",function(){clearTimeout(t)});
if(s)s.addEventListener("change",function(){auto=s.value==="auto";mettre(auto?choix():+s.value)})}`;
