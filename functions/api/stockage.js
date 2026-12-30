/* =====================================================================
   PAGÉO — Stockage des vendeurs (vidéos, témoignages, factures, voix) chez Cloudflare R2
   Réglages Cloudflare utilisés :
     FICHIERS             = liaison R2 (R2 bucket binding) vers le compartiment « pageo-fichiers »
     SUPABASE_SERVICE_KEY = déjà en place pour les notifications
   L'envoi se fait en morceaux de 5 Mo : si Internet coupe, seul le morceau en cours recommence.
   La base (SQL n° 24) décide de la place disponible ; ce fichier vérifie que chaque morceau appartient au vendeur connecté.
   © Pagéo. Tous droits réservés.
   ===================================================================== */
const SUPABASE_URL = "https://wurirnqjilzitkkwsfoo.supabase.co";
const SUPABASE_CLE_PUBLIQUE = "sb_publishable_ceiKUtWwppGRxLCYKsrKKw_sVsdy3CA";
const PART = 5 * 1024 * 1024;
const TYPES = { "video/quicktime": "video/mp4", "video/3gpp": "video/mp4" };
const rep = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const uuid = (t) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t || "");

const vendeur = (request) => ({ apikey: SUPABASE_CLE_PUBLIQUE, Authorization: request.headers.get("authorization") || "", "Content-Type": "application/json" });
const service = (env) => ({ apikey: env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_KEY, "Content-Type": "application/json" });
/* Le fichier, lu avec les droits du vendeur : celui d'un autre est introuvable */
async function monFichier(request, id) {
  if (!uuid(id)) return null;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/fichiers?select=*&id=eq.${id}`, { headers: vendeur(request) });
  return r.ok ? (await r.json())[0] || null : null;
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url), action = url.searchParams.get("action") || "", manque = ["FICHIERS", "SUPABASE_SERVICE_KEY"].filter((k) => !env[k]);
  if (request.method === "GET") return rep({ pret: !manque.length, manque });
  if (manque.length) return rep({ erreur: "STOCKAGE_PAS_ACTIVE" }, 503);
  if (!/^Bearer .{20,}/.test(request.headers.get("authorization") || "")) return rep({ erreur: "CONNEXION" }, 401);
  try {
    if (request.method === "POST" && action === "debut") {
      const b = await request.json();
      /* Une qualité de vidéo (360, 480, 720) : rattachée à la vidéo d'origine, même adresse avec « -360 » */
      let origine = null; const q = +b.qualite;
      if (b.parent) { origine = await monFichier(request, b.parent); if (!origine || origine.parent || origine.statut !== "pret" || ![360, 480, 720].includes(q) || b.type !== "video/mp4") return rep({ erreur: "INTROUVABLE" }, 404); }
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/stockage_reserver`, { method: "POST", headers: vendeur(request), body: JSON.stringify({ p_nom: String(b.nom || ""), p_type: String(b.type || ""), p_taille: Math.floor(+b.taille) || 0, p_categorie: String(b.categorie || "") }) });
      const f = await r.json().catch(() => ({}));
      if (!r.ok) return rep({ erreur: r.status === 401 ? "CONNEXION" : f.message || "BASE" }, r.status === 401 ? 401 : 400);
      if (origine) {
        /* une ancienne tentative de la même qualité est remplacée */
        await fetch(`${SUPABASE_URL}/rest/v1/fichiers?parent=eq.${origine.id}&qualite=eq.${q}`, { method: "DELETE", headers: service(env) });
        f.cle = origine.cle.replace(/\.[a-z0-9]+$/, "") + "-" + q + ".mp4";
        const l = await fetch(`${SUPABASE_URL}/rest/v1/fichiers?id=eq.${f.id}`, { method: "PATCH", headers: service(env), body: JSON.stringify({ parent: origine.id, qualite: q, cle: f.cle }) });
        if (!l.ok) return rep({ erreur: "BASE" }, 502);
        await env.FICHIERS.delete(f.cle);
      }
      const m = await env.FICHIERS.createMultipartUpload(f.cle, { httpMetadata: { contentType: TYPES[f.type] || f.type } });
      return rep({ id: f.id, envoi: m.uploadId, part: PART });
    }
    const id = url.searchParams.get("id"), f = await monFichier(request, id);
    if (!f) return rep({ erreur: "INTROUVABLE" }, 404);

    if (request.method === "PUT" && action === "part") {
      const n = +url.searchParams.get("n"), total = Math.ceil(f.taille / PART);
      if (f.statut !== "envoi" || !Number.isInteger(n) || n < 1 || n > total) return rep({ erreur: "MORCEAU" }, 400);
      const attendu = n < total ? PART : f.taille - PART * (total - 1);
      if (+request.headers.get("content-length") > PART) return rep({ erreur: "MORCEAU" }, 413);
      const corps = await request.arrayBuffer();
      if (corps.byteLength !== attendu) return rep({ erreur: "MORCEAU" }, 400);
      const p = await env.FICHIERS.resumeMultipartUpload(f.cle, url.searchParams.get("envoi") || "").uploadPart(n, corps);
      return rep({ n: p.partNumber, etag: p.etag });
    }
    if (request.method === "POST" && action === "fin") {
      if (f.statut === "pret") return rep({ ok: true, cle: f.cle });
      const b = await request.json();
      let o = await env.FICHIERS.head(f.cle); /* déjà assemblé, mais la réponse s'était perdue */
      if (!o) o = await env.FICHIERS.resumeMultipartUpload(f.cle, String(b.envoi || "")).complete((b.parts || []).map((p) => ({ partNumber: +p.n, etag: String(p.etag) })));
      if (o.size !== +f.taille) { await env.FICHIERS.delete(f.cle); await fetch(`${SUPABASE_URL}/rest/v1/fichiers?id=eq.${f.id}`, { method: "DELETE", headers: service(env) }); return rep({ erreur: "INCOMPLET" }, 400); }
      const r = await fetch(`${SUPABASE_URL}/rest/v1/fichiers?id=eq.${f.id}`, { method: "PATCH", headers: service(env), body: JSON.stringify({ statut: "pret" }) });
      return r.ok ? rep({ ok: true, cle: f.cle }) : rep({ erreur: "BASE" }, 502);
    }
    if (request.method === "DELETE") {
      const l = [f.cle]; if (!f.parent && /^video/.test(f.type)) for (const q of [360, 480, 720]) l.push(f.cle.replace(/\.[a-z0-9]+$/, "") + "-" + q + ".mp4");
      await env.FICHIERS.delete(l);
      const r = await fetch(`${SUPABASE_URL}/rest/v1/fichiers?id=eq.${f.id}`, { method: "DELETE", headers: service(env) });
      return r.ok ? rep({ ok: true }) : rep({ erreur: "BASE" }, 502);
    }
    return rep({ erreur: "ACTION" }, 405);
  } catch (e) { console.error(e); return rep({ erreur: "SERVEUR" }, 500); }
}
