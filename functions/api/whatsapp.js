/* =====================================================================
   PAGÉO — L'Agent Pagéo sur WhatsApp (API officielle de Meta, « Cloud API »)
   Réglages Cloudflare utilisés :
     META_APP_SECRET   = la clé secrète de ton application Meta (secret) : prouve que le message vient bien de Meta
     META_VERIFY_TOKEN = un mot de passe que tu inventes, recopié chez Meta (secret)
     ANTHROPIC_API_KEY et SUPABASE_SERVICE_KEY = déjà utilisés par l'agent
     META_VERSION      = facultatif (sans réglage : v24.0)
   Adresse à donner à Meta : https://monpageo.com/api/whatsapp
   1 réponse envoyée = 1 crédit, rendu si l'envoi échoue. L'agent se tait quand le vendeur a pris la main.
   Vocaux : avec ELEVENLABS_API_KEY et la voix copiée du vendeur, l'agent écoute les vocaux et répond en vocal (prix en crédits dans voix.js).
   Suivi automatique : la base de données appelle ?action=suivis ; l'agent écrit en premier, avec l'accord du vendeur (1 crédit par message).
   © Pagéo. Tous droits réservés.
   ===================================================================== */
import { SUPABASE_URL, rep, txt, savoir, demander, donnees, choisis, avecLiens } from "./robot.js";
import { prix, ecouter, parle, dire, LONG } from "./voix.js";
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
/* La note vocale est déposée chez Meta, puis envoyée */
async function envoyerVocal(env, compte, client, a) {
  const f = new FormData(); f.append("messaging_product", "whatsapp"); f.append("type", a.son.type); f.append("file", a.son, a.nom);
  const r = await fetch(meta(env, compte.phone_id + "/media"), { method: "POST", headers: { Authorization: "Bearer " + compte.jeton }, body: f, signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({})); if (!r.ok || !j.id) { console.error("Meta vocal", r.status, JSON.stringify(j).slice(0, 300)); throw new Error("META"); }
  return envoyer(env, compte, client, { type: "audio", audio: a.note ? { id: j.id, voice: true } : { id: j.id } });
}
async function vocalRecu(env, compte, id) {
  const h = { Authorization: "Bearer " + compte.jeton }, r = await fetch(meta(env, encodeURIComponent(id)), { headers: h, signal: AbortSignal.timeout(8000) }), j = await r.json().catch(() => ({})); if (!r.ok || !/^https:\/\//.test(j.url || "") || +j.file_size > 5e6) throw new Error("VOCAL");
  const a = await fetch(j.url, { headers: { ...h, "User-Agent": "Pageo" }, signal: AbortSignal.timeout(8000) }); if (!a.ok) throw new Error("VOCAL");
  return ecouter(env, new Blob([await a.arrayBuffer()], { type: String(j.mime_type || "audio/ogg").split(";")[0] }), "client.ogg");
}
const STOP = /^\s*(stop|arr[êe]te[rz]?|d[ée]sabonner)\s*[.!]*\s*$/i;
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
  if (STOP.test(texte)) { await bd(env, "whatsapp_pauses?on_conflict=proprietaire,client", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ proprietaire: uid, client }) }); return; } /* le client ne veut plus de messages */
  if (!compte.actif || (await bd(env, "whatsapp_pauses?select=client&proprietaire=eq." + uid + "&client=eq." + client)).length) return;
  const fil = await bd(env, "whatsapp_messages?select=id,qui,texte&proprietaire=eq." + uid + "&client=eq." + client + "&order=id.desc&limit=20");
  if (fil[0] && fil[0].id !== moi.id && fil[0].qui === "client") return; /* un message plus récent est déjà arrivé : une seule réponse pour les deux */
  const { r, d } = await donnees(uid, (c) => bd(env, c), () => appel(env, "robot_pages_de", { p_profil: uid }));
  if (!ouvert(r.heures)) return;
  /* En vocal ? Seulement si le vendeur a copié sa voix et l'a choisi */
  const audio = m.type === "audio" && m.audio && m.audio.id, veut = env.ELEVENLABS_API_KEY && (r.voix === "toujours" || (r.voix === "vocal" && audio)), voix = veut ? ((await bd(env, "voix?select=voix_id&proprietaire=eq." + uid))[0] || {}).voix_id : "";
  const ref = "wa-" + m.id, payer = (n, motif, suite) => appel(env, "credits_depenser", { p_profil: uid, p_nombre: n, p_motif: motif, p_reference: ref + (suite || "") }), rendre = (suite) => appel(env, "credits_rendre", { p_reference: ref + (suite || "") }), manque = (e) => /CREDITS_INSUFFISANTS/.test(e.detail || "");
  let vocal = false, ecrit = false, parti = false;
  try {
    if (voix) try { await payer((await prix((c) => bd(env, c))).vocal, "Réponse vocale sur WhatsApp", "-voix"); vocal = true; } catch (e) { if (!manque(e)) throw e; } /* pas assez pour un vocal : réponse écrite */
    if (!vocal) { await payer(1, "Réponse sur WhatsApp"); ecrit = true; }
    if (vocal && audio) try {
      const dit = await vocalRecu(env, compte, audio);
      if (dit) { await bd(env, "whatsapp_messages?id=eq." + moi.id, { method: "PATCH", body: JSON.stringify({ texte: "🎙️ " + dit }) }); fil.forEach((x) => { if (x.id === moi.id) x.texte = dit; }); }
      if (STOP.test(dit)) { await rendre("-voix"); await bd(env, "whatsapp_pauses?on_conflict=proprietaire,client", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ proprietaire: uid, client }) }); return; }
    } catch (e) { console.error("vocal non écouté", e); }
    const messages = [];
    for (const x of fil.reverse()) { const role = x.qui === "client" ? "user" : "assistant"; if (!messages.length && role === "assistant") continue; const der = messages[messages.length - 1]; if (der && der.role === role) der.content += "\n" + x.texte; else messages.push({ role, content: x.texte }); }
    const s = savoir(r, d, origine), premier = !fil.some((x) => x.qui === "agent" && x.texte.startsWith("🎙️"));
    const o = await demander(env, s.consigne + (vocal ? "\n\nTa réponse sera dite à voix haute dans un message vocal : deux à quatre phrases courtes, 500 lettres au plus, comme on parle, sans lien, sans liste ni émoji. Les liens des produits partent à part, par écrit." + (premier ? " C'est ton premier vocal à ce client : dis en quelques mots que tu es l'assistant virtuel." : "") : ""), messages), c = choisis(o, s);
    let t = avecLiens(o, c), id = null;
    if (vocal) try {
      const p = parle(o.reponse); if (!p || p.length > LONG) throw new Error("TROP_LONG");
      id = await envoyerVocal(env, compte, client, await dire(env, voix, p, true)); parti = true;
      const liens = t.slice(o.reponse.trim().length).trim(); if (liens) await envoyer(env, compte, client, { type: "text", text: { body: liens, preview_url: true } }).catch(() => {}); t = "🎙️ " + t;
    } catch (e) { /* le vocal a échoué : on rend ses crédits et on répond par écrit */
      if (parti) throw e; console.error("vocal", e); await rendre("-voix"); vocal = false; await payer(1, "Réponse sur WhatsApp"); ecrit = true;
    }
    if (!parti) { id = await envoyer(env, compte, client, { type: "text", text: { body: t.slice(0, 4000), preview_url: true } }); parti = true; }
    await bd(env, "whatsapp_messages", { method: "POST", body: JSON.stringify({ proprietaire: uid, client, nom, qui: "agent", texte: t, humain: !!o.appeler_humain, wamid: id || null }) });
    for (const f of c.produits.map((p) => p.image).filter(Boolean).concat(c.fichiers)) { const x = media(f); if (x) await envoyer(env, compte, client, x).catch(() => {}); }
  } catch (e) {
    if (!manque(e)) console.error("agent", e);
    if (!parti) { if (vocal) await rendre("-voix").catch(() => {}); if (ecrit) await rendre().catch(() => {}); await bd(env, "whatsapp_messages?id=eq." + moi.id, { method: "PATCH", body: JSON.stringify({ humain: true }) }).catch(() => {}); }
  }
}

