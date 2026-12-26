/* PAGÉO — Affiche un fichier du stockage : https://monpageo.com/media/xxxx.mp4
   Lecture par morceaux (Range) : la vidéo démarre sans être téléchargée en entier, et marche sur iPhone.
   © Pagéo. Tous droits réservés. */
export async function onRequest({ request, env, params }) {
  const cle = String(params.cle || "");
  if (!["GET", "HEAD"].includes(request.method)) return new Response("", { status: 405 });
  if (!env.FICHIERS || !/^[0-9a-f]{64}\.[a-z0-9]{3,4}$/.test(cle)) return new Response("Fichier introuvable", { status: 404, headers: { "cache-control": "no-store" } });
  const tete = request.method === "HEAD";
  let o; try { o = tete ? await env.FICHIERS.head(cle) : await env.FICHIERS.get(cle, { range: request.headers, onlyIf: request.headers }); }
  catch (e) { return new Response("", { status: 416 }); }
  if (!o) return new Response("Fichier introuvable", { status: 404, headers: { "cache-control": "no-store" } });
  const h = new Headers({ "content-type": (o.httpMetadata && o.httpMetadata.contentType) || "application/octet-stream", etag: o.httpEtag, "accept-ranges": "bytes",
    "cache-control": "public, max-age=2592000", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; media-src 'self'; img-src 'self'; style-src 'unsafe-inline'", "access-control-allow-origin": "*" });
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
