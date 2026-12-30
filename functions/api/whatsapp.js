/* =====================================================================
   PAGÉO — L'Agent Pagéo sur WhatsApp (API officielle de Meta, « Cloud API »)
   Réglages Cloudflare utilisés :
     META_APP_SECRET   = la clé secrète de ton application Meta (secret) : prouve que le message vient bien de Meta
     META_VERIFY_TOKEN = un mot de passe que tu inventes, recopié chez Meta (secret)
     ANTHROPIC_API_KEY et SUPABASE_SERVICE_KEY = déjà utilisés par l'agent
     META_VERSION      = facultatif (sans réglage : v24.0)
   Adresse à donner à Meta : https://monpageo.com/api/whatsapp
   1 réponse envoyée = 1 crédit, rendu si l'envoi échoue. L'agent se tait quand le vendeur a pris la main.
   © Pagéo. Tous droits réservés.
   ===================================================================== */
import { SUPABASE_URL, rep, txt, savoir, demander, donnees, choisis, avecLiens } from "./robot.js";
const SUPABASE_CLE_PUBLIQUE = "sb_publishable_ceiKUtWwppGRxLCYKsrKKw_sVsdy3CA";
const NECESSAIRE = ["META_APP_SECRET", "META_VERIFY_TOKEN", "ANTHROPIC_API_KEY", "SUPABASE_SERVICE_KEY"];
const base = (env) => ({ apikey: env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_KEY, "Content-Type": "application/json" });
const meta = (env, chemin) => "https://graph.facebook.com/" + (/^v\d+\.\d$/.test(env.META_VERSION || "") ? env.META_VERSION : "v24.0") + "/" + chemin;

