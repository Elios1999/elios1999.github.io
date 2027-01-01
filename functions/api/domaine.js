/* =====================================================================
   PAGÉO — Les noms de domaine et sous-domaines d'un vendeur, branchés pour de vrai chez Cloudflare
   Un vendeur peut relier 5 adresses ; chacune ouvre la page ou la boutique de son choix.
   Réglages Cloudflare utilisés :
     CF_API_TOKEN  = jeton Cloudflare avec UNE seule permission : Compte → Cloudflare Pages → Modifier (secret)
     CF_ACCOUNT_ID = numéro du compte Cloudflare
     CF_PROJET     = nom du projet Pages
     SUPABASE_SERVICE_KEY = déjà en place
   © Pagéo. Tous droits réservés.
   ===================================================================== */
import { SUPABASE_URL, rep, txt } from "./robot.js";
const SUPABASE_CLE_PUBLIQUE = "sb_publishable_ceiKUtWwppGRxLCYKsrKKw_sVsdy3CA", NECESSAIRE = ["CF_API_TOKEN", "CF_ACCOUNT_ID", "CF_PROJET", "SUPABASE_SERVICE_KEY"], MAX = 5;
export async function onRequest({ request, env }) {
  const manque = NECESSAIRE.filter((k) => !env[k]);
  if (request.method === "GET" && !request.headers.get("authorization")) return rep({ pret: !manque.length, manque });
  if (manque.length) return rep({ erreur: "DOMAINE_PAS_ACTIVE", manque }, 503);
  const jeton = request.headers.get("authorization") || ""; if (!/^Bearer .{20,}/.test(jeton)) return rep({ erreur: "CONNEXION" }, 401);
  const h = { apikey: env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_KEY, "Content-Type": "application/json" };
  const bd = async (c, o = {}) => { const r = await fetch(SUPABASE_URL + "/rest/v1/" + c, { ...o, headers: { ...h, ...(o.headers || {}) } }); if (!r.ok) throw Object.assign(new Error("BASE"), { code: r.status }); const t = await r.text(); return t ? JSON.parse(t) : null; };
  const cf = async (c, o = {}) => { const r = await fetch("https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(env.CF_ACCOUNT_ID) + "/pages/projects/" + encodeURIComponent(env.CF_PROJET) + c, { ...o, headers: { Authorization: "Bearer " + env.CF_API_TOKEN, "Content-Type": "application/json" } }), j = await r.json().catch(() => ({})); return { ok: r.ok && j.success !== false, code: r.status, r: j.result || {}, e: ((j.errors || [])[0] || {}).message || "" }; };
  try {
    const u = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_CLE_PUBLIQUE, Authorization: jeton } }); if (!u.ok) return rep({ erreur: "CONNEXION" }, 401);
    const uid = (await u.json()).id, tous = "domaines?profil_id=eq." + uid, miens = await bd(tous + "&select=*&order=cree_le"), q = new URL(request.url).searchParams;
    const propre = (x) => String(x || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
    const une = (d) => tous + "&domaine=eq." + encodeURIComponent(d);
    if (request.method === "DELETE") {
      const m = miens.find((x) => x.domaine === propre(q.get("domaine"))); if (!m) return rep({ ok: true });
      const x = await cf("/domains/" + m.domaine, { method: "DELETE" }); if (!x.ok && x.code !== 404) return rep({ erreur: "CLOUDFLARE", detail: txt(x.e, 200) }, 502);
      await bd(une(m.domaine), { method: "DELETE" }); return rep({ ok: true });
    }
    if (request.method === "POST") {
      const b = await request.json().catch(() => ({})), d = propre(b.domaine), mien = miens.find((x) => x.domaine === d);
      if (d.length > 200 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.){2,}[a-z][a-z0-9-]{1,30}$/.test(d) || /(^|\.)(monpageo\.com|pages\.dev|workers\.dev)$/.test(d)) return rep({ erreur: "ADRESSE" }, 400);
      const [pr, prem] = await Promise.all([bd("profils?select=role,suspendu&id=eq." + uid), bd("rpc/est_premium", { method: "POST", body: JSON.stringify({ proprio: uid }) })]), chef = pr[0] && pr[0].role === "proprietaire";
      if (!pr[0] || pr[0].suspendu) return rep({ erreur: "INTERDIT" }, 403); if (!prem && !chef) return rep({ erreur: "PREMIUM" }, 403);
      let page = null; if (/^[0-9a-f-]{36}$/i.test(b.page || "") && (await bd("pages?select=id&id=eq." + b.page + "&proprietaire=eq." + uid)).length) page = b.page;
      if (mien) await bd(une(d), { method: "PATCH", body: JSON.stringify({ page_id: page }) });
      else {
        if (miens.length >= (chef ? 20 : MAX)) return rep({ erreur: "TROP_ADRESSES" }, 409);
        /* Une adresse n'appartient qu'à un seul vendeur. Réservée depuis plus de 3 jours sans jamais être reliée, elle redevient libre. */
        const pris = (await bd("domaines?select=id,statut,cree_le&domaine=eq." + encodeURIComponent(d)))[0];
        if (pris) { if (pris.statut === "connecte" || Date.now() - Date.parse(pris.cree_le) < 3 * 864e5) return rep({ erreur: "DEJA_PRIS" }, 409); const e = await cf("/domains/" + d); if (e.ok && e.r.status === "active") return rep({ erreur: "DEJA_PRIS" }, 409); await bd("domaines?id=eq." + pris.id, { method: "DELETE" }); if (e.ok) await cf("/domains/" + d, { method: "DELETE" }); }
        const x = await cf("/domains", { method: "POST", body: JSON.stringify({ name: d }) }); if (!x.ok) return rep({ erreur: "CLOUDFLARE", detail: txt(x.e, 200) }, 502);
        try { await bd("domaines", { method: "POST", body: JSON.stringify({ profil_id: uid, domaine: d, page_id: page, statut: "en_attente" }) }); }
        catch (e) { if (e.code === 409) return rep({ erreur: "DEJA_PRIS" }, 409); await cf("/domains/" + d, { method: "DELETE" }); throw e; }
      }
    } else if (request.method !== "GET") return rep({ erreur: "ACTION" }, 405);
    /* L'état réel, lu chez Cloudflare */
    const l = request.method === "POST" ? await bd(tous + "&select=*&order=cree_le") : miens, v = propre(q.get("verifier"));
    if (v && l.some((m) => m.domaine === v)) await cf("/domains/" + v, { method: "PATCH" });
    const [projet, ...etats] = await Promise.all([cf("")].concat(l.map((m) => cf("/domains/" + m.domaine))));
    const adresses = l.map((m, i) => ({ domaine: m.domaine, page: m.page_id, actif: etats[i].ok && etats[i].r.status === "active", etat: etats[i].r.status || "" }));
    await Promise.all(adresses.map((a, i) => { const statut = a.actif ? "connecte" : "en_attente"; return l[i].statut === statut ? null : bd(une(a.domaine), { method: "PATCH", body: JSON.stringify({ statut }) }); }));
    return rep({ adresses, max: MAX, cible: projet.r.subdomain || env.CF_PROJET + ".pages.dev" });
  } catch (e) { console.error(e); return rep({ erreur: "SERVEUR" }, 502); }
}