/* ---------- Suivi automatique : l'agent écrit en premier ----------
   Hors des 24 h, WhatsApp n'accepte que des modèles validés par Meta : Pagéo les crée avec les mots du vendeur. */
const CATEGORIE = { commande: "UTILITY", relance: "UTILITY", livree: "MARKETING", inscrit: "MARKETING", rappel: "MARKETING" }, MOTIF = { commande: "Nouvelle commande", relance: "Commande pas confirmée", livree: "Commande livrée", inscrit: "Nouvel inscrit", rappel: "Rappel du groupe" };
const lienDe = (k, auto, bout) => (auto[k] && auto[k].lien) || (k === "rappel" && auto.inscrit && auto.inscrit.lien) || (k === "livree" ? bout : "") || "";
const EX = { prenom: "Awa", produit: "Savon noir", total: "5 000 FCFA" };
async function modele(k, texte, lien) {
  const ordre = []; let t = txt(texte, 1000).replace(/\{lien\}/g, lien).replace(/\{(prenom|produit|total)\}/g, (x, v) => { ordre.push(v); return "{{" + ordre.length + "}}"; }).replace(/\n{3,}/g, "\n\n").trim();
  if (/^\{\{/.test(t)) t = "👋 " + t; if (/\}\}\W*$/.test(t)) t += " Merci."; /* Meta refuse un modèle qui commence ou finit par une variable */
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))); return { nom: "pageo_" + k + "_" + [...h.slice(0, 5)].map((x) => x.toString(16).padStart(2, "0")).join(""), t, ordre };
}
async function etatModele(env, c, k, m, creer) {
  const h = { Authorization: "Bearer " + c.jeton, "Content-Type": "application/json" }, r = await fetch(meta(env, c.waba_id + "/message_templates?fields=name,status,rejected_reason,language&limit=20&name=" + m.nom), { headers: h, signal: AbortSignal.timeout(15000) }), j = await r.json().catch(() => ({}));
  if (!r.ok) return { statut: "ERREUR", raison: txt(j.error && j.error.message, 200) };
  const x = (j.data || []).find((y) => y.name === m.nom); if (x) return { statut: x.status, raison: x.rejected_reason && x.rejected_reason !== "NONE" ? txt(x.rejected_reason, 80) : "" }; if (!creer) return { statut: "ABSENT", raison: "" };
  const n = await fetch(meta(env, c.waba_id + "/message_templates"), { method: "POST", headers: h, body: JSON.stringify({ name: m.nom, language: "fr", category: CATEGORIE[k], components: [{ type: "BODY", text: m.t, ...(m.ordre.length ? { example: { body_text: [m.ordre.map((v) => EX[v])] } } : {}) }] }), signal: AbortSignal.timeout(15000) }), y = await n.json().catch(() => ({}));
  return n.ok ? { statut: y.status || "PENDING", raison: "" } : { statut: "ERREUR", raison: txt(y.error && (y.error.error_user_msg || y.error.message), 200) };
}
async function suivis(env, origine) {
  const l = (await appel(env, "suivis_reserver", { p_max: 4 })) || []; let envoyes = 0; /* 4 à la fois : la base rappelle toutes les 2 minutes */
  for (const s of l) {
    const ligne = "suivis?id=eq." + s.id, ref = "suivi-" + s.id, note = (statut, detail) => bd(env, ligne, { method: "PATCH", body: JSON.stringify({ statut, detail: txt(detail || "", 200) }) }); let paye = false, parti = false;
    try {
      const a = s.auto[s.genre] || {}, lien = lienDe(s.genre, s.auto, s.boutique ? origine + "/" + String(s.code).toLowerCase() + "/" + s.boutique : ""), v = { prenom: txt(s.nom, 80).trim().split(/\s+/)[0] || "cher client", produit: txt(s.produit, 200) || "ton article", total: s.montant ? String(Math.round(s.montant)).replace(/\B(?=(\d{3})+$)/g, " ") + " " + (s.devise || "FCFA") : "à confirmer" };
      const net = (x) => x.replace(/\s+/g, " ").trim(), texte = txt(a.txt, 1000).replace(/\{lien\}/g, lien).replace(/\{(prenom|produit|total)\}/g, (x, k) => net(v[k]));
      const m = s.ouvert ? null : await modele(s.genre, a.txt, lien); let message = { type: "text", text: { body: texte, preview_url: true } };
      if (m) {
        const e = await etatModele(env, s, s.genre, m, true);
        if (e.statut === "PENDING" || e.statut === "IN_APPEAL") { await bd(env, ligne, { method: "DELETE" }); continue; } /* Meta n'a pas fini de lire le modèle : on réessaie plus tard */
        if (e.statut !== "APPROVED") { await note("echec", "Modèle " + e.statut + " " + e.raison); continue; }
        message = { type: "template", template: { name: m.nom, language: { code: "fr" }, ...(m.ordre.length ? { components: [{ type: "body", parameters: m.ordre.map((k) => ({ type: "text", text: net(v[k]) })) }] } : {}) } };
      }
      await appel(env, "credits_depenser", { p_profil: s.proprietaire, p_nombre: 1, p_motif: "Suivi : " + MOTIF[s.genre], p_reference: ref }); paye = true;
      const id = await envoyer(env, s, s.client, message); parti = true; envoyes++;
      await bd(env, "whatsapp_messages", { method: "POST", body: JSON.stringify({ proprietaire: s.proprietaire, client: s.client, nom: txt(s.nom, 80), qui: "agent", texte, wamid: id || null }) }); await note("envoye");
      const f = s.ouvert && /^https:/i.test(a.f || "") && media(a.f); if (f) await envoyer(env, s, s.client, f).catch(() => {});
    } catch (e) {
      console.error("suivi", e, e.detail || ""); if (parti) { await note("envoye").catch(() => {}); continue; } if (paye) await appel(env, "credits_rendre", { p_reference: ref }).catch(() => {});
      await note("echec", /CREDITS_INSUFFISANTS/.test(e.detail || "") ? "Plus de crédits" : e.message === "META" ? "WhatsApp a refusé" + (e.code ? " (" + e.code + ")" : "") : "Erreur").catch(() => {});
    }
  }
  return rep({ ok: true, envoyes });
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

  if (action === "suivis") { /* la base de données, avec sa clé secrète */
    const cle = request.headers.get("x-pageo-cle") || ""; if (cle.length < 40) return new Response("", { status: 401 });
    try { const k = (await bd(env, "cles_serveur?select=valeur&nom=eq.suivis"))[0]; if (!k || k.valeur !== cle) return new Response("", { status: 401 }); return await suivis(env, url.origin); } catch (e) { console.error("suivis", e, e.detail || ""); return rep({ erreur: "SERVEUR" }, 502); }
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
    if (action === "modeles") { /* Faire lire les messages par Meta, et dire où ils en sont */
      const [ro, pr, bo] = await Promise.all([bd(env, "robots?select=reglages&proprietaire=eq." + uid), bd(env, "profils?select=code&id=eq." + uid), bd(env, "pages?select=slug&type=eq.boutique&statut=eq.en_ligne&proprietaire=eq." + uid + "&limit=1")]), g = (ro[0] && ro[0].reglages) || {}, auto = g.auto || {}, o = {};
      if (g.suivi !== "oui") return rep({ modeles: {} });
      for (const k of Object.keys(CATEGORIE)) if (auto[k] && auto[k].on === "oui" && auto[k].txt) o[k] = await etatModele(env, compte, k, await modele(k, auto[k].txt, lienDe(k, auto, bo[0] && pr[0] ? url.origin + "/" + String(pr[0].code).toLowerCase() + "/" + bo[0].slug : "")), true);
      return rep({ modeles: o });
    }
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