async function bd(env, chemin, o = {}) {
  const r = await fetch(SUPABASE_URL + "/rest/v1/" + chemin, { ...o, headers: { ...base(env), ...(o.headers || {}) } });
  if (!r.ok) throw Object.assign(new Error("BASE " + r.status), { code: r.status, detail: (await r.text()).slice(0, 300) });
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
const appel = (env, nom, o) => bd(env, "rpc/" + nom, { method: "POST", body: JSON.stringify(o) });

/* Le message vient-il vraiment de Meta ? */
async function signe(secret, corps, entete) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(entete || ""); if (!m) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("HMAC", k, Uint8Array.from(m[1].match(/../g), (x) => parseInt(x, 16)), corps);
}
async function envoyer(env, compte, client, message) {
  const r = await fetch(meta(env, compte.phone_id + "/messages"), { method: "POST", headers: { Authorization: "Bearer " + compte.jeton, "Content-Type": "application/json" }, body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: client, ...message }), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("Meta", r.status, JSON.stringify(j).slice(0, 400)); throw Object.assign(new Error("META"), { code: j.error && j.error.code }); }
  return j.messages && j.messages[0] && j.messages[0].id;
}
const media = (u) => (/\.(mp4|3gp)([?#]|$)/i.test(u) ? { type: "video", video: { link: u } } : /\.(mp3|m4a|ogg|aac|amr)([?#]|$)/i.test(u) ? { type: "audio", audio: { link: u } } : /\.pdf([?#]|$)/i.test(u) ? { type: "document", document: { link: u, filename: "document.pdf" } } : /\.(jpe?g|png)([?#]|$)/i.test(u) ? { type: "image", image: { link: u } } : null);

/* L'agent répond-il à cette heure ? (heure d'Afrique de l'Ouest) */
const ouvert = (h) => { const n = new Date().getUTCHours(), nuit = n >= 20 || n < 8; return h === "nuit" ? nuit : h === "jour" ? !nuit : true; };

/* Ce que le client a écrit, dit ou touché */
function lireMessage(m) {
  let t = m.type === "text" ? m.text && m.text.body : m.type === "button" ? m.button && m.button.text : m.type === "interactive" ? ((m.interactive && (m.interactive.button_reply || m.interactive.list_reply)) || {}).title : (m[m.type] && m[m.type].caption) || "";
  t = txt(t, 1500).trim(); let special = "";
  if (!t) special = m.type === "audio" ? "[Le client a envoyé un message vocal que tu ne peux pas écouter : demande-lui gentiment d'écrire.]" : m.type === "reaction" || m.type === "unsupported" || m.type === "system" ? "" : "[Le client a envoyé : " + txt(m.type, 20) + ". Tu ne peux pas le voir : demande-lui ce qu'il souhaite.]";
  if ((t || special) && m.referral) special = "[Le client arrive de ta publicité : « " + txt(m.referral.headline || "", 150) + " » " + txt(m.referral.body || "", 400) + "] " + special;
  return (special + " " + t).trim();
}

async function traiter(env, origine, valeur, m) {
  const phone = String((valeur.metadata && valeur.metadata.phone_number_id) || ""), client = String(m.from || "").replace(/\D/g, ""), texte = lireMessage(m);
  if (!/^\d{6,25}$/.test(phone) || !client || !m.id || !texte) return;
  const compte = (await bd(env, "whatsapp_comptes?select=*&phone_id=eq." + phone))[0]; if (!compte) return;
  const uid = compte.proprietaire, nom = txt(((valeur.contacts || [])[0] || {}).profile && valeur.contacts[0].profile.name, 80);
  let moi;
  try { moi = (await bd(env, "whatsapp_messages", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ proprietaire: uid, client, nom, qui: "client", texte, wamid: m.id }) }))[0]; }
  catch (e) { if (e.code === 409) return; throw e; } /* Meta renvoie parfois deux fois le même message */
  if (!compte.actif || (await bd(env, "whatsapp_pauses?select=client&proprietaire=eq." + uid + "&client=eq." + client)).length) return;
  const fil = await bd(env, "whatsapp_messages?select=id,qui,texte&proprietaire=eq." + uid + "&client=eq." + client + "&order=id.desc&limit=20");
  if (fil[0] && fil[0].id !== moi.id && fil[0].qui === "client") return; /* un message plus récent est déjà arrivé : une seule réponse pour les deux */
  const { r, d } = await donnees(uid, (c) => bd(env, c), () => appel(env, "robot_pages_de", { p_profil: uid }));
  if (!ouvert(r.heures)) return;
  const messages = [];
  for (const x of fil.reverse()) { const role = x.qui === "client" ? "user" : "assistant"; if (!messages.length && role === "assistant") continue; const der = messages[messages.length - 1]; if (der && der.role === role) der.content += "\n" + x.texte; else messages.push({ role, content: x.texte }); }
  if (!messages.length || messages[messages.length - 1].role !== "user") return;
  const ref = "wa-" + m.id;
  try { await appel(env, "credits_depenser", { p_profil: uid, p_nombre: 1, p_motif: "Réponse sur WhatsApp", p_reference: ref }); }
  catch (e) { if (/CREDITS_INSUFFISANTS/.test(e.detail || "")) { await bd(env, "whatsapp_messages?id=eq." + moi.id, { method: "PATCH", body: JSON.stringify({ humain: true }) }); return; } throw e; }
  let parti = false;
  try {
    const s = savoir(r, d, origine), o = await demander(env, s.consigne, messages), c = choisis(o, s), t = avecLiens(o, c);
    const id = await envoyer(env, compte, client, { type: "text", text: { body: t.slice(0, 4000), preview_url: true } }); parti = true;
    await bd(env, "whatsapp_messages", { method: "POST", body: JSON.stringify({ proprietaire: uid, client, nom, qui: "agent", texte: t, humain: !!o.appeler_humain, wamid: id || null }) });
    for (const f of c.produits.map((p) => p.image).filter(Boolean).concat(c.fichiers)) { const x = media(f); if (x) await envoyer(env, compte, client, x).catch(() => {}); }
  } catch (e) {
    console.error("agent", e);
    if (!parti) { await appel(env, "credits_rendre", { p_reference: ref }).catch(() => {}); await bd(env, "whatsapp_messages?id=eq." + moi.id, { method: "PATCH", body: JSON.stringify({ humain: true }) }).catch(() => {}); }
  }
}

