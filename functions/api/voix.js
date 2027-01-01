/* =====================================================================
   PAGÉO — La voix du vendeur : il enregistre sa voix, l'Agent Pagéo l'utilise pour répondre en vocal
   Service utilisé : ElevenLabs (copie de voix, lecture à voix haute, écoute des vocaux)
   Réglages Cloudflare utilisés :
     ELEVENLABS_API_KEY   = la clé ElevenLabs (secret)
     SUPABASE_SERVICE_KEY = déjà en place
     VOIX_MODELE          = facultatif (sans réglage : eleven_multilingual_v2, qui parle français)
   Accord obligatoire : la personne dit elle-même, dans l'enregistrement, qu'elle accepte la copie de sa voix.
   Crédits : copie et vocal ont chacun leur prix, choisi dans l'administration, rendu en cas d'échec.
   © Pagéo. Tous droits réservés.
   ===================================================================== */
import { SUPABASE_URL, rep, txt } from "./robot.js";
const SUPABASE_CLE_PUBLIQUE = "sb_publishable_ceiKUtWwppGRxLCYKsrKKw_sVsdy3CA", EL = "https://api.elevenlabs.io/v1/", MAXI = 12e6;
export const LONG = 600; /* un vocal reste court : 600 lettres au plus */

async function el(env, chemin, o = {}, delai = 15000) {
  const r = await fetch(EL + chemin, { ...o, headers: { "xi-api-key": env.ELEVENLABS_API_KEY, ...(o.headers || {}) }, signal: AbortSignal.timeout(delai) });
  if (!r.ok) { const t = (await r.text()).slice(0, 400); console.error("voix", r.status, t); throw Object.assign(new Error("VOIX"), { code: r.status, detail: t }); }
  return r;
}
/* Le prix en crédits, choisi par le propriétaire */
export async function prix(lire) {
  const o = { clone: 50, vocal: 5 }; for (const x of await lire("reglages?select=cle,valeur&cle=in.(credits_voix_copie,credits_voix_message)")) { const n = parseInt(x.valeur, 10); if (n > 0 && n <= 100000) o[x.cle === "credits_voix_copie" ? "clone" : "vocal"] = n; } return o;
}
/* Un vocal devient du texte */
export async function ecouter(env, audio, nom, delai = 12000) {
  const f = new FormData(); f.append("model_id", "scribe_v2"); f.append("file", audio, nom); return txt((await (await el(env, "speech-to-text", { method: "POST", body: f }, delai)).json()).text, 1500).trim();
}
/* Ce qui se lit à voix haute : sans lien, sans dessin, sans signe de mise en forme */
export const parle = (t) => String(t || "").replace(/https?:\/\/\S+/g, "").replace(/[*_~`#]/g, "").replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, "").replace(/\s+/g, " ").trim();
/* Un texte devient un vocal. « ogg » : le format des vraies notes vocales WhatsApp ; sinon mp3 */
export async function dire(env, voix, texte, ogg) {
  const lire = async (format) => new Uint8Array(await (await el(env, "text-to-speech/" + encodeURIComponent(voix) + "?output_format=" + format, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: texte, model_id: env.VOIX_MODELE || "eleven_multilingual_v2" }) }, 15000)).arrayBuffer());
  if (ogg) { const b = await lire("opus_48000_32").catch((e) => { if (e.code === 400 || e.code === 403 || e.code === 422) return null; throw e; }); if (b && String.fromCharCode(...b.slice(0, 4)) === "OggS") return { son: new Blob([b], { type: "audio/ogg" }), nom: "vocal.ogg", note: true }; }
  return { son: new Blob([await lire("mp3_44100_64")], { type: "audio/mpeg" }), nom: "vocal.mp3", note: false };
}
const accord = (t) => { const s = t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); return /j.?\s?(accepte|autorise)|donne mon accord/.test(s) && /\bvoix\b/.test(s); };

export async function onRequest({ request, env }) {
  const manque = ["ELEVENLABS_API_KEY", "SUPABASE_SERVICE_KEY"].filter((k) => !env[k]), h = { apikey: env.SUPABASE_SERVICE_KEY, Authorization: "Bearer " + env.SUPABASE_SERVICE_KEY, "Content-Type": "application/json" };
  const bd = async (c, o = {}) => { const r = await fetch(SUPABASE_URL + "/rest/v1/" + c, { ...o, headers: { ...h, ...(o.headers || {}) } }), t = await r.text(); if (!r.ok) throw Object.assign(new Error("BASE"), { detail: t.slice(0, 300) }); return t ? JSON.parse(t) : null; };
  if (request.method === "GET") return rep({ pret: !manque.length, manque, prix: env.SUPABASE_SERVICE_KEY ? await prix(bd).catch(() => null) : null });
  if (request.method !== "POST" && request.method !== "DELETE") return rep({ erreur: "ACTION" }, 405);
  if (manque.length) return rep({ erreur: "VOIX_PAS_ACTIVE" }, 503);
  const jeton = request.headers.get("authorization") || ""; if (!/^Bearer .{20,}/.test(jeton)) return rep({ erreur: "CONNEXION" }, 401);
  const appel = (n, o) => bd("rpc/" + n, { method: "POST", body: JSON.stringify(o) }); let ref = "", neuve = "";
  const payer = async (uid, n, motif) => { const r = "voix-" + crypto.randomUUID(), s = await appel("credits_depenser", { p_profil: uid, p_nombre: n, p_motif: motif, p_reference: r }); ref = r; return +s; };
  const oublier = (v) => el(env, "voices/" + encodeURIComponent(v), { method: "DELETE" }).catch((e) => { if (e.code !== 404 && e.code !== 400) throw e; });
  try {
    const u = await fetch(SUPABASE_URL + "/auth/v1/user", { headers: { apikey: SUPABASE_CLE_PUBLIQUE, Authorization: jeton } }); if (!u.ok) return rep({ erreur: "CONNEXION" }, 401);
    const uid = (await u.json()).id, ligne = "voix?proprietaire=eq." + uid, [pr, va] = await Promise.all([bd("profils?select=suspendu,code&id=eq." + uid), bd(ligne + "&select=voix_id")]), vieille = va[0] && va[0].voix_id;
    if (!pr[0] || pr[0].suspendu) return rep({ erreur: "INTERDIT" }, 403);
    if (request.method === "DELETE") { if (vieille) { await oublier(vieille); await bd(ligne, { method: "DELETE" }); } return rep({ ok: true }); }
    const action = new URL(request.url).searchParams.get("action"), p = await prix(bd);
    if (action === "copier") {
      if (+(request.headers.get("content-length") || 0) > MAXI) return rep({ erreur: "TROP_LOURD" }, 413);
      const type = (request.headers.get("content-type") || "").split(";")[0], ext = { "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/wav": "wav" }[type]; if (!ext) return rep({ erreur: "FORMAT" }, 400);
      const o = await request.arrayBuffer(); if (o.byteLength > MAXI) return rep({ erreur: "TROP_LOURD" }, 413); if (o.byteLength < 60000) return rep({ erreur: "TROP_COURT" }, 400);
      const son = new Blob([o], { type }), solde = await payer(uid, p.clone, "Copie de ma voix");
      const dit = await ecouter(env, son, "voix." + ext, 45000); if (!accord(dit)) throw new Error("ACCORD");
      const f = new FormData(); f.append("name", "Pageo " + pr[0].code); f.append("files", son, "voix." + ext); f.append("remove_background_noise", "true");
      const v = await (await el(env, "voices/add", { method: "POST", body: f }, 60000)).json(); neuve = v.voice_id || ""; if (!neuve || v.requires_verification) throw new Error("VOIX");
      await bd("voix?on_conflict=proprietaire", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ proprietaire: uid, voix_id: neuve, accord: dit, cree_le: new Date().toISOString() }) }); neuve = ""; ref = "";
      if (vieille) await oublier(vieille).catch((e) => console.error("ancienne voix", vieille, e));
      return rep({ ok: true, solde });
    }
    if (action === "essayer") {
      const t = parle(txt((await request.json().catch(() => ({}))).texte, 200)); if (t.length < 2) return rep({ erreur: "MESSAGE" }, 400); if (!vieille) return rep({ erreur: "PAS_DE_VOIX" }, 404);
      const solde = await payer(uid, p.vocal, "Essai de ma voix"), a = await dire(env, vieille, t); ref = "";
      return new Response(a.son, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store", "x-solde": String(solde) } });
    }
    return rep({ erreur: "ACTION" }, 400);
  } catch (e) {
    console.error(e, e.detail || ""); if (neuve) await oublier(neuve).catch(() => {}); if (ref) await appel("credits_rendre", { p_reference: ref }).catch((x) => console.error("crédits non rendus", ref, x));
    if (/CREDITS_INSUFFISANTS/.test(e.detail || "")) return rep({ erreur: "CREDITS_INSUFFISANTS" }, 402); if (e.message === "ACCORD") return rep({ erreur: "ACCORD" }, 400);
    return rep({ erreur: /voice_limit|maximum (amount|number)/i.test(e.detail || "") ? "VOIX_COMPLET" : e.message === "VOIX" || /Timeout|abort/i.test(e.name) ? "VOIX" : "SERVEUR" }, 502);
  }
}