export async function onRequest(ctx) {
  const { request, env } = ctx, url = new URL(request.url), q = url.searchParams, manque = NECESSAIRE.filter((k) => !env[k]);
  if (request.method === "GET") {
    if (!q.get("hub.mode")) return rep({ pret: !manque.length, manque });
    return env.META_VERIFY_TOKEN && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === env.META_VERIFY_TOKEN ? new Response(txt(q.get("hub.challenge"), 200), { headers: { "content-type": "text/plain" } }) : new Response("", { status: 403 });
  }
  if (request.method !== "POST") return rep({ erreur: "ACTION" }, 405);
  if (manque.length) return rep({ erreur: "WHATSAPP_PAS_ACTIVE", manque }, 503);

  const action = q.get("action");
  if (!action) { /* un message de Meta */
    const corps = await request.arrayBuffer();
    if (!(await signe(env.META_APP_SECRET, corps, request.headers.get("x-hub-signature-256")))) return new Response("", { status: 401 });
    let j; try { j = JSON.parse(new TextDecoder().decode(corps)); } catch (e) { return new Response("", { status: 400 }); }
    const l = []; for (const e of j.entry || []) for (const c of e.changes || []) if (c.field === "messages" && c.value) for (const m of c.value.messages || []) l.push([c.value, m]);
    ctx.waitUntil((async () => { for (const [v, m] of l) await traiter(env, url.origin, v, m).catch((e) => console.error("whatsapp", e, e.detail || "")); })());
    return new Response("ok"); /* Meta attend une réponse tout de suite */
  }

  /* Demandes du vendeur connecté */
  const jeton = request.headers.get("authorization") || ""; if (!/^Bearer .{20,}/.test(jeton)) return rep({ erreur: "CONNEXION" }, 401);
  try {
    const u = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_CLE_PUBLIQUE, Authorization: jeton } }); if (!u.ok) return rep({ erreur: "CONNEXION" }, 401);
    const uid = (await u.json()).id, b = await request.json().catch(() => ({}));
    if ((await bd(env, "profils?select=suspendu&id=eq." + uid))[0]?.suspendu !== false) return rep({ erreur: "INTERDIT" }, 403);
    if (action === "relier") {
      const phone = String(b.phone_id || "").trim(), waba = String(b.waba_id || "").trim(), cle = String(b.jeton || "").trim();
      if (!/^\d{6,25}$/.test(phone) || !/^\d{6,25}$/.test(waba) || !/^[\w-]{40,1000}$/.test(cle)) return rep({ erreur: "CHAMPS" }, 400);
      const h = { headers: { Authorization: "Bearer " + cle } };
      const r = await fetch(meta(env, waba + "/phone_numbers?fields=id,display_phone_number,verified_name&limit=100"), h), x = await r.json().catch(() => ({}));
      const n = r.ok && (x.data || []).find((y) => String(y.id) === phone); if (!n) return rep({ erreur: "META_REFUSE", detail: txt(x.error && x.error.message, 200) }, 400);
      const a = await fetch(meta(env, waba + "/subscribed_apps"), { method: "POST", ...h }); if (!a.ok) return rep({ erreur: "META_ABONNEMENT", detail: txt(((await a.json().catch(() => ({}))).error || {}).message, 200) }, 400);
      try { await bd(env, "whatsapp_comptes?on_conflict=proprietaire", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ proprietaire: uid, phone_id: phone, waba_id: waba, jeton: cle, numero: txt(n.display_phone_number, 40), nom: txt(n.verified_name, 80), actif: true }) }); }
      catch (e) { if (e.code === 409) return rep({ erreur: "NUMERO_PRIS" }, 409); throw e; }
      return rep({ ok: true, numero: n.display_phone_number, nom: n.verified_name });
    }
    const compte = (await bd(env, "whatsapp_comptes?select=*&proprietaire=eq." + uid))[0]; if (!compte) return rep({ erreur: "PAS_RELIE" }, 404);
    if (action === "actif") { await bd(env, "whatsapp_comptes?proprietaire=eq." + uid, { method: "PATCH", body: JSON.stringify({ actif: !!b.actif }) }); return rep({ ok: true }); }
    if (action === "delier") { await bd(env, "whatsapp_comptes?proprietaire=eq." + uid, { method: "DELETE" }); return rep({ ok: true }); }
    if (action === "ecrire") {
      const client = String(b.client || "").replace(/\D/g, ""), t = txt(b.texte, 4000).trim(); if (!client || !t) return rep({ erreur: "CHAMPS" }, 400);
      const der = (await bd(env, "whatsapp_messages?select=cree_le,nom&qui=eq.client&proprietaire=eq." + uid + "&client=eq." + client + "&order=id.desc&limit=1"))[0];
      if (!der || Date.now() - Date.parse(der.cree_le) > 864e5) return rep({ erreur: "DELAI_24H" }, 400);
      const id = await envoyer(env, compte, client, { type: "text", text: { body: t, preview_url: true } });
      await bd(env, "whatsapp_messages", { method: "POST", body: JSON.stringify({ proprietaire: uid, client, nom: der.nom, qui: "vendeur", texte: t, wamid: id || null }) });
      return rep({ ok: true });
    }
    return rep({ erreur: "ACTION" }, 400);
  } catch (e) { console.error(e, e.detail || ""); return rep({ erreur: e.message === "META" ? "META_ENVOI" : "SERVEUR" }, 502); }
}
