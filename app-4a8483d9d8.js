/* ===== Connexion à Supabase (intégrée) ===== */
window.PAGEO_SITE=true;
try{
// =====================================================================
//  PAGÉO — Connexion à ta base Supabase (intégrée dans index.html)
//  ⚙️ Pour changer de projet Supabase, modifie SEULEMENT les 2 lignes ci-dessous :
//     Supabase → bouton « Connect » (ou Project Settings → Data API)
//  ⚠️ Ne mets JAMAIS la clé « service_role » ici.
//  © Pagéo. Tous droits réservés.
// =====================================================================

const SUPABASE_URL = "https://wurirnqjilzitkkwsfoo.supabase.co";
const SUPABASE_CLE_PUBLIQUE = "sb_publishable_ceiKUtWwppGRxLCYKsrKKw_sVsdy3CA";

/* « lock » simple : évite les blocages de connexion sur certains téléphones (verrou du navigateur jamais libéré) */
/* Demandes à la base : jamais d'attente sans fin.
   - Si rien n'arrive pendant quelques secondes, la demande est coupée et refaite (lectures et mot de passe seulement).
   - Une réponse longue qui arrive petit à petit n'est PAS coupée : seul le silence compte.
   - Les enregistrements (pages, commandes…) ne sont jamais refaits tout seuls : pas de doublon. */
async function demandeFiable(entree, options) {
  const o = options || {}, adresse = String((entree && entree.url) || entree), m = String(o.method || (entree && entree.method) || "GET").toUpperCase();
  let delais = null;
  if (/\/rest\/v1\//.test(adresse)) { if (m === "GET" || /\/rpc\/(lien_paiement_pour_moi|page_publique|produits_boutique|suivre_commande)/.test(adresse)) delais = [8000, 12000, 20000]; }
  else if (/\/auth\/v1\/token\?grant_type=password/.test(adresse)) delais = [10000, 20000];
  else if (/\/auth\/v1\/logout/.test(adresse)) delais = [5000];
  else if (/\/auth\/v1\//.test(adresse)) delais = m === "GET" ? [10000, 15000] : [25000];
  if (!delais || typeof AbortController === "undefined") return fetch(entree, options);
  for (let i = 0; ; i++) {
    const dernier = i === delais.length - 1, arret = new AbortController(); let minuterie;
    const veille = () => { clearTimeout(minuterie); minuterie = setTimeout(() => arret.abort(), delais[i]); };
    if (o.signal) { if (o.signal.aborted) arret.abort(); else o.signal.addEventListener("abort", () => arret.abort(), { once: true }); }
    try {
      veille();
      const r = await fetch(entree, Object.assign({}, o, { signal: arret.signal }));
      if (r.status >= 500 && !dernier) throw new TypeError("Failed to fetch (serveur " + r.status + ")");
      if (!r.body || !r.body.getReader || r.status === 204 || r.status === 304) { clearTimeout(minuterie); return r; }
      const lecteur = r.body.getReader(), morceaux = [];
      for (;;) { veille(); const x = await lecteur.read(); if (x.done) break; morceaux.push(x.value); }
      return new Response(new Blob(morceaux), { status: r.status, statusText: r.statusText, headers: r.headers });
    } catch (e) {
      if (dernier || (o.signal && o.signal.aborted)) throw /abort/i.test((e && e.name) || "") ? new TypeError("Failed to fetch (délai dépassé)") : e;
      await new Promise((z) => setTimeout(z, 500 + i * 1000));
    } finally { clearTimeout(minuterie); }
  }
}
/* Une lecture ratée est une ERREUR, jamais une liste vide (sinon le vendeur croit que ses pages ont disparu) */
function lignesOuErreur(r) { if (r.error) throw r.error; return r.data || []; }
/* La base donne 1000 lignes au maximum par demande : on lit la suite tant qu'il en reste */
async function toutLire(demande) { let tout = [], n; do { const l = lignesOuErreur(await demande(tout.length, tout.length + 999)); n = l.length; tout = tout.concat(l); } while (n === 1000); return tout; }

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLE_PUBLIQUE, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", lock: (nom, attente, fn) => fn() }, global: { fetch: demandeFiable } });
/* L'utilisateur connecté, lu sur le téléphone (sans aller-retour Internet à chaque fois) */
async function moi() { const { data: { session } } = await sb.auth.getSession(); return session ? session.user : null; }

const Pageo = {
  sb, url: SUPABASE_URL, cle: SUPABASE_CLE_PUBLIQUE,

  // ---------------- Compte ----------------
  async inscrire({ prenom, nom, email, pays, telephone, motDePasse }) {
    const ref = new URLSearchParams(location.search).get("ref") || localStorage.getItem("pageo-ref") || "";
    const { data, error } = await sb.auth.signUp({
      email, password: motDePasse,
      options: { data: { prenom, nom, pays, telephone, ref }, emailRedirectTo: location.origin + "/#tableau" },
    });
    if (error) throw error;
    return data;
  },
  async connecter(email, motDePasse) {
    email = String(email || "").trim().toLowerCase();
    let { data, error } = await sb.auth.signInWithPassword({ email, password: motDePasse });
    /* Certains claviers ajoutent un espace au début ou à la fin du mot de passe */
    if (error && /invalid login credentials/i.test(error.message || "") && motDePasse !== motDePasse.trim()) ({ data, error } = await sb.auth.signInWithPassword({ email, password: motDePasse.trim() }));
    if (error) throw error;
    return data;
  },
  async deconnecter() { await sb.auth.signOut(); location.hash = "#accueil"; },
  async motDePasseOublie(email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/#nouveau-mdp" }); },
  async verifierCode(email, code) { return sb.auth.verifyOtp({ email, token: String(code).trim(), type: "recovery" }); },
  surRecuperation(rappel) { sb.auth.onAuthStateChange((evt) => { if (evt === "PASSWORD_RECOVERY") rappel(); }); },
  async renvoyerConfirmation(email) { return sb.auth.resend({ type: "signup", email, options: { emailRedirectTo: location.origin + "/#tableau" } }); },
  async changerMotDePasse(nouveau) { return sb.auth.updateUser({ password: nouveau }); },

  async monProfil() {
    const user = await moi();
    if (!user) return null;
    const { data, error } = await sb.from("profils").select("*").eq("id", user.id).single();
    if (error) throw error;
    return data;
  },
  async majProfil(champs) {
    const user = await moi();
    return sb.from("profils").update(champs).eq("id", user.id);
  },
  async envoyerImage(fichier) {
    const user = await moi();
    const chemin = `${user.id}/${Date.now()}-${fichier.name.replace(/[^a-z0-9.]/gi, "_")}`;
    const { error } = await sb.storage.from("images").upload(chemin, fichier, { upsert: false });
    if (error) throw error;
    return sb.storage.from("images").getPublicUrl(chemin).data.publicUrl;
  },
  // Image compressée (data:…) → stockage → lien public
  /* Envoi d'un fichier (vidéo…) dans le stockage, renvoie son adresse publique */
  async televerserFichier(fichier, dossier) {
    const user = await moi();
    if (!user) throw new Error("SESSION_ABSENTE");
    const ext = ((fichier.name || "").split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
    const chemin = `${user.id}/${dossier || "fichiers"}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from("images").upload(chemin, fichier, { contentType: fichier.type || "video/mp4" });
    if (error) throw error;
    return sb.storage.from("images").getPublicUrl(chemin).data.publicUrl;
  },
  async televerserDataUrl(dataUrl) {
    const blob = await (await fetch(dataUrl)).blob();
    const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg");
    const user = await moi();
    const chemin = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from("images").upload(chemin, blob, { contentType: blob.type });
    if (error) throw error;
    return sb.storage.from("images").getPublicUrl(chemin).data.publicUrl;
  },

  // ---------------- Réglages ----------------
  async reglages() {
    const data = lignesOuErreur(await sb.from("reglages").select("cle, valeur"));
    return Object.fromEntries(data.map((r) => [r.cle, r.valeur]));
  },
  async enregistrerReglages(obj) {
    const lignes = Object.entries(obj).map(([cle, valeur]) => ({ cle, valeur: String(valeur) }));
    return sb.from("reglages").upsert(lignes);
  },

  // ---------------- Pages ----------------
  async mesPages() {
    const u = await moi(); if (!u) return [];
    /* Sans la colonne « html » (lourde) : elle est chargée à part, en arrière-plan (voir htmlDesPages) */
    return lignesOuErreur(await sb.from("pages").select("id,proprietaire,titre,type,slug,mode,contenu,redirection,statut,publie_le,maj_le,supprime_le").eq("proprietaire", u.id).order("publie_le", { ascending: false }));
  },
  /* Le code HTML des pages en code HTML, chargé après l'ouverture du compte */
  async htmlDesPages() {
    const u = await moi(); if (!u) return [];
    return lignesOuErreur(await sb.from("pages").select("id,html").eq("proprietaire", u.id).eq("mode", "html"));
  },
  async htmlDePage(id) {
    const { data, error } = await sb.from("pages").select("html").eq("id", id).single();
    if (error) throw error;
    return (data && data.html) || "";
  },
  async creerPage(champs) {
    const p = await Pageo.monProfil();
    if (!p) throw new Error("SESSION_ABSENTE");
    const { data, error } = await sb.from("pages").insert({ ...champs, proprietaire: p.id }).select().single();
    if (error && String(error.message).includes("LIMITE_GRATUIT")) throw new Error("LIMITE_GRATUIT");
    if (error) throw error;
    return data;
  },
  async majPage(id, champs) { return sb.from("pages").update({ ...champs, maj_le: new Date().toISOString() }).eq("id", id); },
  async supprimerPage(id) { return sb.from("pages").delete().eq("id", id); },

  // ---------------- Statistiques ----------------
  async stats(pageIds, du, au) {
    return toutLire((a, b) => sb.from("stats_jour").select("*").in("page_id", pageIds).gte("jour", du).lte("jour", au).order("jour", { ascending: false }).order("page_id").range(a, b));
  },

  // ---------------- Commandes et inscrits ----------------
  /* Les 300 plus récents d'abord (ouverture rapide) ; la suite arrive juste après (contactsSuite) */
  async contacts() {
    const u = await moi(); if (!u) return [];
    return lignesOuErreur(await sb.from("contacts").select("*, pages(titre)").eq("proprietaire", u.id).order("cree_le", { ascending: false }).order("id").range(0, 299));
  },
  async contactsSuite() {
    const u = await moi(); if (!u) return [];
    return toutLire((a, b) => sb.from("contacts").select("*, pages(titre)").eq("proprietaire", u.id).order("cree_le", { ascending: false }).order("id").range(300 + a, 300 + b));
  },
  async changerStatut(id, statut) { return sb.from("contacts").update({ statut }).eq("id", id); },
  async marquerLu(id) { return sb.from("contacts").update({ lu: true }).eq("id", id); },
  ecouterCommandes(rappel) {
    return sb.channel("commandes").on("postgres_changes", { event: "INSERT", schema: "public", table: "contacts" }, (m) => rappel(m.new)).subscribe();
  },

  // ---------------- Affiliation ----------------
  async mesFilleuls() { return lignesOuErreur(await sb.from("mes_filleuls").select("*")); },
  async mesCommissions() {
    const u = await moi(); if (!u) return [];
    return lignesOuErreur(await sb.from("paiements").select("montant, commission, paye_le").eq("parrain_id", u.id));
  },
  async lienPaiementPourMoi() { const { data, error } = await sb.rpc("lien_paiement_pour_moi"); if (error) throw error; return data || ""; },

  // ---------------- Domaine ----------------
  async enregistrerDomaine(domaine) {
    const p = await Pageo.monProfil();
    return sb.from("domaines").upsert({ profil_id: p.id, domaine, statut: "en_attente" });
  },

  // ---------------- Administration ----------------
  async adminUtilisateurs() { return (await sb.from("profils").select("*").order("cree_le", { ascending: false })).data || []; },
  async adminPaiements() { return (await sb.from("paiements").select("*").order("paye_le", { ascending: false })).data || []; },
  async adminActiverPremium(profilId, jours = 30) { return sb.rpc("admin_activer_premium", { p_profil: profilId, p_jours: jours }); },
  async adminSignalements() { return (await sb.from("signalements").select("*, pages(titre, proprietaire)").eq("traite", false)).data || []; },
  async adminEnvoyerLien(email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/#nouveau-mdp" }); },
  async adminChangerEmail(id, email) { return sb.functions.invoke("admin-compte", { body: { action: "email", id, email } }); },
  async adminSuspendrePage(pageId) { return sb.from("pages").update({ statut: "suspendue" }).eq("id", pageId); },

  // ---------------- Pages publiques (visiteurs, sans connexion) ----------------
  async pagePublique(code, slug) { const { data } = await sb.rpc("page_publique", { p_code: code, p_slug: slug }); return data; },
  /* Envoi immédiat (même si le visiteur quitte la page juste après) */
  compter(pageId, type, pays, source) {
    return fetch(SUPABASE_URL + "/rest/v1/rpc/compter", { method: "POST", keepalive: true,
      headers: { apikey: SUPABASE_CLE_PUBLIQUE, "Content-Type": "application/json" },
      body: JSON.stringify({ p_page: pageId, p_type: type, p_pays: pays || null, p_source: source || null }) })
      .then(function (r) { return r.ok; }, function () { return false; });
  },
  envoyerFormulaire2(pageId, type, donnees) { return sb.rpc("nouveau_contact2", { p_page: pageId, p_type: type, p: donnees }); },
  signaler(pageId, raison) { return sb.rpc("signaler", { p_page: pageId, p_raison: raison }); },

  source() {
    const r = document.referrer;
    if (/facebook|fb\./i.test(r)) return "facebook";
    if (/tiktok/i.test(r)) return "tiktok";
    if (/whatsapp|wa\.me/i.test(r)) return "whatsapp";
    if (/instagram/i.test(r)) return "instagram";
    return r ? "autre" : "direct";
  },
};

// Garde le code du parrain si la personne arrive avec ?ref=CODE
(() => { const r = new URLSearchParams(location.search).get("ref"); if (r) localStorage.setItem("pageo-ref", r); })();

window.Pageo = Pageo;

}catch(e){ console.error("Connexion Supabase impossible :",e); }
(function(){
'use strict';
/* =====================================================================
   VERSION 28 — Nom de domaine : les anciennes adresses renvoient vers monpageo.com
   (même page, mêmes paramètres). Toutes les adresses (github.io, www, pages.dev) renvoient vers monpageo.com : une seule adresse = une seule connexion.
   ===================================================================== */
(function(){ var h=location.hostname;
  if(h==="elios1999.github.io"||h==="www.monpageo.com"||/\.pages\.dev$/.test(h)){ location.replace("https://monpageo.com"+location.pathname+location.search+location.hash); }
})();

var LOGO=document.querySelector('[data-logo]').src;
document.querySelectorAll('[data-logo]').forEach(function(i){ i.src=LOGO; });
var INDICATIFS="AF93,AL355,DZ213,AD376,AO244,AG1,AR54,AM374,AU61,AT43,AZ994,BS1,BH973,BD880,BB1,BY375,BE32,BZ501,BJ229,BT975,BO591,BA387,BW267,BR55,BN673,BG359,BF226,BI257,KH855,CM237,CA1,CV238,CF236,TD235,CL56,CN86,CO57,KM269,CG242,CD243,CR506,CI225,HR385,CU53,CY357,CZ420,DK45,DJ253,DM1,DO1,EC593,EG20,SV503,GQ240,ER291,EE372,SZ268,ET251,FJ679,FI358,FR33,GA241,GM220,GE995,DE49,GH233,GR30,GD1,GT502,GN224,GW245,GY592,HT509,HN504,HK852,HU36,IS354,IN91,ID62,IR98,IQ964,IE353,IL972,IT39,JM1,JP81,JO962,KZ7,KE254,KI686,KW965,KG996,LA856,LV371,LB961,LS266,LR231,LY218,LI423,LT370,LU352,MO853,MG261,MW265,MY60,MV960,ML223,MT356,MH692,MR222,MU230,MX52,FM691,MD373,MC377,MN976,ME382,MA212,MZ258,MM95,NA264,NR674,NP977,NL31,NZ64,NI505,NE227,NG234,KP850,MK389,NO47,OM968,PK92,PW680,PS970,PA507,PG675,PY595,PE51,PH63,PL48,PT351,PR1,QA974,RE262,RO40,RU7,RW250,KN1,LC1,VC1,WS685,SM378,ST239,SA966,SN221,RS381,SC248,SL232,SG65,SK421,SI386,SB677,SO252,ZA27,KR82,SS211,ES34,LK94,SD249,SR597,SE46,CH41,SY963,TW886,TJ992,TZ255,TH66,TL670,TG228,TO676,TT1,TN216,TR90,TM993,TV688,UG256,UA380,AE971,GB44,US1,UY598,UZ998,VU678,VA39,VE58,VN84,YE967,ZM260,ZW263,GP590,MQ596,GF594,YT262,NC687,PF689,XK383,CW599,AW297,BM1,KY1,GL299,GI350,FO298"
;
/* ================= Outils ================= */
function $(id){ return document.getElementById(id); }
function esc(t){ return (t==null?"":String(t)).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
function nb(n){ return Math.round(n||0).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g," "); }
function somme(a){ var s=0; for(var i=0;i<a.length;i++) s+=a[i]; return s; }
function toast(t){ var e=$("toast"); e.textContent=t; e.hidden=false; clearTimeout(e._t); e._t=setTimeout(function(){ e.hidden=true; },2800); }
function iso(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function dCourte(d){ return d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}); }
function dLongue(d){ return d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"}); }
function copier(t){ (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(function(){ toast("Copié !"); },function(){ toast(t); }); }
document.querySelectorAll(".annee").forEach(function(e){ e.textContent=new Date().getFullYear(); });

/* ================= Pays, drapeaux, numéros ================= */
var PAYS=(function(){
  var noms; try{ noms=new Intl.DisplayNames(["fr"],{type:"region"}); }catch(e){ noms=null; }
  var l=INDICATIFS.split(",").map(function(x){ var c=x.slice(0,2), d="+"+x.slice(2), n=c; try{ n=noms?noms.of(c):c; }catch(e){} if(c==="XK") n="Kosovo"; return [n,d,c]; });
  var prio=["BF","CI","SN","ML","BJ","TG","CM","NE","GN","CD","GA","CG"];
  var debut=prio.map(function(c){ return l.filter(function(p){ return p[2]===c; })[0]; }).filter(Boolean);
  return debut.concat(l.filter(function(p){ return prio.indexOf(p[2])<0; }).sort(function(a,b){ return a[0].localeCompare(b[0],"fr"); }));
})();
function pays(c){ return PAYS.filter(function(p){ return p[2]===c; })[0]||PAYS[0]; }
function drapeau(c){ if(!c||c.length!==2) return "🌍"; return String.fromCodePoint.apply(null,c.toUpperCase().split("").map(function(x){ return 127397+x.charCodeAt(0); })); }
var TZ={"Africa/Ouagadougou":"BF","Africa/Abidjan":"CI","Africa/Dakar":"SN","Africa/Bamako":"ML","Africa/Porto-Novo":"BJ","Africa/Lome":"TG","Africa/Douala":"CM","Africa/Niamey":"NE","Africa/Conakry":"GN","Africa/Libreville":"GA","Africa/Kinshasa":"CD","Africa/Lubumbashi":"CD","Africa/Brazzaville":"CG","Africa/Casablanca":"MA","Africa/Algiers":"DZ","Africa/Tunis":"TN","Africa/Lagos":"NG","Africa/Accra":"GH","Africa/Nairobi":"KE","Africa/Kigali":"RW","Africa/Bujumbura":"BI","Africa/Ndjamena":"TD","Africa/Bangui":"CF","Africa/Nouakchott":"MR","Africa/Johannesburg":"ZA","Africa/Cairo":"EG","Indian/Antananarivo":"MG","Europe/Paris":"FR","Europe/Brussels":"BE","Europe/Zurich":"CH","Europe/Luxembourg":"LU","America/Montreal":"CA","America/Toronto":"CA","America/New_York":"US","Europe/London":"GB","Europe/Madrid":"ES","Europe/Rome":"IT","Europe/Berlin":"DE"};
var PAYS_VISITEUR=(function(){ var tz=""; try{ tz=Intl.DateTimeFormat().resolvedOptions().timeZone||""; }catch(e){} var c=TZ[tz]; if(!c){ var r=(navigator.language||"").split("-")[1]; c=r?r.toUpperCase():"BF"; } return pays(c); })();
var LONG={BF:[8],CI:[10],SN:[9],ML:[8],BJ:[10],TG:[8],CM:[9],NE:[8],GN:[9],GA:[8,9],CD:[9],CG:[9],MA:[9],DZ:[9],TN:[8],MR:[8],TD:[8],CF:[8],BI:[8],RW:[9],MG:[9],NG:[10],GH:[9],KE:[9],ZA:[9],EG:[10],FR:[9],BE:[9],CH:[9],LU:[9],DE:[10,11],ES:[9],IT:[9,10],PT:[9],GB:[10],US:[10],CA:[10],HT:[8],GM:[7],CV:[7],KM:[7],DJ:[8],MU:[8]};
function longueurs(c){ return LONG[c]||[6,12]; }
function optionsPays(sel){ return PAYS.map(function(p){ return '<option value="'+p[2]+'"'+(p[2]===sel?" selected":"")+'>'+drapeau(p[2])+" "+esc(p[0])+" ("+p[1]+")</option>"; }).join(""); }

/* ================= Utilisateur et réglages ================= */
var USER={prenom:"Awa",nom:"Ndiaye",email:"awa.ndiaye@gmail.com",pays:"BF",tel:"70 11 22 33",recep:"+226 61 06 66 33",photo:"",code:"AWA",chariow:"https://chariow.com/affilie/awa-ndiaye",admin:true};
var REGLAGES={paiement:"",affilie:"",retrait:"",video:"",support:"",prix:5000,commission:30};
try{ var sv=JSON.parse(localStorage.getItem("pageo-reglages")||"null"); if(sv) Object.keys(REGLAGES).forEach(function(k){ if(sv[k]!=null&&sv[k]!=="") REGLAGES[k]=sv[k]; }); var su=JSON.parse(localStorage.getItem("pageo-user")||"null"); if(su) Object.keys(su).forEach(function(k){ USER[k]=su[k]; }); }catch(e){}
function sauver(){ try{ localStorage.setItem("pageo-reglages",JSON.stringify(REGLAGES)); localStorage.setItem("pageo-user",JSON.stringify(USER)); }catch(e){} }
function initiales(){ return ((USER.prenom||"?")[0]+(USER.nom||"")[0]||"").toUpperCase(); }
function avatarHTML(){ return USER.photo?'<img src="'+USER.photo+'" alt="">':esc(initiales()); }

/* ================= Données de démonstration (1 an) ================= */
var NJ=365;
var JOURS=(function(){ var r=[],d=new Date(); d.setHours(12,0,0,0); for(var i=NJ-1;i>=0;i--){ var x=new Date(d); x.setDate(d.getDate()-i); r.push(x); } return r; })();
var METRIQUES=[["visites","Visites"],["vues","Vues de la vidéo"],["clics","Clics sur le bouton"],["cmd","Commandes"],["insc","Inscrits"],["wa","Clics WhatsApp"],["likes","J’aime"],["dislikes","Je n’aime pas"]];
var TYPES={astuce:{nom:"Page astuce",court:"Astuce",ic:"💡",coul:"#EAF7FF"},vente:{nom:"Page de vente",court:"Vente",ic:"🛒",coul:"#FFF3E8"},inscription:{nom:"Page d’inscription",court:"Inscription",ic:"👥",coul:"#F1EFF8"}};
var PAGES=[
  {titre:"Tisane de pissenlit pour le confort urinaire",type:"astuce",slug:"tisane-pissenlit",base:95,jour:300},
  {titre:"Formation TikTok : tes premiers revenus",type:"inscription",slug:"formation-tiktok",base:120,jour:160},
  {titre:"Pack Confort digestif",type:"vente",slug:"pack-digestion",base:70,jour:60},
  {titre:"Boisson gingembre-citron du matin",type:"astuce",slug:"gingembre-citron",base:60,jour:330},
  {titre:"Atelier vidéos IA en direct",type:"inscription",slug:"atelier-video-ia",base:45,jour:345},
  {titre:"Pack Énergie du matin",type:"vente",slug:"pack-energie",base:40,jour:240},
  {titre:"Pack Minceur douce",type:"vente",slug:"pack-minceur",base:0,jour:364,brouillon:true}
];
function alea(seed){ var s=seed; return function(){ s=(s*9301+49297)%233280; return s/233280; }; }
function genererPage(p,i){
  var r=alea(i*17+5), v=[];
  for(var d=0; d<NJ; d++){
    var t=d-(p.jour-1);
    if(t<0||p.brouillon){ v.push(0); continue; }
    var monte=1-Math.exp(-t/9), vague=1+.22*Math.sin(t/11+i), semaine=1+.12*Math.sin(2*Math.PI*d/7), usure=t>120?Math.max(.55,1-(t-120)/600):1;
    v.push(Math.max(0,Math.round(p.base*monte*vague*semaine*usure*(.82+r()*.36))));
  }
  function part(a,b){ return v.map(function(x){ return Math.round(x*(a+r()*b)); }); }
  p.s={visites:v};
  p.s.vues=p.type==="inscription"?part(.28,.08):part(.55,.12);
  p.s.clics=p.type==="vente"?part(.11,.04):p.type==="inscription"?part(.18,.05):part(.05,.03);
  p.s.cmd=p.type==="vente"?part(.045,.02):p.type==="astuce"?part(.012,.008):v.map(function(){return 0;});
  p.s.insc=p.type==="inscription"?part(.11,.04):v.map(function(){return 0;});
  p.s.rejoint=p.type==="inscription"?p.s.insc.map(function(x){ return Math.round(x*(.7+r()*.2)); }):v.map(function(){return 0;});
  p.s.wa=part(.04,.03);
  p.s.likes=part(.12,.06);
  p.s.dislikes=p.s.likes.map(function(x){ return Math.round(x*(.04+r()*.07)); });
  p.publie=JOURS[Math.max(0,p.jour-1)];
}
PAGES.forEach(genererPage);
var NOMS=["Ibrahim Ouédraogo","Fatou Diallo","Moussa Traoré","Aïcha Koné","Serge Kaboré","Mariam Sawadogo","Jean Kouassi","Esther Mensah","Yacouba Zongo","Oumar Sanou","Clarisse Yao","Koffi Agbeko","Salif Compaoré","Rokia Coulibaly"];
var VILLES={BF:"Ouagadougou",CI:"Abidjan",SN:"Dakar",ML:"Bamako",BJ:"Cotonou",TG:"Lomé",CM:"Douala",NE:"Niamey"};
var QUAND=["il y a 6 min","il y a 25 min","il y a 1 h","il y a 3 h","hier","hier","il y a 2 j","il y a 2 j","il y a 3 j","il y a 4 j","il y a 5 j","il y a 6 j","il y a 8 j","il y a 9 j"];
var STATUTS=["Non confirmée","Non confirmée","Confirmée","Non confirmée","Livrée","Confirmée","Livrée","Annulée","Livrée","Livrée","Confirmée","Livrée","Livrée","Livrée"];
var CONTACTS=NOMS.map(function(n,i){
  var pc=["BF","CI","SN","ML","BJ","TG","CM","NE"][(i*3)%8], P=pays(pc), pg=PAGES[[2,1,5,2,4,1,2,5,4,2,1,5,1,2][i]];
  var c={nom:n,pays:pc,tel:P[1]+" "+(70+i)+" "+String(10+i*7%89).padStart(2,"0")+" "+(20+i*3)+" "+(45+i),page:pg,quand:QUAND[i],ville:VILLES[pc]||""};
  if(pg.type==="vente"){ c.type="Commande"; c.statut=STATUTS[i]; c.qte=1+(i%3); } else { c.type="Inscrit"; c.rejoint=i%3!==0; }
  return c;
});
var FILLEULS=[["Ibrahim Ouédraogo","BF","Premium",true,"il y a 2 h",9],["Fatou Diallo","SN","Premium",true,"hier",14],["Moussa Traoré","ML","Gratuit",false,"il y a 21 jours",0],["Aïcha Koné","CI","Premium",true,"il y a 3 jours",6],["Serge Kaboré","BF","Gratuit",true,"il y a 5 jours",2],["Mariam Sawadogo","BF","Gratuit",false,"il y a 32 jours",0],["Jean Kouassi","CI","Premium",false,"il y a 18 jours",1],["Esther Mensah","TG","Gratuit",false,"il y a 45 jours",0],["Koffi Agbeko","TG","Premium",true,"aujourd’hui",11],["Rokia Coulibaly","ML","Gratuit",true,"il y a 6 jours",3]].map(function(f){ return {nom:f[0],pays:f[1],plan:f[2],actif:f[3],der:f[4],pages:f[5],tel:pays(f[1])[1]+" 7"+String(Math.abs(f[0].length*7919)%10000000).padStart(7,"0")}; });

/* ================= Navigation ================= */
var ICO={
  tableau:'<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  pages:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  commandes:'<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  domaine:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  abonnement:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
  boutique:'<path d="M4 9v11h16V9M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM9 20v-6h6v6"/>',
  robot:'<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 8V4M9 13v2M15 13v2M2 13v3M22 13v3"/>',
  stockage:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  affiliation:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  admin:'<path d="M12 2l8 4v6c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V6z"/><path d="M9 12l2 2 4-4"/>',
  plus:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
};
function svg(n){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICO[n]+'</svg>'; }
var NAV=[["tableau","Tableau de bord","Accueil"],["pages","Mes pages","Pages"],["commandes","Commandes","Commandes"],["boutique","Ma boutique","Boutique"],["robot","Agent Pagéo","Agent"],["stockage","Mon stockage","Stockage"],["affiliation","Affiliation","Affiliation"],["domaine","Nom de domaine","Domaine"],["abonnement","Abonnement","Abonnement"],["admin","Administration","Admin"]];
var TITRES={tableau:"Tableau de bord",pages:"Mes pages",detail:"Résultats de la page",creer:"Créer une page",depart:"Créer une page",editeur:"Créateur de page",html:"Code HTML",commandes:"Commandes",boutique:"Ma boutique",robot:"Agent Pagéo",stockage:"Mon stockage",affiliation:"Affiliation",domaine:"Nom de domaine",abonnement:"Abonnement",profil:"Mon profil",admin:"Administration"};
function lienNav(n,court){ return '<a class="nav" href="#'+n[0]+'" data-sec="'+n[0]+'">'+svg(n[0])+(court?n[2]:n[1])+'</a>'; }
$("nav-lat").innerHTML=NAV.map(function(n,i){ if(n[0]==="admin"&&!USER.admin) return ""; return (n[0]==="domaine"?'<div class="nav-sep">Mon compte</div>':n[0]==="admin"?'<div class="nav-sep">Propriétaire</div>':'')+lienNav(n); }).join("");
$("nav-haut").innerHTML=NAV.filter(function(n){ return n[0]!=="admin"||USER.admin; }).map(function(n){ return '<a class="nav" href="#'+n[0]+'" data-sec="'+n[0]+'">'+svg(n[0])+{tableau:"Tableau de bord",pages:"Mes pages",commandes:"Commandes",boutique:"Ma boutique",robot:"Agent Pagéo",stockage:"Stockage",affiliation:"Affiliation",domaine:"Domaine",abonnement:"Abonnement",admin:"Admin"}[n[0]]+'</a>'; }).join("");
$("nav-bas").innerHTML=lienNav(NAV[0],1)+lienNav(NAV[1],1)+'<button class="plus-creer" id="mb-creer" aria-label="Créer une page">+</button>'+lienNav(NAV[2],1)+'<button class="nav" id="mb-plus">'+svg("plus")+'Plus</button>';
$("plus-f").innerHTML=NAV.slice(3).filter(function(n){ return n[0]!=="admin"||USER.admin; }).map(function(n){ return lienNav(n); }).join("")+'<a class="nav" href="#profil">👤 Mon profil</a>';
$("mb-creer").addEventListener("click",function(){ location.hash="#creer"; });
$("mb-plus").addEventListener("click",function(){ $("plus-feuille").hidden=false; });
$("plus-feuille").addEventListener("click",function(e){ if(e.target.id==="plus-feuille"||e.target.closest("a")) this.hidden=true; });

function majProfilHaut(){
  $("avatar-haut").innerHTML=avatarHTML(); $("nom-haut").textContent=USER.prenom+" "+USER.nom;
  $("menu-nom").textContent=USER.prenom+" "+USER.nom; $("menu-email").textContent=USER.email;
  $("avatar-profil").innerHTML=avatarHTML();
}
$("btn-profil").addEventListener("click",function(e){ e.stopPropagation(); $("panneau-notifs").hidden=true; $("menu-profil").hidden=!$("menu-profil").hidden; });
$("btn-notifs").addEventListener("click",function(e){ e.stopPropagation(); $("menu-profil").hidden=true; rendreNotifs(); $("panneau-notifs").hidden=!$("panneau-notifs").hidden; });
document.addEventListener("click",function(e){ if(!e.target.closest("#menu-profil,#btn-profil")) $("menu-profil").hidden=true; if(!e.target.closest("#panneau-notifs,#btn-notifs")) $("panneau-notifs").hidden=true; if(!e.target.closest(".pop,.btn-filtre")){ $("pop-page").hidden=true; $("pop-date").hidden=true; } });
function deconnexion(){ toast("Tu es déconnecté. À bientôt !"); location.hash="#accueil"; }
$("btn-deconnexion").addEventListener("click",deconnexion); $("p-deco").addEventListener("click",deconnexion);
function rendreNotifs(){
  var nv=CONTACTS.filter(function(c){ return c.statut==="Non confirmée"&&!c.lu; });
  var ea=typeof etatAbo==="function"?etatAbo():"actif", na=(ea==="bientot"||ea==="grace")?1:0;
  $("nb-notifs").textContent=(nv.length+na)||""; $("nb-notifs").style.display=(nv.length+na)?"":"none";
  var aboN=na?'<a class="notif" href="#abonnement">'+(ea==="grace"?"⚠️ <b>Ton abonnement a expiré</b><br><span class=\"aide\">Paie pour garder toutes tes pages</span>":"⏳ <b>Ton abonnement expire dans "+joursRestants()+" jour(s)</b><br><span class=\"aide\">Pense à payer ton mois</span>")+'</a>':'';
  $("panneau-notifs").innerHTML='<b style="display:block;padding:6px 10px">Notifications</b>'+aboN+(nv.length?nv.map(function(c){ return '<a class="notif" href="#commandes" data-notif="'+CONTACTS.indexOf(c)+'">🛒 <b>Nouvelle commande</b> de '+esc(c.nom)+' <span class="drap">'+drapeau(c.pays)+'</span><br><span class="aide">'+esc(c.page.titre)+' · '+esc(c.quand)+'</span></a>'; }).join("")+'<div class="notifs-pied"><button class="btn-lien" data-tout-lu style="font-size:13.5px">Tout marquer comme lu</button></div>':(aboN?'':'<p class="aide" style="padding:10px">Aucune nouvelle notification. 🎉</p>'));
}
document.addEventListener("click",function(e){
  var n=e.target.closest&&e.target.closest("[data-notif]"); if(n){ e.preventDefault(); var i=+n.dataset.notif; CONTACTS[i].lu=true; rendreNotifs(); $("panneau-notifs").hidden=true; location.hash="#commandes"; setTimeout(function(){ ficheCommande(i); },250); return; }
  if(e.target.closest&&e.target.closest("[data-tout-lu]")){ CONTACTS.forEach(function(c){ c.lu=true; }); rendreNotifs(); }
});


var pageCourante=0, typeCree="astuce";
function route(){
  var h=(location.hash||"#accueil").slice(1)||"accueil";
  ["v-accueil","v-compte","v-app"].forEach(function(v){ $(v).classList.add("cache"); });
  $("plus-feuille").hidden=true; $("pop-page").hidden=true; $("pop-date").hidden=true; if($("modale")) $("modale").hidden=true;
  if(h==="accueil"){ $("v-accueil").classList.remove("cache"); window.scrollTo(0,0); return; }
  if(h==="inscription"||h==="connexion"||h==="recuperation"||h==="nouveau-mdp"){ $("v-compte").classList.remove("cache"); ongletCompte(h); if(!$("v-compte").contains(document.activeElement)) window.scrollTo(0,0); return; }
  if(!$("s-"+h)) h="tableau";
  if(h==="admin"&&!USER.admin) h="tableau";
  if(h==="editeur"&&!ED.blocs.length){ location.hash="#creer"; return; }
  $("v-app").classList.remove("cache");
  document.querySelectorAll(".sec").forEach(function(s){ s.classList.toggle("cache",s.id!=="s-"+h); });
  var actif={detail:"pages",creer:"pages",depart:"pages",editeur:"pages",html:"pages",profil:""}[h]; if(actif==null) actif=h;
  document.querySelectorAll(".nav[data-sec]").forEach(function(a){ if(a.dataset.sec===actif) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); });
  $("titre-ecran").textContent=TITRES[h]||"";
  if(typeof banniereAbo==="function") banniereAbo();
  if((h==="creer"||h==="depart"||h==="html")&&!peutCreer()){ location.hash="#pages"; setTimeout(paywall,150); return; }
  var f={tableau:tableau,pages:listePages,detail:function(){ detail(pageCourante); },creer:ecranTypes,depart:ecranDepart,commandes:commandes,boutique:function(){ ecranBoutique(); },robot:function(){ ecranRobot(); },stockage:function(){ ecranStockage(); },affiliation:affiliation,domaine:domaine,abonnement:abonnement,profil:profil,admin:admin}[h]; if(f) f();
  if(h!=="editeur") document.body.classList.remove("plein");
  document.body.classList.toggle("mode-ed",h==="editeur");
  ["feuille-reg","feuille-ajout"].forEach(function(f){ var x=$(f); if(x) x.hidden=true; });
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",route);

/* ================= Courbe lumineuse ================= */
var COURBES={};
function nomPeriode(P){
  if(P.t==="preset") return {7:"7 derniers jours",30:"30 derniers jours",90:"3 derniers mois",365:"12 derniers mois"}[P.n]||"";
  if(P.t==="tout") return "Toute l’activité";
  if(P.t==="jour") return dLongue(JOURS[P.a]);
  if(P.t==="plage") return "Du "+dCourte(JOURS[P.a])+" au "+dCourte(JOURS[P.b]);
  if(P.t==="mois"){ var s=JOURS[P.a].toLocaleDateString("fr-FR",{month:"long",year:"numeric"}); return s.charAt(0).toUpperCase()+s.slice(1); }
  if(P.t==="annee") return "Année "+P.y;
  return "";
}
function bornes(P){
  if(P.t==="preset") return [NJ-P.n,NJ-1];
  if(P.t==="tout") return [0,NJ-1];
  return [P.a,P.b];
}
function pagesDe(C){ return C.page<0?PAGES:[PAGES[C.page]]; }
function serieR(C,k,a,b){ var ps=pagesDe(C), r=[]; for(var d=a; d<=b; d++){ var s=0; for(var i=0;i<ps.length;i++) s+=ps[i].s[k][d]; r.push(s); } return r; }
function grouper(vals,a){
  var n=vals.length, mode=n<=45?"jour":n<=120?"semaine":"mois", g=[];
  for(var i=0;i<n;i++){ var d=JOURS[a+i], cle=mode==="jour"?i:mode==="semaine"?Math.floor(i/7):d.getFullYear()*12+d.getMonth(); var x=g[g.length-1]; if(!x||x.cle!==cle){ x={cle:cle,a:a+i,b:a+i,v:0}; g.push(x); } x.b=a+i; x.v+=vals[i]; }
  return {mode:mode,g:g};
}
function etiquette(x,mode){ if(mode==="jour") return dLongue(JOURS[x.a]); if(mode==="semaine") return "Semaine du "+dCourte(JOURS[x.a])+" au "+dCourte(JOURS[x.b]); var s=JOURS[x.a].toLocaleDateString("fr-FR",{month:"long",year:"numeric"}); return s.charAt(0).toUpperCase()+s.slice(1); }
function axeTxt(x,mode){ return mode==="mois"?JOURS[x.a].toLocaleDateString("fr-FR",{month:"short"}):dCourte(JOURS[x.a]); }
var COULEURS={visites:"#0EA5E9",vues:"#8B5CF6",clics:"#F59E0B",cmd:"#EC4899",insc:"#10B981",rejoint:"#06B6D4",wa:"#22C55E",likes:"#F43F5E",dislikes:"#64748B"};
var COURTS={visites:"Visites",vues:"Vues vidéo",clics:"Clics",cmd:"Commandes",insc:"Inscrits",rejoint:"Groupe",wa:"WhatsApp",likes:"J’aime",dislikes:"Je n’aime pas"};
function creerCourbe(id,opt){
  var C=COURBES[id]={id:id,page:opt.page!=null?opt.page:-1,fixe:!!opt.fixe,per:opt.per||{t:"preset",n:30},actifs:{visites:1},surChange:opt.surChange};
  var el=$("cc-"+id);
  el.innerHTML='<div class="toggles" role="group" aria-label="Courbes affichées"></div><div class="courbe"><svg role="img" aria-label="Courbes des résultats"></svg><div class="bulle-rad" hidden></div></div><div class="axe"></div><div class="courbe-outils"><div class="filtres">'+(C.fixe?'':'<button class="btn-filtre" data-pp="'+id+'">📄 <span></span> ▾</button>')+'<button class="btn-filtre" data-pd="'+id+'">📅 <span></span> ▾</button></div><span class="aide">Touche un bouton coloré pour afficher sa courbe.</span></div>';
  var zone=el.querySelector(".courbe");
  zone.addEventListener("pointermove",function(e){ survoler(C,e.clientX); });
  zone.addEventListener("pointerdown",function(e){ survoler(C,e.clientX); });
  zone.addEventListener("pointerleave",function(){ quitter(C); });
  el.querySelector(".toggles").addEventListener("click",function(e){ var b=e.target.closest("[data-m]"); if(!b) return; var k=b.dataset.m; C.actifs[k]=C.actifs[k]?0:1; if(!Object.keys(C.actifs).some(function(x){ return C.actifs[x]; })) C.actifs[k]=1; dessinerCourbe(C); });
  dessinerCourbe(C);
  return C;
}
function metriquesUtiles(C){
  var t=pagesDe(C).map(function(p){ return p.type; });
  return METRIQUES.filter(function(m){
    if(m[0]==="cmd") return t.indexOf("vente")>=0||t.indexOf("astuce")>=0;
    if(m[0]==="insc"||m[0]==="rejoint") return t.indexOf("inscription")>=0;
    if(m[0]==="wa"||m[0]==="dislikes") return false;
    return true;
  });
}
function lisser(pts){
  if(pts.length<2) return pts.length?"M"+pts[0][0]+","+pts[0][1]:"";
  var d="M"+pts[0][0].toFixed(1)+","+pts[0][1].toFixed(1);
  for(var i=0;i<pts.length-1;i++){
    var p0=pts[i-1]||pts[i], p1=pts[i], p2=pts[i+1], p3=pts[i+2]||p2, t=.18;
    var c1x=p1[0]+(p2[0]-p0[0])*t, c1y=p1[1]+(p2[1]-p0[1])*t, c2x=p2[0]-(p3[0]-p1[0])*t, c2y=p2[1]-(p3[1]-p1[1])*t;
    var lo=Math.min(p1[1],p2[1]), hi=Math.max(p1[1],p2[1]); c1y=Math.min(Math.max(c1y,lo),hi); c2y=Math.min(Math.max(c2y,lo),hi);
    d+=" C"+c1x.toFixed(1)+","+c1y.toFixed(1)+" "+c2x.toFixed(1)+","+c2y.toFixed(1)+" "+p2[0].toFixed(1)+","+p2[1].toFixed(1);
  }
  return d;
}
function dessinerCourbe(C){
  var el=$("cc-"+C.id), B=bornes(C.per), a=B[0], b=B[1], ga=a, gb=b;
  if(a===b){ ga=Math.max(0,a-6); gb=Math.min(NJ-1,a+3); }
  var utiles=metriquesUtiles(C);
  Object.keys(C.actifs).forEach(function(k){ if(!utiles.some(function(m){ return m[0]===k; })) delete C.actifs[k]; });
  if(!Object.keys(C.actifs).length) C.actifs.visites=1;
  var bp=el.querySelector("[data-pp] span"); if(bp) bp.textContent=C.page<0?"Toutes mes pages":PAGES[C.page].titre;
  el.querySelector("[data-pd] span").textContent=nomPeriode(C.per);
  var tot={}; METRIQUES.forEach(function(m){ tot[m[0]]=somme(serieR(C,m[0],a,b)); });
  el.querySelector(".toggles").innerHTML=utiles.map(function(m){ return '<button class="tg" data-m="'+m[0]+'" aria-pressed="'+(!!C.actifs[m[0]])+'" style="--c:'+COULEURS[m[0]]+'"><i></i>'+m[1]+' <b>'+nb(tot[m[0]])+'</b></button>'; }).join("");
  var actifs=utiles.filter(function(m){ return C.actifs[m[0]]; }).map(function(m){ return m[0]; });
  var jours=[]; for(var d=ga; d<=gb; d++) jours.push(d);
  var G=null, series={};
  actifs.forEach(function(k){ var g=grouper(serieR(C,k,ga,gb),ga); G=G||g; series[k]=g.g.map(function(x){ return x.v; }); });
  if(!G) G=grouper(serieR(C,"visites",ga,gb),ga);
  C.G=G; C.ga=ga; C.gb=gb; C.jourSeul=a===b?a:null;
  var svgEl=el.querySelector("svg"), W=Math.max(280,el.querySelector(".courbe").clientWidth||600), H=svgEl.getBoundingClientRect().height||260, pg=8, ph=26, pb=16;
  svgEl.setAttribute("viewBox","0 0 "+W+" "+H);
  var n=G.g.length, max=4; actifs.forEach(function(k){ max=Math.max(max,Math.max.apply(null,series[k])); }); max*=1.12;
  function points(v){ return v.map(function(y,i){ return [pg+(n>1?i*(W-2*pg)/(n-1):(W-2*pg)/2), H-pb-(y/max)*(H-ph-pb)]; }); }
  C.xs=points(G.g.map(function(){ return 0; })).map(function(p){ return p[0]; }); C.W=W; C.series=series; C.pts={};
  var s='<defs><filter id="lueur'+C.id+'" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="4.5" result="f"/><feMerge><feMergeNode in="f"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
  actifs.forEach(function(k){ s+='<linearGradient id="ai'+C.id+k+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+COULEURS[k]+'" stop-opacity="'+(actifs.length>1?.16:.3)+'"/><stop offset="1" stop-color="'+COULEURS[k]+'" stop-opacity="0"/></linearGradient>'; });
  s+='</defs>';
  for(var q=1;q<=3;q++){ var y=(ph+(H-ph-pb)*q/4).toFixed(1); s+='<line x1="0" x2="'+W+'" y1="'+y+'" y2="'+y+'" stroke="#15112E" stroke-opacity=".06"/>'; }


  if(C.page>=0){ var pub=PAGES[C.page].jour-1, gi=-1; G.g.forEach(function(x,i){ if(pub>=x.a&&pub<=x.b) gi=i; });
    if(gi>=0){ var px=C.xs[gi]; s+='<line x1="'+px+'" x2="'+px+'" y1="'+(ph-6)+'" y2="'+(H-pb)+'" stroke="#6366F1" stroke-opacity=".35" stroke-dasharray="3 4"/><text x="'+Math.min(W-70,px+6)+'" y="'+(ph-8)+'" font-size="11.5" font-weight="700" fill="#4F46E5">Publiée</text>'; } }
  actifs.forEach(function(k,ix){ var pts=points(series[k]); C.pts[k]=pts; var l=lisser(pts);
    if(n>1) s+='<path d="'+l+' L'+pts[n-1][0].toFixed(1)+","+(H-pb)+" L"+pts[0][0].toFixed(1)+","+(H-pb)+' Z" fill="url(#ai'+C.id+k+')"/>';
    s+='<path d="'+l+'" fill="none" stroke="'+COULEURS[k]+'" stroke-width="'+(k==="visites"?2.4:1.9)+'" stroke-linecap="round" stroke-linejoin="round" filter="url(#lueur'+C.id+')"/>'; });
  var k0=actifs[0], v0=series[k0];
  if(n>2&&v0&&Math.max.apply(null,v0)>0){ var im=v0.indexOf(Math.max.apply(null,v0)), bx=C.pts[k0][im][0], by=C.pts[k0][im][1], tx=Math.min(Math.max(bx-55,2),W-122);
    s+='<circle cx="'+bx+'" cy="'+by+'" r="9" fill="'+COULEURS[k0]+'" fill-opacity=".22"/><circle cx="'+bx+'" cy="'+by+'" r="4.5" fill="#fff" stroke="'+COULEURS[k0]+'" stroke-width="2.5"/><rect x="'+tx+'" y="'+Math.max(0,by-34)+'" width="120" height="22" rx="11" fill="#0EA5E9"/><text x="'+(tx+60)+'" y="'+(Math.max(0,by-34)+15)+'" font-size="11.5" font-weight="800" fill="#fff" text-anchor="middle">Meilleur : '+nb(v0[im])+'</text>'; }
  if(C.jourSeul!=null){ var gj=-1; G.g.forEach(function(x,i){ if(C.jourSeul>=x.a&&C.jourSeul<=x.b) gj=i; }); if(gj>=0&&C.pts[k0]) s+='<circle cx="'+C.pts[k0][gj][0]+'" cy="'+C.pts[k0][gj][1]+'" r="6" fill="#FF7A1A" stroke="#fff" stroke-width="2"/>'; }
  s+='<line class="rep" x1="0" x2="0" y1="'+ph+'" y2="'+(H-pb)+'" stroke="#0EA5E9" stroke-opacity=".4" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>';
  actifs.forEach(function(k){ s+='<circle class="pt" data-k="'+k+'" r="4" fill="#fff" stroke="'+COULEURS[k]+'" stroke-width="2.5" visibility="hidden" filter="url(#lueur'+C.id+')"/>'; });
  svgEl.innerHTML=s;
  el.querySelector(".axe").innerHTML=n?"<span>"+axeTxt(G.g[0],G.mode)+"</span>"+(n>4?"<span>"+axeTxt(G.g[Math.floor(n/2)],G.mode)+"</span>":"")+"<span>"+axeTxt(G.g[n-1],G.mode)+"</span>":"";
  if(C.surChange) C.surChange(C,tot,a,b);
}
function survoler(C,cx){
  var el=$("cc-"+C.id), z=el.querySelector(".courbe"), r=z.getBoundingClientRect(), n=C.xs.length; if(!n) return;
  var x=(cx-r.left)/r.width*C.W, i=0, best=1e9; C.xs.forEach(function(p,k){ var d=Math.abs(p-x); if(d<best){ best=d; i=k; } });
  var px=C.xs[i], rep=z.querySelector(".rep"); rep.setAttribute("x1",px); rep.setAttribute("x2",px); rep.setAttribute("visibility","visible");
  z.querySelectorAll(".pt").forEach(function(c){ var p=C.pts[c.dataset.k][i]; c.setAttribute("cx",p[0]); c.setAttribute("cy",p[1]); c.setAttribute("visibility","visible"); });
  var g=C.G.g[i], ms=metriquesUtiles(C), T=230, c0=T/2, n2=ms.length;
  var d1=JOURS[g.a], titre=C.G.mode==="mois"?d1.toLocaleDateString("fr-FR",{month:"long"}):d1.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}), sous=C.G.mode==="mois"?String(d1.getFullYear()):C.G.mode==="semaine"?"semaine":d1.toLocaleDateString("fr-FR",{weekday:"short"});
  var s='<svg viewBox="0 0 '+T+' '+T+'" width="'+T+'" height="'+T+'"><rect x="1" y="1" width="'+(T-2)+'" height="'+(T-2)+'" rx="18" fill="#fff" fill-opacity=".97" stroke="#E2E8F0"/>';
  ms.forEach(function(m,k){ var ang=-Math.PI/2+k*2*Math.PI/n2, ca=Math.cos(ang), sa=Math.sin(ang), x1=c0+ca*26, y1=c0+sa*26, x2=c0+ca*50, y2=c0+sa*50, v=somme(serieR(C,m[0],g.a,g.b)), col=COULEURS[m[0]], on=C.actifs[m[0]];
    s+='<line x1="'+x1.toFixed(1)+'" y1="'+y1.toFixed(1)+'" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="'+col+'" stroke-width="'+(on?2.6:1.6)+'" stroke-linecap="round" stroke-opacity="'+(on?1:.7)+'"/>';
    var ax=Math.abs(ca)<.3?"middle":ca>0?"start":"end", tx=c0+ca*58, ty=c0+sa*58+(sa>.3?10:sa<-.3?-6:3);
    s+='<text x="'+tx.toFixed(1)+'" y="'+ty.toFixed(1)+'" text-anchor="'+ax+'" font-size="12.5" font-weight="800" fill="'+col+'">'+nb(v)+'</text>';
    s+='<text x="'+tx.toFixed(1)+'" y="'+(ty+11).toFixed(1)+'" text-anchor="'+ax+'" font-size="8.5" font-weight="600" fill="#475569">'+COURTS[m[0]]+'</text>'; });
  s+='<text x="'+c0+'" y="'+(c0+2)+'" text-anchor="middle" font-size="12" font-weight="800" fill="#0F172A">'+titre+'</text><text x="'+c0+'" y="'+(c0+14)+'" text-anchor="middle" font-size="9" font-weight="600" fill="#0EA5E9">'+sous+'</text></svg>';
  var bu=z.querySelector(".bulle-rad"); bu.innerHTML=s; bu.hidden=false;
  var bx=px/C.W*r.width, left=bx+14; if(left+T>r.width) left=bx-T-14; bu.style.left=Math.max(0,left)+"px"; bu.style.top=Math.max(0,(z.clientHeight-T)/2)+"px";
}
function quitter(C){ var z=$("cc-"+C.id).querySelector(".courbe"); z.querySelector(".bulle-rad").hidden=true; z.querySelector(".rep").setAttribute("visibility","hidden"); z.querySelectorAll(".pt").forEach(function(c){ c.setAttribute("visibility","hidden"); }); }
window.addEventListener("resize",function(){ clearTimeout(window._rz); window._rz=setTimeout(function(){ Object.keys(COURBES).forEach(function(k){ var C=COURBES[k]; if($("cc-"+k)&&$("cc-"+k).offsetParent) dessinerCourbe(C); }); },150); });

/* Menus : choix de la page et de la période */
var popCible=null;
function placerPop(pop,btn){ var r=btn.getBoundingClientRect(); pop.style.top=(window.scrollY+r.bottom+6)+"px"; pop.style.left=Math.max(12,Math.min(window.scrollX+r.left,window.scrollX+window.innerWidth-pop.offsetWidth-12))+"px"; }
document.addEventListener("click",function(e){
  var bp=e.target.closest("[data-pp]"), bd=e.target.closest("[data-pd]");
  if(bp){ var C=COURBES[bp.dataset.pp]; popCible=C; var pop=$("pop-page"); $("pop-date").hidden=true;
    pop.innerHTML='<div class="pop-pages"><button data-choix-page="-1" aria-pressed="'+(C.page<0)+'"><span class="ico-type" style="background:#F1EFF8">📊</span>Toutes mes pages</button>'+PAGES.map(function(p,i){ return '<button data-choix-page="'+i+'" aria-pressed="'+(C.page===i)+'"><span class="ico-type" style="background:'+TYPES[p.type].coul+'">'+TYPES[p.type].ic+'</span><span>'+esc(p.titre)+'</span></button>'; }).join("")+'</div>';
    pop.hidden=false; placerPop(pop,bp); return; }
  if(bd){ var C2=COURBES[bd.dataset.pd]; popCible=C2; var pd=$("pop-date"); $("pop-page").hidden=true; ouvrirDate(C2); pd.hidden=false; placerPop(pd,bd); return; }
  var cp=e.target.closest("[data-choix-page]"); if(cp&&popCible){ popCible.page=+cp.dataset.choixPage; $("pop-page").hidden=true; dessinerCourbe(popCible); return; }
  var pr=e.target.closest("[data-preset]"); if(pr&&popCible){ var v=pr.dataset.preset; popCible.per=v==="tout"?{t:"tout"}:{t:"preset",n:+v}; $("pop-date").hidden=true; dessinerCourbe(popCible); return; }
});
function ouvrirDate(C){
  var P=C.per, mois=[], vus={}; JOURS.forEach(function(d,i){ var k=d.getFullYear()+"-"+d.getMonth(); if(!vus[k]){ vus[k]=1; mois.push([i,d]); } });
  var ans=[]; JOURS.forEach(function(d){ var y=d.getFullYear(); if(ans.indexOf(y)<0) ans.push(y); });
  var pd=$("pop-date");
  pd.innerHTML='<h4>Rapide</h4><div class="presets">'+[["7","7 jours"],["30","30 jours"],["90","3 mois"],["365","12 mois"],["tout","Toute l’activité"]].map(function(x){ var on=(x[0]==="tout"&&P.t==="tout")||(P.t==="preset"&&String(P.n)===x[0]); return '<button data-preset="'+x[0]+'" aria-pressed="'+on+'">'+x[1]+'</button>'; }).join("")+'</div>'+
    '<h4>Un jour précis</h4><div class="ligne-pop" style="grid-template-columns:1fr auto"><input type="date" class="sel" id="pd-jour" min="'+iso(JOURS[0])+'" max="'+iso(JOURS[NJ-1])+'" value="'+iso(JOURS[P.t==="jour"?P.a:NJ-1])+'"><button class="btn btn-sec btn-pe" id="pd-jour-ok">OK</button></div>'+
    '<h4>Une période</h4><div class="ligne-pop"><label>Du<input type="date" class="sel" id="pd-du" min="'+iso(JOURS[0])+'" max="'+iso(JOURS[NJ-1])+'" value="'+iso(JOURS[P.t==="plage"?P.a:NJ-15])+'"></label><label>Au<input type="date" class="sel" id="pd-au" min="'+iso(JOURS[0])+'" max="'+iso(JOURS[NJ-1])+'" value="'+iso(JOURS[P.t==="plage"?P.b:NJ-1])+'"></label></div><button class="btn btn-sec btn-pe" id="pd-plage-ok" style="width:100%;margin-bottom:8px">Appliquer la période</button>'+
    '<div class="ligne-pop"><label>Un mois<select class="sel" id="pd-mois">'+mois.reverse().map(function(m){ var s=m[1].toLocaleDateString("fr-FR",{month:"long",year:"numeric"}); return '<option value="'+m[0]+'">'+s.charAt(0).toUpperCase()+s.slice(1)+'</option>'; }).join("")+'</select></label><label>Une année<select class="sel" id="pd-annee"><option value="">—</option>'+ans.reverse().map(function(y){ return '<option>'+y+'</option>'; }).join("")+'</select></label></div>';
  function idx(v){ for(var i=0;i<NJ;i++) if(iso(JOURS[i])===v) return i; return -1; }
  $("pd-jour-ok").onclick=function(){ var i=idx($("pd-jour").value); if(i<0) return toast("Choisis une date de ton activité."); C.per={t:"jour",a:i,b:i}; pd.hidden=true; dessinerCourbe(C); };
  $("pd-plage-ok").onclick=function(){ var a=idx($("pd-du").value), b=idx($("pd-au").value); if(a<0||b<0) return toast("Choisis deux dates de ton activité."); if(a>b){ var t=a; a=b; b=t; } C.per={t:"plage",a:a,b:b}; pd.hidden=true; dessinerCourbe(C); };
  $("pd-mois").onchange=function(){ var a=+this.value, m=JOURS[a].getMonth(), b=a; while(b+1<NJ&&JOURS[b+1].getMonth()===m) b++; C.per={t:"mois",a:a,b:b}; pd.hidden=true; dessinerCourbe(C); };
  $("pd-annee").onchange=function(){ var y=+this.value; if(!y) return; var a=-1,b=-1; JOURS.forEach(function(d,i){ if(d.getFullYear()===y){ if(a<0) a=i; b=i; } }); C.per={t:"annee",y:y,a:a,b:b}; pd.hidden=true; dessinerCourbe(C); };
}

/* ================= Tableau de bord ================= */
function chiffre(lib,val,sous,coul){ return '<div class="chiffre" style="--cc:'+(coul||'#38BDF8')+'"><span>'+lib+'</span><b>'+val+'</b>'+(sous?'<small>'+sous+'</small>':'')+'</div>'; }
function chiffresPeriode(cible,C,tot,a,b){
  var ps=pagesDe(C), aVente=ps.some(function(p){return p.type!=="inscription";}), aInsc=ps.some(function(p){return p.type==="inscription";});
  var cmd=CONTACTS.filter(function(c){ return c.type==="Commande"&&ps.indexOf(c.page)>=0; });
  var h=chiffre("Visites",nb(tot.visites),"",COULEURS.visites)+chiffre("Vues de la vidéo",nb(tot.vues),"",COULEURS.vues)+chiffre("Clics sur le bouton",nb(tot.clics),"",COULEURS.clics);
  if(aVente) h+=chiffre("Commandes",nb(tot.cmd),cmd.filter(function(c){return c.statut==="Confirmée"||c.statut==="Livrée";}).length+" confirmées · "+cmd.filter(function(c){return c.statut==="Non confirmée";}).length+" à confirmer",COULEURS.cmd);
  if(aInsc) h+=chiffre("Inscrits",nb(tot.insc),"",COULEURS.insc);
  var av=tot.likes+tot.dislikes; h+=chiffre("Avis",'<span class="avis-v">👍 '+nb(tot.likes)+' <span style="font-size:15px;color:var(--doux)">· 👎 '+nb(tot.dislikes)+'</span></span>',av?Math.round(tot.likes/av*100)+" % d’avis positifs":"",COULEURS.likes);
  $(cible).innerHTML=h;
}
var C1=null;
function tableau(){
  $("bonjour").textContent="Bonjour "+USER.prenom+" 👋";
  $("membre").textContent="Membre depuis le "+(USER.creeLe?new Date(USER.creeLe):JOURS[0]).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})+" · "+drapeau(USER.pays)+" "+pays(USER.pays)[0];
  if(!C1) C1=creerCourbe(1,{surChange:function(C,tot,a,b){ chiffresPeriode("chiffres",C,tot,a,b); }}); else dessinerCourbe(C1);
  var cmd=CONTACTS.filter(function(c){ return c.type==="Commande"; }).slice(0,5);
  $("tb-dernieres").innerHTML=cmd.map(function(c){ return '<tr><td><span class="drap">'+drapeau(c.pays)+'</span> <b>'+esc(c.nom)+'</b></td><td>'+esc(c.page.titre)+'</td><td>'+puceStatut(c.statut)+'</td><td class="aide">'+esc(c.quand)+'</td></tr>'; }).join("");
  var pay=FILLEULS.filter(function(f){return f.plan==="Premium";}).length, act=FILLEULS.filter(function(f){return f.actif;}).length, mois=pay*REGLAGES.prix*REGLAGES.commission/100;
  var actifAff=!!USER.chariow;
  if(USER.commissions){ var m0=new Date(); m0.setDate(1); m0.setHours(0,0,0,0); mois=USER.commissions.filter(function(c){ return new Date(c.paye_le)>=m0; }).reduce(function(a,c){ return a+c.commission; },0); var totalReel=USER.commissions.reduce(function(a,c){ return a+c.commission; },0); }
  $("hero-gains").innerHTML='<div class="solde"><span>Mon solde du mois</span><b>'+nb(actifAff?mois:0)+' FCFA</b></div><div class="solde total"><span>Solde total gagné</span><b>'+nb(actifAff?(USER.commissions?totalReel:mois*4.5):0)+' FCFA</b></div><div class="filleuls-payants"><span>Filleuls qui paient l’abonnement</span><b>'+pay+' filleul'+(pay>1?"s":"")+' actif'+(pay>1?"s":"")+'</b><a href="#affiliation">Voir →</a></div>'+(actifAff?'<a class="btn-retrait" href="'+(REGLAGES.retrait||"#")+'" data-lien="retrait" target="_blank" rel="noopener">💰 Retirer mon argent disponible via Chariow</a>':'<a class="btn-retrait off" href="#affiliation">⚡ Active ton affiliation pour gagner '+REGLAGES.commission+' %</a>');
  $("parrainage-resume").innerHTML='<div class="chiffres" style="margin:0;grid-template-columns:1fr 1fr">'+chiffre("Filleuls",nb(FILLEULS.length))+chiffre("Paient l’abonnement",nb(pay))+chiffre("Ne paient pas",nb(FILLEULS.length-pay))+chiffre("Inactifs à relancer",nb(FILLEULS.length-act))+'</div>';
  rendreNotifs();
}
function puceStatut(s){ return '<span class="puce '+({"Non confirmée":"p-al","Confirmée":"p-in","Livrée":"p-ok","Annulée":"p-er"}[s]||"p-in")+'">'+s+'</span>'; }

/* ================= Mes pages ================= */
var filtreType="tous";
function totalP(p,k){ return somme(p.s[k]); }
function resultatPage(p){ if(p.type==="vente") return nb(totalP(p,"cmd"))+" commandes"; if(p.type==="inscription") return nb(totalP(p,"insc"))+" inscrits"; return nb(totalP(p,"vues"))+" vues de la vidéo"; }
function listePages(){ $("tb-pages").closest("table").classList.add("tb-pages");
  $("filtre-types").innerHTML=[["tous","Toutes"],["astuce","Astuces"],["vente","Ventes"],["inscription","Inscriptions"]].map(function(t){ return '<button data-ft="'+t[0]+'" aria-pressed="'+(t[0]===filtreType)+'">'+t[1]+'</button>'; }).join("");
  var q=($("cherche-page").value||"").toLowerCase();
  var l=PAGES.map(function(p,i){ return [p,i]; }).filter(function(x){ return (filtreType==="tous"||x[0].type===filtreType)&&(!q||x[0].titre.toLowerCase().indexOf(q)>=0); }).sort(function(a,b){ return b[0].jour-a[0].jour; });
  $("tb-pages").innerHTML=l.length?l.map(function(x){ var p=x[0], T=TYPES[p.type], z=function(m){ var v=totalP(p,m); return v?nb(v):'<span class="aide">—</span>'; }; return '<tr class="ligne-page" data-detail="'+x[1]+'" tabindex="0"><td><div class="nom-page"><span class="ico-type" style="background:'+T.coul+'">'+T.ic+'</span><div style="min-width:0"><b>'+esc(p.titre)+'</b><small>'+T.nom+'</small></div></div></td><td class="n">'+p.publie.toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"})+'</td><td class="n">'+z("visites")+'</td><td class="n">'+z("vues")+'</td><td class="n">'+z("clics")+'</td><td class="n">'+z("wa")+'</td><td class="n">'+z("cmd")+'</td><td class="n">'+z("insc")+'</td><td>'+(p.brouillon?'<span class="puce p-al">Brouillon</span>':p.pause?'<span class="puce p-er" title="Mise en pause : plan gratuit limité à 3 pages">En pause</span>':'<span class="puce p-ok">En ligne</span>')+'</td></tr>'; }).join(""):'<tr><td colspan="9" class="aide" style="text-align:center;padding:20px">Aucune page. <a href="#creer">Crée ta première page</a>.</td></tr>';
}
$("filtre-types").addEventListener("click",function(e){ var b=e.target.closest("[data-ft]"); if(b){ filtreType=b.dataset.ft; listePages(); } });
$("cherche-page").addEventListener("input",listePages);
document.addEventListener("click",function(e){ var d=e.target.closest("[data-detail]"); if(d){ pageCourante=+d.dataset.detail; if(location.hash==="#detail") route(); else location.hash="#detail"; } });
document.addEventListener("keydown",function(e){ if(e.key==="Enter"){ var d=e.target.closest&&e.target.closest("[data-detail]"); if(d){ pageCourante=+d.dataset.detail; location.hash="#detail"; } } });

/* ================= Détail d'une page ================= */
var C2=null;
function detail(i){
  var p=PAGES[i]; if(!p) return; var T=TYPES[p.type];
  $("d-titre").textContent=p.titre;
  $("d-info").innerHTML=T.ic+" "+T.nom+" · publiée le "+p.publie.toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})+" · <span class='aide'>pageo.app/"+USER.code.toLowerCase()+"/"+esc(p.slug)+"</span>";
  $("d-copier").onclick=function(){ copier("https://pageo.app/"+USER.code.toLowerCase()+"/"+p.slug); };
  $("d-modifier").onclick=function(){ toast("Dans la version finale, la page s’ouvre dans le créateur."); };
  if(!C2) C2=creerCourbe(2,{page:i,fixe:true,per:{t:"tout"},surChange:function(C,tot,a,b){ chiffresPeriode("d-chiffres",C,tot,a,b); }});
  else { C2.page=i; C2.per={t:"tout"}; C2.m="visites"; dessinerCourbe(C2); }
  var lc=CONTACTS.filter(function(c){ return c.page===p; });
  $("d-contacts").innerHTML=lc.length?lc.map(function(c){ return '<tr><td><b>'+esc(c.nom)+'</b></td><td><span class="drap">'+drapeau(c.pays)+'</span> '+esc(pays(c.pays)[0])+'</td><td>'+(c.type==="Commande"?puceStatut(c.statut):'<span class="puce p-in">Inscrit</span>')+'</td><td class="aide">'+esc(c.quand)+'</td></tr>'; }).join(""):'<tr><td colspan="4" class="aide" style="text-align:center;padding:16px">Pas encore de commande ni d’inscrit sur cette page.</td></tr>';
  var src=p.sources&&Object.keys(p.sources).length?Object.keys(p.sources).map(function(k){ return [{facebook:"Facebook",tiktok:"TikTok",whatsapp:"WhatsApp",instagram:"Instagram",direct:"Lien direct",autre:"Autres sites"}[k]||k,p.sources[k]]; }).sort(function(a,b){ return b[1]-a[1]; }):[["Facebook",54+i*2],["TikTok",22],["WhatsApp",15],["Lien direct",9]], t=somme(src.map(function(x){return x[1];}));
  $("d-sources").innerHTML=totalP(p,"visites")?src.map(function(x){ var pc=Math.round(x[1]/t*100); return '<div style="display:grid;grid-template-columns:96px 1fr 44px;gap:10px;align-items:center;margin-bottom:10px;font-size:14px"><span>'+x[0]+'</span><div style="height:8px;border-radius:999px;background:var(--s2);overflow:hidden"><i style="display:block;height:100%;width:'+pc+'%;background:linear-gradient(90deg,#38BDF8,#0EA5E9);border-radius:999px"></i></div><b style="text-align:right">'+pc+' %</b></div>'; }).join(""):'<p class="aide">Pas encore de visites.</p>';
}

/* ================= Commandes ================= */
var filtreCmd="tous";
function commandes(){
  var cmd=CONTACTS.filter(function(c){return c.type==="Commande";});
  $("cmd-chiffres").innerHTML=chiffre("À confirmer",nb(cmd.filter(function(c){return c.statut==="Non confirmée";}).length))+chiffre("Confirmées",nb(cmd.filter(function(c){return c.statut==="Confirmée";}).length))+chiffre("Livrées",nb(cmd.filter(function(c){return c.statut==="Livrée";}).length))+chiffre("Inscrits",nb(CONTACTS.filter(function(c){return c.type==="Inscrit";}).length));
  $("filtre-cmd").innerHTML=[["tous","Tout"],["Non confirmée","À confirmer"],["Confirmée","Confirmées"],["Livrée","Livrées"],["Annulée","Annulées"],["Inscrit","Inscrits"]].map(function(t){ return '<button data-fc="'+t[0]+'" aria-pressed="'+(t[0]===filtreCmd)+'">'+t[1]+'</button>'; }).join("");
  var q=($("cherche-cmd").value||"").toLowerCase();
  var l=CONTACTS.filter(function(c){ return (filtreCmd==="tous"||c.statut===filtreCmd||c.type===filtreCmd)&&(!q||(c.nom+" "+c.ville+" "+c.page.titre).toLowerCase().indexOf(q)>=0); });
  $("tb-cmd").innerHTML=l.length?l.map(function(c){ var i=CONTACTS.indexOf(c), num=c.tel.replace(/\D/g,"");
    return '<tr class="ligne-clic" data-fiche="'+i+'" id="cmd-'+i+'"><td><span class="drap">'+drapeau(c.pays)+'</span> <b>'+esc(c.nom)+'</b>'+(c.ville?'<br><span class="aide">'+esc(c.ville)+'</span>':'')+'</td><td style="white-space:nowrap">'+esc(c.tel)+'<br><a href="tel:+'+num+'" title="Appeler">📞</a> <a href="https://wa.me/'+num+'" target="_blank" rel="noopener" title="WhatsApp">💬</a></td><td>'+esc(c.page.titre)+(c.qte?'<br><span class="aide">Quantité : '+c.qte+'</span>':'')+'</td><td>'+(c.type==="Commande"?'<select class="sel-statut" data-statut="'+i+'" aria-label="Statut">'+["Non confirmée","Confirmée","Livrée","Annulée"].map(function(s){ return '<option'+(s===c.statut?" selected":"")+'>'+s+'</option>'; }).join("")+'</select>':(c.rejoint?'<span class="puce p-ok">A rejoint le groupe</span>':'<span class="puce p-in">Inscrit</span>'))+'</td><td class="aide">'+esc(c.quand)+'</td></tr>'; }).join(""):'<tr><td colspan="5" class="aide" style="text-align:center;padding:16px">Rien ici pour le moment.</td></tr>';
}
$("filtre-cmd").addEventListener("click",function(e){ var b=e.target.closest("[data-fc]"); if(b){ filtreCmd=b.dataset.fc; commandes(); } });
$("cherche-cmd").addEventListener("input",commandes);
document.addEventListener("change",function(e){ var s=e.target.closest("[data-statut]"); if(!s) return; CONTACTS[+s.dataset.statut].statut=s.value; toast("Commande "+s.value.toLowerCase()); commandes(); rendreNotifs(); });
$("btn-csv").addEventListener("click",function(){ toast("Dans la version finale, le fichier CSV se télécharge ici."); });

/* ================= Parrainage et affiliation ================= */
var filtreFil="tous";
function lienParrain(){ return location.origin+"/?ref="+USER.code; }
function affiliation(){
  $("lien-parrain").textContent=lienParrain(); $("lien-chariow").value=USER.chariow||"";
  var actif=!!USER.chariow, pay=FILLEULS.filter(function(f){return f.plan==="Premium";}).length, comm=pay*REGLAGES.prix*REGLAGES.commission/100;
  $("etat-aff").innerHTML=actif?'<div class="etat-aff" style="background:var(--ok-f);color:var(--ok-t)">✅ <span><b>Affiliation active.</b> Tu touches '+REGLAGES.commission+' % sur chaque paiement de tes filleuls, versés par Chariow.</span></div>':'<div class="etat-aff" style="background:var(--al-f);color:var(--al-t)">ℹ️ <span><b>Affiliation inactive.</b> Tes filleuls sont comptés, mais tu ne touches pas de commission. Ce mois-ci, tu aurais gagné <b>'+nb(comm)+' FCFA</b>.</span></div>';
  $("aff-chiffres").innerHTML=chiffre("Filleuls",nb(FILLEULS.length))+chiffre("Paient l’abonnement",nb(pay))+chiffre("Ne paient pas",nb(FILLEULS.length-pay))+chiffre("Actifs",nb(FILLEULS.filter(function(f){return f.actif;}).length))+chiffre(actif?"Commissions ce mois":"Commissions possibles",nb(comm)+" FCFA");
  $("filtre-fil").innerHTML=[["tous","Tous"],["actifs","Actifs"],["inactifs","Inactifs"],["premium","Paient"],["gratuit","Ne paient pas"]].map(function(t){ return '<button data-ff="'+t[0]+'" aria-pressed="'+(t[0]===filtreFil)+'">'+t[1]+'</button>'; }).join("");
  var l=FILLEULS.filter(function(f){ return filtreFil==="tous"||(filtreFil==="actifs"&&f.actif)||(filtreFil==="inactifs"&&!f.actif)||(filtreFil==="premium"&&f.plan==="Premium")||(filtreFil==="gratuit"&&f.plan!=="Premium"); });
  $("liste-fil").innerHTML=l.map(function(f){ var num=f.tel.replace(/\D/g,""), msg="Bonjour "+f.nom.split(" ")[0]+", c’est "+USER.prenom+" de Pagéo 👋 Je vois que tu n’as pas encore beaucoup publié. Est-ce que je peux t’aider ? Tu as un souci pour créer ta page ?";
    return '<div class="fil"><span class="drap">'+drapeau(f.pays)+'</span><div class="q"><b>'+esc(f.nom)+'</b><small>'+(f.actif?"Actif":"Inactif")+' · dernière activité '+esc(f.der)+' · '+f.pages+' page'+(f.pages>1?"s":"")+'</small></div><span class="puce '+(f.plan==="Premium"?"p-ok":"p-in")+'">'+f.plan+'</span>'+(f.actif?'':'<a class="btn btn-ver btn-pe" target="_blank" rel="noopener" href="https://wa.me/'+num+'?text='+encodeURIComponent(msg)+'">Relancer</a>')+'</div>'; }).join("")||'<p class="aide">Aucun filleul dans cette liste.</p>';
}
$("filtre-fil").addEventListener("click",function(e){ var b=e.target.closest("[data-ff]"); if(b){ filtreFil=b.dataset.ff; affiliation(); } });
$("enr-chariow").addEventListener("click",function(){ var v=$("lien-chariow").value.trim(); if(v&&!/^https:\/\//i.test(v)){ toast("Le lien doit commencer par https://"); return; } USER.chariow=v; sauver(); affiliation(); toast(v?"Lien d’affiliation enregistré ✅":"Lien retiré"); });
document.addEventListener("click",function(e){ var c=e.target.closest("[data-copier-id]"); if(c) copier($(c.dataset.copierId).textContent); });

/* Liens réglés par l'administrateur */
function appliquerLiens(){ document.querySelectorAll("[data-lien]").forEach(function(a){ a.href=REGLAGES[a.dataset.lien]||"#"; }); }
document.addEventListener("click",function(e){ var a=e.target.closest("[data-lien]"); if(a&&!REGLAGES[a.dataset.lien]){ e.preventDefault(); toast("L’administrateur n’a pas encore ajouté ce lien."); } });

/* ================= Domaine ================= */
function domaine(){ $("adr-pageo").textContent=USER.code.toLowerCase()+".pageo.app"; $("code-suivi").textContent='<script src="https://pageo.app/suivi.js" data-compte="'+USER.code.toLowerCase()+'" defer></'+'script>'; }
$("dom-ok").addEventListener("click",function(){ var d=$("dom").value.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/.*$/,""); if(!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) return toast("Écris un domaine valide, par exemple www.eliossante.com"); if(d.split(".").length<3){ d="www."+d; $("dom").value=d; } $("dom-nom").textContent=d.split(".")[0]; $("dom-etapes").classList.remove("cache"); $("dom-etat").className="alerte info"; $("dom-etat").textContent="⏳ En attente du branchement de "+d; });
$("dom-verif").addEventListener("click",function(){ $("dom-etat").textContent="Vérification…"; setTimeout(function(){ $("dom-etat").className="alerte ok"; $("dom-etat").textContent="✅ Domaine connecté et sécurisé (https)."; },1300); });

/* ================= Abonnement ================= */
function lienPaiement(){ return USER.parrainChariow||REGLAGES.paiement||""; }
/* ---- Abonnement automatique ---- */
var JOUR_MS=86400000, LIMITE_GRATUIT=3, DELAI_GRACE=5, RAPPEL=5;
if(!USER.plan){ USER.plan="premium"; USER.expire=Date.now()+22*JOUR_MS; }
function joursRestants(){ return Math.ceil((USER.expire-Date.now())/JOUR_MS); }
function etatAbo(){
  if(USER.plan!=="premium") return "gratuit";
  var j=joursRestants();
  if(j>RAPPEL) return "actif";
  if(j>0) return "bientot";
  if(j>-DELAI_GRACE) return "grace";
  USER.plan="gratuit"; sauver(); appliquerPlan(); return "gratuit";
}
function dateFr(t){ return new Date(t).toLocaleDateString("fr-FR",{day:"numeric",month:"long"}); }
function pagesActives(){ return PAGES.filter(function(p){ return !p.brouillon; }); }
function appliquerPlan(){ var g=USER.plan!=="premium"; pagesActives().sort(function(a,b){ return b.jour-a.jour; }).forEach(function(p,i){ p.pause=g&&i>=LIMITE_GRATUIT; }); }
function boutonPayer(txt,cl){ return '<a class="btn '+(cl||"btn-grad")+' btn-pe" href="'+(lienPaiement()||"#")+'" target="_blank" rel="noopener" data-payer>'+txt+'</a>'; }
function banniereAbo(){
  var e=etatAbo(), z=$("banniere-abo"), n=pagesActives().length, j=joursRestants();
  if(e==="bientot") z.innerHTML='<div class="ban orange"><span>⏳ Ton abonnement Premium expire dans <b>'+j+' jour'+(j>1?"s":"")+'</b> (le '+dateFr(USER.expire)+').</span>'+boutonPayer("Payer mon mois · "+nb(REGLAGES.prix)+" FCFA","btn-ora")+'</div>';
  else if(e==="grace"){ var fin=USER.expire+DELAI_GRACE*JOUR_MS; z.innerHTML='<div class="ban rouge"><span>⚠️ Ton abonnement a expiré. Paie avant le <b>'+dateFr(fin)+'</b> pour garder toutes tes pages en ligne.</span>'+boutonPayer("Payer maintenant","btn-ora")+'</div>'; }
  else if(e==="gratuit") z.innerHTML='<div class="ban info"><span>🚀 Plan gratuit : <b>'+Math.min(n,LIMITE_GRATUIT)+' / '+LIMITE_GRATUIT+' pages</b> en ligne'+(n>LIMITE_GRATUIT?' · <b>'+(n-LIMITE_GRATUIT)+' page'+(n-LIMITE_GRATUIT>1?"s":"")+' en pause</b>':'')+'. Passe en Premium pour des pages illimitées.</span>'+boutonPayer("Passer en Premium")+'</div>';
  else z.innerHTML="";
  var la=document.querySelector(".lat-abo"); if(la) la.innerHTML=e==="gratuit"?'<b>Plan gratuit</b>'+Math.min(n,LIMITE_GRATUIT)+' / '+LIMITE_GRATUIT+' pages<br><a href="#abonnement" style="color:#7DD3FC;font-weight:700;text-decoration:none">Passer en Premium →</a>':'<b>Plan Premium</b>'+(e==="actif"?"Jusqu’au "+dateFr(USER.expire):e==="bientot"?"Expire dans "+j+" j":"Expiré · délai en cours")+'<br><a href="#abonnement" style="color:#7DD3FC;font-weight:700;text-decoration:none">Gérer →</a>';
}
function peutCreer(){ if(etatAbo()!=="gratuit") return true; return pagesActives().length<LIMITE_GRATUIT; }
function paywall(){ ouvrirModale('<div class="paywall"><div class="ico">🚀</div><h2 style="font-size:22px;margin:6px 0">Tu as atteint la limite gratuite</h2><p class="aide" style="font-size:15px;margin-bottom:16px">Le plan gratuit permet '+LIMITE_GRATUIT+' pages en ligne. Prends ton abonnement Premium pour créer autant de pages que tu veux.</p><div style="font-size:28px;font-weight:800;margin-bottom:12px">'+nb(REGLAGES.prix)+' FCFA <span class="aide" style="font-size:15px">/ mois</span></div>'+boutonPayer("Prendre mon abonnement Premium")+'<p style="margin-top:10px"><a href="#abonnement" class="btn-lien">Voir les détails</a></p></div>'); }
function abonnement(){
  var e=etatAbo(), j=joursRestants(), n=pagesActives().length, lib={actif:["✅ Premium actif","#16A34A"],bientot:["⏳ Premium bientôt expiré","#F97316"],grace:["⚠️ Abonnement expiré (délai de grâce)","#DC2626"],gratuit:["Plan gratuit","#6D4AFF"]}[e];
  var pc=e==="gratuit"?Math.min(100,n/LIMITE_GRATUIT*100):Math.max(0,Math.min(100,j/30*100));
  $("abo-etat").innerHTML='<div><div class="gros" style="color:'+lib[1]+'">'+lib[0]+'</div><p class="aide">'+(e==="gratuit"?Math.min(n,LIMITE_GRATUIT)+" / "+LIMITE_GRATUIT+" pages en ligne"+(n>LIMITE_GRATUIT?" · "+(n-LIMITE_GRATUIT)+" en pause":""):e==="grace"?"Expiré le "+dateFr(USER.expire)+" · retour au gratuit le "+dateFr(USER.expire+DELAI_GRACE*JOUR_MS):"Valable jusqu’au "+dateFr(USER.expire)+" ("+j+" jour"+(j>1?"s":"")+")")+'</p></div><div class="abo-jauge"><i style="width:'+pc+'%;background:'+lib[1]+'"></i></div>';
  $("abo-prix").innerHTML=nb(REGLAGES.prix)+' FCFA <span class="aide" style="font-size:15px;font-weight:600">/ mois</span>';
  var l=lienPaiement(); $("btn-payer").href=l||"#"; $("btn-payer").textContent=(e==="gratuit"?"Passer en Premium":"Payer mon mois")+" · "+nb(REGLAGES.prix)+" FCFA";
}
function activerPremium(jours){ var base=Math.max(Date.now(),USER.plan==="premium"?USER.expire:0); USER.plan="premium"; USER.expire=base+(jours||30)*JOUR_MS; sauver(); appliquerPlan(); }
document.addEventListener("click",function(e){ var s=e.target.closest&&e.target.closest("[data-simu]"); if(!s) return; var v=s.dataset.simu;
  if(v==="actif"){ USER.plan="premium"; USER.expire=Date.now()+22*JOUR_MS; } if(v==="bientot"){ USER.plan="premium"; USER.expire=Date.now()+3*JOUR_MS-60000; } if(v==="grace"){ USER.plan="premium"; USER.expire=Date.now()-2*JOUR_MS; } if(v==="gratuit"){ USER.plan="gratuit"; }
  if(v==="paye"){ activerPremium(30); toast("💰 Paiement reçu : Premium activé pour 30 jours, toutes tes pages sont réactivées."); }
  sauver(); appliquerPlan(); banniereAbo(); abonnement(); rendreNotifs(); });
document.addEventListener("click",function(e){ var p=e.target.closest&&e.target.closest("[data-payer]"); if(p&&!lienPaiement()){ e.preventDefault(); toast("Le lien de paiement Chariow sera ajouté par l’administrateur."); } });
document.addEventListener("click",function(e){ var c=e.target.closest&&e.target.closest('a[href="#creer"],#mb-creer'); if(c&&!peutCreer()){ e.preventDefault(); e.stopImmediatePropagation(); paywall(); } },true);


/* ================= Profil ================= */
function profil(){ ["prenom","nom","email","recep"].forEach(function(k){ $("p-"+k).value=USER[k]||""; }); $("p-tel").value=pays(USER.pays)[1]+" "+USER.tel; majProfilHaut(); }
$("p-enr").addEventListener("click",function(){ ["prenom","nom","email","recep"].forEach(function(k){ USER[k]=$("p-"+k).value.trim(); }); sauver(); majProfilHaut(); toast("Profil enregistré"); });
$("p-photo").addEventListener("change",function(){ var f=this.files&&this.files[0]; if(!f) return; var r=new FileReader(); r.onload=function(){ compresser(r.result,240).then(function(img){ USER.photo=img; sauver(); majProfilHaut(); toast("Photo mise à jour"); }); }; r.readAsDataURL(f); });
$("p-mdp-ok").addEventListener("click",function(){ var a=$("p-mdp").value, b=$("p-mdp2").value; if(a.length<8||!/\d/.test(a)) return toast("Au moins 8 caractères, avec un chiffre."); if(a!==b) return toast("Les deux mots de passe ne sont pas identiques."); $("p-mdp").value=$("p-mdp2").value=""; toast("Mot de passe changé ✅"); });
document.addEventListener("click",function(e){ var o=e.target.closest("[data-oeil]"); if(!o) return; var i=$(o.dataset.oeil), voir=i.type==="password"; i.type=voir?"text":"password"; o.textContent=voir?"🙈":"👁️"; o.setAttribute("aria-label",voir?"Masquer le mot de passe":"Afficher le mot de passe"); });

/* Compression d'image */
function compresser(src,maxi){ return new Promise(function(res){ var im=new Image(); im.onload=function(){ var k=Math.min(1,(maxi||1200)/Math.max(im.width,im.height)), c=document.createElement("canvas"); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); c.getContext("2d").drawImage(im,0,0,c.width,c.height); var o=c.toDataURL("image/webp",.75); if(o.indexOf("data:image/webp")!==0) o=c.toDataURL("image/jpeg",.78); res(o.length<src.length?o:src); }; im.onerror=function(){ res(src); }; im.src=src; }); }

/* ================= Panneau publicitaire ================= */
var SLIDES=[["Avec Pagéo, chaque jour…","tu <em>vends</em> tes produits","Une page, un lien, et les commandes arrivent sur ton WhatsApp.","radial-gradient(circle at 85% 20%,rgba(56,189,248,.35),transparent 50%),linear-gradient(135deg,#2A1B7A,#4F2BD9)"],["Avec Pagéo, chaque jour…","tu <em>partages</em> tes connaissances","Astuces, formations, vidéos : chaque publication a son lien.","radial-gradient(circle at 15% 80%,rgba(34,197,94,.3),transparent 50%),linear-gradient(135deg,#0F3B57,#2A1B7A)"],["Avec Pagéo, chaque jour…","tu <em>suis</em> tes résultats","Visites, vues de la vidéo, commandes, inscrits : tout est mesuré.","radial-gradient(circle at 80% 80%,rgba(56,189,248,.35),transparent 50%),linear-gradient(135deg,#15112E,#4F2BD9)"],["Avec Pagéo, chaque mois…","tu <em>gagnes "+REGLAGES.commission+" %</em> en recommandant","Active ton affiliation et accompagne ton équipe.","radial-gradient(circle at 20% 20%,rgba(255,122,26,.35),transparent 50%),linear-gradient(135deg,#4F2BD9,#9B3FE0)"]];
function aujourdhui(){ return iso(new Date()); }
function monterPub(el){
  var visiteur=el.dataset.pub==="visiteur", video=REGLAGES.video;
  el.innerHTML='<div class="pub-ecran">'+(video?'<video muted playsinline preload="metadata" src="'+esc(video)+'"></video>':SLIDES.map(function(s){ return '<div class="pub-sl" style="background:'+s[3]+'"><small>'+s[0]+'</small><h3>'+s[1]+'</h3><p>'+s[2]+'</p></div>'; }).join(""))+'</div><div class="pub-bas"><span>'+(visiteur?"Découvre Pagéo":"À la une")+'</span><div class="barre"><i></i></div>'+(video?'<button data-son>🔇 Son</button>':'')+'<button data-revoir>▶ Revoir</button></div>';
  var barre=el.querySelector(".barre i"), sl=el.querySelectorAll(".pub-sl"), v=el.querySelector("video"), tm=null;
  function montrer(i){ sl.forEach(function(s,k){ s.classList.toggle("on",k===i); }); }
  function fin(){ if(visiteur) tm=setTimeout(jouer,4000); else { try{ localStorage.setItem("pageo-pub",aujourdhui()); }catch(e){} } }
  function jouer(){ clearTimeout(tm); if(v){ v.currentTime=0; var p=v.play(); if(p&&p.catch) p.catch(function(){}); v.onended=fin; v.ontimeupdate=function(){ if(v.duration) barre.style.width=(v.currentTime/v.duration*100)+"%"; }; return; }
    var i=0, D=3600, t0=performance.now(); montrer(0); (function f(now){ var k=Math.min(1,(now-t0)/(D*sl.length)); barre.style.width=k*100+"%"; if(k<1) requestAnimationFrame(f); })(t0);
    (function suite(){ tm=setTimeout(function(){ i++; if(i<sl.length){ montrer(i); suite(); } else fin(); },D); })(); }
  el.querySelector("[data-revoir]").onclick=jouer;
  var son=el.querySelector("[data-son]"); if(son) son.onclick=function(){ v.muted=!v.muted; son.textContent=v.muted?"🔇 Son":"🔊 Son"; if(v.paused) jouer(); };
  var vue=false; try{ vue=localStorage.getItem("pageo-pub")===aujourdhui(); }catch(e){}
  var calme=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(calme||(!visiteur&&vue)){ if(v) v.pause(); else montrer(0); barre.style.width="100%"; } else jouer();
}
function initPubs(){ document.querySelectorAll("[data-pub]").forEach(monterPub); }

/* ================= Inscription / connexion ================= */
function ongletCompte(o){ document.querySelectorAll("[data-oc]").forEach(function(b){ b.setAttribute("aria-pressed",b.dataset.oc===o); }); $("f-ins").classList.toggle("cache",o!=="inscription"); $("f-con").classList.toggle("cache",o!=="connexion"); }
document.querySelectorAll("[data-oc]").forEach(function(b){ b.addEventListener("click",function(){ location.hash="#"+b.dataset.oc; }); });
function paysIns(){ return pays($("i-pays").value); }
function exemple(n){ var s=""; for(var i=0;i<n;i++) s+=String((i%9)+1); return s.replace(/(\d{2})(?=\d)/g,"$1 "); }
function marquer(id,ok,t){ var el=$(id), m=document.querySelector('[data-msg="'+id+'"]'); el.classList.toggle("valide",ok===true); el.classList.toggle("invalide",ok===false); if(m&&t!=null){ m.textContent=t; m.className="msg"+(ok===true?" ok":ok===false?" err":""); } }
function majIndic(){ var p=paysIns(), L=longueurs(p[2]); $("i-indic").textContent=drapeau(p[2])+" "+p[1]; $("i-tel").placeholder=exemple(L[0]); var m=document.querySelector('[data-msg="i-tel"]'); m.className="msg"; m.textContent=(LONG[p[2]]?"Numéro de "+L.join(" ou ")+" chiffres":"Entre 6 et 12 chiffres")+", sans l’indicatif."; if($("i-tel").value) vTel(); }
function vTel(){ var p=paysIns(), L=longueurs(p[2]), n=$("i-tel").value.replace(/\D/g,""); if(!n){ marquer("i-tel",null); return false; } var ok=LONG[p[2]]?L.indexOf(n.length)>=0:(n.length>=L[0]&&n.length<=L[1]); if(/^(\d)\1+$/.test(n)) ok=false; marquer("i-tel",ok,ok?"✅ Numéro valide : "+p[1]+" "+n:"❌ Il faut "+(LONG[p[2]]?L.join(" ou "):"6 à 12")+" chiffres (tu en as mis "+n.length+")."); return ok; }
function vMail(){ var v=$("i-email").value.trim(), ok=/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v); if(!v){ marquer("i-email",null,""); return false; } marquer("i-email",ok,ok?"✅ Adresse valide":"❌ Adresse e-mail incorrecte"); return ok; }
function vMdp(){ var v=$("i-mdp").value, f=0; if(v.length>=8) f++; if(/[a-z]/i.test(v)&&/\d/.test(v)) f++; if(/[A-Z]/.test(v)&&/[a-z]/.test(v)) f++; if(/[^A-Za-z0-9]/.test(v)||v.length>=12) f++; var c=["#F43F5E","#F97316","#EAB308","#22C55E","#16A34A"], t=["trop court","faible","moyen","fort","très fort"]; $("i-force").style.width=(v?Math.max(12,f*25):0)+"%"; $("i-force").style.background=c[f]; var ok=v.length>=8&&/[a-z]/i.test(v)&&/\d/.test(v); if(!v){ marquer("i-mdp",null,"Au moins 8 caractères, avec une lettre et un chiffre."); return false; } marquer("i-mdp",ok,(ok?"✅ Mot de passe ":"❌ Mot de passe ")+t[f]+(ok?"":" : 8 caractères, une lettre et un chiffre.")); if($("i-mdp2").value) vMdp2(); return ok; }
function vMdp2(){ var a=$("i-mdp").value, b=$("i-mdp2").value; if(!b){ marquer("i-mdp2",null,""); return false; } var ok=a===b; marquer("i-mdp2",ok,ok?"✅ Identiques":"❌ Les deux mots de passe ne sont pas identiques"); return ok; }
$("i-pays").innerHTML=optionsPays(PAYS_VISITEUR[2]); majIndic();
$("i-pays").addEventListener("change",function(){ $("i-pays-auto").textContent=""; majIndic(); });
$("i-tel").addEventListener("input",function(){ this.value=this.value.replace(/[^\d ]/g,""); vTel(); });
$("i-email").addEventListener("blur",vMail); $("i-mdp").addEventListener("input",vMdp); $("i-mdp2").addEventListener("input",vMdp2);
(function(){ var m=location.search.match(/[?&]ref=([A-Za-z0-9_-]+)/); if(m) $("parrain-info").innerHTML='<div class="alerte ok">🤝 Invité par <b>'+esc(m[1])+'</b></div>'; })();
$("f-ins").addEventListener("submit",function(e){ e.preventDefault(); var pr=$("i-prenom").value.trim(), no=$("i-nom").value.trim(); marquer("i-prenom",pr.length>=2); marquer("i-nom",no.length>=2);
  var ok=[pr.length>=2,no.length>=2,vMail(),vTel(),vMdp(),vMdp2()]; if(ok.indexOf(false)>=0){ $("i-err").textContent="Vérifie les champs en rouge."; $(["i-prenom","i-nom","i-email","i-tel","i-mdp","i-mdp2"][ok.indexOf(false)]).focus(); return; }
  if(!$("i-cgu").checked){ $("i-err").textContent="Accepte les conditions d’utilisation pour continuer."; return; }
  $("i-err").textContent=""; USER.prenom=pr; USER.nom=no; USER.email=$("i-email").value.trim(); USER.pays=paysIns()[2]; USER.tel=$("i-tel").value.trim(); sauver(); majProfilHaut(); toast("Bienvenue "+pr+" ! Ton compte est créé."); location.hash="#tableau"; });
$("f-con").addEventListener("submit",function(e){ e.preventDefault(); if($("c-id").value.trim().length<5||$("c-mdp").value.length<6){ $("c-err").textContent="Écris ton e-mail ou ton numéro, et ton mot de passe."; return; } $("c-err").textContent=""; location.hash="#tableau"; });

document.addEventListener("click",function(e){ var l=e.target.closest&&e.target.closest("[data-legal]"); if(l){ e.preventDefault(); toast(l.dataset.legal==="cgu"?"Conditions d’utilisation de Pagéo : page à rédiger avant le lancement.":"Politique de confidentialité de Pagéo : page à rédiger avant le lancement."); } });

/* ================= Fenêtres : fiche commande et fiche utilisateur ================= */
function ouvrirModale(h){ $("modale-c").innerHTML=h; $("modale").hidden=false; }
function fermerModale(){ $("modale").hidden=true; }
$("modale-x").addEventListener("click",fermerModale);
$("modale").addEventListener("click",function(e){ if(e.target.id==="modale") fermerModale(); });
document.addEventListener("keydown",function(e){ if(e.key==="Escape") fermerModale(); });
function ficheCommande(i){
  var c=CONTACTS[i]; if(!c) return; var num=c.tel.replace(/\D/g,""), P=pays(c.pays);
  document.querySelectorAll("tr.surligne").forEach(function(t){ t.classList.remove("surligne"); }); var r=$("cmd-"+i); if(r){ r.classList.add("surligne"); r.scrollIntoView({block:"center"}); }
  ouvrirModale('<h2 style="font-size:20px">'+(c.type==="Commande"?"🛒 Commande":"👥 Inscription")+'</h2><p class="aide">'+esc(c.quand)+'</p><dl class="fiche"><dt>Client</dt><dd>'+esc(c.nom)+'</dd><dt>Pays</dt><dd><span class="drap">'+drapeau(c.pays)+'</span> '+esc(P[0])+'</dd><dt>Ville</dt><dd>'+esc(c.ville||"—")+'</dd><dt>Téléphone</dt><dd>'+esc(c.tel)+'</dd><dt>Page</dt><dd>'+esc(c.page.titre)+'</dd>'+(c.qte?'<dt>Quantité</dt><dd>'+c.qte+'</dd>':'')+'<dt>Statut</dt><dd>'+(c.type==="Commande"?'<select class="sel-statut" data-statut="'+i+'">'+["Non confirmée","Confirmée","Livrée","Annulée"].map(function(s){ return '<option'+(s===c.statut?" selected":"")+'>'+s+'</option>'; }).join("")+'</select>':(c.rejoint?"A rejoint le groupe":"Inscrit"))+'</dd></dl><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-pri" href="tel:+'+num+'">📞 Appeler</a><a class="btn btn-ver" href="https://wa.me/'+num+'?text='+encodeURIComponent("Bonjour "+c.nom.split(" ")[0]+", je vous appelle pour confirmer votre commande.")+'" target="_blank" rel="noopener">💬 WhatsApp</a></div>');
}
document.addEventListener("click",function(e){ var f=e.target.closest&&e.target.closest("[data-fiche]"); if(f&&!e.target.closest("select,a")) ficheCommande(+f.dataset.fiche); });

/* ================= Créer une page ================= */
function miniTel(type){
  var b={astuce:'<i style="height:30px;background:#0B6B3A"></i><i style="height:22px;background:#15112E"></i><div style="display:flex;gap:3px;justify-content:center"><i style="width:14px;height:14px;border-radius:50%;background:#FCD34D"></i><i style="width:14px;height:14px;border-radius:50%;background:#86EFAC"></i><i style="width:14px;height:14px;border-radius:50%;background:#FDBA74"></i></div><i style="height:6px"></i><i style="height:6px;width:80%"></i><i style="height:14px;background:#22C55E"></i>',
    vente:'<i style="height:34px;background:#FFE4CC"></i><i style="height:8px;width:70%"></i><i style="height:18px;background:#F1EFF8"></i><i style="height:18px;background:#F1EFF8"></i><i style="height:16px;background:#FF7A1A"></i>',
    inscription:'<i style="height:30px;background:linear-gradient(135deg,#4F2BD9,#9B3FE0)"></i><i style="height:7px;width:80%"></i><i style="height:12px"></i><i style="height:12px"></i><i style="height:16px;background:#4F2BD9"></i><i style="height:6px;width:60%"></i>'}[type];
  return '<div class="mini-tel"><div class="ecr">'+b+'</div></div>';
}
var DESC={astuce:["Partage une astuce avec ta vidéo, puis recommande tes produits.",["Vidéo et image de l’astuce","Ingrédients avec images rondes","Étapes de préparation","Produits recommandés et commande"]],
  vente:["Présente ton produit et reçois les commandes sur ton WhatsApp.",["Photos et avantages du produit","Prix et packs","Formulaire de commande","Témoignages et questions"]],
  inscription:["Fais inscrire tes prospects, puis envoie-les dans ton groupe.",["Présentation de ta formation","Formulaire d’inscription","Redirection vers ton groupe","Compte à rebours (facultatif)"]]};
var TC={astuce:["linear-gradient(135deg,#0B6B3A,#16A34A)","#16A34A"],vente:["linear-gradient(135deg,#F97316,#EC4899)","#F97316"],inscription:["linear-gradient(135deg,#4F2BD9,#9B3FE0)","#6D4AFF"]};
function ecranTypes(){ $("types").innerHTML=Object.keys(TYPES).map(function(t){ return '<button class="type-carte" data-type="'+t+'" style="--tc:'+TC[t][1]+'"><div class="tc-haut" style="background:'+TC[t][0]+'"><div><h3>'+TYPES[t].ic+" "+TYPES[t].nom+'</h3><p>'+DESC[t][0]+'</p></div>'+miniTel(t)+'</div><div class="tc-bas"><ul>'+DESC[t][1].map(function(x){ return "<li>"+x+"</li>"; }).join("")+'</ul><span class="go">Créer cette page →</span></div></button>'; }).join(""); }
$("types").addEventListener("click",function(e){ var b=e.target.closest("[data-type]"); if(!b) return; typeCree=b.dataset.type; location.hash="#depart"; });
function ecranDepart(){
  $("depart-titre").textContent=TYPES[typeCree].ic+" "+TYPES[typeCree].nom;
  var l=MODELES.filter(function(m){ return m.type===typeCree&&m.visible; });
  $("modeles").innerHTML=l.map(function(m){ return '<div class="modele"><div class="vign"><div class="mini pg" style="background:'+(m.fond||"#fff")+'">'+m.blocs.map(function(t){ return rendreBloc(nouveauBloc(t,m.theme)); }).join("")+'</div></div><div class="info"><b>'+esc(m.nom)+'</b><span class="aide">'+esc(m.desc)+'</span><button class="btn btn-pri btn-pe" data-modele="'+m.id+'">Utiliser ce modèle</button></div></div>'; }).join("")||'<p class="aide">Aucun modèle pour ce type.</p>';
}
document.addEventListener("click",function(e){
  var d=e.target.closest("[data-depart]"); if(d){ var v=d.dataset.depart; if(v==="html"){ location.hash="#html"; return; } ouvrirEditeur([],"Nouvelle "+TYPES[typeCree].nom.toLowerCase(),{}); return; }
  var m=e.target.closest("[data-modele]"); if(m){ var M=MODELES.filter(function(x){return x.id===m.dataset.modele;})[0]; ouvrirEditeur(M.blocs,M.nom,M.theme,M.fond); }
});

/* ================= Créateur visuel ================= */
var POLICES={"Plus Jakarta Sans":"Plus+Jakarta+Sans:wght@500;700;800","Poppins":"Poppins:wght@500;700;800","Montserrat":"Montserrat:wght@500;700;800","Playfair Display":"Playfair+Display:wght@600;800","Nunito":"Nunito:wght@600;800"}, chargees={"Plus Jakarta Sans":1};
function police(n){ if(!POLICES[n]||chargees[n]) return; chargees[n]=1; var l=document.createElement("link"); l.rel="stylesheet"; l.href="https://fonts.googleapis.com/css2?family="+POLICES[n]+"&display=swap"; document.head.appendChild(l); }
var STYLE0={fond:"transparent",texte:"#15112E",accent:"#4F2BD9",texteBtn:"#ffffff",police:"Plus Jakarta Sans",taille:16,align:"left",bordEp:0,bordCoul:"#E5E2F0",arrondi:0,ombre:"aucune",padding:16,marge:0,anim:"aucune",pos:"normal"};
var DEFS={
  entete:{nom:"En-tête",ic:"🔝",ch:[["texte","Nom de ta marque","texte"],["sous","Petite phrase","texte"]],c:{texte:"Elios Santé",sous:"La santé d’abord"},s:{fond:"#0B6B3A",texte:"#ffffff",align:"center",padding:12}},
  banniere:{nom:"Bannière",ic:"🖼️",ch:[["image","Image","image"],["titre","Titre (facultatif)","texte"],["sous","Texte (facultatif)","zone"]],c:{image:"",titre:"Ton titre accrocheur",sous:"Une phrase simple qui donne envie de lire la suite."},s:{fond:"#0B6B3A",texte:"#ffffff",padding:18}},
  titre:{nom:"Titre",ic:"🔠",ch:[["texte","Titre","texte"]],c:{texte:"Un titre de section"},s:{taille:22}},
  texte:{nom:"Texte",ic:"📝",ch:[["texte","Texte","zone"]],c:{texte:"Écris ici ton texte, simplement."},s:{}},
  image:{nom:"Image",ic:"🏞️",ch:[["image","Image","image"],["legende","Légende (facultatif)","texte"]],c:{image:"",legende:""},s:{arrondi:14,padding:12}},
  video:{nom:"Vidéo",ic:"🎬",ch:[["lien","Lien YouTube ou TikTok","texte"],["titre","Titre (facultatif)","texte"]],c:{lien:"",titre:"Regarde la préparation"},s:{arrondi:14}},
  ingredients:{nom:"Ingrédients",ic:"🧺",ch:[["titre","Titre (facultatif)","texte"],["items","Ingrédients","ingredients"]],c:{titre:"Ce qu’il te faut",items:[{nom:"Ail",image:"",em:"🧄"},{nom:"Miel",image:"",em:"🍯"},{nom:"Citron",image:"",em:"🍋"},{nom:"Gingembre",image:"",em:"🫚"}]},s:{align:"center"}},
  etapes:{nom:"Étapes",ic:"🔢",ch:[["titre","Titre (facultatif)","texte"],["lignes","Une étape par ligne","zone"]],c:{titre:"Comment préparer",lignes:"Écrase l’ail et le gingembre.\nAjoute le jus de citron et le miel.\nMélange et laisse reposer 10 minutes.\nPrends une cuillère le matin."},s:{}},
  produits:{nom:"Produits",ic:"🛍️",ch:[["titre","Titre (facultatif)","texte"],["items","Produits","produits"]],c:{titre:"Voici le pack qu’il te faut",items:[{nom:"Pack Confort digestif",prix:"15 000 FCFA",image:"",em:"🌿"},{nom:"Pack Équilibre",prix:"20 000 FCFA",image:"",em:"✨"}]},s:{fond:"#F7F5FF",arrondi:16,marge:12}},
  commande:{nom:"Commande",ic:"🛒",ch:[["titre","Titre","texte"],["produitsTxt","Produits proposés (un par ligne)","zone"],["numero","WhatsApp réceptionniste","texte"],["bouton","Texte du bouton","texte"],["merci","Message après la commande","zone"]],c:{titre:"Commande ton pack",produitsTxt:"Pack Confort digestif – 15 000 FCFA\nPack Équilibre – 20 000 FCFA",numero:"+226 61 06 66 33",bouton:"Commander",merci:"Merci pour ta commande ! Nous t’appelons très vite pour la confirmer."},s:{fond:"#FFF7EE",accent:"#FF7A1A",arrondi:18,marge:12,bordEp:1,bordCoul:"#FFD2AE"}},
  inscription:{nom:"Inscription",ic:"📋",ch:[["titre","Titre","texte"],["bouton","Texte du bouton","texte"],["merci","Message de félicitations","zone"],["redirection","Lien de redirection (groupe, communauté…)","texte"]],c:{titre:"Inscris-toi gratuitement",bouton:"Je m’inscris",merci:"Félicitations, ton inscription est enregistrée !",redirection:"https://chat.whatsapp.com/…"},s:{fond:"#F4F1FF",accent:"#4F2BD9",arrondi:18,marge:12}},
  bouton:{nom:"WhatsApp",ic:"🟢",ch:[["texte","Texte","texte"],["numero","Numéro WhatsApp","texte"],["message","Message pré-écrit","texte"]],c:{texte:"Écris-moi sur WhatsApp",numero:"+226 61 06 66 33",message:"Bonjour, je viens de ta page."},s:{accent:"#22C55E",anim:"pulse",padding:12}},
  avis:{nom:"Avis 👍 👎",ic:"👍",ch:[["question","Question","texte"]],c:{question:"Cette astuce t’a été utile ?"},s:{align:"center"}},
  temoignages:{nom:"Témoignages",ic:"💬",ch:[["titre","Titre (facultatif)","texte"],["lignes","Texte | Prénom, ville","zone"]],c:{titre:"Ils l’ont essayé",lignes:"Je me sens plus légère le matin. | Awa, Ouagadougou\nLivraison rapide et bon suivi. | Issa, Bobo-Dioulasso"},s:{}},
  faq:{nom:"Questions",ic:"❓",ch:[["titre","Titre (facultatif)","texte"],["lignes","Question | Réponse","zone"]],c:{titre:"Questions fréquentes",lignes:"Comment je reçois ma commande ? | Nous te livrons et tu paies à la livraison."},s:{}},
  compte:{nom:"Minuteur",ic:"⏰",ch:[["titre","Titre","texte"],["heures","Durée (heures)","nombre"]],c:{titre:"L’offre se termine dans",heures:"24"},s:{fond:"#15112E",texte:"#ffffff",align:"center"}},
  espace:{nom:"Espace",ic:"↕️",ch:[["hauteur","Hauteur (px)","nombre"]],c:{hauteur:"24"},s:{padding:0}},
  pied:{nom:"Pied de page",ic:"🔚",ch:[["texte","Texte","zone"]],c:{texte:"© Elios Santé"},s:{fond:"#F4F3F9",texte:"#5B5878",taille:13,align:"center"}}
};
var MODELES=[
  {id:"m1",nom:"Astuce santé",type:"astuce",desc:"Vidéo, ingrédients ronds, étapes et produits.",visible:true,theme:{},blocs:["entete","banniere","video","ingredients","etapes","avis","produits","bouton"]},
  {id:"m2",nom:"Astuce simple",type:"astuce",desc:"Une vidéo, un texte et un bouton.",visible:true,theme:{entete:{fond:"#15112E"},banniere:{fond:"#4F2BD9"}},blocs:["entete","banniere","video","texte","bouton"]},
  {id:"m3",nom:"Vente produit",type:"vente",desc:"Produit, témoignages et commande.",visible:true,theme:{entete:{fond:"#FF7A1A"},banniere:{fond:"#FFF3E8",texte:"#15112E"}},blocs:["entete","banniere","produits","temoignages","commande","faq","pied"]},
  {id:"m4",nom:"Vente express",type:"vente",desc:"Court, avec compte à rebours.",visible:true,theme:{entete:{fond:"#15112E"},banniere:{fond:"#15112E"}},blocs:["entete","banniere","compte","commande","pied"]},
  {id:"m5",nom:"Formation gratuite",type:"inscription",desc:"Présentation et inscription.",visible:true,theme:{entete:{fond:"#4F2BD9"},banniere:{fond:"#2A1B7A"}},blocs:["entete","banniere","video","texte","inscription","temoignages"]},
  {id:"m6",nom:"Webinaire",type:"inscription",desc:"Date, compte à rebours et inscription.",visible:true,theme:{entete:{fond:"#15112E"},banniere:{fond:"#0F3B57"}},blocs:["entete","banniere","compte","inscription","pied"]}
];
var ED={titre:"",type:"astuce",blocs:[],sel:null,fond:"#ffffff",imgFond:"",espace:0}, nId=1;
function copie(o){ return JSON.parse(JSON.stringify(o)); }
function nouveauBloc(t,theme){ var d=DEFS[t], s=copie(STYLE0); Object.keys(d.s).forEach(function(k){ s[k]=d.s[k]; }); if(theme&&theme[t]) Object.keys(theme[t]).forEach(function(k){ s[k]=theme[t][k]; }); if(t==="bouton"){ s.pos="bas"; } return {id:"b"+(nId++),t:t,c:copie(d.c),s:s}; }
function ouvrirEditeur(liste,titre,theme,fond){ ED.titre=titre; ED.type=typeCree; ED.blocs=liste.map(function(t){ return nouveauBloc(t,theme); }); ED.fond=fond||"#ffffff"; ED.imgFond=""; ED.espace=0; ED.sel=ED.blocs[1]?ED.blocs[1].id:(ED.blocs[0]?ED.blocs[0].id:null);
  if(!ED.blocs.length){ ED.blocs=[nouveauBloc("titre")]; ED.blocs[0].c.texte=""; ED.sel=null; }
  if(!petit()) panneau("blocs"); else { $("pan-blocs").hidden=false; $("pan-reglages").hidden=true; }
  $("ed-titre-aff").textContent=ED.titre; $("ed-type-aff").textContent=TYPES[ED.type].nom; $("ed-alerte").innerHTML=""; location.hash="#editeur"; rendreEditeur(); }
function bloc(id){ return ED.blocs.filter(function(b){ return b.id===id; })[0]; }
function st(s){ var o={aucune:"none",legere:"0 4px 14px rgba(0,0,0,.08)",forte:"0 12px 30px rgba(0,0,0,.18)"}; return "--larg:"+(s.largeur||100)+"%;background:"+(s.transparent?"transparent":s.fond)+";color:"+s.texte+";font-family:'"+s.police+"',system-ui,sans-serif;font-size:"+s.taille+"px;text-align:"+s.align+";border:"+s.bordEp+"px solid "+s.bordCoul+";border-radius:"+s.arrondi+"px;box-shadow:"+o[s.ombre]+";padding:"+s.padding+"px;margin:"+s.marge+"px "+(s.marge?12:0)+"px;"; }
function lignes(t){ return String(t||"").split("\n").map(function(x){ return x.trim(); }).filter(Boolean); }
function paires(t){ return lignes(t).map(function(l){ var p=l.split("|"); return [(p[0]||"").trim(),(p[1]||"").trim()]; }); }
function ytId(u){ var m=String(u||"").match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([A-Za-z0-9_-]{11})/); return m?m[1]:""; }
function rendreBloc(b){
  var c=b.c,s=b.s,h="",bt="background:"+s.accent+";color:"+s.texteBtn;
  function T(x,z){ return x?'<h3 class="tt" style="font-size:'+(z||1.15)+'em;margin-bottom:10px">'+esc(x)+'</h3>':''; }
  if(window.RENDUS&&RENDUS[b.t]) h=RENDUS[b.t](b,T,bt); else switch(b.t){
    case "entete": h='<div style="font-weight:800;font-size:1.25em">'+esc(c.texte)+'</div>'+(c.sous?'<div style="opacity:.85;font-size:.85em">'+esc(c.sous)+'</div>':''); break;
    case "banniere": h=(c.image?'<img src="'+esc(c.image)+'" alt="" style="aspect-ratio:3/2;object-fit:cover;border-radius:12px;margin-bottom:12px">':'')+(c.titre?'<h1 class="tt" style="font-size:1.55em">'+esc(c.titre)+'</h1>':'')+(c.sous?'<p style="margin:8px 0 0;opacity:.9">'+esc(c.sous)+'</p>':''); if(!c.image&&!c.titre&&!c.sous) h='<div style="aspect-ratio:3/2;border-radius:12px;background:rgba(255,255,255,.15);display:grid;place-items:center;font-size:36px">🖼️</div>'; break;
    case "titre": h=c.texte?'<h2 class="tt" style="font-size:1em">'+esc(c.texte)+'</h2>':'<p style="opacity:.4;margin:0">Titre vide</p>'; break;
    case "texte": h='<p style="margin:0;white-space:pre-line">'+esc(c.texte)+'</p>'; break;
    case "image": h='<div class="cib">'+(c.image?'<img src="'+esc(c.image)+'" alt="'+esc(c.legende)+'" style="border-radius:inherit">':'<div style="aspect-ratio:4/3;border-radius:12px;background:#F1EFF8;display:grid;place-items:center;font-size:34px">🏞️</div>')+'</div>'+(c.legende?'<p style="margin:8px 0 0;font-size:.85em;opacity:.75">'+esc(c.legende)+'</p>':''); break;
    case "video": var id=ytId(c.lien); h=T(c.titre)+'<div class="vid cib">'+(id?'<img src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85">':'')+'<i style="position:relative">▶</i></div>'; break;
    case "ingredients": h=T(c.titre)+'<div class="ingr" style="justify-content:'+(s.align==="left"?"flex-start":s.align==="right"?"flex-end":"center")+'">'+c.items.map(function(x){ return '<div><span class="r">'+(x.image?'<img src="'+x.image+'" alt="">':(x.em||"🌿"))+'</span>'+esc(x.nom)+'</div>'; }).join("")+'</div>'; break;
    case "etapes": h=T(c.titre)+'<ol>'+lignes(c.lignes).map(function(x){ return "<li>"+esc(x)+"</li>"; }).join("")+'</ol>'; break;
    case "produits": h=T(c.titre,1.2)+c.items.map(function(x){ return '<div class="prod"><span class="r">'+(x.image?'<img src="'+x.image+'" alt="">':(x.em||"🛍️"))+'</span><b>'+esc(x.nom)+'</b><span style="font-weight:800;color:'+s.accent+'">'+esc(x.prix)+'</span></div>'; }).join(""); break;
    case "commande": h=formCommande(b); break;
    case "inscription": h=T(c.titre,1.2)+'<form class="fm" data-inscription><input name="nom" placeholder="Ton nom et prénom"><select name="pays">'+optionsPays(PAYS_VISITEUR[2])+'</select><div class="tl"><input name="indic" value="'+drapeau(PAYS_VISITEUR[2])+" "+PAYS_VISITEUR[1]+'" readonly aria-label="Indicatif"><input name="tel" type="tel" placeholder="Numéro WhatsApp"></div><div class="cib"><button class="bt" style="'+bt+'">'+esc(c.bouton)+'</button></div></form>'; break;
    case "bouton": h='<div class="cib"><a class="bt" href="#" data-wa style="'+bt+'">'+esc(c.texte)+'</a></div>'; break;
    case "avis": h='<p style="margin:0 0 10px;font-weight:700">'+esc(c.question)+'</p><div style="display:flex;gap:8px;justify-content:center"><button type="button" class="bt" data-avis="1" style="width:auto;background:#fff;color:#15112E;border:1.5px solid rgba(0,0,0,.12)">👍 J’aime</button><button type="button" class="bt" data-avis="0" style="width:auto;background:#fff;color:#15112E;border:1.5px solid rgba(0,0,0,.12)">👎 Je n’aime pas</button></div>'; break;
    case "temoignages": h=T(c.titre)+paires(c.lignes).map(function(p){ return '<div class="tem">« '+esc(p[0])+' »<br><b style="font-size:.85em">'+esc(p[1])+'</b></div>'; }).join(""); break;
    case "faq": h=T(c.titre)+paires(c.lignes).map(function(p){ return '<details><summary>'+esc(p[0])+'</summary><p style="margin:6px 0 0">'+esc(p[1])+'</p></details>'; }).join(""); break;
    case "compte": h=T(c.titre,1.05)+'<div class="cpt cib"><div><b>'+String(Math.max(1,+c.heures||24)).padStart(2,"0")+'</b>heures</div><div><b>00</b>min</div><div><b>00</b>sec</div></div>'; break;
    case "espace": h='<div style="height:'+Math.max(4,+c.hauteur||24)+'px"></div>'; break;
    case "pied": h='<p style="margin:0;white-space:pre-line">'+esc(c.texte)+'</p>'; break;
  }
  var cls="pb"+(s.anim==="appar"?" an-appar":s.anim!=="aucune"?" an-"+s.anim:"")+(s.pos==="haut"?" pos-haut":s.pos==="bas"?" pos-bas":"")+(b.id===ED.sel?" choisi":"");
  if(s.anim!=="aucune"&&s.anim!=="appar"&&h.indexOf('class="cib')<0&&h.indexOf("cib\"")<0) h='<div class="cib">'+h+'</div>';
  return '<div class="'+cls+'" data-b="'+b.id+'" style="'+st(s)+'">'+h+'</div>';
}
function rendreApercu(){ var a=$("apercu"); a.style.backgroundColor=ED.fond; a.style.backgroundImage=ED.imgFond?"url('"+ED.imgFond+"')":"none"; a.style.display="grid"; a.style.gap=ED.espace+"px"; a.style.alignContent="start"; a.innerHTML=ED.blocs.map(rendreBloc).join("")||'<p class="aide" style="padding:30px;text-align:center">Ajoute un bloc à gauche.</p>'; ED.blocs.forEach(function(b){ police(b.s.police); }); }
function rendreListe(){ $("blocs").innerHTML=ED.blocs.map(function(b,i){ var d=DEFS[b.t], n=b.c.titre||b.c.texte||d.nom; return '<div class="bl" draggable="true" data-i="'+i+'" data-choisir="'+b.id+'" aria-selected="'+(b.id===ED.sel)+'"><span class="poignee" aria-hidden="true">⋮⋮</span><span class="nom">'+d.ic+" "+esc(String(n).slice(0,36))+(b.s.pos!=="normal"?" 📌":"")+'</span><span class="act"><button data-haut="'+i+'" aria-label="Monter">↑</button><button data-bas="'+i+'" aria-label="Descendre">↓</button><button data-dup="'+i+'" aria-label="Dupliquer">⧉</button><button data-sup="'+i+'" aria-label="Supprimer">✕</button></span></div>'; }).join(""); }
function ch(id,lab,type,val,b){
  if(type==="zone") return '<div class="champ"><label for="'+id+'">'+lab+'</label><textarea id="'+id+'" data-c>'+esc(val)+'</textarea></div>';
  if(type==="nombre") return '<div class="champ"><label for="'+id+'">'+lab+'</label><input id="'+id+'" data-c type="number" min="1" value="'+esc(val)+'"></div>';
  if(type==="image") return '<div class="champ"><label>'+lab+'</label><div style="display:flex;gap:6px;flex-wrap:wrap"><label class="btn btn-sec btn-pe" style="cursor:pointer">📁 Importer<input type="file" accept="image/*" data-img="'+id+'" hidden></label>'+(val?'<button class="btn btn-sec btn-pe" data-retirer-img="'+id+'">Retirer</button>':'')+'</div></div>';
  if(type==="ingredients"||type==="produits") return '<div class="champ"><label>'+lab+'</label><div class="ingr-ed">'+val.map(function(x,i){ return '<div class="it"><label class="rond" title="Changer l’image">'+(x.image?'<img src="'+x.image+'" alt="">':(x.em||"＋"))+'<input type="file" accept="image/*" data-item-img="'+i+'" hidden></label><div style="display:grid;gap:4px"><input type="text" data-item="'+i+'" data-k="nom" value="'+esc(x.nom)+'" placeholder="Nom">'+(type==="produits"?'<input type="text" data-item="'+i+'" data-k="prix" value="'+esc(x.prix)+'" placeholder="Prix">':'')+'</div><span class="act"><button data-item-haut="'+i+'" aria-label="Monter">↑</button><button data-item-sup="'+i+'" aria-label="Retirer">✕</button></span></div>'; }).join("")+'</div><button class="btn btn-sec btn-pe" data-item-ajout>+ Ajouter</button></div>';
  return '<div class="champ"><label for="'+id+'">'+lab+'</label><input id="'+id+'" data-c value="'+esc(val)+'"></div>';
}
function sel(id,lab,o,v){ return '<div class="champ"><label for="'+id+'">'+lab+'</label><select id="'+id+'" data-s>'+o.map(function(x){ return '<option value="'+x[0]+'"'+(x[0]==v?" selected":"")+'>'+x[1]+'</option>'; }).join("")+'</select></div>'; }
function cl(id,lab,v){ return '<div class="champ"><label for="'+id+'">'+lab+'</label><input id="'+id+'" data-s type="color" value="'+(v==="transparent"?"#ffffff":v)+'"></div>'; }
function rg(id,lab,v,a,b){ return '<div class="champ"><label for="'+id+'">'+lab+' · <span data-v="'+id+'">'+v+'</span> px</label><input id="'+id+'" data-s type="range" min="'+a+'" max="'+b+'" value="'+v+'"></div>'; }
var ONGLET_REG="contenu";
function petit(){ return innerWidth<1200; }
function voirBloc(){ setTimeout(function(){ var el=document.querySelector('#apercu [data-b="'+ED.sel+'"]'), c=$("cadre"); if(el&&c) c.scrollTo({top:Math.max(0,el.offsetTop-10),behavior:"smooth"}); },60); }
function panneau(p){ document.querySelectorAll("[data-pan]").forEach(function(b){ b.setAttribute("aria-pressed",b.dataset.pan===p); }); if(!petit()){ $("pan-blocs").hidden=false; $("pan-reglages").hidden=false; if(p==="reglages"){ var g=document.querySelector(".ed-gauche"); setTimeout(function(){ g.scrollTo({top:$("pan-reglages").offsetTop-10,behavior:"smooth"}); },40); } return; } $("pan-blocs").hidden=false; $("pan-reglages").hidden=true; }
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-pan]"); if(b){ panneau(b.dataset.pan); if(b.dataset.pan==="reglages") rendreReglages(); } });
function ouvrirFeuille(){ voirBloc(); if(!petit()){ rendreReglages(); panneau("reglages"); return; } $("feuille-ajout").hidden=true; rendreReglages(); $("feuille-reg").hidden=false; }
function rendreReglages(){
  var b=bloc(ED.sel), R=petit()?$("reglages-mobile"):$("reglages");
  var page='<div class="champ"><label for="pg-fond">Couleur de fond</label><input id="pg-fond" type="color" value="'+ED.fond+'"></div>'+'<div class="champ"><label>Image de fond</label><div style="display:flex;gap:6px;flex-wrap:wrap"><label class="btn btn-sec btn-pe" style="cursor:pointer">📁 Importer<input type="file" accept="image/*" id="pg-img" hidden></label>'+(ED.imgFond?'<button class="btn btn-sec btn-pe" id="pg-img-sup">Retirer</button>':'')+'</div></div>'+'<div class="champ"><label for="pg-esp">Espace entre les blocs · <span id="pg-esp-v">'+ED.espace+'</span> px</label><input id="pg-esp" type="range" min="0" max="40" value="'+ED.espace+'"></div>';
  if(!b){ R.innerHTML='<div class="reg-tete"><h4 style="margin:0">Réglages de la page</h4></div><p class="aide" style="margin-bottom:10px">Touche un bloc dans l’aperçu pour le modifier.</p><div class="reg-grille">'+page+'</div>'; return; }
  var d=DEFS[b.t], s=b.s;
  var ong=[["contenu","Contenu"],["couleurs","Couleurs et texte"],["bordure","Bordure et espace"],["animation","Animation et position"],["page","Page"]];
  var corps={
    contenu:d.ch.map(function(f){ var h=ch("c-"+f[0],f[1],f[2],b.c[f[0]],b); return (f[2]==="zone"||f[2]==="ingredients"||f[2]==="produits")?h.replace('class="champ"','class="champ large"'):h; }).join(""),
    couleurs:cl("fond","Fond",s.fond)+cl("texte","Texte",s.texte)+cl("accent","Bouton",s.accent)+cl("texteBtn","Texte du bouton",s.texteBtn)+sel("police","Police",Object.keys(POLICES).map(function(p){ return [p,p]; }),s.police)+rg("taille","Taille du texte",s.taille,8,80)+sel("align","Alignement",[["left","Gauche"],["center","Centre"],["right","Droite"]],s.align),
    bordure:rg("bordEp","Bordure",s.bordEp,0,8)+cl("bordCoul","Couleur de bordure",s.bordCoul)+rg("arrondi","Arrondi",s.arrondi,0,40)+sel("ombre","Ombre",[["aucune","Aucune"],["legere","Légère"],["forte","Forte"]],s.ombre)+rg("padding","Espace intérieur",s.padding,0,48)+rg("marge","Espace autour",s.marge,0,32),
    animation:sel("anim","Animation",[["aucune","Aucune"],["pulse","Pulsation"],["rebond","Rebond"],["brille","Reflet"],["secousse","Secousse"],["appar","Apparition"]],s.anim)+sel("pos","Position",[["normal","Normale"],["haut","Fixe en haut"],["bas","Fixe en bas"]],s.pos),
    page:page
  };
  R.innerHTML='<div class="reg-tete"><h4 style="margin:0">'+d.ic+" "+d.nom+'</h4><button class="btn btn-sec btn-pe" data-sup-sel>Supprimer ce bloc</button></div><div class="reg-onglets" role="tablist">'+ong.map(function(o){ return '<button data-ong="'+o[0]+'" aria-pressed="'+(o[0]===ONGLET_REG)+'">'+o[1]+'</button>'; }).join("")+'</div><div class="reg-grille">'+corps[ONGLET_REG]+'</div>';
}
function rendreEditeur(){ rendreListe(); rendreApercu(); if(!petit()||!$("feuille-reg").hidden) rendreReglages(); }
window.addEventListener("resize",function(){ if(petit()){ $("pan-blocs").hidden=false; $("pan-reglages").hidden=true; } });
$("palette").innerHTML=Object.keys(DEFS).map(function(t){ return '<button data-ajout="'+t+'"><span>'+DEFS[t].ic+'</span>'+DEFS[t].nom+'</button>'; }).join("");
$("tuiles").innerHTML=Object.keys(DEFS).map(function(t){ return '<button data-ajout="'+t+'"><span>'+DEFS[t].ic+'</span>'+DEFS[t].nom+'</button>'; }).join("");
$("btn-ajout").addEventListener("click",function(){ $("feuille-reg").hidden=true; $("feuille-ajout").hidden=false; });
$("fermer-ajout").addEventListener("click",function(){ $("feuille-ajout").hidden=true; });
$("fermer-reg").addEventListener("click",function(){ $("feuille-reg").hidden=true; });
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("#palette [data-ajout],#tuiles [data-ajout]"); if(!b) return; var n=nouveauBloc(b.dataset.ajout); if(b.dataset.ajout==="bouton") n.s.pos="normal"; var i=ED.blocs.findIndex(function(x){ return x.id===ED.sel; }); ED.blocs.splice(i<0?ED.blocs.length:i+1,0,n); ED.sel=n.id; ONGLET_REG="contenu"; $("feuille-ajout").hidden=true; rendreEditeur(); ouvrirFeuille(); setTimeout(function(){ var el=document.querySelector('#apercu [data-b="'+n.id+'"]'); if(el) el.scrollIntoView({block:"nearest",behavior:"smooth"}); },50); });
$("blocs").addEventListener("click",function(e){ var t=e.target,x;
  if((x=t.closest("[data-haut]"))){ var i=+x.dataset.haut; if(i>0) ED.blocs.splice(i-1,0,ED.blocs.splice(i,1)[0]); rendreEditeur(); return; }
  if((x=t.closest("[data-bas]"))){ var j=+x.dataset.bas; if(j<ED.blocs.length-1) ED.blocs.splice(j+1,0,ED.blocs.splice(j,1)[0]); rendreEditeur(); return; }
  if((x=t.closest("[data-dup]"))){ var k=+x.dataset.dup, o=ED.blocs[k], c=nouveauBloc(o.t); c.c=copie(o.c); c.s=copie(o.s); ED.blocs.splice(k+1,0,c); ED.sel=c.id; rendreEditeur(); return; }
  if((x=t.closest("[data-sup]"))){ var m=+x.dataset.sup, r=ED.blocs.splice(m,1)[0]; if(r.id===ED.sel) ED.sel=null; rendreEditeur(); return; }
  if((x=t.closest("[data-choisir]"))){ if(ED.sel!==x.dataset.choisir) ONGLET_REG="contenu"; ED.sel=x.dataset.choisir; rendreEditeur(); ouvrirFeuille(); }
});
var glisse=null;
$("blocs").addEventListener("dragstart",function(e){ var r=e.target.closest(".bl"); if(!r) return; glisse=+r.dataset.i; e.dataTransfer.effectAllowed="move"; try{ e.dataTransfer.setData("text/plain",String(glisse)); }catch(x){} });
$("blocs").addEventListener("dragover",function(e){ var r=e.target.closest(".bl"); if(!r||glisse==null) return; e.preventDefault(); document.querySelectorAll(".bl.survol").forEach(function(x){ x.classList.remove("survol"); }); r.classList.add("survol"); });
$("blocs").addEventListener("drop",function(e){ var r=e.target.closest(".bl"); if(!r||glisse==null) return; e.preventDefault(); var dest=+r.dataset.i; var b=ED.blocs.splice(glisse,1)[0]; ED.blocs.splice(dest,0,b); glisse=null; rendreEditeur(); });
$("blocs").addEventListener("dragend",function(){ glisse=null; document.querySelectorAll(".bl.survol").forEach(function(x){ x.classList.remove("survol"); }); });
$("apercu").addEventListener("click",function(e){
  if(e.target.closest("[data-wa]")){ e.preventDefault(); toast("Sur la vraie page : ouvre WhatsApp et compte le clic."); return; }
  var av=e.target.closest("[data-avis]"); if(av){ e.preventDefault(); toast("Aperçu : sur ta vraie page en ligne, ce clic sera compté."); return; }
  var p=e.target.closest("[data-b]"); if(p&&!e.target.closest("input,select,button,summary,a")){ if(ED.sel!==p.dataset.b) ONGLET_REG="contenu"; ED.sel=p.dataset.b; rendreEditeur(); ouvrirFeuille(); }
});
$("apercu").addEventListener("submit",function(e){ e.preventDefault(); var f=e.target, b=bloc(f.closest("[data-b]").dataset.b); if((f.nom.value||"").trim().length<2||(f.tel.value||"").replace(/\D/g,"").length<6){ toast("Remplis ton nom et ton numéro."); return; }
  var cmd=b.t==="commande"; f.outerHTML='<div style="text-align:center;padding:8px 0"><div style="font-size:40px">'+(cmd?"✅":"🎉")+'</div><p style="margin:6px 0 12px;font-weight:700">'+esc(b.c.merci)+'</p>'+(cmd?'<p class="aide">Ta commande est envoyée sur WhatsApp au vendeur.</p>':'<a class="bt" href="#" style="background:'+b.s.accent+';color:#fff">Rejoindre le groupe</a>')+'</div>';
  toast(cmd?"Commande enregistrée (non confirmée) et envoyée sur le WhatsApp réceptionniste.":"Inscrit enregistré, redirection vers le groupe."); });
$("apercu").addEventListener("change",function(e){ if(e.target.name==="pays"){ var p=pays(e.target.value); e.target.form.indic.value=drapeau(p[2])+" "+p[1]; } });
document.addEventListener("input",function(e){ if(!e.target.closest||!e.target.closest("#reglages,#reglages-mobile")) return; var t=e.target, b=bloc(ED.sel);
  if(t.id==="pg-fond"){ ED.fond=t.value; rendreApercu(); return; }
  if(t.id==="pg-esp"){ ED.espace=+t.value; $("pg-esp-v").textContent=t.value; rendreApercu(); return; }
  if(!b) return;
  if(t.hasAttribute("data-c")){ b.c[t.id.slice(2)]=t.value; rendreApercu(); rendreListe(); return; }
  if(t.hasAttribute("data-item")){ b.c.items[+t.dataset.item][t.dataset.k]=t.value; rendreApercu(); return; }
  if(t.hasAttribute("data-s")){ b.s[t.id]=t.type==="range"?+t.value:t.value; var v=document.querySelector('[data-v="'+t.id+'"]'); if(v) v.textContent=t.value; if(t.id==="police") police(t.value); rendreApercu(); if(t.id==="pos") rendreListe(); }
});
document.addEventListener("change",function(e){ if(!e.target.closest||!e.target.closest("#reglages,#reglages-mobile")) return; var t=e.target, b=bloc(ED.sel);
  function lire(f,cb){ var r=new FileReader(); r.onload=function(){ compresser(r.result,1000).then(cb); }; r.readAsDataURL(f); }
  if(t.id==="pg-img"&&t.files[0]){ lire(t.files[0],function(img){ ED.imgFond=img; rendreApercu(); rendreReglages(); }); return; }
  if(!b) return;
  if(t.matches("select[data-s]")){ b.s[t.id]=t.value; rendreApercu(); rendreListe(); return; }
  if(t.dataset.img&&t.files[0]){ lire(t.files[0],function(img){ b.c[t.dataset.img.slice(2)]=img; rendreApercu(); rendreReglages(); toast("Image ajoutée"); }); return; }
  if(t.dataset.itemImg!=null&&t.files[0]){ var i=+t.dataset.itemImg; lire(t.files[0],function(img){ b.c.items[i].image=img; rendreApercu(); rendreReglages(); }); }
});
document.addEventListener("click",function(e){ if(!e.target.closest||!e.target.closest("#reglages,#reglages-mobile")) return; var t=e.target, b=bloc(ED.sel), x;
  if((x=t.closest("[data-ong]"))){ ONGLET_REG=x.dataset.ong; rendreReglages(); return; }
  if(t.closest("[data-sup-sel]")&&b){ ED.blocs=ED.blocs.filter(function(y){ return y!==b; }); ED.sel=null; $("feuille-reg").hidden=true; rendreEditeur(); return; }
  if(t.id==="pg-img-sup"){ ED.imgFond=""; rendreApercu(); rendreReglages(); return; }
  if(!b) return;
  if((x=t.closest("[data-retirer-img]"))){ b.c[x.dataset.retirerImg.slice(2)]=""; rendreApercu(); rendreReglages(); return; }
  if(t.closest("[data-item-ajout]")){ b.c.items.push(b.t==="produits"?{nom:"Nouveau produit",prix:"",image:"",em:"🛍️"}:{nom:"Ingrédient",image:"",em:"🌿"}); rendreApercu(); rendreReglages(); return; }
  if((x=t.closest("[data-item-sup]"))){ b.c.items.splice(+x.dataset.itemSup,1); rendreApercu(); rendreReglages(); return; }
  if((x=t.closest("[data-item-haut]"))){ var i=+x.dataset.itemHaut; if(i>0) b.c.items.splice(i-1,0,b.c.items.splice(i,1)[0]); rendreApercu(); rendreReglages(); }
});
function vue(v){ $("ed").dataset.vue=v; document.querySelectorAll("[data-edvue]").forEach(function(x){ x.setAttribute("aria-pressed",x.dataset.edvue===v); }); }
$("ed-plein").addEventListener("click",function(){ var on=document.body.classList.toggle("plein"); this.textContent=on?"✕ Quitter le plein écran":"⛶ Plein écran"; });
document.addEventListener("keydown",function(e){ if(e.key==="Escape"&&document.body.classList.contains("plein")){ document.body.classList.remove("plein"); $("ed-plein").textContent="⛶ Plein écran"; } });
document.querySelectorAll("[data-edvue]").forEach(function(b){ b.addEventListener("click",function(){ vue(b.dataset.edvue); }); });
document.querySelectorAll("[data-cadre]").forEach(function(b){ b.addEventListener("click",function(){ document.querySelectorAll("[data-cadre]").forEach(function(x){ x.setAttribute("aria-pressed",x===b); }); $("cadre").classList.toggle("ordi",b.dataset.cadre==="ordi"); }); });

/* ================= Suggestions de mots (au lieu de bloquer) ================= */
var FILTRE_ACTIF=true;
var MOTS=[
  [/(gu[ée]ri[rts]?|soigne[rz]?|traitement\s+d[ée]finitif)[^.]{0,40}(cancer|vih|sida|diab[èe]te|h[ée]patite)[^.]{0,30}en\s+\d+\s*(jours?|heures?|h)\b|(cancer|vih|sida|diab[èe]te|h[ée]patite)[^.]{0,40}(gu[ée]ri[rts]?|soign[ée]|disparait)[^.]{0,20}en\s+\d+\s*(jours?|heures?|h)\b/gi,"aide à accompagner le bien-être au quotidien",true],
  [/doubl(e|er|ez)\s+(ton|votre)\s+argent|rendement\s+garanti|gagne[rz]?\s+\d[\d\s]*\s*(fcfa|€|euros?|dollars?)\s+par\s+jour\s+garanti/gi,"développe tes revenus pas à pas",true],
  [/gu[ée]ri[rts]?\s+d[ée]finitivement/gi,"aide à soulager durablement",false],
  [/gu[ée]rison\s+d[ée]finitive/gi,"soulagement durable",false],
  [/(à|a)\s*100\s?%|100\s?%\s*(garanti|efficace)/gi,"avec de très bons retours",false],
  [/r[ée]g[ée]n[èe]re/gi,"aide à revitaliser",false],
  [/r[ée]sultats?\s+garantis?/gi,"résultats encourageants",false]
];
var NOMS_INTERDITS=["une guérison ou un « traitement définitif » d’une maladie grave en un nombre de jours précis","une promesse financière manifestement trompeuse (argent doublé, gain garanti par jour)"];
function trouver(txt){ if(!FILTRE_ACTIF) return []; var r=[]; MOTS.forEach(function(m,i){ var x=String(txt).match(m[0]); if(x) r.push({i:i,trouve:x[0],propose:m[1],bloque:m[2]}); }); return r; }
function remplacerDans(src,i){ var re=new RegExp(MOTS[i][0].source,"gi");
  if(src==="html"){ $("h-code").value=$("h-code").value.replace(re,MOTS[i][1]); $("h-titre").value=$("h-titre").value.replace(re,MOTS[i][1]); majHTML(); return; }
  ED.titre=ED.titre.replace(re,MOTS[i][1]); ED.blocs.forEach(function(b){ Object.keys(b.c).forEach(function(k){ var v=b.c[k]; if(typeof v==="string"&&v.indexOf("data:")!==0) b.c[k]=v.replace(re,MOTS[i][1]); else if(Array.isArray(v)) v.forEach(function(x){ x.nom=String(x.nom).replace(re,MOTS[i][1]); }); }); }); rendreEditeur(); }
function texteEditeur(){ return ED.titre+" "+ED.blocs.map(function(b){ return Object.keys(b.c).map(function(k){ var v=b.c[k]; return typeof v==="string"&&v.indexOf("data:")!==0?v:(Array.isArray(v)?v.map(function(x){return x.nom;}).join(" "):""); }).join(" "); }).join(" "); }
function afficherSuggestions(liste,src,ou,suite){
  var bloque=liste.some(function(x){ return x.bloque; });
  $(ou).innerHTML='<div class="sugg"><b>'+(bloque?"⛔ Quelques phrases doivent être changées avant de publier":"💡 Quelques phrases sont un peu fortes")+'</b><p class="aide" style="margin:4px 0 8px">'+(bloque?"Facebook et la loi interdisent ces promesses. Remplace-les en un clic :":"Pour éviter que Facebook bloque tes publicités, nous te proposons :")+'</p>'+liste.map(function(x){ return '<div class="sugg-l"><s>« '+esc(x.trouve)+' »</s> → <b>« '+esc(x.propose)+' »</b> <button class="btn btn-sec btn-pe" data-remp="'+x.i+'">Remplacer</button></div>'; }).join("")+'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn btn-pri btn-pe" data-remp-tout>Tout remplacer</button>'+(bloque?'':'<button class="btn btn-sec btn-pe" data-publier-quand-meme>Publier quand même</button>')+'</div></div>';
  var z=$(ou); z.onclick=function(e){ var r=e.target.closest("[data-remp]"); if(r){ remplacerDans(src,+r.dataset.remp); revoir(); return; } if(e.target.closest("[data-remp-tout]")){ liste.forEach(function(x){ remplacerDans(src,x.i); }); revoir(); return; } if(e.target.closest("[data-publier-quand-meme]")){ z.innerHTML=""; suite(); } };
  function revoir(){ var txt=src==="html"?$("h-titre").value+" "+$("h-code").value:texteEditeur(), l=trouver(txt); if(l.length) afficherSuggestions(l,src,ou,suite); else { $(ou).innerHTML='<div class="alerte ok">✅ C’est corrigé. Tu peux publier.</div>'; } }
  z.scrollIntoView({behavior:"smooth",block:"start"});
}
function enregistrerPage(titre,type){ if(!peutCreer()){ paywall(); return; } var slug=titre.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,40)||"page"; while(PAGES.some(function(p){ return p.slug===slug; })) slug+="-2";
  var p={titre:titre,type:type,slug:slug,base:0,jour:NJ}; genererPage(p,PAGES.length); PAGES.unshift(p); toast("🎉 Page publiée : pageo.app/"+USER.code.toLowerCase()+"/"+slug); location.hash="#pages"; }
function publier(titre,type,txt,ou,src){ var l=trouver(titre+" "+txt); if(l.length){ afficherSuggestions(l,src,ou,function(){ enregistrerPage(titre,type,src); }); return; } enregistrerPage(titre,type,src); }
$("ed-publier").addEventListener("click",function(){ var txt=ED.blocs.map(function(b){ return Object.keys(b.c).map(function(k){ var v=b.c[k]; return typeof v==="string"&&v.indexOf("data:")!==0?v:(Array.isArray(v)?v.map(function(x){return x.nom;}).join(" "):""); }).join(" "); }).join(" "); publier(ED.titre,ED.type,txt,"ed-alerte","ed"); });

/* ================= Code HTML avec aperçu ================= */
var minH;
function titreHTML(h){ var m=h.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); return m?m[1].replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim():""; }
function complet(h){ return /<!doctype|<html[\s>]/i.test(h)?h:'<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0">'+h+'</body></html>'; }
function majHTML(){ var h=$("h-code").value; clearTimeout(minH); minH=setTimeout(function(){
  $("h-apercu").srcdoc=h.trim()?complet(h):'<p style="font-family:sans-serif;color:#888;padding:30px;text-align:center">L’aperçu apparaîtra ici.</p>';
  var t=titreHTML(h); if(t&&!$("h-titre").dataset.touche) $("h-titre").value=t;
  var imgs=(h.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+/g)||[]), forms=(h.match(/<form\b/gi)||[]).length, wa=(h.match(/wa\.me|api\.whatsapp/gi)||[]).length;
  $("h-poids").textContent=h?"Poids : "+(h.length/1024).toFixed(0)+" Ko":"";
  $("h-rapport").innerHTML=h.trim()?'<div class="alerte info" style="margin:0">'+[/<!doctype/i.test(h)?"📄 Page complète":"🧩 Morceau de code : l’en-tête est ajouté automatiquement",imgs.length?"🗜️ "+imgs.length+" image(s) intégrée(s), compressée(s) à la publication":"",forms?"📝 "+forms+" formulaire(s) : les réponses arriveront dans tes commandes":"",wa?"🟢 "+wa+" lien(s) WhatsApp : chaque clic sera compté":""].filter(Boolean).join("<br>")+'</div>':"";
 },300); }
$("h-code").addEventListener("input",majHTML);
$("h-titre").addEventListener("input",function(){ this.dataset.touche="1"; });
$("h-fichier").addEventListener("change",function(){ var f=this.files&&this.files[0]; if(!f) return; var r=new FileReader(); r.onload=function(){ $("h-code").value=r.result; majHTML(); toast("Fichier importé : "+f.name); }; r.readAsText(f); });
document.querySelectorAll("[data-hcadre]").forEach(function(b){ b.addEventListener("click",function(){ document.querySelectorAll("[data-hcadre]").forEach(function(x){ x.setAttribute("aria-pressed",x===b); }); $("h-cadre").classList.toggle("ordi",b.dataset.hcadre==="ordi"); }); });
$("h-publier").addEventListener("click",function(){ var h=$("h-code").value; if(h.trim().length<20) return toast("Colle ton code HTML ou importe ton fichier."); var t=$("h-titre").value.trim()||titreHTML(h)||"Ma page"; publier(t,typeCree,h.replace(/<[^>]+>/g," "),"h-rapport","html"); });
majHTML();

/* ================= Administration ================= */
var ongletAdmin="reglages";
var SIGNAL=[{t:"« Double ton argent en 7 jours »",u:"bizz-afrik",r:"Arnaque financière",n:7},{t:"« Arrête ton traitement, ce thé suffit »",u:"nature-plus",r:"Arrêt de traitement",n:3}];
function admin(){
  $("onglets-admin").innerHTML=[["reglages","Réglages"],["modeles","Modèles"],["utilisateurs","Utilisateurs"],["paiements","Paiements"],["moderation","Modération"]].map(function(o){ return '<button data-oa="'+o[0]+'" aria-pressed="'+(o[0]===ongletAdmin)+'">'+o[1]+'</button>'; }).join("");
  var Z=$("admin-contenu");
  if(ongletAdmin==="reglages"){
    var c=[["paiement","Lien de paiement Premium (Chariow)","Utilisé quand le client n’a pas de parrain affilié."],["affilie","Lien « Créer mon compte affilié » (Chariow)",""],["retrait","Lien « Retirer mon argent » (espace affilié Chariow)",""],["video","Vidéo publicitaire (.mp4)","Affichée sur l’accueil et le tableau de bord."],["support","WhatsApp du support",""]];
    Z.innerHTML='<div class="carte"><div class="r2">'+c.map(function(x){ return '<div class="champ"><label for="r-'+x[0]+'">'+x[1]+'</label><input id="r-'+x[0]+'" value="'+esc(REGLAGES[x[0]])+'" placeholder="https://…">'+(x[2]?'<span class="aide">'+x[2]+'</span>':'')+'</div>'; }).join("")+'<div class="champ"><label for="r-prix">Prix Premium (FCFA / mois)</label><input id="r-prix" type="number" value="'+REGLAGES.prix+'"></div><div class="champ"><label for="r-commission">Commission affiliés (%)</label><input id="r-commission" type="number" value="'+REGLAGES.commission+'"></div></div><button class="btn btn-pri" id="r-ok">Enregistrer</button> <span class="aide" id="r-etat"></span></div>';
    $("r-ok").onclick=function(){ ["paiement","affilie","retrait","video","support"].forEach(function(k){ REGLAGES[k]=$("r-"+k).value.trim(); }); REGLAGES.prix=+$("r-prix").value||5000; REGLAGES.commission=+$("r-commission").value||30; sauver(); appliquerLiens(); initPubs(); $("r-etat").textContent="✅ Enregistré : tout Pagéo utilise ces réglages."; };
  }
  if(ongletAdmin==="modeles"){
    Z.innerHTML='<div class="carte" style="padding:6px"><div class="tz"><table class="table"><thead><tr><th>Modèle</th><th>Type</th><th>Visible</th><th></th></tr></thead><tbody>'+MODELES.map(function(m,i){ return '<tr><td><b>'+esc(m.nom)+'</b><br><span class="aide">'+esc(m.desc)+'</span></td><td>'+TYPES[m.type].ic+" "+TYPES[m.type].court+'</td><td><label class="case"><input type="checkbox" data-vis="'+i+'"'+(m.visible?" checked":"")+'> Visible</label></td><td><button class="btn btn-sec btn-pe" data-essai="'+i+'">Ouvrir</button></td></tr>'; }).join("")+'</tbody></table></div></div><p class="aide" style="margin-top:10px">Pour ajouter un modèle : crée une page dans le créateur, puis « Enregistrer comme modèle » (version finale).</p>';
  }
  if(ongletAdmin==="utilisateurs"){
    var us=[["Awa Ndiaye","BF","Premium","—",true,7],["Ibrahim Ouédraogo","BF","Premium","Awa N.",true,9],["Fatou Diallo","SN","Premium","Awa N.",false,14],["Moussa Traoré","ML","Gratuit","Awa N.",false,0],["Serge Kaboré","BF","Gratuit","Fatou D.",true,2],["Jean Kouassi","CI","Premium","—",true,4]];
    window._US=us; Z.innerHTML='<div class="chiffres">'+chiffre("Utilisateurs","1 284")+chiffre("Premium","68")+chiffre("Affiliés actifs","23")+chiffre("Pages publiées","3 912")+'</div><div class="carte" style="padding:6px"><div class="tz"><table class="table"><thead><tr><th>Utilisateur</th><th>Plan</th><th>Parrain</th><th>Affiliation</th><th>Pages</th></tr></thead><tbody>'+us.map(function(u,i){ return '<tr class="ligne-clic" data-us="'+i+'"><td><span class="drap">'+drapeau(u[1])+'</span> <b>'+u[0]+'</b></td><td><span class="puce '+(u[2]==="Premium"?"p-ok":"p-in")+'">'+u[2]+'</span></td><td>'+u[3]+'</td><td>'+(u[4]?'<span class="puce p-ok">Active</span>':'<span class="puce p-al">Inactive</span>')+'</td><td>'+u[5]+'</td></tr>'; }).join("")+'</tbody></table></div></div>';
  }
  if(ongletAdmin==="paiements"){
    var py=[["Ibrahim O.","BF","Awa N.","26 oct."],["Fatou D.","SN","—","26 oct."],["Moussa T.","ML","Awa N.","25 oct."],["Aïcha K.","CI","Serge K.","25 oct."],["Koffi A.","TG","—","24 oct."]];
    Z.innerHTML='<div class="chiffres">'+chiffre("Encaissé ce mois",nb(340000)+" FCFA")+chiffre("Commissions (Chariow)",nb(61500)+" FCFA")+chiffre("Revenu net",nb(278500)+" FCFA")+chiffre("Abonnés Premium","68")+'</div><div class="carte" style="padding:6px"><div class="tz"><table class="table"><thead><tr><th>Client</th><th>Montant</th><th>Parrain</th><th>Commission</th><th>Date</th></tr></thead><tbody>'+py.map(function(p){ var c=p[2]==="—"?0:REGLAGES.prix*REGLAGES.commission/100; return '<tr><td><span class="drap">'+drapeau(p[1])+'</span> <b>'+p[0]+'</b></td><td>'+nb(REGLAGES.prix)+' FCFA</td><td>'+p[2]+'</td><td>'+(c?nb(c)+" FCFA":"—")+'</td><td class="aide">'+p[3]+'</td></tr>'; }).join("")+'</tbody></table></div></div>';
  }
  if(ongletAdmin==="moderation"){
    Z.innerHTML='<div class="deux"><div class="carte"><h3>Suggestions de mots</h3><label class="case" style="margin:12px 0"><input type="checkbox" id="filtre-on"'+(FILTRE_ACTIF?" checked":"")+'><span>Activé</span></label><p class="aide">Pagéo ne bloque pas le vocabulaire bien-être. Quand une phrase est trop forte, il propose un remplacement en un clic. Il demande obligatoirement de changer seulement :</p><ul style="margin:6px 0 0;padding-left:18px;color:var(--doux);font-size:14px">'+NOMS_INTERDITS.map(function(r){ return "<li>"+r+"</li>"; }).join("")+'</ul></div><div class="carte"><div class="titre-carte"><h3>Signalements</h3><span class="puce p-al">'+SIGNAL.length+'</span></div>'+(SIGNAL.map(function(s,i){ return '<div class="fil"><div class="q"><b>'+s.t+'</b><small>'+s.u+' · '+s.n+' signalements · '+s.r+'</small></div><button class="btn btn-sec btn-pe" data-mod="'+i+'">Garder</button><button class="btn btn-pri btn-pe" data-mod="'+i+'" data-susp="1">Suspendre</button></div>'; }).join("")||'<p class="aide">Aucun signalement.</p>')+'</div></div>';
    $("filtre-on").onchange=function(){ FILTRE_ACTIF=this.checked; toast(FILTRE_ACTIF?"Filtre activé":"Filtre désactivé"); };
  }
}
$("onglets-admin").addEventListener("click",function(e){ var b=e.target.closest("[data-oa]"); if(b){ ongletAdmin=b.dataset.oa; admin(); } });
$("admin-contenu").addEventListener("change",function(e){ var v=e.target.closest("[data-vis]"); if(v){ MODELES[+v.dataset.vis].visible=v.checked; toast(v.checked?"Modèle visible":"Modèle masqué"); } });
$("admin-contenu").addEventListener("click",function(e){ var m=e.target.closest("[data-mod]"); if(m){ toast(m.dataset.susp?"Page suspendue":"Signalement classé"); SIGNAL.splice(+m.dataset.mod,1); admin(); return; } var o=e.target.closest("[data-essai]"); if(o){ var M=MODELES[+o.dataset.essai]; typeCree=M.type; ouvrirEditeur(M.blocs,M.nom,M.theme); } });

document.addEventListener("click",function(e){ var r=e.target.closest&&e.target.closest("[data-us]"); if(!r) return; var u=window._US[+r.dataset.us], P=pays(u[1]);
  var hist=[["Aujourd’hui","Connexion au tableau de bord"],["Hier","Page publiée : « Tisane du soir »"],["Il y a 3 jours","Paiement Premium · "+nb(REGLAGES.prix)+" FCFA"],["Il y a 6 jours","Nouveau filleul inscrit"],["Il y a 12 jours","Domaine connecté"]];
  ouvrirModale('<div style="display:flex;gap:12px;align-items:center"><span class="avatar" style="width:52px;height:52px;font-size:18px">'+u[0].split(" ").map(function(x){return x[0];}).join("").slice(0,2)+'</span><div><h2 style="font-size:20px">'+esc(u[0])+'</h2><span class="puce '+(u[2]==="Premium"?"p-ok":"p-in")+'">'+u[2]+'</span></div></div><dl class="fiche"><dt>Pays</dt><dd><span class="drap">'+drapeau(u[1])+'</span> '+esc(P[0])+' ('+P[1]+')</dd><dt>Parrain</dt><dd>'+esc(u[3])+'</dd><dt>Affiliation</dt><dd>'+(u[4]?"Active":"Inactive")+'</dd><dt>Pages créées</dt><dd>'+u[5]+'</dd><dt>Inscrit le</dt><dd>'+JOURS[60+r.dataset.us*20].toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})+'</dd></dl><h3 style="font-size:15px;margin-bottom:6px">Historique d’activité</h3>'+hist.map(function(h){ return '<div class="fil"><div class="q"><b style="font-weight:600">'+h[1]+'</b><small>'+h[0]+'</small></div></div>'; }).join("")+'<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn btn-ver btn-pe" data-activer-us>✅ Activer Premium 30 jours</button><button class="btn btn-sec btn-pe" onclick="this.textContent=\'Compte suspendu\'">Suspendre le compte</button></div>');
});
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("[data-activer-us]"); if(!a) return; a.textContent="✅ Premium activé jusqu’au "+dateFr(Date.now()+30*JOUR_MS); a.disabled=true; toast("Premium activé pour 30 jours. L’utilisateur est prévenu."); });
/* ================= Villes par pays (liste principale + « Autre ville ») ================= */
var VILLES={
 BF:"Ouagadougou,Bobo-Dioulasso,Koudougou,Ouahigouya,Banfora,Kaya,Tenkodogo,Fada N’Gourma,Dédougou,Dori,Gaoua,Ziniaré,Manga,Réo,Kombissiri,Pô,Houndé,Léo,Yako,Nouna,Djibo,Diébougou,Koupéla,Boromo",
 CI:"Abidjan,Bouaké,Yamoussoukro,Daloa,San-Pédro,Korhogo,Man,Gagnoa,Divo,Abengourou,Soubré,Anyama,Bingerville,Grand-Bassam,Dabou,Agboville,Séguéla,Odienné,Bondoukou,Issia,Duékoué,Sinfra,Ferkessédougou,Toumodi",
 SN:"Dakar,Pikine,Guédiawaye,Rufisque,Thiès,Touba,Mbour,Kaolack,Saint-Louis,Ziguinchor,Diourbel,Louga,Tambacounda,Kolda,Mbacké,Richard-Toll,Tivaouane,Fatick,Kédougou,Sédhiou,Matam,Kaffrine",
 ML:"Bamako,Sikasso,Ségou,Mopti,Kayes,Koutiala,Kati,Gao,Tombouctou,San,Bougouni,Kidal,Kita,Koulikoro,Nioro du Sahel,Djenné,Fana",
 BJ:"Cotonou,Porto-Novo,Abomey-Calavi,Parakou,Djougou,Bohicon,Natitingou,Ouidah,Abomey,Lokossa,Kandi,Sèmè-Kpodji,Malanville,Savalou,Dassa-Zoumè,Pobè",
 TG:"Lomé,Sokodé,Kara,Kpalimé,Atakpamé,Dapaong,Tsévié,Aného,Bassar,Mango,Notsé,Tabligbo,Vogan,Badou",
 CM:"Douala,Yaoundé,Garoua,Bamenda,Bafoussam,Maroua,Ngaoundéré,Bertoua,Kumba,Nkongsamba,Buea,Limbe,Ebolowa,Kribi,Edéa,Dschang,Foumban,Kousséri",
 NE:"Niamey,Zinder,Maradi,Agadez,Tahoua,Dosso,Tillabéri,Diffa,Arlit,Birni-N’Konni,Gaya,Tessaoua",
 GN:"Conakry,Nzérékoré,Kankan,Kindia,Labé,Boké,Mamou,Kissidougou,Siguiri,Guéckédou,Faranah,Coyah,Dubréka,Fria",
 GA:"Libreville,Port-Gentil,Franceville,Oyem,Moanda,Lambaréné,Mouila,Tchibanga,Koulamoutou,Makokou,Bitam,Owendo,Akanda",
 CD:"Kinshasa,Lubumbashi,Mbuji-Mayi,Kisangani,Kananga,Bukavu,Goma,Kolwezi,Likasi,Tshikapa,Kikwit,Matadi,Mbandaka,Uvira,Butembo,Boma,Bunia,Kalemie",
 CG:"Brazzaville,Pointe-Noire,Dolisie,Nkayi,Ouesso,Owando,Madingou,Impfondo,Sibiti",
 MA:"Casablanca,Rabat,Marrakech,Fès,Tanger,Agadir,Meknès,Oujda,Kénitra,Tétouan,Salé,Témara,Safi,El Jadida,Nador,Béni Mellal,Laâyoune",
 DZ:"Alger,Oran,Constantine,Annaba,Blida,Batna,Sétif,Sidi Bel Abbès,Biskra,Tlemcen,Béjaïa,Tizi Ouzou",
 TN:"Tunis,Sfax,Sousse,Kairouan,Bizerte,Gabès,Ariana,Gafsa,Monastir,Nabeul",
 MR:"Nouakchott,Nouadhibou,Kiffa,Kaédi,Rosso,Zouérate,Atar",
 TD:"N’Djaména,Moundou,Abéché,Sarh,Kélo,Koumra,Pala,Am Timan,Bongor,Mongo",
 CF:"Bangui,Bimbo,Berbérati,Carnot,Bambari,Bouar,Bossangoa,Bria",
 BI:"Bujumbura,Gitega,Ngozi,Rumonge,Muyinga,Kayanza,Makamba",
 RW:"Kigali,Butare,Gisenyi,Ruhengeri,Byumba,Cyangugu,Muhanga",
 MG:"Antananarivo,Toamasina,Antsirabe,Fianarantsoa,Mahajanga,Toliara,Antsiranana,Ambovombe",
 NG:"Lagos,Abuja,Kano,Ibadan,Port Harcourt,Benin City,Kaduna,Enugu,Onitsha,Aba,Jos,Ilorin,Abeokuta,Warri,Calabar,Owerri,Uyo",
 GH:"Accra,Kumasi,Tamale,Takoradi,Cape Coast,Tema,Sunyani,Koforidua,Ho,Obuasi,Techiman,Wa,Bolgatanga",
 FR:"Paris,Marseille,Lyon,Toulouse,Nice,Nantes,Montpellier,Strasbourg,Bordeaux,Lille,Rennes,Reims,Le Havre,Saint-Étienne,Toulon,Grenoble,Dijon,Angers,Nîmes,Clermont-Ferrand,Le Mans,Aix-en-Provence,Brest,Tours,Amiens,Limoges,Metz,Rouen,Orléans,Mulhouse",
 BE:"Bruxelles,Anvers,Gand,Charleroi,Liège,Bruges,Namur,Louvain,Mons,Mouscron",
 CH:"Zurich,Genève,Bâle,Lausanne,Berne,Winterthour,Lucerne,Saint-Gall,Lugano,Fribourg,Neuchâtel",
 LU:"Luxembourg,Esch-sur-Alzette,Differdange,Dudelange",
 CA:"Montréal,Toronto,Québec,Ottawa,Gatineau,Laval,Sherbrooke,Vancouver,Calgary,Edmonton,Winnipeg,Moncton",
 US:"New York,Los Angeles,Chicago,Houston,Atlanta,Washington,Philadelphie,Dallas,Miami,Boston,Columbus,Minneapolis",
 GB:"Londres,Birmingham,Manchester,Glasgow,Leeds,Liverpool,Bristol,Édimbourg",
 IT:"Rome,Milan,Naples,Turin,Palerme,Gênes,Bologne,Florence,Brescia,Bergame",
 ES:"Madrid,Barcelone,Valence,Séville,Saragosse,Malaga,Murcie,Palma,Bilbao,Alicante",
 DE:"Berlin,Hambourg,Munich,Cologne,Francfort,Stuttgart,Düsseldorf,Dortmund,Essen,Leipzig"
};
function villesDe(code){ return (VILLES[code]||"").split(",").filter(Boolean); }

/* ================= Formulaire de commande personnalisable ================= */
var CH_CMD=[["nom","Nom et prénom"],["tel","Numéro WhatsApp"],["email","E-mail"],["pays","Pays"],["ville","Ville"],["zone","Zone ou quartier"],["adresse","Adresse ou point de repère"],["produit","Produit"],["quantite","Quantité"],["message","Message"]];
function champsDefaut(){ return {nom:[1,1],tel:[1,1],email:[0,0],pays:[1,1],ville:[1,1],zone:[1,0],adresse:[0,0],produit:[1,1],quantite:[1,1],message:[0,0]}; }
DEFS.commande={nom:"Commande",ic:"🛒",
  ch:[["titre","Titre","texte"],["champs","Champs du formulaire","formcfg"],["produitsTxt","Produits proposés (un par ligne)","zone"],["zonesTxt","Mes zones de livraison (facultatif) — une ville par ligne : Ville : zone 1, zone 2","zone"],["destination","Où envoyer la commande ?","choixdest"],["numero","WhatsApp réceptionniste","texte"],["bouton","Texte du bouton","texte"],["merci","Message après la commande","zone"],["redirection","Lien de redirection après la commande (facultatif)","texte"]],
  c:{titre:"Commande ton pack",champs:champsDefaut(),produitsTxt:"Pack Confort digestif – 15 000 FCFA\nPack Équilibre – 20 000 FCFA",zonesTxt:"Ouagadougou : Ouaga 2000, Tampouy, Pissy, Dassasgho, Gounghin\nBobo-Dioulasso : Sarfalao, Belleville, Colma",destination:"whatsapp",numero:"+226 61 06 66 33",bouton:"Commander",merci:"Merci pour ta commande ! Nous t’appelons très vite pour la confirmer.",redirection:""},
  s:{fond:"#FFF7EE",accent:"#FF7A1A",arrondi:18,marge:12,bordEp:1,bordCoul:"#FFD2AE"}};
function zonesVendeur(txt){ var z={}; lignes(txt).forEach(function(l){ var p=l.split(":"); if(p.length<2) return; z[p[0].trim().toLowerCase()]=p.slice(1).join(":").split(",").map(function(x){return x.trim();}).filter(Boolean); }); return z; }
function optionsVilles(code){ return villesDe(code).map(function(v){ return '<option value="'+esc(v)+'">'; }).join(""); }
function formCommande(b){
  var c=b.c, s=b.s, ch=c.champs||champsDefaut(), P=PAYS_VISITEUR, idl="dl-"+b.id, bt="background:"+s.accent+";color:"+s.texteBtn;
  function on(k){ return ch[k]&&ch[k][0]; } function rq(k){ return ch[k]&&ch[k][1]?" required":""; } function et(k,l){ return l+(ch[k]&&ch[k][1]?" *":""); }
  var h='<h3 class="tt" style="font-size:1.2em;margin-bottom:10px">'+esc(c.titre)+'</h3><form class="fm" data-commande data-bloc-id="'+b.id+'">';
  if(on("nom")) h+='<input name="nom" placeholder="'+et("nom","Ton nom et prénom")+'"'+rq("nom")+'>';
  if(on("pays")) h+='<select name="pays" data-villes="'+idl+'">'+optionsPays(P[2])+'</select>';
  if(on("tel")) h+='<div class="tl"><input name="indic" value="'+drapeau(P[2])+" "+P[1]+'" readonly aria-label="Indicatif"><input name="tel" type="tel" inputmode="tel" placeholder="'+et("tel","Numéro WhatsApp")+'"'+rq("tel")+'></div>';
  if(on("email")) h+='<input name="email" type="email" placeholder="'+et("email","Adresse e-mail")+'"'+rq("email")+'>';
  if(on("ville")) h+='<input name="ville" list="'+idl+'" placeholder="'+et("ville","Ville (choisis ou écris la tienne)")+'"'+rq("ville")+' autocomplete="off"><datalist id="'+idl+'">'+optionsVilles(P[2])+'</datalist>';
  if(on("zone")) h+='<div data-zone-zone><input name="zone" placeholder="'+et("zone","Zone ou quartier")+'"'+rq("zone")+'></div>';
  if(on("adresse")) h+='<input name="adresse" placeholder="'+et("adresse","Adresse ou point de repère")+'"'+rq("adresse")+'>';
  if(on("produit")) h+='<select name="produit"'+rq("produit")+'>'+lignes(c.produitsTxt).map(function(x){ return '<option>'+esc(x)+'</option>'; }).join("")+'</select>';
  if(on("quantite")) h+='<input name="quantite" type="number" min="1" value="1" aria-label="Quantité" placeholder="Quantité"'+rq("quantite")+'>';
  if(on("message")) h+='<input name="message" placeholder="'+et("message","Message (facultatif)")+'"'+rq("message")+'>';
  return h+'<div class="cib"><button class="bt" style="'+bt+'">'+esc(c.bouton)+'</button></div></form>';
}
function majZone(form,b){
  var zz=form.querySelector("[data-zone-zone]"); if(!zz) return; var ville=(form.ville&&form.ville.value||"").trim().toLowerCase(); if(zz.dataset.ville===ville) return; zz.dataset.ville=ville; var liste=zonesVendeur(b.c.zonesTxt||"")[ville], req=(b.c.champs.zone||[])[1]?" required":"";
  zz.innerHTML=liste&&liste.length?'<select name="zone"'+req+'><option value="">Choisis ta zone'+(req?" *":"")+'</option>'+liste.map(function(z){ return '<option>'+esc(z)+'</option>'; }).join("")+'<option value="autre">Autre zone…</option></select>':'<input name="zone" placeholder="Zone ou quartier'+(req?" *":"")+'"'+req+'>';
}
function brancherFormulaires(racine,trouverBloc){
  racine.addEventListener("change",function(e){ var t=e.target, f=t.form; if(!f||!f.matches("[data-commande],[data-inscription]")) return;
    if(t.name==="pays"){ var p=pays(t.value); if(f.indic) f.indic.value=drapeau(p[2])+" "+p[1]; var dl=f.querySelector("datalist"); if(dl) dl.innerHTML=optionsVilles(p[2]); if(f.ville) f.ville.value=""; }
    if(t.name==="ville"){ var b=trouverBloc(f); if(b) majZone(f,b); }
    if(t.name==="zone"&&t.value==="autre"){ t.parentNode.innerHTML='<input name="zone" placeholder="Écris ta zone ou ton quartier" required>'; }
  });
  racine.addEventListener("input",function(e){ var t=e.target, f=t.form; if(f&&t.name==="ville"&&f.matches("[data-commande]")){ var b=trouverBloc(f); if(b) majZone(f,b); } });
}
/* Réglages du formulaire dans le créateur */
var _chOrig=ch;
ch=function(id,lab,type,val,b){
  if(type==="formcfg"){ var c=val||champsDefaut(); return '<div class="champ large"><label>'+lab+'</label><div class="cfg-champs">'+CH_CMD.map(function(x){ var v=c[x[0]]||[0,0]; return '<div class="cfg-l"><span>'+x[1]+'</span><label><input type="checkbox" data-cfg="'+x[0]+'" data-i="0"'+(v[0]?" checked":"")+'> Afficher</label><label><input type="checkbox" data-cfg="'+x[0]+'" data-i="1"'+(v[1]?" checked":"")+'> Obligatoire</label></div>'; }).join("")+'</div></div>'; }
  if(type==="choixdest") return '<div class="champ"><label for="'+id+'">'+lab+'</label><select id="'+id+'" data-c><option value="whatsapp"'+(val==="whatsapp"?" selected":"")+'>💬 Pagéo + bouton « Envoyer sur mon WhatsApp » pour le client</option><option value="pageo"'+(val==="pageo"?" selected":"")+'>📋 Seulement dans Pagéo (je recontacte moi-même le client)</option></select><p class="aide" style="margin:4px 0 0">Dans les deux cas, la commande est d’abord enregistrée dans Pagéo, avec le numéro du client.</p></div>';
  return _chOrig(id,lab,type,val,b);
};
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-cfg]")) return; var b=bloc(ED.sel); if(!b) return; b.c.champs=b.c.champs||champsDefaut(); var k=t.dataset.cfg, i=+t.dataset.i, v=b.c.champs[k]||[0,0];
  v[i]=t.checked?1:0; if(i===1&&t.checked) v[0]=1; if(i===0&&!t.checked) v[1]=0; b.c.champs[k]=v;
  if(!v[0]&&!["nom","tel","email"].some(function(x){ return (b.c.champs[x]||[0])[0]; })){ v[0]=1; toast("Garde au moins un moyen de contacter le client."); }
  rendreApercu(); rendreReglages(); });
document.addEventListener("change",function(e){ if(e.target.id==="c-destination"){ var b=bloc(ED.sel); if(b){ b.c.destination=e.target.value; rendreApercu(); } } });
brancherFormulaires($("apercu"),function(f){ var el=f.closest("[data-b]"); return el?bloc(el.dataset.b):null; });

/* ================= Aperçu agrandi à la taille d'un téléphone ================= */
(function(){
  var barre=document.querySelector(".ed-barre-ap"); if(!barre) return;
  var bt=document.createElement("button"); bt.className="btn btn-pri btn-pe"; bt.id="ed-agrandir"; bt.textContent="⤢ Agrandir l’aperçu"; barre.insertBefore(bt,$("ed-plein"));
  var g=document.createElement("div"); g.className="apercu-grand"; g.id="apercu-grand"; g.hidden=true;
  g.innerHTML='<div class="barre-g"><button class="btn btn-pe" data-gm="tel">📱 Téléphone</button><button class="btn btn-pe" data-gm="ordi">💻 Ordinateur</button><button class="btn btn-pe" id="g-fermer">✕ Réduire</button></div><div class="tel-zone" id="tel-zone"><div class="tel-reel" id="tel-reel"></div></div>';
  document.body.appendChild(g);
  function ajuster(){ var t=$("tel-reel"), z=$("tel-zone"); if(t.classList.contains("ordi")){ t.style.transform="none"; z.style.width=""; z.style.height=""; return; } var k=Math.min(1,(innerHeight-96)/844,(innerWidth-24)/390); t.style.transform="scale("+k+")"; z.style.width=Math.floor(390*k)+"px"; z.style.height=Math.floor(844*k)+"px"; }
  window.addEventListener("resize",function(){ if(!g.hidden) ajuster(); });
  function ouvrir(){ $("tel-reel").appendChild($("apercu")); g.hidden=false; ajuster(); document.body.style.overflow="hidden"; }
  function fermer(){ $("cadre").appendChild($("apercu")); g.hidden=true; document.body.style.overflow=""; }
  bt.addEventListener("click",ouvrir); $("g-fermer").addEventListener("click",fermer);
  g.addEventListener("click",function(e){ var m=e.target.closest("[data-gm]"); if(m){ $("tel-reel").classList.toggle("ordi",m.dataset.gm==="ordi"); ajuster(); } if(e.target===g) fermer(); });
  document.addEventListener("keydown",function(e){ if(e.key==="Escape"&&!g.hidden) fermer(); });
  window.addEventListener("resize",function(){ if(!g.hidden) ajuster(); });
  window.addEventListener("hashchange",function(){ if(!g.hidden) fermer(); });
})();

/* =====================================================================
   BRANCHEMENT SUPABASE
   - Si connexion-site.js est chargé (site en ligne) → mode RÉEL : vraies données.
   - Sinon (aperçu, démonstration) → les données d'exemple restent.
   ===================================================================== */
var REEL=!!(window.Pageo&&window.Pageo.sb);
var STATUT_VERS={"Non confirmée":"non_confirmee","Confirmée":"confirmee","Livrée":"livree","Annulée":"annulee"};
var STATUT_DE={non_confirmee:"Non confirmée",confirmee:"Confirmée",livree:"Livrée",annulee:"Annulée"};
function ilYa(t){ var s=(Date.now()-new Date(t).getTime())/1000; if(s<60) return "à l’instant"; if(s<3600) return "il y a "+Math.round(s/60)+" min"; if(s<86400) return "il y a "+Math.round(s/3600)+" h"; var j=Math.round(s/86400); return j===1?"hier":"il y a "+j+" j"; }
function indexJour(t){ var d=new Date(t); d.setHours(12,0,0,0); var i=Math.round((d-JOURS[0])/86400000); return Math.max(0,Math.min(NJ-1,i)); }
function viderEt(tab,nouveau){ tab.splice.apply(tab,[0,tab.length].concat(nouveau)); }
/* Clés des mesures (identiques aux colonnes de stats_jour) */
var CLES=METRIQUES.map(function(m){ return m[0]; });
function slugDe(t){ return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48)||"page"; }

/* ---------- Pages publiques : https://ton-site/CODE/slug ---------- */
var PUBLIC=(function(){
  var q=new URLSearchParams(location.search).get("p"), seg=location.pathname.split("/").filter(Boolean);
  if(q){ var x=q.split("/"); if(x.length===2) return {code:x[0],slug:x[1]}; }
  if(seg.length===2&&!/\.html?$/i.test(seg[1])) return {code:seg[0],slug:seg[1]};
  return null;
})();

if(REEL){
  document.documentElement.classList.add("mode-reel");
  /* les données d'exemple disparaissent : tout vient de Supabase */
  viderEt(PAGES,[]); viderEt(CONTACTS,[]); viderEt(FILLEULS,[]);
  USER.admin=false; ["prenom","nom","email","tel","recep"].forEach(function(k){ USER[k]=""; });
  var lc=document.querySelector('label[for="c-id"]'); if(lc) lc.textContent="Adresse e-mail";
}

/* ---------- Session : lue sur le téléphone, jamais d'attente sans fin ---------- */
/* Une session encore enregistrée mais illisible = Internet trop faible, PAS une déconnexion. */
function sessionGardee(){ try{ return Object.keys(localStorage).some(function(k){ return /^sb-.+-auth-token$/.test(k)&&!!localStorage.getItem(k); }); }catch(e){ return false; } }
async function lireSession(){
  try{ var r=await avecDelai(window.Pageo.sb.auth.getSession(),navigator.onLine===false?1500:15000), s=r.data&&r.data.session; if(!s&&sessionGardee()) return {session:null,souci:r.error||new Error("Failed to fetch")}; return {session:s||null}; }
  catch(e){ return sessionGardee()?{session:null,souci:e}:{session:null}; }
}
/* ---------- Bandeau : ce qui charge encore, ou ce qui n'a pas pu charger ---------- */
var ETAT_DONNEES={attente:[],rate:[]};
function bandeauDonnees(){
  var z=$("souci-donnees"), e=ETAT_DONNEES, hote=document.querySelector("#v-app .zone"); if(!hote) return;
  document.documentElement.classList.toggle("pages-absentes",e.attente.concat(e.rate).indexOf("tes pages")>=0);
  if(!e.attente.length&&!e.rate.length){ if(z) z.remove(); return; }
  if(!z){ z=document.createElement("div"); z.id="souci-donnees"; z.setAttribute("role","status"); var c=$("s-tableau"); c.parentNode.insertBefore(z,c.parentNode.firstChild); }
  z.className=e.rate.length?"sd-rate":"sd-attente";
  z.innerHTML=e.rate.length?'<span>⚠️ Internet est faible : <b>'+esc(e.rate.join(", "))+'</b> n’ont pas pu s’afficher. <b>Rien n’est perdu.</b></span><button type="button" data-recharger>🔄 Réessayer</button>'
    :'<i class="ouv-rond"></i><span>Chargement de <b>'+esc(e.attente.join(", "))+'</b>…</span>';
}
function rafraichirEcran(){ var h=(location.hash||"").slice(1), f={tableau:tableau,pages:listePages,commandes:commandes,affiliation:affiliation,boutique:function(){ var n=$("bq-nom"); if(!$("bq-corps")&&!(n&&!maBoutique()&&(n.value||document.activeElement===n))) ecranBoutique(); }}[h]; if(f&&!$("v-app").classList.contains("cache")){ try{ f(); }catch(e){ console.error(e); } } }
function versContact(c){ return {id:c.id,nom:c.nom,pays:c.pays||"BF",tel:c.telephone,ville:c.ville||"",zone:c.zone||"",adresse:c.adresse||"",email:c.email||"",message:c.message||"",pageId:c.page_id,page:PAGES.filter(function(p){ return p.id===c.page_id; })[0]||{titre:(c.pages&&c.pages.titre)||"Page"},type:c.type==="commande"?"Commande":"Inscrit",statut:c.type==="commande"?STATUT_DE[c.statut]||"Non confirmée":undefined,rejoint:c.statut==="rejoint",qte:c.quantite,produit:c.produit,montant:c.montant!=null?+c.montant:null,devise:c.devise||"FCFA",canal:c.canal||"formulaire",relanceLe:c.relance_le||null,relanceEtape:+(c.relance_etape||0),converti:!!c.converti,articles:c.articles||null,livraison:c.livraison!=null?+c.livraison:null,reference:c.reference||"",remise:+c.remise||0,codePromo:c.code_promo||"",lu:c.lu,cree:c.cree_le,quand:ilYa(c.cree_le)}; }
function contactValable(c){ return String(c.telephone||"").replace(/\D/g,"").length>=6||!!c.email; }

/* ---------- Chargement de toutes les données du compte ----------
   Chaque partie (pages, commandes…) s'affiche dès qu'elle arrive. Une partie qui échoue ou qui traîne
   ne bloque plus les autres, et n'est jamais montrée comme « vide » : on garde ce qu'on avait. */
var _numChargement=0;
async function chargerTout(){
  var P=window.Pageo, num=++_numChargement;
  var pModeles=P.sb.from("modeles").select("*").order("ordre").then(function(r){ return r; },function(){ return {data:[]}; });
  var p=await P.monProfil(); if(!p) return false;
  USER.id=p.id; USER.prenom=p.prenom||""; USER.nom=p.nom||""; USER.email=p.email||""; USER.pays=p.pays||"BF"; USER.tel=p.telephone||""; USER.recep=p.receptionniste||"";
  USER.photo=p.photo_url||""; USER.code=p.code; USER.chariow=p.lien_chariow||""; USER.admin=p.role==="proprietaire"; USER.plan=p.plan;
  USER.expire=p.expire_le?new Date(p.expire_le).getTime():0; USER.badge=p.badge!==false; USER.creeLe=p.cree_le;
  var parts={
    "tes réglages":[P.reglages(),function(r){
      REGLAGES.paiement=r.lien_paiement||""; REGLAGES.affilie=r.lien_affiliation||""; REGLAGES.retrait=r.lien_retrait||""; REGLAGES.video=r.video_pub||""; REGLAGES.support=r.whatsapp_support||"";
      REGLAGES.prix=+r.prix_premium||5000; REGLAGES.commission=+r.commission||30; FILTRE_ACTIF=r.filtre_mots!=="non";
      REGLAGES.badgeTexte=r.badge_texte||""; REGLAGES.signalement=r.signalement||"gratuit"; REGLAGES.groupe=r.lien_groupe||""; REGLAGES.groupeTexte=r.texte_groupe||""; REGLAGES._charge=true; LIMITE_GRATUIT=+r.limite_gratuit||3; LIMITE_CONTACTS=+r.limite_contacts_gratuit||100; REGLAGES.suppGratuit=r.suppression_gratuit!=="non"; REGLAGES.packs=r.packs_credits||"[]"; REGLAGES.packsSt=r.packs_stockage||"[]"; REGLAGES.stGratuit=+r.stockage_gratuit_mo||100; REGLAGES.fichierMax=+r.fichier_max_mo||200; REGLAGES.stPremium=+r.stockage_premium_mo||2000; }],
    "ton lien de paiement":[P.lienPaiementPourMoi(),function(x){ USER.parrainChariow=x||""; }],
    "tes pages":[P.mesPages(),function(pages){ appliquerPages(pages||[]); }],
    "tes commandes et inscrits":[P.contacts(),function(cs){
      viderEt(CONTACTS,(cs||[]).filter(contactValable).map(versContact));
      if((cs||[]).length>=300) P.contactsSuite().then(function(l){ if(num!==_numChargement) return; var vus={}; CONTACTS.forEach(function(c){ vus[c.id]=1; }); l.filter(contactValable).forEach(function(c){ if(!vus[c.id]) CONTACTS.push(versContact(c)); }); appliquerPlan(); rafraichirEcran(); })
        .catch(function(e){ console.warn("Anciens contacts non chargés",e); if(num===_numChargement){ ETAT_DONNEES.rate.push("tes anciennes commandes"); bandeauDonnees(); } }); }],
    "tes filleuls":[P.mesFilleuls(),function(fs){ viderEt(FILLEULS,(fs||[]).map(function(f){ var der=f.derniere_activite?new Date(f.derniere_activite+"T12:00:00"):null; return {id:f.id,nom:(f.prenom+" "+f.nom).trim(),pays:f.pays||"BF",plan:f.plan==="premium"?"Premium":"Gratuit",actif:!!der&&(Date.now()-der)<14*86400000,der:der?ilYa(der):"jamais",pages:f.pages||0,tel:pays(f.pays||"BF")[1]+" "+(f.telephone||"")}; })); }],
    "tes commissions":[P.mesCommissions(),function(x){ USER.commissions=x||[]; }]
  };
  var noms=Object.keys(parts), ouvert=false; ETAT_DONNEES={attente:noms.slice(),rate:[]}; var etat=ETAT_DONNEES;
  function fini(n){ etat.attente.splice(etat.attente.indexOf(n),1); if(!ouvert||num!==_numChargement) return;
    bandeauDonnees(); if(!etat.rate.length||etat.rate.indexOf(n)<0){ appliquerLiens(); appliquerPlan(); rendreNotifs(); rafraichirEcran(); if(n==="tes pages") chargerHtmlPages(); } }
  var tout=Promise.all(noms.map(function(n){ return parts[n][0].then(function(v){ if(num===_numChargement) parts[n][1](v); },function(e){ console.warn("Non chargé : "+n,e); etat.rate.push(n); }).then(function(){ fini(n); }); }));
  /* On attend un peu que tout soit là ; ensuite l'espace s'ouvre avec ce qui est arrivé et le reste s'ajoute tout seul */
  await Promise.race([tout,new Promise(function(z){ setTimeout(z,900); })]);
  ouvert=true; bandeauDonnees();
  pModeles.then(function(ms){ (ms.data||[]).forEach(function(m){ if(!MODELES.some(function(x){ return x.id===m.id; })) MODELES.push({id:m.id,nom:m.nom,type:m.type,desc:m.descr||"",visible:m.visible,theme:{},blocs:[],contenu:m.contenu}); }); }).catch(function(){});
  return true;
}
function appliquerPages(pages){
  var P=window.Pageo, avant={}; PAGES.forEach(function(o){ avant[o.id]=o; });
  var liste=pages.map(function(x){
    var o={id:x.id,titre:x.titre,type:x.type,slug:x.slug,mode:x.mode,contenu:x.contenu,html:x.html,redirection:x.redirection,brouillon:x.statut==="brouillon",pause:x.statut==="pause",suspendue:x.statut==="suspendue",supprimee:x.statut==="supprimee",supprimeLe:x.supprime_le?new Date(x.supprime_le):null,jour:indexJour(x.publie_le)+1,publie:new Date(x.publie_le),couleur:"",s:{}};
    var v=avant[x.id]; CLES.forEach(function(k){ o.s[k]=v&&v.s?v.s[k]:new Array(NJ).fill(0); }); o.pays=v&&v.pays||{}; o.sources=v&&v.sources||{};
    return o; });
  viderEt(PAGES,liste);
  CONTACTS.forEach(function(c){ var q=PAGES.filter(function(o){ return o.id===(c.pageId||c.page.id); })[0]; if(q) c.page=q; });
  /* Les chiffres (visites, clics…) arrivent juste après */
  var ids=liste.map(function(o){ return o.id; }); if(!ids.length){ document.documentElement.classList.remove("chiffres-attente"); return; }
  document.documentElement.classList.add("chiffres-attente");
  P.stats(ids,iso(JOURS[0]),iso(JOURS[NJ-1])).then(function(st){
    var parId={}; PAGES.forEach(function(o){ parId[o.id]=o; CLES.forEach(function(k){ o.s[k]=new Array(NJ).fill(0); }); o.pays={}; o.sources={}; });
    st.forEach(function(l){ var o=parId[l.page_id]; if(!o) return; var i=indexJour(l.jour+"T12:00:00");
      CLES.forEach(function(k){ o.s[k][i]+=(l[k==="clic"?"clics":k]||0); });
      Object.keys(l.pays||{}).forEach(function(c){ o.pays[c]=(o.pays[c]||0)+l.pays[c]; });
      Object.keys(l.sources||{}).forEach(function(c){ o.sources[c]=(o.sources[c]||0)+l.sources[c]; }); });
  }).catch(function(e){ console.warn("Statistiques non chargées",e); ETAT_DONNEES.rate.push("tes statistiques"); bandeauDonnees(); })
    .then(function(){ document.documentElement.classList.remove("chiffres-attente"); rafraichirEcran(); });
}
async function demarrerReel(){
  var lu=await lireSession();
  var h=(location.hash||"#accueil").slice(1);
  if(/type=recovery/.test(h)){ location.hash="#nouveau-mdp"; return; }
  if(/access_token|type=signup|error_description/.test(h)){ var errUrl=/error_description=([^&]+)/.exec(h); if(errUrl) toast("Lien expiré ou déjà utilisé. Demande un nouveau lien."); h="tableau"; history.replaceState(null,"",location.pathname+"#tableau"); }
  if(h==="nouveau-mdp"||h==="recuperation"){ route(); return; }
  if(lu.souci){ ecranSouci(lu.souci); return; }
  if(!lu.session){
    /* Visiteur non connecté : la page s'affiche tout de suite, la vidéo et les liens publics arrivent ensuite */
    if(h&&h!=="accueil"&&h!=="inscription"&&h!=="connexion") location.hash="#connexion"; else route();
    window.Pageo.reglages().then(function(rg){ if(USER.id) return; REGLAGES._charge=true; REGLAGES.badgeTexte=rg.badge_texte||""; REGLAGES.video=rg.video_pub||""; REGLAGES.support=rg.whatsapp_support||""; REGLAGES.prix=+rg.prix_premium||REGLAGES.prix; initPubs(); }).catch(function(){});
    return; }
  try{ if(!await chargerTout()) throw new Error("Failed to fetch"); }catch(e){ console.error(e); ecranSouci(e); return; }
  majProfilHaut(); appliquerLiens(); appliquerPlan(); rendreNotifs(); reconstruireMenus(); initPubs();
  if(h==="accueil"||h==="connexion"||h==="inscription"||!h) location.hash="#tableau"; else route();
  ecouter();
}
/* Le compte n'a pas pu s'ouvrir : on le dit, et on peut réessayer sans retaper son mot de passe */
function ecranSouci(e){
  var z=$("ecran-souci"); if(z) z.remove(); var absent=e&&e.code==="PGRST116";
  document.body.insertAdjacentHTML("beforeend",'<div id="ecran-souci" role="alert"><div class="es-b"><div class="es-i">'+(absent?"🙋":"📡")+'</div><h1>'+(absent?"Ton compte n’est pas complet":"Ton espace n’a pas pu s’ouvrir")+'</h1><p>'+(absent?"Ton profil n’a pas été trouvé. Écris-nous, nous réglons ça pour toi.":"Internet est trop faible en ce moment. <b>Tes pages et tes commandes sont bien enregistrées.</b>")+'</p>'+
    '<button type="button" class="btn btn-pri" data-recharger>🔄 Réessayer</button><button type="button" class="btn-lien" data-souci-reco>Me connecter avec un autre compte</button>'+(absent?'<a href="#" class="btn-lien" data-aide-connexion>Aide sur WhatsApp</a>':'')+'</div></div>');
}
var _recharge=false;
async function recharger(){ if(_recharge) return;
  /* Rien n'est encore ouvert : on repart de zéro (plus rapide que d'attendre les anciennes demandes) */
  if(!USER.id){ if(navigator.onLine===false){ toast("Pas d’Internet pour le moment. Active tes données ou le Wi-Fi."); return; } _recharge=true; ecranOuverture(true); location.reload(); return; }
  _recharge=true; var z=$("ecran-souci"); if(z) z.remove(); ETAT_DONNEES={attente:["tes données"],rate:[]}; bandeauDonnees();
  try{ await demarrerReel(); }finally{ _recharge=false; } }
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest) return; if(t.closest("[data-recharger]")){ e.preventDefault(); recharger(); return; }
  if(t.closest("[data-souci-reco]")){ e.preventDefault(); oublierSession(); location.hash="#connexion"; location.reload(); } });
window.addEventListener("online",function(){ if($("ecran-souci")||ETAT_DONNEES.rate.length) recharger(); });
function oublierSession(){ try{ Object.keys(localStorage).forEach(function(k){ if(/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k); }); }catch(e){} }
function reconstruireMenus(){
  $("nav-lat").innerHTML=NAV.map(function(n,i){ if(n[0]==="admin"&&!USER.admin) return ""; return (n[0]==="domaine"?'<div class="nav-sep">Mon compte</div>':n[0]==="admin"&&USER.admin?'<div class="nav-sep">Propriétaire</div>':'')+lienNav(n); }).join("");
  $("nav-haut").innerHTML=NAV.filter(function(n){ return n[0]!=="admin"||USER.admin; }).map(function(n){ return '<a class="nav" href="#'+n[0]+'" data-sec="'+n[0]+'">'+svg(n[0])+{tableau:"Tableau de bord",pages:"Mes pages",commandes:"Commandes",boutique:"Ma boutique",affiliation:"Affiliation",domaine:"Domaine",abonnement:"Abonnement",admin:"Admin"}[n[0]]+'</a>'; }).join("");
  $("plus-f").innerHTML=NAV.slice(3).filter(function(n){ return n[0]!=="admin"||USER.admin; }).map(function(n){ return lienNav(n); }).join("")+'<a class="nav" href="#profil">👤 Mon profil</a>';
}

/* ---------- Commandes en direct + notification ---------- */
var _ecoute=false;
function ecouter(){
  if(_ecoute) return; _ecoute=true; /* une seule écoute, même après « Réessayer » */
  window.Pageo.ecouterCommandes(function(c){
    if(c.proprietaire!==USER.id) return;
    if(String(c.telephone||"").replace(/\D/g,"").length<6&&!c.email) return; /* jamais de notification sans numéro */
    var o={id:c.id,nom:c.nom,pays:c.pays||"BF",tel:c.telephone,ville:c.ville||"",zone:c.zone||"",page:PAGES.filter(function(p){ return p.id===c.page_id; })[0]||{titre:"Page"},type:c.type==="commande"?"Commande":"Inscrit",statut:c.type==="commande"?"Non confirmée":undefined,qte:c.quantite,produit:c.produit,montant:c.montant!=null?+c.montant:null,devise:c.devise||"FCFA",canal:c.canal||"formulaire",relanceLe:c.relance_le||null,relanceEtape:+(c.relance_etape||0),converti:!!c.converti,articles:c.articles||null,livraison:c.livraison!=null?+c.livraison:null,reference:c.reference||"",remise:+c.remise||0,codePromo:c.code_promo||"",lu:false,cree:c.cree_le||new Date().toISOString(),quand:"à l’instant"};
    CONTACTS.unshift(o); rendreNotifs();
    var titre=o.type==="Commande"?"🛒 Nouvelle commande":"👥 Nouvel inscrit", corps=o.nom+" · "+o.page.titre;
    toast(titre+" de "+o.nom);
    try{ new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=").play().catch(function(){}); }catch(e){}
    if("Notification" in window&&Notification.permission==="granted"){ try{ new Notification(titre,{body:corps,icon:LOGO}); }catch(e){} }
    if(location.hash==="#commandes") commandes(); if(location.hash==="#tableau") tableau();
  });
}

/* ---------- Interceptions : chaque action écrit dans la base ---------- */
if(REEL){
  var P=window.Pageo;
  function bloquer(e){ e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation) e.stopImmediatePropagation(); }
  /* Inscription */
  document.addEventListener("submit",async function(e){
    if(e.target.id!=="f-ins") return; bloquer(e);
    var pr=$("i-prenom").value.trim(), no=$("i-nom").value.trim(); marquer("i-prenom",pr.length>=2); marquer("i-nom",no.length>=2);
    var ok=[pr.length>=2,no.length>=2,vMail(),vTel(),vMdp(),vMdp2()]; if(ok.indexOf(false)>=0){ $("i-err").textContent="Vérifie les champs en rouge."; return; }
    if(!$("i-cgu").checked){ $("i-err").textContent="Accepte les conditions d’utilisation pour continuer."; return; }
    var btI=$("f-ins").querySelector("[type=submit],button:not([type=button])"); if(btI&&btI.disabled) return; if(btI){ btI.disabled=true; btI.dataset.txt=btI.dataset.txt||btI.textContent; btI.textContent="Création du compte…"; }
    $("i-err").textContent="Création du compte…";
    try{
      var d=await P.inscrire({prenom:pr,nom:no,email:$("i-email").value.trim(),pays:paysIns()[2],telephone:$("i-tel").value.replace(/\D/g,""),motDePasse:$("i-mdp").value});
      if(d.session){ $("i-err").textContent=""; ecranOuverture(true); await demarrerReel(); }
      else if(d.user&&d.user.identities&&!d.user.identities.length) throw new Error("User already registered");
      else { $("i-err").textContent=""; ouvrirModale('<div style="text-align:center"><div style="font-size:46px">📩</div><h2 style="font-size:21px;margin:8px 0">Vérifie ta boîte e-mail</h2><p class="aide" style="font-size:15px">Nous t’avons envoyé un lien de confirmation à <b>'+esc($("i-email").value.trim())+'</b>. Clique dessus pour activer ton compte, puis connecte-toi. Regarde aussi dans les <b>spams</b>.</p><button type="button" class="btn btn-sec" data-renvoyer-conf="'+esc($("i-email").value.trim())+'">Je n’ai rien reçu : renvoyer l’e-mail</button></div>'); $("c-id").value=$("i-email").value.trim(); location.hash="#connexion"; }
    }catch(err){
      /* Le compte existe déjà (souvent : la 1re tentative avait réussi mais la réponse s'est perdue) → on essaie de le connecter directement */
      if(/already registered|already been registered|user already exists|failed to fetch|DELAI_DEPASSE/i.test(String(err&&err.message))){
        try{ ecranOuverture(true); await P.connecter($("i-email").value,$("i-mdp").value); $("i-err").textContent=""; await demarrerReel(); return; }catch(e2){ ecranOuverture(false); } }
      $("i-err").textContent=msgErreur(err); }
    finally{ if(btI){ btI.disabled=false; btI.textContent=btI.dataset.txt; } }
  },true);
  /* Connexion */
  document.addEventListener("submit",async function(e){
    if(e.target.id!=="f-con") return; bloquer(e);
    var btC=$("f-con").querySelector("[type=submit],button:not([type=button])"); if(btC&&btC.disabled) return; if(btC){ btC.disabled=true; btC.dataset.txt=btC.dataset.txt||btC.textContent; btC.textContent="Connexion…"; }
    try{
      var mail=$("c-id").value.trim(); if(!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(mail)) throw new Error("EMAIL_ATTENDU"); if(!$("c-mdp").value) throw new Error("MDP_ATTENDU");
      $("c-err").textContent=""; ecranOuverture(true); await P.connecter(mail,$("c-mdp").value); await demarrerReel(); }
    catch(err){ ecranOuverture(false); $("c-err").textContent=msgErreur(err);
      if(/email not confirmed/i.test(String(err&&err.message))) $("c-err").insertAdjacentHTML("beforeend",'<br><button type="button" class="btn-lien" data-renvoyer-conf="'+esc(mail)+'">📩 Renvoyer l’e-mail de confirmation</button>'); }
    finally{ if(btC){ btC.disabled=false; btC.textContent=btC.dataset.txt; } }
  },true);
  document.addEventListener("click",async function(e){ var r=e.target.closest&&e.target.closest("[data-renvoyer-conf]"); if(!r) return; bloquer(e); if(r.disabled) return; r.disabled=true; var avant=r.textContent; r.textContent="Envoi…";
    try{ var x=await P.renvoyerConfirmation(r.dataset.renvoyerConf); if(x.error) throw x.error; r.textContent="✅ E-mail renvoyé"; }catch(err){ toast(msgErreur(err)); r.disabled=false; r.textContent=avant; } },true);
  document.addEventListener("click",async function(e){
    var t=e.target;
    if(t.closest("#btn-deconnexion,#p-deco")){ bloquer(e); try{ await P.deconnecter(); }catch(x){} oublierSession(); location.hash="#accueil"; location.reload(); return; }
    if(t.closest("#p-enr")){ bloquer(e); var ch={prenom:$("p-prenom").value.trim(),nom:$("p-nom").value.trim(),receptionniste:$("p-recep").value.trim()}; var r=await P.majProfil(ch); if(r.error) return toast("Erreur : "+r.error.message); USER.prenom=ch.prenom; USER.nom=ch.nom; USER.recep=ch.receptionniste; majProfilHaut(); toast("Profil enregistré ✅"); return; }
    if(t.closest("#p-mdp-ok")){ bloquer(e); var a=$("p-mdp").value, b2=$("p-mdp2").value; if(a.length<8||!/\d/.test(a)) return toast("Au moins 8 caractères, avec un chiffre."); if(a!==b2) return toast("Les deux mots de passe ne sont pas identiques."); var r2=await P.changerMotDePasse(a); toast(r2.error?"Erreur : "+r2.error.message:"Mot de passe changé ✅"); $("p-mdp").value=$("p-mdp2").value=""; return; }
    if(t.closest("#enr-chariow")){ bloquer(e); var v=$("lien-chariow").value.trim(); if(v&&!/^https:\/\//i.test(v)) return toast("Le lien doit commencer par https://"); var r3=await P.majProfil({lien_chariow:v||null}); if(r3.error) return toast("Erreur : "+r3.error.message); USER.chariow=v; affiliation(); toast(v?"Lien d’affiliation enregistré ✅":"Lien retiré"); return; }
    if(t.closest("#r-ok")){ bloquer(e); var o={lien_paiement:$("r-paiement").value.trim(),lien_affiliation:$("r-affilie").value.trim(),lien_retrait:$("r-retrait").value.trim(),video_pub:$("r-video").value.trim(),whatsapp_support:$("r-support").value.trim(),prix_premium:+$("r-prix").value||5000,commission:+$("r-commission").value||30};
      if($("r-badge")) o.badge_texte=$("r-badge").value.trim();
      if($("r-signal")) o.signalement=$("r-signal").value;
      if($("r-groupe")){ o.lien_groupe=$("r-groupe").value.trim(); o.texte_groupe=$("r-groupe-txt").value.trim(); }
      if($("r-limpages")){ o.limite_gratuit=Math.max(1,+$("r-limpages").value||3); o.limite_contacts_gratuit=Math.max(1,+$("r-limcontacts").value||100); o.suppression_gratuit=$("r-suppgratuit").value; }
      var r4=await P.enregistrerReglages(o); if(r4.error) return toast("Erreur : "+r4.error.message); REGLAGES.paiement=o.lien_paiement; REGLAGES.affilie=o.lien_affiliation; REGLAGES.retrait=o.lien_retrait; REGLAGES.video=o.video_pub; REGLAGES.support=o.whatsapp_support; REGLAGES.prix=o.prix_premium; REGLAGES.commission=o.commission; if(o.badge_texte!==undefined) REGLAGES.badgeTexte=o.badge_texte; if(o.lien_groupe!==undefined){ REGLAGES.groupe=o.lien_groupe; REGLAGES.groupeTexte=o.texte_groupe; carteGroupe(); } if(o.limite_gratuit){ LIMITE_GRATUIT=o.limite_gratuit; LIMITE_CONTACTS=o.limite_contacts_gratuit; REGLAGES.suppGratuit=o.suppression_gratuit!=="non"; appliquerPlan(); banniereAbo(); } appliquerLiens(); initPubs(); $("r-etat").textContent="✅ Enregistré pour tous les utilisateurs."; return; }
    if(t.closest("[data-activer-us]")){ bloquer(e); var id=t.closest("[data-activer-us]").dataset.activerUs; var r5=await P.adminActiverPremium(id,30); toast(r5.error?"Erreur : "+r5.error.message:"Premium activé pour 30 jours ✅"); if(!r5.error){ fermerModale(); admin(); } return; }
    if(t.closest("[data-notif]")){ var c=CONTACTS[+t.closest("[data-notif]").dataset.notif]; if(c&&c.id) P.marquerLu(c.id); }
    if(t.closest("[data-tout-lu]")){ CONTACTS.forEach(function(c){ if(c.id&&!c.lu) P.marquerLu(c.id); }); }
    if(t.closest("#d-modifier")){ bloquer(e); modifierPage(PAGES[pageCourante]); return; }
    if(t.closest("#dom-ok")){ var d2=$("dom").value.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/.*$/,""); if(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d2)) P.enregistrerDomaine(d2.split(".").length<3?"www."+d2:d2); }
  },true);
  /* Photo de profil → stockage */
  document.addEventListener("change",async function(e){
    if(e.target.id==="p-photo"&&e.target.files[0]){ bloquer(e); try{ var url=await P.envoyerImage(e.target.files[0]); await P.majProfil({photo_url:url}); USER.photo=url; majProfilHaut(); toast("Photo mise à jour ✅"); }catch(err){ toast("Erreur : "+err.message); } return; }
    var s=e.target.closest&&e.target.closest("[data-statut]"); if(s){ var c=CONTACTS[+s.dataset.statut]; if(c&&c.id) P.changerStatut(c.id,STATUT_VERS[s.value]); }
  },true);
  /* Notifications du navigateur : on les demande une fois, après connexion */
  document.addEventListener("click",function(){ if("Notification" in window&&Notification.permission==="default"&&USER.id){ Notification.requestPermission(); } },{once:true});
}

/* ---------- Publication d'une page (créateur ou HTML) ---------- */
async function envoyerImagesDe(obj){
  var P=window.Pageo, txt=JSON.stringify(obj), trouvees=txt.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+/g)||[], vues={};
  for(var i=0;i<trouvees.length;i++){ var d=trouvees[i]; if(vues[d]) continue; vues[d]=await P.televerserDataUrl(d); }
  Object.keys(vues).forEach(function(d){ txt=txt.split(d).join(vues[d]); });
  return JSON.parse(txt);
}
var _enrDemo=enregistrerPage;
enregistrerPage=async function(titre,type,src){
  if(!REEL){ var avant=PAGES.length; _enrDemo(titre,type); $("toast").hidden=true; var np=PAGES[0]; if(PAGES.length>avant&&np) setTimeout(function(){ pageEnLigne(lienPage(np.slug),np.titre,false); },150); return; }
  if(!ED.idEdition&&!peutCreer()){ paywall(); return; }
  if(navigator.onLine===false){ toast("Pas de connexion Internet. Vérifie tes données mobiles ou ton Wi-Fi, puis réessaie."); return; }
  toast("Publication en cours…");
  try{
    var P=window.Pageo, base=slugDe(titre), slug=base, n=2, edition=ED.idEdition;
    while(PAGES.some(function(p){ return p.slug===slug&&p.id!==edition; })){ slug=base+"-"+(n++); }
    var champs, part;
    if(src==="html"){ var h=$("h-code").value, imgs=h.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+/g)||[];
      for(var i=0;i<imgs.length;i++){ var petite=await compresser(imgs[i],1200), url=await P.televerserDataUrl(petite); h=h.split(imgs[i]).join(url); }
      h=allegerHTML(h);
      part=await partageFinal(HPARTAGE,titre,imageParDefautHTML(h));
      champs={titre:titre,type:type,mode:"html",html:h,contenu:{partage:part,avis:!!($("h-avis")&&$("h-avis").checked),badge:HBADGE},redirection:$("h-redir").value.trim()||null}; }
    else { var c=await envoyerImagesDe({blocs:ED.blocs,fond:ED.fond,imgFond:ED.imgFond,espace:ED.espace});
      part=await partageFinal(ED.partage,titre,imageParDefautBlocs(c.blocs,c.imgFond)); c.partage=part; c.badge=ED.badge;
      champs={titre:titre,type:type,mode:"visuel",contenu:c,html:null}; }
    var slugFinal;
    if(edition){ var r=await P.majPage(edition,champs); if(r.error) throw r.error; ED.idEdition=null; var pe=PAGES.filter(function(p){ return p.id===edition; })[0]; slugFinal=pe?pe.slug:slug; }
    else {
      /* adresse toujours unique : si elle existe déjà, on essaie -2, -3… */
      for(var essai=0;;essai++){
        champs.slug=slug;
        try{ await P.creerPage(champs); break; }
        catch(e1){ if(essai<25&&/duplicate key|pages_proprietaire_slug_key|23505/i.test(String(e1.message||e1.code||""))){ slug=base+"-"+(n++); continue; } throw e1; }
      }
      slugFinal=slug;
    }
    await chargerTout(); appliquerPlan();
    location.hash="#pages";
    setTimeout(function(){ pageEnLigne(lienPage(slugFinal),titre,!!edition); },180);
  }catch(err){ console.error(err); if(String(err.message).indexOf("LIMITE_GRATUIT")>=0) paywall(); else toast(msgErreur(err)); }
};
function modifierPage(p){
  if(!p) return; typeCree=p.type;
  var pp=(p.contenu&&p.contenu.partage)||{}; var reglPart={titre:pp.titrePerso||"",image:pp.imagePerso||""};
  var regBadge=(p.contenu&&p.contenu.badge)||{masquer:false,texte:""};
  if(p.mode==="html"){ HPARTAGE=reglPart; HBADGE=regBadge; if($("h-avis")) $("h-avis").checked=!!(p.contenu&&p.contenu.avis); $("h-code").value=p.html||""; $("h-titre").value=p.titre; $("h-titre").dataset.touche="1"; $("h-redir").value=p.redirection||""; ED.idEdition=p.id; location.hash="#html"; majHTML(); return; }
  var c=p.contenu||{}; ED.titre=p.titre; ED.type=p.type; ED.blocs=c.blocs||[]; ED.fond=c.fond||"#ffffff"; ED.imgFond=c.imgFond||""; ED.espace=c.espace||0; ED.sel=null; ED.idEdition=p.id; ED.partage=reglPart; ED.badge=regBadge;
  ED.blocs.forEach(function(b){ var m=+String(b.id).replace(/\D/g,""); if(m>=nId) nId=m+1; });
  $("ed-titre-aff").textContent=p.titre; $("ed-type-aff").textContent=TYPES[p.type].nom+" · modification"; location.hash="#editeur"; rendreEditeur();
}

/* ---------- Administration réelle ---------- */
var _adminDemo=admin;
admin=function(){
  _adminDemo();
  if(!REEL) return;
  var Z=$("admin-contenu"), P=window.Pageo;
  if(ongletAdmin==="utilisateurs"){ Z.innerHTML='<p class="aide">Chargement…</p>';
    Promise.all([P.adminUtilisateurs(),P.sb.from("pages").select("proprietaire, statut")]).then(function(r){ var us=r[0], pg=r[1].data||[], noms={}; us.forEach(function(u){ noms[u.id]=u.prenom+" "+(u.nom||"").slice(0,1)+"."; });
      var nbp=function(id){ return pg.filter(function(x){ return x.proprietaire===id&&x.statut==="en_ligne"; }).length; };
      window._USR=us;
      Z.innerHTML='<div class="chiffres">'+chiffre("Utilisateurs",nb(us.length))+chiffre("Premium",nb(us.filter(function(u){ return u.plan==="premium"; }).length))+chiffre("Affiliés actifs",nb(us.filter(function(u){ return u.lien_chariow; }).length))+chiffre("Pages en ligne",nb(pg.filter(function(x){ return x.statut==="en_ligne"; }).length))+'</div><div class="carte" style="padding:6px"><div class="tz"><table class="table"><thead><tr><th>Utilisateur</th><th>Plan</th><th>Expire le</th><th>Parrain</th><th>Affiliation</th><th>Pages</th></tr></thead><tbody>'+us.map(function(u,i){ return '<tr class="ligne-clic" data-usr="'+i+'"><td><span class="drap">'+drapeau(u.pays)+'</span> <b>'+esc(u.prenom+" "+u.nom)+'</b><br><span class="aide">'+esc(u.email)+'</span></td><td><span class="puce '+(u.plan==="premium"?"p-ok":"p-in")+'">'+(u.plan==="premium"?"Premium":"Gratuit")+'</span></td><td>'+(u.expire_le?new Date(u.expire_le).toLocaleDateString("fr-FR"):"—")+'</td><td>'+esc(noms[u.parrain_id]||"—")+'</td><td>'+(u.lien_chariow?'<span class="puce p-ok">Active</span>':'<span class="puce p-al">Inactive</span>')+'</td><td>'+nbp(u.id)+'</td></tr>'; }).join("")+'</tbody></table></div></div>'; });
  }
  if(ongletAdmin==="paiements"){ P.adminPaiements().then(function(ps){ var tot=ps.reduce(function(a,p){ return a+p.montant; },0), com=ps.reduce(function(a,p){ return a+p.commission; },0);
    Z.innerHTML='<div class="chiffres">'+chiffre("Encaissé",nb(tot)+" FCFA")+chiffre("Commissions (Chariow)",nb(com)+" FCFA")+chiffre("Revenu net",nb(tot-com)+" FCFA")+chiffre("Paiements",nb(ps.length))+'</div><div class="carte" style="padding:6px"><div class="tz"><table class="table"><thead><tr><th>E-mail</th><th>Montant</th><th>Commission</th><th>Source</th><th>Date</th></tr></thead><tbody>'+(ps.map(function(p){ return '<tr><td>'+esc(p.email)+'</td><td><b>'+nb(p.montant)+' FCFA</b></td><td>'+(p.commission?nb(p.commission)+" FCFA":"—")+'</td><td>'+(p.source==="manuel"?"Activation manuelle":"Chariow")+'</td><td class="aide">'+new Date(p.paye_le).toLocaleDateString("fr-FR")+'</td></tr>'; }).join("")||'<tr><td colspan="5" class="aide" style="text-align:center;padding:16px">Aucun paiement pour le moment.</td></tr>')+'</tbody></table></div></div>'; }); }
  if(ongletAdmin==="moderation"){ P.adminSignalements().then(function(sg){ var c=Z.querySelector(".deux .carte:last-child"); if(c) c.innerHTML='<div class="titre-carte"><h3>Signalements</h3><span class="puce p-al">'+sg.length+'</span></div>'+(sg.map(function(s){ return '<div class="fil"><div class="q"><b>'+esc((s.pages&&s.pages.titre)||"Page")+'</b><small>'+esc(s.raison)+'</small></div><button class="btn btn-pri btn-pe" data-susp-page="'+s.page_id+'">Suspendre</button></div>'; }).join("")||'<p class="aide">Aucun signalement.</p>'); }); }
};
document.addEventListener("click",function(e){
  var r=e.target.closest&&e.target.closest("[data-usr]"); if(r&&REEL){ var u=window._USR[+r.dataset.usr];
    ouvrirModale('<div style="display:flex;gap:12px;align-items:center"><span class="avatar" style="width:52px;height:52px;font-size:18px">'+esc((u.prenom[0]||"")+(u.nom[0]||""))+'</span><div><h2 style="font-size:20px">'+esc(u.prenom+" "+u.nom)+'</h2><span class="puce '+(u.plan==="premium"?"p-ok":"p-in")+'">'+(u.plan==="premium"?"Premium":"Gratuit")+'</span></div></div><dl class="fiche"><dt>E-mail</dt><dd>'+esc(u.email)+'</dd><dt>Pays</dt><dd><span class="drap">'+drapeau(u.pays)+'</span> '+esc(pays(u.pays)[0])+'</dd><dt>WhatsApp</dt><dd>'+esc(pays(u.pays)[1]+" "+(u.telephone||""))+'</dd><dt>Code</dt><dd>'+esc(u.code)+'</dd><dt>Premium jusqu’au</dt><dd>'+(u.expire_le?new Date(u.expire_le).toLocaleDateString("fr-FR"):"—")+'</dd><dt>Inscrit le</dt><dd>'+new Date(u.cree_le).toLocaleDateString("fr-FR")+'</dd></dl><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-ver btn-pe" data-activer-us="'+u.id+'">✅ Activer Premium 30 jours</button><button class="btn btn-sec btn-pe" data-reset-us="'+esc(u.email)+'">🔑 Envoyer un lien de mot de passe</button><button class="btn btn-sec btn-pe" data-email-us="'+u.id+'" data-email-actuel="'+esc(u.email)+'">✉️ Corriger l’e-mail</button><a class="btn btn-sec btn-pe" target="_blank" rel="noopener" href="https://wa.me/'+(pays(u.pays)[1]+(u.telephone||"")).replace(/\D/g,"")+'">💬 WhatsApp</a></div>'); }
  var sp=e.target.closest&&e.target.closest("[data-susp-page]"); if(sp&&REEL){ window.Pageo.adminSuspendrePage(sp.dataset.suspPage).then(function(){ toast("Page suspendue"); admin(); }); }
},true);

/* ---------- Code de suivi injecté dans les pages en code HTML ---------- */
function suiviHTML(cfg){
  /* Tout ce qui se passe sur la page HTML est envoyé à Pagéo */
  function rpc(nom,corps){ try{ return fetch(cfg.url+"/rest/v1/rpc/"+nom,{method:"POST",keepalive:true,headers:{apikey:cfg.cle,"Content-Type":"application/json"},body:JSON.stringify(corps)}); }catch(x){ return Promise.reject(x); } }
  function c(t){ rpc("compter",{p_page:cfg.id,p_type:t}).catch(function(){}); }
  function une(cle,t){ try{ var k="pg1-"+cle+"-"+cfg.id+"-"+new Date().toISOString().slice(0,10); if(localStorage.getItem(k)) return false; localStorage.setItem(k,"1"); }catch(x){} c(t); return true; }
  /* Clics, WhatsApp */
  document.addEventListener("click",function(e){
    var a=e.target.closest&&e.target.closest("a,button,[role=button],input[type=submit],input[type=button]"); if(!a||a.closest("#pageo-avis")) return;
    var href=a.getAttribute("href")||"";
    if(/wa\.me|whatsapp|api\.whatsapp/i.test(href)){ if(une("wa","wa")){ var mw=""; try{ mw=decodeURIComponent((href.split("text=")[1]||"").split("&")[0].replace(/\+/g," ")); }catch(x){} Promise.resolve({p_page:cfg.id,p_canal:"whatsapp",p_message:mw||"Contact WhatsApp depuis la page"}).catch(function(){}); } return; }
    var tx=String(a.textContent||a.value||"").replace(/\s+/g," ").trim();
    if(cfg.type==="inscription"&&!a.closest("form")&&/r[ée]serv|inscri|rejoin|ma place|particip|je veux/i.test(tx)){ try{ var ki="pg1-inscr-"+cfg.id+"-"+new Date().toISOString().slice(0,10); if(!localStorage.getItem(ki)){ localStorage.setItem(ki,"1"); Promise.resolve({p_page:cfg.id,p_canal:"clic",p_message:"A cliqué sur « "+tx.slice(0,60)+" »"}).catch(function(){}); } }catch(x){} }
    une("clic","clics");
  },true);
  /* Vidéos : fichiers vidéo et lecteurs YouTube, Vimeo, TikTok, Facebook */
  document.addEventListener("play",function(e){ if(e.target&&e.target.tagName==="VIDEO") une("vue","vues"); },true);
  window.addEventListener("blur",function(){ setTimeout(function(){ var f=document.activeElement; if(f&&f.tagName==="IFRAME"&&/youtube|youtu\.be|vimeo|tiktok|dailymotion|facebook/i.test(f.src||"")) une("vue","vues"); },0); });
  /* Formulaires : lus automatiquement, quels que soient les noms des champs */
  function lire(f){
    var d={nom:"",telephone:"",email:null,ville:null,zone:null,adresse:null,produit:null,quantite:null,message:null}, autres=[], prenom="";
    Array.prototype.forEach.call(f.elements,function(x){
      var t=(x.type||"").toLowerCase(); if(!x.tagName||/^(submit|button|hidden|password|file|reset|image)$/.test(t)) return;
      if((t==="checkbox"||t==="radio")&&!x.checked) return;
      var v=String(x.value||"").trim(); if(!v) return;
      var lab=""; if(x.id){ var l=f.querySelector('label[for="'+x.id+'"]'); if(l) lab=l.textContent; } if(!lab&&x.closest("label")) lab=x.closest("label").textContent;
      var n=((x.name||"")+" "+(x.id||"")+" "+(x.getAttribute("placeholder")||"")+" "+lab+" "+(x.getAttribute("autocomplete")||"")).toLowerCase();
      if(t==="email"||/mail/.test(n)) d.email=d.email||v.slice(0,160);
      else if(t==="tel"||/t[ée]l|phone|whats|num[ée]ro|mobile|portable|contact/.test(n)) d.telephone=d.telephone||v.slice(0,30);
      else if(/pr[ée]nom|first/.test(n)) prenom=prenom||v;
      else if(/nom|name/.test(n)) d.nom=d.nom||v;
      else if(/ville|city|localit/.test(n)) d.ville=d.ville||v;
      else if(/quartier|zone|secteur/.test(n)) d.zone=d.zone||v;
      else if(/adresse|address|livraison/.test(n)) d.adresse=d.adresse||v;
      else if(/produit|product|article|pack|offre|formule|choix|mod[eè]le/.test(n)) d.produit=d.produit||v;
      else if(/prix|price|total|montant|amount|somme/.test(n)&&/\d/.test(v)) d.montant=d.montant||+v.replace(/[^\d.,]/g,"").replace(/[.,](?=\d{3}(\D|$))/g,"").replace(",",".");
      else if(/quantit|qty|qt[ée]|nombre/.test(n)&&+v>0) d.quantite=d.quantite||Math.round(+v);
      else if(/message|commentaire|remarque|question|note|besoin/.test(n)) d.message=d.message||v;
      else autres.push((lab||x.name||x.getAttribute("placeholder")||"Champ").replace(/\s+/g," ").trim().slice(0,40)+" : "+v);
    });
    if(prenom) d.nom=(prenom+" "+d.nom).trim();
    if(!d.montant&&d.produit){ var mp=String(d.produit).match(/(\d[\d\s.]{2,})\s*(f\s?cfa|fcfa|cfa|f\b|xof|gnf|ngn|ghs|€|eur|\$)/i); if(mp) d.montant=(+mp[1].replace(/[\s.]/g,""))*(d.quantite||1); }
    if(autres.length) d.message=((d.message?d.message+"\n":"")+autres.join("\n"));
    if(d.message) d.message=d.message.slice(0,500);
    return d;
  }
  document.addEventListener("submit",function(e){
    var f=e.target; if(!f||f.tagName!=="FORM") return; var d=lire(f);
    /* le numéro tapé dans une case sans « name » (fréquent dans les codes HTML) */
    var tin0=f.querySelector('input[type="tel"], input[id*="tel" i], input[id*="phone" i], input[id*="numero" i], input[id*="whatsapp" i], input[name*="tel" i], input[name*="phone" i], input[name*="whatsapp" i]');
    if(!String(d.telephone||"").replace(/\D/g,"")&&tin0&&tin0.type!=="hidden"&&tin0.value) d.telephone=tin0.value;
    /* faux numéros : refusés par Pagéo, avec un message clair (les vrais numéros de tous les pays passent) */
    var dg=String(d.telephone||"").replace(/\D/g,""), d8=dg.slice(-8), faux=dg.length>0&&(dg.length<6||/^(\d)\1+$/.test(d8)||"01234567890123".indexOf(d8)>=0||"98765432109876".indexOf(d8)>=0);
    var pgErr=function(m){ var z=f.querySelector(".pageo-err"); if(!z){ z=document.createElement("p"); z.className="pageo-err"; z.setAttribute("style","color:#E5484D;font:700 14px/1.4 system-ui,-apple-system,sans-serif;margin:6px 4px 0"); var ap=tin0?(tin0.closest("div")||tin0):f.lastElementChild; ap.parentNode.insertBefore(z,ap.nextSibling); } z.textContent=m; };
    if(tin0&&tin0.type!=="hidden"&&(!dg||faux)){ e.preventDefault(); e.stopImmediatePropagation(); pgErr(!dg?"📱 Entre ton numéro WhatsApp pour t’inscrire.":"📱 Ce numéro ne semble pas réel. Vérifie-le."); return; }
    var zr=f.querySelector(".pageo-err"); if(zr) zr.remove();
    f._pgValide=String(d.nom||"").trim().length>=2&&dg.length>=6;
    if(f._pgPays){ d.pays=f._pgPays.code; var tt0=String(d.telephone||"").trim(); if(tt0&&!/^(\+|00)/.test(tt0)) d.telephone=f._pgPays.indic+" "+tt0; }
    else if(d.telephone&&!/^(\+|00)/.test(String(d.telephone).trim())){ /* le vendeur a son propre choix du pays : on lit l'indicatif affiché à côté de la case (+226…) */
      try{ var tin=f.querySelector('input[type="tel"], input[name*="tel" i], input[name*="phone" i], input[name*="whatsapp" i], input[name*="numero" i]'), zt=tin&&tin.parentNode?(tin.parentNode.innerText||tin.parentNode.textContent||""):"", mm=zt.match(/\+\s?(\d{1,4})/);
        if(mm){ d.telephone="+"+mm[1]+" "+String(d.telephone).trim(); var hit=(typeof INDICATIFS!=="undefined"?INDICATIFS:"").split(",").filter(function(x){ return x.slice(2)===mm[1]; })[0]; if(hit) d.pays=hit.slice(0,2); } }catch(x){} }
    if(d.nom.length<2&&d.telephone.replace(/\D/g,"").length<6&&!d.email) return;
    var type=cfg.type==="vente"?"commande":cfg.type==="inscription"?"inscrit":(d.produit||d.quantite?"commande":"inscrit"); if(type==="commande"&&d.telephone.replace(/\D/g,"").length<8) return;
    var cleD="pg1-env-"+cfg.id+"-"+(d.telephone.replace(/\D/g,"")||d.email||d.nom)+(type==="commande"?"-"+new Date().toISOString().slice(0,10):""), deja=false; try{ deja=!!localStorage.getItem(cleD); localStorage.setItem(cleD,"1"); }catch(x){}
    var envoi=deja?Promise.resolve(null):rpc("nouveau_contact2",{p_page:cfg.id,p_type:type,p:d});
    if(!deja){ try{ if(window.pageoPixel) window.pageoPixel(type==="commande"?"Purchase":"Lead",d); }catch(x){} }
    f._pageoDeja=deja; f._pageoType=type; f._pageoTel=d.telephone;
    f.setAttribute("data-pageo-envoye","1"); f._pageoEnvoi=envoi;
  },true);
  /* Après le code de la page : si personne ne gère l'envoi, Pagéo affiche le message de remerciement */
  window.addEventListener("submit",function(e){
    var f=e.target; if(!f||f.getAttribute("data-pageo-envoye")!=="1") return;
    if(e.defaultPrevented){ /* le code de la page a refusé : si Pagéo juge le nom et le numéro corrects, on inscrit quand même la personne */
      var errs=f.querySelectorAll(".erreur,.error,.invalid,.is-invalid,[aria-invalid=true]"); if(!(f._pgValide&&errs.length)) return;
      [].forEach.call(errs,function(x){ x.classList.remove("erreur","error","invalid","is-invalid"); x.removeAttribute("aria-invalid"); }); }
    var act=(f.getAttribute("action")||"").trim();
    if(/^(https?:|mailto:)/i.test(act)&&act.indexOf(location.host)<0) return; /* formulaire vers un autre site : on le laisse partir */
    e.preventDefault();
    var bt=f.querySelector("[type=submit],button"); if(bt){ bt.disabled=true; }
    (f._pageoEnvoi||Promise.resolve()).then(function(){ var r=f.getAttribute("data-pageo-redirection")||cfg.red; var dansFB2=/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||""), appR=/chat\.whatsapp|wa\.me|t\.me|telegram/i.test(r||""), recontact=dansFB2&&appR&&f._pageoType!=="commande"; if(recontact) r="";
      var cmdH=f._pageoType==="commande", grp=/chat\.whatsapp|t\.me|telegram|facebook\.com\/groups/i.test(r||""), e2=function(x){ return String(x||"").replace(/[&<>"]/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };
      var tt=cmdH?"Félicitations ! Ta commande a été enregistrée avec succès.":(f._pageoDeja?"Tu es déjà inscrit(e) !":(recontact?"Ton inscription est validée avec succès !":"Merci pour ton inscription !")), ic=cmdH?"🎉":(f._pageoDeja?"😊":"🎉");
      var st=cmdH?("📞 Le vendeur va te contacter"+(f._pageoTel?" au <b>"+e2(f._pageoTel)+"</b>":"")+" pour valider ta commande et organiser la livraison."):(recontact?"📲 On va te contacter très vite sur WhatsApp"+(f._pageoTel?" au <b>"+e2(f._pageoTel)+"</b>":"")+" pour rejoindre le groupe.":(f._pageoDeja?"Pas besoin de recommencer, ton inscription est déjà enregistrée.":"Ton inscription est bien enregistrée."));
      f.innerHTML='<div style="text-align:center;padding:22px 16px;font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#15112E;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.12);max-width:440px;margin:10px auto"><div style="font-size:46px;line-height:1">'+ic+'</div><p style="margin:10px 0 6px;font-size:20px;font-weight:800">'+tt+'</p><p style="margin:0 0 '+(r?"14px":"0")+';font-size:15px;line-height:1.5;color:#475569">'+st+'</p>'+
        (r?'<p style="margin:0 0 10px;font-size:14px;color:#64748B">'+(grp?"On t’emmène vers le groupe…":"On t’emmène à la suite…")+'</p><a href="'+e2(r)+'" style="display:inline-block;padding:13px 22px;border-radius:12px;background:'+(grp?"#22C55E":"#5B2BE0")+';color:#fff;font-weight:800;text-decoration:none">'+(grp?"Rejoindre le groupe":"Continuer ➜")+'</a>':"")+'</div>';
      if(r) setTimeout(function(){ if(window.pageoOuvrirApp) window.pageoOuvrirApp(r); else location.href=r; },1800); },function(){ if(bt) bt.disabled=false; alert("Petit souci de connexion, réessaie."); });
  });
  /* Le bas de page Pagéo (J'aime, bandeau) se place TOUJOURS sous la page du vendeur, quelle que soit sa mise en page */
  function piedPageo(){ var z=document.getElementById("pageo-pied"); if(z) return z; z=document.createElement("div"); z.id="pageo-pied";
    z.setAttribute("style","display:block!important;position:relative;z-index:2;width:100%;clear:both;box-sizing:border-box;padding:10px 12px 22px;margin:0;float:none");
    (document.documentElement||document.body).appendChild(z);
    var caler=function(){ try{ var b=document.body, d=Math.max(0,b.scrollHeight-b.clientHeight); z.style.marginTop=d?d+"px":"0"; }catch(e){} };
    caler(); window.addEventListener("load",caler); window.addEventListener("resize",caler); setTimeout(caler,800); setTimeout(caler,2500);
    return z; }
  if(cfg.badge&&document.body){ var bz=document.createElement("div"); bz.innerHTML=cfg.badge; piedPageo().appendChild(bz); }
  /* Boutons J'aime (option) */
  if(cfg.avis&&document.body){
    var z=document.createElement("div"); z.id="pageo-avis";
    z.style.cssText="font-family:system-ui,sans-serif;text-align:center;padding:16px 14px;margin:24px auto 12px;max-width:360px;background:#fff;color:#15112E;border-radius:18px;box-shadow:0 6px 20px rgba(0,0,0,.15)";
    var deja=false; try{ deja=!!localStorage.getItem("pageo-avis-"+cfg.id); }catch(x){}
    z.innerHTML='<p style="font-weight:700;margin:0 0 10px;font-size:16px">Cette page t’a été utile ?</p><button type="button" data-v="1" style="font:600 15px system-ui;padding:10px 18px;border-radius:999px;border:1.5px solid #E2E8F0;background:#fff;cursor:pointer;margin:0 4px">👍 J’aime</button><button type="button" data-v="0" style="font:600 15px system-ui;padding:10px 18px;border-radius:999px;border:1.5px solid #E2E8F0;background:#fff;cursor:pointer;margin:0 4px">👎</button>'+(deja?'<p style="margin:10px 0 0;color:#64748B;font-size:13px">Tu as déjà donné ton avis 👍</p>':'');
    piedPageo().insertBefore(z,piedPageo().firstChild);
    z.addEventListener("click",function(e){ var b=e.target.closest("[data-v]"); if(!b) return; var k="pageo-avis-"+cfg.id; try{ if(localStorage.getItem(k)){ z.querySelector("p").textContent="Tu as déjà donné ton avis 👍"; return; } localStorage.setItem(k,"1"); }catch(x){} c(b.getAttribute("data-v")==="1"?"likes":"dislikes"); b.style.borderColor="#22C55E"; b.textContent=b.getAttribute("data-v")==="1"?"👍 Merci !":"👎 Merci pour ton avis"; });
  }
}

var MERCI_DEFAUTS=["Merci ! Le vendeur t’appelle très vite pour confirmer ta commande.","Merci pour ta commande ! Nous t’appelons très vite pour la confirmer."];
/* Contenu envoyé avec la page par Cloudflare (absent : on le demande à la base, comme avant) */
function donneesRecues(){ if(window._donneesPage!==undefined) return window._donneesPage; var d=null; try{ var z=document.getElementById("pageo-donnees"); d=z&&JSON.parse(z.textContent); if(!d||!d.page||d.code.toLowerCase()!==decodeURIComponent(PUBLIC.code).toLowerCase()||d.slug.toLowerCase()!==decodeURIComponent(PUBLIC.slug).toLowerCase()) d=null; }catch(e){ d=null; } return window._donneesPage=d; }
/* Dessine une page visuelle. Utilisée par l'application ET par le petit programme qui affiche la page avant elle */
function dessinerPage(page){ var c=page.contenu||{}, blocs=c.blocs||[], v=document.createElement("div"); v.id="v-public";
  v.innerHTML='<div class="pg" id="pg-public" style="background-color:'+(c.fond||"#fff")+';'+(c.imgFond?"background-image:url('"+c.imgFond+"');":"")+'display:grid;gap:'+(c.espace||0)+'px;align-content:start">'+blocs.map(rendreBloc).join("")+'</div>'+badgePageo(c.badge,false,PUBLIC.code)+(montrerSouci(page)?'<p class="pub-pied"><a href="#" id="pub-signaler">Un souci avec cette page ? Dis-le-nous</a></p>':'');
  document.body.appendChild(v); blocs.forEach(function(b){ police(b.s.police); }); }
/* ---------- Rendu d'une page publique (visiteurs) ---------- */
async function afficherPagePublique(){
  clearTimeout(minH);
  ["v-accueil","v-compte","v-app"].forEach(function(v){ $(v).classList.add("cache"); });
  var P=window.Pageo, page=null;
  var recu=donneesRecues(); page=recu&&recu.page;
  if(!page){ try{ page=await P.pagePublique(PUBLIC.code,PUBLIC.slug); }catch(e){} }
  if(!page){ document.title="Page introuvable"; document.body.innerHTML='<div style="font-family:system-ui;text-align:center;padding:80px 20px"><h1>Page introuvable</h1><p>Cette page n’existe pas ou n’est plus en ligne.</p></div>'; return; }
  var vu="pageo-vu-"+page.id, src=P.source(), pc=PAYS_VISITEUR[2];
  var envoiVisite=null; if(unJour(vu)){ envoiVisite=P.compter(page.id,"visites",pc,src); }
  document.title=page.titre;
  window.PAGEO_PUBLIC={id:page.id,type:page.type,code:PUBLIC.code,premium:!!page.premium,badge:page.badge!==false,url:P.url,cle:P.cle};
  try{ var rgp=recu&&recu.reglages||await Promise.race([P.reglages(),new Promise(function(r){ setTimeout(function(){ r({}); },2500); })]); REGLAGES.badgeTexte=rgp.badge_texte||""; REGLAGES.signalement=rgp.signalement||"gratuit"; }catch(e){}
  if(page.bloquee){ document.body.innerHTML='<div style="font-family:system-ui,sans-serif;text-align:center;padding:80px 22px;max-width:520px;margin:0 auto"><div style="font-size:46px">⏳</div><h1 style="font-size:22px;margin:10px 0">Page momentanément indisponible</h1><p style="color:#555;line-height:1.5">Cette page n’est pas disponible pour le moment. Reviens un peu plus tard.</p></div>'; return; }
  if(page.type==="boutique") return afficherBoutique(page,P,{produits:recu&&recu.produits});
  if(page.mode==="html"){ var h=page.html||"";
    var cfg={url:P.url,cle:P.cle,id:page.id,red:page.redirection||"",type:page.type,avis:!!(page.contenu&&page.contenu.avis),badge:badgeVisible(page.contenu&&page.contenu.badge)?badgePageo(page.contenu&&page.contenu.badge,false,PUBLIC.code,true):""};
    if(envoiVisite) await Promise.race([envoiVisite,new Promise(function(r){ setTimeout(r,1500); })]);
    var suivi='<script>('+suiviHTML.toString()+')('+JSON.stringify(cfg)+');<'+'/script>';
    /* le code de suivi va avant le DERNIER </body> (un </body> peut aussi se trouver dans un script de la page) */
    var ib=h.toLowerCase().lastIndexOf("</body>"); h=ib>=0?h.slice(0,ib)+suivi+h.slice(ib):h+suivi;
    var antiG='<style>html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}img{max-width:100%;height:auto}video,iframe{max-width:100%}</style>';
    try{ var px=await Promise.race([window.PIXELS_PAGE||Promise.resolve(null),new Promise(function(r){ setTimeout(r,900); })]); if(px) antiG+=codePixels(px)+'<script>'+pixelEvenement.toString()+';window.pageoPixel=pixelEvenement;<'+'/script>'; }catch(x){}
    h=h.replace(/<meta[^>]+(?:property|name)=["'](?:og:|twitter:)[^>]*>/gi,"");
    h=/<head[^>]*>/i.test(h)?h.replace(/<head[^>]*>/i,function(x){ return x+antiG; }):antiG+h;
    if(!/name=["']viewport/i.test(h)){ var vp='<meta name="viewport" content="width=device-width, initial-scale=1">'; h=/<head[^>]*>/i.test(h)?h.replace(/<head[^>]*>/i,function(x){ return x+vp; }):vp+h; }
    clearTimeout(minH); document.open(); document.write(h); document.close(); return; }
  var c=page.contenu||{}, blocs=c.blocs||[];
  if(window.PAGEO_LEGER&&$("pg-public")) blocs.forEach(rendreBloc); /* déjà dessinée par le petit programme (leger-….js) : on garde la page à l'écran, on la branche seulement */
  else dessinerPage(page);
  var pg=$("pg-public"), parId={}; blocs.forEach(function(b){ parId[b.id]=b; });
  brancherFormulaires(pg,function(f){ var el=f.closest("[data-b]"); return el?parId[el.dataset.b]:null; });
  pg.addEventListener("click",function(e){
    var w=e.target.closest("[data-wa]"); if(w){ e.preventDefault(); var b=parId[w.closest("[data-b]").dataset.b]; if(unJour("pageo-wa-"+page.id)){ P.compter(page.id,"wa"); contactClic(page.id,"whatsapp",b.c.message||("Bonjour, je viens de ta page « "+page.titre+" »")); } var lienWa="https://wa.me/"+String(b.c.numero).replace(/\D/g,"")+"?text="+encodeURIComponent(b.c.message||""); setTimeout(function(){ location.href=lienWa; },180); return; }
    var vd=e.target.closest(".vid"); if(vd){
      var blocParent=vd.closest("[data-b]"), bb=blocParent&&parId[blocParent.dataset.b];
      var temUrl=vd.getAttribute("data-tem-video"), source=temUrl||(bb&&bb.c&&bb.c.lien)||"";
      var info=typeof pageoVideoEmbed==="function"?pageoVideoEmbed(source):null;
      if(info&&info.type==="iframe"){
        P.compter(page.id,"vues"); vd.innerHTML='<iframe src="'+esc(info.src)+'" title="Vidéo témoignage" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>';
      } else if(info&&info.type==="external"){ P.compter(page.id,"vues"); window.open(info.src,"_blank","noopener,noreferrer"); }
      else if(bb&&/tiktok\.com/.test(source)){ P.compter(page.id,"vues"); window.open(source,"_blank","noopener,noreferrer"); }
      return;
    }
    var av=e.target.closest("[data-avis]"); if(av){ e.preventDefault(); var k="pageo-avis-"+page.id; if(localStorage.getItem(k)){ var zz=av.parentNode; if(zz&&!zz.querySelector(".deja-avis")) zz.insertAdjacentHTML("afterend",'<p class="deja-avis" style="text-align:center;color:#64748B;font-size:13px;margin:8px 0 0">Tu as déjà donné ton avis 👍</p>'); return; } localStorage.setItem(k,"1"); P.compter(page.id,av.dataset.avis==="1"?"likes":"dislikes"); av.style.borderColor="#22C55E"; av.textContent=av.dataset.avis==="1"?"👍 Merci !":"👎 Merci pour ton avis"; return; }
    var rj=e.target.closest("[data-rejoindre]"); if(rj){ P.compter(page.id,"rejoint"); }
  });
  pg.addEventListener("play",function(e){ if(e.target&&e.target.tagName==="VIDEO"&&unJour("pageo-lect-"+page.id+"-"+(e.target.currentSrc||e.target.src||""))){ P.compter(page.id,"vues"); } },true);
  if($("pub-signaler")) $("pub-signaler").addEventListener("click",function(e){ e.preventDefault(); fenetreSouci(page); });
  pg.addEventListener("submit",async function(e){
    e.preventDefault(); var f=e.target, b=parId[f.closest("[data-b]").dataset.b], cmd=b.t==="commande"||b.t==="catalogue"||(b.t==="video"&&b.c.vendre==="oui")||(b.t==="bouton"&&b.c.formType==="commande");
    var tel=f.tel?f.tel.value.replace(/\D/g,""):"", pz=f.pays?f.pays.value:pc, ind=pays(pz)[1];
    var d={nom:(f.nom&&f.nom.value||"").trim(),telephone:tel?ind+" "+tel:"",email:f.email?f.email.value.trim():null,pays:pz,ville:f.ville?f.ville.value.trim():null,zone:f.zone?f.zone.value.trim():null,adresse:f.adresse?f.adresse.value.trim():null,produit:f.produit?f.produit.value:null,quantite:f.quantite?+f.quantite.value||1:null,message:f.message?f.message.value.trim():null};
    if(cmd){ d.montant=f.montant&&+f.montant.value?+f.montant.value:(d.produit&&prixDe(d.produit)?prixDe(d.produit)*(d.quantite||1):null); d.devise=b.c.monnaie||devisePrix(d.produit)||"FCFA"; }
    if(cmd&&b.t==="bouton"&&!d.produit) d.produit=page.titre; /* bouton sans liste de produits : on note de quelle page vient la commande */
    if(cmd&&String(d.telephone||"").replace(/\D/g,"").length<8){ if(f.tel){ f.tel.setCustomValidity("Indique ton numéro pour que le vendeur puisse te livrer."); f.tel.reportValidity(); f.tel.oninput=function(){ f.tel.setCustomValidity(""); }; } return; }
    if(!f.checkValidity()){ f.reportValidity(); return; }
    if(!d.nom&&!d.telephone&&!d.email){ return; }
    if(f.closest("[data-fen]")) f.closest(".fen-boite").scrollTop=0;
    P.compter(page.id,"clics");
    var bt=f.querySelector("button"); if(bt){ bt.disabled=true; bt.textContent="Envoi…"; }
    var cleD="pg1-env-"+page.id+"-"+((d.telephone||"").replace(/\D/g,"")||d.email||d.nom)+(cmd?"-"+new Date().toISOString().slice(0,10):""), deja=false; try{ deja=!!localStorage.getItem(cleD); }catch(x){}
    var r=deja?{error:null}:await P.envoyerFormulaire2(page.id,cmd?"commande":"inscrit",d);
    if(!r.error&&!deja){ try{ localStorage.setItem(cleD,"1"); }catch(x){} try{ if(window.pageoPixel) window.pageoPixel(cmd?"Purchase":"Lead",d); }catch(x){} }
    if(r.error){ if(/LIMITE_MOIS/.test(r.error.message)){ f.outerHTML='<div style="text-align:center;padding:10px"><p style="font-weight:700;margin:0 0 10px">Les commandes en ligne sont momentanément fermées sur cette page.</p>'+(b.c.numero?'<a class="bt" style="background:#22C55E;color:#fff" href="https://wa.me/'+String(b.c.numero).replace(/\D/g,"")+'">💬 Contacter le vendeur sur WhatsApp</a>':'')+'</div>'; return; } if(bt){ bt.disabled=false; bt.textContent=b.c.bouton||b.c.formBouton||"Commander"; } alert("Erreur, réessaie : "+r.error.message); return; }
    var red=b.c.redirection&&!/…$/.test(b.c.redirection)?b.c.redirection:"";
    var dansFB=/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||"");
    /* Bouton WhatsApp avec formulaire, sans lien de groupe : la personne est enregistrée, puis la discussion s'ouvre */
    var numB=b.t==="bouton"?String(b.c.numero||"").replace(/\D/g,""):"", ouvrirWa=function(u){ setTimeout(function(){ location.href=u; },1500); };
    if(!cmd&&b.t==="bouton"&&!/^https?:\/\//i.test(b.c.redirection||"")){
      var tb=(b.c.message||"Bonjour, je viens de ta page « "+page.titre+" ».")+(d.nom?"\n• Nom : "+d.nom:"")+(d.telephone?"\n• Téléphone : "+d.telephone:"")+(d.ville?"\n• Ville : "+d.ville:"")+(d.message?"\n• Message : "+d.message:""), uB="https://wa.me/"+numB+"?text="+encodeURIComponent(tb), okB=numB&&!dansFB;
      f.outerHTML='<div class="cmd-ok"><div class="cmd-ok-ic">✅</div><p class="cmd-ok-t">'+esc(b.c.merci||"C’est noté, merci !")+'</p>'+(okB?'<p class="cmd-ok-s">On t’emmène sur WhatsApp…</p><a class="cmd-ok-envoi" href="'+esc(uB)+'">💬 Continuer sur WhatsApp</a>':'<p class="cmd-ok-s">📲 On te contacte très vite'+(d.telephone?' au <b>'+esc(d.telephone)+'</b>':'')+'.</p>')+'</div>';
      if(okB) ouvrirWa(uB); return; }
    if(!cmd){ var grp=/chat\.whatsapp|t\.me|telegram|facebook\.com\/groups/i.test(b.c.redirection||""), redI=/^https?:\/\//i.test(b.c.redirection||"")?b.c.redirection:"";
      /* Dans le navigateur de Facebook, on n'ouvre pas une application (WhatsApp, Telegram) : le vendeur recontacte la personne */
      var appRed=/chat\.whatsapp|wa\.me|t\.me|telegram/i.test(redI); if(dansFB&&appRed){ f.outerHTML='<div class="cmd-ok"><div class="cmd-ok-ic">🎉</div><p class="cmd-ok-t">'+(deja?"Tu es déjà inscrit(e) !":"Ton inscription est validée avec succès !")+'</p><p class="cmd-ok-s">📲 On va te contacter très vite sur WhatsApp'+(d.telephone?' au <b>'+esc(d.telephone)+'</b>':'')+' pour rejoindre le groupe.</p></div>'; redI=""; }
      else {
      f.outerHTML='<div style="text-align:center;padding:8px 0"><div style="font-size:40px">'+(deja?"😊":"🎉")+'</div><p style="margin:6px 0 10px;font-weight:700">'+(deja?"Tu es déjà inscrit(e) ! Pas besoin de recommencer.":esc(b.c.merci))+'</p>'+(redI?'<p class="cmd-ok-s" data-compte>'+(grp?'On t’emmène vers le groupe…':'On t’emmène à la suite…')+'</p><a class="bt" data-rejoindre href="'+esc(redI)+'" style="background:'+b.s.accent+';color:#fff">'+(grp?'Rejoindre le groupe':'Continuer ➜')+'</a>':'')+'</div>';
      /* le lien s'ouvre tout seul (le bouton reste là en secours) */
      if(redI) setTimeout(function(){ if(window.pageoOuvrirApp) window.pageoOuvrirApp(redI); else location.href=redI; },2000); } }
    else { /* Commande : enregistrée, belle confirmation SANS quitter la page (pas de message « application externe » de Facebook) */
      var txt="Bonjour, je viens de commander sur votre page « "+page.titre+" » :\n• "+(d.produit||"")+(d.quantite&&!/×/.test(d.produit||"")?" × "+d.quantite:"")+(d.montant?"\n• Total : "+nb(d.montant)+" "+d.devise:"")+(f.photo&&f.photo.value?"\n• Photo : "+f.photo.value:"")+(d.nom?"\n• Nom : "+d.nom:"")+"\n• Téléphone : "+d.telephone+(d.ville?"\n• Ville : "+d.ville+(d.zone?" ("+d.zone+")":""):"")+(d.adresse?"\n• Adresse : "+d.adresse:"");
      var prenom=(d.nom||"").split(/\s+/)[0], numV=String(b.c.numero||"").replace(/\D/g,"");
      var perso=b.c.merci&&MERCI_DEFAUTS.indexOf(String(b.c.merci).trim())<0, versWa=numV&&b.c.destination!=="pageo"&&!/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||"");
      var recap=(d.produit?'<div class="cmd-ok-r">🛍️ '+esc(d.produit)+(d.quantite&&!/×/.test(d.produit||"")?" × "+d.quantite:"")+(d.montant?'<br><b>Total : '+nb(d.montant)+" "+esc(d.devise)+'</b>':'')+'</div>':'');
      var mot=perso?'<p class="cmd-ok-v">'+esc(b.c.merci).replace(/\n/g,"<br>")+'</p>':'';
      if(versWa){ /* Option WhatsApp : la commande est enregistrée, puis le client l'envoie au vendeur d'un toucher */
        f.outerHTML='<div class="cmd-ok"><div class="cmd-ok-ic">✅</div><p class="cmd-ok-t">Félicitations'+(prenom?" "+esc(prenom):"")+' ! Ta commande a été enregistrée avec succès.</p>'+recap+mot+
          '<p class="cmd-ok-s"><b>Dernière étape :</b> touche le bouton pour envoyer ta commande au vendeur sur WhatsApp.</p>'+
          '<a class="cmd-ok-envoi" href="https://wa.me/'+numV+'?text='+encodeURIComponent(txt)+'" target="_blank" rel="noopener">💬 Envoyer ma commande sur WhatsApp</a></div>'; if(b.t==="bouton") ouvrirWa("https://wa.me/"+numV+"?text="+encodeURIComponent(txt)); }
      else { /* Option Pagéo seulement : le vendeur recontacte le client */
        f.outerHTML='<div class="cmd-ok"><div class="cmd-ok-ic">🎉</div><p class="cmd-ok-t">Félicitations'+(prenom?" "+esc(prenom):"")+' ! Ta commande a été enregistrée avec succès.</p>'+recap+mot+
          '<p class="cmd-ok-s">📞 Le vendeur va te contacter'+(d.telephone?' au <b>'+esc(d.telephone)+'</b>':'')+' pour valider ta commande et organiser la livraison.</p></div>'; }
    }
    if(red&&cmd){ setTimeout(function(){ location.href=red; },2500); }
  });
}

/* =====================================================================
   VERSION 9 — nouveaux blocs et outils du créateur
   ===================================================================== */
window.RENDUS={};
function txtRiche(t){ return esc(t).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<i>$2</i>"); }
function avatarRond(src,nom,taille){ var t=taille||40; return '<span class="av-t" style="width:'+t+'px;height:'+t+'px">'+(src?'<img src="'+esc(src)+'" alt="">':esc(String(nom||"?").trim().slice(0,1).toUpperCase()))+'</span>'; }

/* ---------- 1. En-tête de boutique (logo, nom, bouton à droite) ---------- */
DEFS.entete={nom:"En-tête",ic:"🔝",ch:[["logo","Logo (facultatif)","image"],["texte","Nom de ta boutique ou marque","texte"],["sous","Petite phrase (facultatif)","texte"],["droite","À droite de l’en-tête","choix:aucun=Rien|whatsapp=Bouton WhatsApp|commander=Bouton « Commander »|appel=Bouton « Appeler »"],["numero","Numéro (WhatsApp ou appel)","texte"],["libBouton","Texte du bouton","texte"]],
  c:{logo:"",texte:"Elios Santé",sous:"La santé d’abord",droite:"whatsapp",numero:"+226 61 06 66 33",libBouton:"Commander"},s:{fond:"#0B6B3A",texte:"#ffffff",align:"left",padding:10,pos:"haut",accent:"#22C55E"}};
RENDUS.entete=function(b){ var c=b.c,s=b.s, centre=s.align==="center";
  var marque='<div class="et-marque" style="justify-content:'+(centre?"center":"flex-start")+'">'+(c.logo?'<img class="et-logo" src="'+esc(c.logo)+'" alt="">':'')+'<div><div style="font-weight:800;font-size:1.15em;line-height:1.1">'+esc(c.texte)+'</div>'+(c.sous?'<div style="opacity:.8;font-size:.78em">'+esc(c.sous)+'</div>':'')+'</div></div>';
  var bt=c.droite==="whatsapp"?'<a class="et-bt" data-wa href="#" style="background:#22C55E;color:#fff">💬 WhatsApp</a>':c.droite==="commander"?'<a class="et-bt" data-aller-commande href="#" style="background:'+s.accent+';color:#fff">'+esc(c.libBouton||"Commander")+'</a>':c.droite==="appel"?'<a class="et-bt" href="tel:'+esc(String(c.numero).replace(/\s/g,""))+'" style="background:#fff;color:#15112E">📞 Appeler</a>':'';
  return '<div class="et" style="justify-content:'+(centre&&!bt?"center":"space-between")+'">'+marque+bt+'</div>'; };

/* ---------- 2. Bannière superposée : image nette devant, arrière-plan flou, textes déplaçables ---------- */
DEFS.hero={nom:"Bannière pro",ic:"🌟",ch:[["image","Image principale","image"],["flou","Flou de l’arrière-plan (0 à 25)","nombre"],["tailleImg","Taille de l’image au premier plan (%)","nombre"],["voile","Assombrir l’arrière-plan (0 à 80 %)","nombre"],["hauteur","Hauteur de la bannière (px)","nombre"],["titre","Titre sur l’image","texte"],["sous","Petit texte sur l’image","texte"],["badge","Petite image en plus (facultatif)","image"]],
  c:{image:"",flou:"14",tailleImg:"78",voile:"25",hauteur:"330",titre:"Boisson gingembre-citron",sous:"Prête en 5 minutes",badge:"",pos:{img:[50,55],titre:[50,13],sous:[50,90],badge:[84,20]}},s:{padding:0,texte:"#ffffff",arrondi:0}};
RENDUS.hero=function(b){ var c=b.c, p=c.pos||{}, img=c.image, H=Math.max(160,Math.min(700,+c.hauteur||330)), fl=Math.max(0,Math.min(25,+c.flou||0)), tI=Math.max(20,Math.min(100,+c.tailleImg||78)), vo=Math.max(0,Math.min(80,+c.voile||0))/100;
  function pos(k,d){ var v=p[k]||d; return "left:"+v[0]+"%;top:"+v[1]+"%;"; }
  var fond=img?'<div class="hero-bg" style="background-image:url(\''+esc(img)+'\');filter:blur('+fl+'px)"></div>':'<div class="hero-bg" style="background:linear-gradient(135deg,#0B6B3A,#16A34A 50%,#F59E0B)"></div>';
  return '<div class="hero" style="height:'+H+'px">'+fond+'<div class="hero-voile" style="background:rgba(0,0,0,'+vo+')"></div>'+
    (img?'<img class="hero-el hero-img" data-el="img" src="'+esc(img)+'" alt="" style="'+pos("img",[50,55])+'height:'+tI+'%">':'<div class="hero-el hero-vide" data-el="img" style="'+pos("img",[50,55])+'">🥤<small>Importe ton image</small></div>')+
    (c.titre?'<div class="hero-el hero-titre" data-el="titre" style="'+pos("titre",[50,13])+'">'+esc(c.titre)+'</div>':'')+
    (c.sous?'<div class="hero-el hero-sous" data-el="sous" style="'+pos("sous",[50,90])+'">'+esc(c.sous)+'</div>':'')+
    (c.badge?'<img class="hero-el hero-badge" data-el="badge" src="'+esc(c.badge)+'" alt="" style="'+pos("badge",[84,20])+'">':'')+'</div>'; };

/* ---------- 3. Vidéo : format, coins arrondis, J'aime / Je n'aime pas ---------- */
DEFS.video={nom:"Vidéo",ic:"🎬",ch:[["lien","Lien YouTube ou TikTok","texte"],["titre","Titre (facultatif)","texte"],["format","Format de la vidéo","choix:16/9=Paysage 16:9|9/16=Vertical 9:16 (Shorts, TikTok)|1/1=Carré 1:1|4/5=Portrait 4:5"],["avis","Sous la vidéo","choix:non=Rien|oui=Boutons J’aime / Je n’aime pas"],["appel","Phrase sous la vidéo (facultatif)","texte"]],
  c:{lien:"",titre:"Regarde la préparation",format:"16/9",avis:"oui",appel:"Si cette astuce t’aide, clique sur J’aime ❤️"},s:{arrondi:16}};
RENDUS.video=function(b,T){ var c=b.c, id=ytId(c.lien), f=c.format||"16/9";
  return T(c.titre)+'<div class="vid cib" data-video style="aspect-ratio:'+f+';border-radius:'+b.s.arrondi+'px;max-width:'+(f==="9/16"?"340px":"100%")+';margin:0 auto">'+(id?'<img src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85">':'')+'<i style="position:relative">▶</i></div>'+
    (c.appel?'<p style="margin:10px 0 0;text-align:center;font-weight:700">'+esc(c.appel)+'</p>':'')+
    (c.avis==="oui"?'<div class="vid-avis"><button type="button" class="bt an-pouce" data-avis="1">👍 J’aime</button><button type="button" class="bt" data-avis="0">👎 Je n’aime pas</button></div>':''); };

/* Lecteurs vidéo pris en charge pour les témoignages. Les plateformes qui bloquent
   l'intégration restent accessibles par ouverture du lien d'origine. */
function pageoVideoEmbed(url){
  var u=String(url||"").trim(), m;
  if(!u) return null;
  if((m=u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/i))) return {src:"https://www.youtube-nocookie.com/embed/"+m[1]+"?autoplay=1&rel=0&playsinline=1",type:"iframe"};
  if((m=u.match(/vimeo\.com\/(?:video\/)?(\d+)/i))) return {src:"https://player.vimeo.com/video/"+m[1]+"?autoplay=1",type:"iframe"};
  if((m=u.match(/dailymotion\.com\/(?:video\/|embed\/video\/)([A-Za-z0-9]+)/i)) || (m=u.match(/dai\.ly\/([A-Za-z0-9]+)/i))) return {src:"https://www.dailymotion.com/embed/video/"+m[1]+"?autoplay=1",type:"iframe"};
  if(/^https?:\/\/.+\.(mp4|webm|ogg)(?:[?#].*)?$/i.test(u)) return {src:u,type:"video"};
  if(/^https?:\/\//i.test(u)) return {src:u,type:"external"};
  return null;
}

/* ---------- 4. Témoignages : texte avec photo + réponse du vendeur, vidéo, audio ---------- */
DEFS.temoignages={nom:"Témoignages",ic:"💬",ch:[["titre","Titre (facultatif)","texte"],["proNom","Ton nom (pour tes réponses)","texte"],["proPhoto","Ta photo ou ton logo (pour tes réponses)","image"],["items","Témoignages","temoins"]],
  c:{titre:"Ils l’ont essayé",proNom:"Elios Santé",proPhoto:"",items:[{type:"texte",nom:"Awa, Ouagadougou",photo:"",texte:"Je me sens plus légère le matin, merci pour l’astuce !",reponse:"Merci Awa, continue comme ça 🙏",media:""},{type:"texte",nom:"Issa, Bobo-Dioulasso",photo:"",texte:"Livraison rapide et bon suivi.",reponse:"",media:""}]},s:{}};
RENDUS.temoignages=function(b,T){ var c=b.c;
  return T(c.titre)+'<div class="tems">'+(c.items||[]).map(function(x){
    var tete='<div class="tem-t">'+avatarRond(x.photo,x.nom,38)+'<b>'+esc(x.nom||"Client")+'</b></div>', corps="";
    if(x.type==="video"){ var id=ytId(x.media), info=pageoVideoEmbed(x.media); corps=id?'<div class="vid" data-video data-tem-video="'+esc(x.media)+'" style="aspect-ratio:9/16;max-width:260px;border-radius:14px;margin:6px 0"><img src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85"><i style="position:relative">▶</i></div>':(info&&info.type==="video"?'<video src="'+esc(info.src)+'" controls playsinline style="width:100%;max-width:300px;border-radius:14px;margin:6px 0"></video>':(info?'<div class="vid" data-video data-tem-video="'+esc(x.media)+'" style="aspect-ratio:16/9;max-width:300px;border-radius:14px;margin:6px 0"><i style="position:relative">▶</i><small style="position:absolute;bottom:8px;left:8px;color:#fff">Lire le témoignage</small></div>':'<div class="tem-vide">🎥 Ajoute un lien vidéo valide ou importe un fichier</div>')); }
    else if(x.type==="audio"){ corps=x.media?'<audio src="'+esc(x.media)+'" controls style="width:100%;margin:6px 0"></audio>':'<div class="tem-vide">🎙️ Ajoute le fichier audio (note vocale)</div>'; }
    corps+=(x.texte?'<p class="tem-txt">'+txtRiche(x.texte)+'</p>':'');
    var rep=x.reponse?'<div class="tem-rep">'+avatarRond(c.proPhoto,c.proNom,28)+'<div><b>'+esc(c.proNom||"Le vendeur")+'</b> <span class="tem-badge">a répondu</span><p>'+txtRiche(x.reponse)+'</p></div></div>':'';
    return '<div class="tem2">'+tete+corps+rep+'</div>'; }).join("")+'</div>'; };

/* ---------- 5. Minuteur qui tourne vraiment ---------- */
DEFS.compte={nom:"Minuteur",ic:"⏰",ch:[["titre","Titre","texte"],["heures","Durée (heures) pour chaque visiteur","nombre"],["style","Style des chiffres","choix:cases=Cases|simple=Chiffres seuls"],["fin","Quand le temps est écoulé","texte"]],
  c:{titre:"L’offre se termine dans",heures:"24",style:"cases",fin:"⏳ L’offre est terminée"},s:{fond:"#15112E",texte:"#ffffff",align:"center",taille:16}};
RENDUS.compte=function(b,T){ var c=b.c; return T(c.titre,1.05)+'<div class="cpt2 cib '+(c.style==="simple"?"simple":"")+'" data-cpt="'+b.id+'" data-h="'+Math.max(1,+c.heures||24)+'" data-fin="'+esc(c.fin||"")+'"><div><b data-u="h">00</b><span>heures</span></div><div><b data-u="m">00</b><span>min</span></div><div><b data-u="s">00</b><span>sec</span></div></div>'; };
function tic(){ document.querySelectorAll("[data-cpt]").forEach(function(el){
  var k="pageo-cpt-"+el.dataset.cpt+"-"+el.dataset.h, debut=+(localStorage.getItem(k)||0); if(!debut){ debut=Date.now(); try{ localStorage.setItem(k,debut); }catch(e){} }
  var reste=Math.max(0,debut+(+el.dataset.h)*3600000-Date.now());
  if(!reste&&!el.dataset.ok&&el.dataset.fin){ el.dataset.ok="1"; el.innerHTML='<p style="font-weight:800;margin:0">'+esc(el.dataset.fin)+'</p>'; return; }
  var v={h:Math.floor(reste/3600000),m:Math.floor(reste/60000)%60,s:Math.floor(reste/1000)%60};
  Object.keys(v).forEach(function(u){ var e=el.querySelector('[data-u="'+u+'"]'); if(!e) return; var t=String(v[u]).padStart(2,"0"); if(e.textContent!==t){ e.textContent=t; e.classList.remove("tic"); void e.offsetWidth; e.classList.add("tic"); } }); }); }
setInterval(tic,1000);

/* ---------- 6. Preuve sociale : « Moussa de Ouagadougou vient de s’inscrire » ---------- */
DEFS.preuve={nom:"Preuve sociale",ic:"🔔",ch:[["action","Message affiché","choix:inscrire=vient de s’inscrire|commander=vient de commander|personnalise=Message personnalisé"],["perso","Message personnalisé (si choisi)","texte"],["noms","Prénoms et villes (un par ligne : Prénom, Ville)","zone"],["intervalle","Une notification toutes les … secondes","nombre"]],
  c:{action:"commander",perso:"vient de rejoindre le groupe",noms:"Moussa, Ouagadougou\nAïcha, Abidjan\nFatou, Dakar\nIbrahim, Bobo-Dioulasso\nAwa, Koudougou\nKoffi, Lomé\nMariam, Bamako",intervalle:"6"},s:{padding:0,fond:"transparent",transparent:true}};
RENDUS.preuve=function(b){ var c=b.c, act=c.action==="inscrire"?"vient de s’inscrire":c.action==="commander"?"vient de commander":(c.perso||"");
  return '<div class="preuve" data-preuve="'+encodeURIComponent(JSON.stringify({act:act,noms:lignes(c.noms),i:Math.max(3,+c.intervalle||6)}))+'"><div class="preuve-bulle" hidden></div><span class="aide preuve-info">🔔 Preuve sociale : les notifications apparaissent en bas de la page</span></div>'; };
function lancerPreuves(){ document.querySelectorAll("[data-preuve]").forEach(function(el){ if(el._lance) return; el._lance=1; var d; try{ d=JSON.parse(decodeURIComponent(el.dataset.preuve)); }catch(e){ return; } if(!d.noms.length) return;
  var i=0, bu=el.querySelector(".preuve-bulle");
  function un(){ if(!document.body.contains(el)) return; var n=d.noms[i++%d.noms.length].split(","), quand=["à l’instant","il y a 1 min","il y a 2 min","il y a 4 min"][i%4];
    bu.innerHTML='<span class="pv-ico">'+(/commander/.test(d.act)?"🛒":"✅")+'</span><span><b>'+esc(n[0].trim())+'</b>'+(n[1]?" de "+esc(n[1].trim()):"")+" "+esc(d.act)+'<br><small>'+quand+'</small></span>'; bu.hidden=false; bu.classList.remove("sort"); void bu.offsetWidth; bu.classList.add("entre");
    setTimeout(function(){ bu.classList.add("sort"); },3200); setTimeout(un,d.i*1000+500); }
  setTimeout(un,1800); }); }
setInterval(lancerPreuves,1500);

/* ---------- 7. Ingrédients déplaçables + texte enrichi ---------- */
RENDUS.ingredients=function(b,T){ var c=b.c,s=b.s; return T(c.titre)+'<div class="ingr" style="justify-content:'+(s.align==="left"?"flex-start":s.align==="right"?"flex-end":"center")+'">'+c.items.map(function(x,i){ return '<div data-it="'+i+'"><span class="r">'+(x.image?'<img src="'+x.image+'" alt="" draggable="false">':(x.em||"🌿"))+'</span>'+esc(x.nom)+'</div>'; }).join("")+'</div>'; };
RENDUS.texte=function(b){ return '<p style="margin:0;white-space:pre-line">'+txtRiche(b.c.texte)+'</p>'; };
DEFS.texte.ch=[["texte","Texte (**gras**, *italique*)","zone"]];

/* ---------- 8. Champs supplémentaires du créateur ---------- */
var _chV9=ch;
ch=function(id,lab,type,val,b){
  if(type&&type.indexOf("choix:")===0){ var o=type.slice(6).split("|").map(function(x){ return x.split("="); }); return '<div class="champ"><label for="'+id+'">'+lab+'</label><select id="'+id+'" data-c>'+o.map(function(x){ return '<option value="'+esc(x[0])+'"'+(x[0]===val?" selected":"")+'>'+esc(x[1])+'</option>'; }).join("")+'</select></div>'; }
  if(type==="temoins") return '<div class="champ large"><label>'+lab+'</label><div class="tem-ed">'+(val||[]).map(function(x,i){ return '<div class="tem-ed-l"><div class="tem-ed-h"><select data-tm="'+i+'" data-k="type"><option value="texte"'+(x.type==="texte"?" selected":"")+'>💬 Message</option><option value="video"'+(x.type==="video"?" selected":"")+'>🎥 Vidéo</option><option value="audio"'+(x.type==="audio"?" selected":"")+'>🎙️ Audio</option></select><label class="rond" title="Photo de la personne">'+(x.photo?'<img src="'+x.photo+'" alt="">':"👤")+'<input type="file" accept="image/*" data-tm-photo="'+i+'" hidden></label><button type="button" data-tm-sup="'+i+'" aria-label="Retirer">✕</button></div><input type="text" data-tm="'+i+'" data-k="nom" value="'+esc(x.nom)+'" placeholder="Nom, ville">'+(x.type!=="texte"?'<div style="display:flex;gap:6px"><input type="text" data-tm="'+i+'" data-k="media" value="'+esc(String(x.media||"").indexOf("data:")===0?"(fichier importé)":x.media||"")+'" placeholder="'+(x.type==="video"?"Lien YouTube, Vimeo, Dailymotion ou fichier":"Fichier audio")+'" style="flex:1"><label class="btn btn-sec btn-pe" style="cursor:pointer">📁<input type="file" accept="'+(x.type==="video"?"video/*":"audio/*")+'" data-tm-media="'+i+'" hidden></label></div>':'')+'<textarea data-tm="'+i+'" data-k="texte" placeholder="Ce que la personne a dit" style="min-height:56px">'+esc(x.texte)+'</textarea><input type="text" data-tm="'+i+'" data-k="reponse" value="'+esc(x.reponse)+'" placeholder="Ta réponse (facultatif)"></div>'; }).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-tm-ajout>+ Ajouter un témoignage</button></div>';
  return _chV9(id,lab,type,val,b);
};
document.addEventListener("input",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-tm]")) return; var b=bloc(ED.sel); if(!b) return; var x=b.c.items[+t.dataset.tm]; if(t.dataset.k==="media"&&t.value==="(fichier importé)") return; x[t.dataset.k]=t.value; rendreApercu(); });
document.addEventListener("change",function(e){ var t=e.target, b=bloc(ED.sel); if(!b||!t.matches) return;
  if(t.matches("select[data-tm]")){ b.c.items[+t.dataset.tm].type=t.value; rendreApercu(); rendreReglages(); return; }
  if(t.dataset.tmPhoto!=null&&t.files[0]){ var r=new FileReader(), i=+t.dataset.tmPhoto; r.onload=function(){ compresser(r.result,240).then(function(img){ b.c.items[i].photo=img; rendreApercu(); rendreReglages(); }); }; r.readAsDataURL(t.files[0]); return; }
  if(t.dataset.tmMedia!=null&&t.files[0]){ var f=t.files[0], j=+t.dataset.tmMedia; if(f.size>8*1024*1024) return toast("Fichier trop lourd (8 Mo maximum). Pour une vidéo, utilise plutôt un lien YouTube."); var r2=new FileReader(); r2.onload=function(){ b.c.items[j].media=r2.result; rendreApercu(); rendreReglages(); toast("Fichier ajouté"); }; r2.readAsDataURL(f); return; }
  if(t.id==="s-transparent"){ b.s.transparent=t.checked; rendreApercu(); }
});
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest) return; var b=bloc(ED.sel); if(!b) return;
  if(t.closest("[data-tm-ajout]")){ b.c.items.push({type:"texte",nom:"",photo:"",texte:"",reponse:"",media:""}); rendreApercu(); rendreReglages(); }
  var s=t.closest("[data-tm-sup]"); if(s){ b.c.items.splice(+s.dataset.tmSup,1); rendreApercu(); rendreReglages(); } });
/* Fond transparent + largeur des images dans les réglages */
var _rrV9=rendreReglages;
rendreReglages=function(){ _rrV9(); var b=bloc(ED.sel), R=petit()?$("reglages-mobile"):$("reglages"); if(!b||!R) return; var g=R.querySelector(".reg-grille"); if(!g) return;
  if(ONGLET_REG==="couleurs") g.insertAdjacentHTML("afterbegin",'<label class="case champ" style="align-self:end"><input type="checkbox" id="s-transparent"'+(b.s.transparent?" checked":"")+'> Pas d’arrière-plan (transparent)</label>');
  if(ONGLET_REG==="bordure"&&/banniere|hero/.test(b.t)) g.insertAdjacentHTML("afterbegin",rg("largeur","Largeur de l’image ou de la vidéo (%)",b.s.largeur||100,20,100));
};

/* ---------- 9. Glisser-déposer dans l'aperçu ---------- */
var _raV9=rendreApercu;
rendreApercu=function(){ _raV9(); };
/* (déplacement : voir version 11) */

/* ---------- 10. Bouton « Voir ma page » à côté de Publier ---------- */
(function(){ var pub=$("ed-publier"); if(!pub) return; var v=document.createElement("button"); v.className="btn btn-sec"; v.id="ed-voir"; v.textContent="👁 Voir ma page"; pub.parentNode.insertBefore(v,pub); v.addEventListener("click",function(){ var a=$("ed-agrandir"); if(a) a.click(); }); })();

/* ---------- 11. Écran « Comment commencer » plus clair ---------- */
(function(){ var z=document.querySelector(".depart-actions"); if(!z) return;
  z.className="depart-cartes";
  z.innerHTML='<button class="dep-c dep-vierge" data-depart="vide"><span class="dep-i">🎨</span><span><b>Partir d’une page vierge</b><small>Tu ajoutes tes blocs un par un, comme tu veux.</small></span><span class="dep-go">Commencer →</span></button><button class="dep-c dep-html" data-depart="html"><span class="dep-i code">&lt;/&gt;</span><span><b>Coller mon code HTML</b><small>Tu as déjà une page en code HTML ? Colle-la ici, on vérifie qu’elle s’affiche bien sur téléphone.</small></span><span class="dep-go">Coller le code →</span></button>';
  var ch2=document.querySelector('#s-depart a[href="#creer"]'); if(ch2){ ch2.className="btn btn-sec btn-pe chg-type"; ch2.innerHTML="↺ Changer de type de page"; }
})();

/* ---------- 12. Plan gratuit : 100 commandes et inscrits par mois ---------- */
var LIMITE_CONTACTS=100;
function contactsDuMois(){ if(!REEL) return 64; var m0=new Date(); m0.setDate(1); m0.setHours(0,0,0,0); return CONTACTS.filter(function(c){ return c.cree&&new Date(c.cree)>=m0; }).length; }
var _baV9=banniereAbo;
banniereAbo=function(){ _baV9(); if(etatAbo()!=="gratuit") return; var n=contactsDuMois(), z=$("banniere-abo"), ban=z.querySelector(".ban"); if(!ban) return;
  var sp=ban.querySelector("span"), pc=Math.min(100,Math.round(n/LIMITE_CONTACTS*100));
  if(n>=LIMITE_CONTACTS){ ban.className="ban rouge"; sp.innerHTML="⛔ <b>Limite gratuite atteinte : "+LIMITE_CONTACTS+" commandes et inscrits ce mois-ci.</b> Tes formulaires sont fermés jusqu’au 1er du mois prochain. Passe en Premium pour tout débloquer tout de suite."; }
  else sp.innerHTML+=' <span class="jauge-mini"><i style="width:'+pc+'%"></i></span> <b>'+n+' / '+LIMITE_CONTACTS+'</b> commandes et inscrits ce mois'+(pc>=80?" · bientôt la limite":"");
};

/* ---------- 13. Modèles enrichis avec les nouveaux blocs ---------- */
MODELES.forEach(function(m){
  if(m.id==="m1") m.blocs=["entete","hero","video","ingredients","etapes","produits","preuve","temoignages","bouton"];
  if(m.id==="m3") m.blocs=["entete","hero","produits","preuve","temoignages","commande","faq","pied"];
  if(m.id==="m4") m.blocs=["entete","hero","compte","commande","preuve","pied"];
  if(m.id==="m5") m.blocs=["entete","hero","video","texte","compte","inscription","preuve","temoignages"];
  if(m.id==="m6") m.blocs=["entete","hero","compte","inscription","preuve","pied"];
});
var _oeV9=ouvrirEditeur;
ouvrirEditeur=function(){ _oeV9.apply(null,arguments); ED.blocs.forEach(function(b){
  if(b.t==="preuve") b.c.action=ED.type==="inscription"?"inscrire":"commander";
  if(b.t==="entete") b.c.droite=ED.type==="vente"?"commander":ED.type==="inscription"?"aucun":"whatsapp";
  if(b.t==="hero"&&ED.type==="inscription"){ b.c.titre="Formation gratuite"; b.c.sous="Places limitées"; }
  if(b.t==="hero"&&ED.type==="vente"){ b.c.titre="Pack Confort digestif"; b.c.sous="Livraison partout"; }
}); rendreEditeur(); };
/* Bouton « Commander » de l'en-tête → descend au formulaire */
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("[data-aller-commande]"); if(!a) return; e.preventDefault(); var racine=a.closest(".pg"), f=racine&&racine.querySelector("form[data-commande]"); if(f) f.scrollIntoView({behavior:"smooth",block:"center"}); else toast("Ajoute un bloc « Commande » à ta page."); });

/* =====================================================================
   VERSION 10
   ===================================================================== */

/* ---------- Messages d'erreur clairs ---------- */
function msgErreur(err){
  var m=String(err&&(err.message||err.error_description||err)||"");
  if(/PAGE_SUSPENDUE/.test(m)) return "Cette page a été suspendue par Pagéo. Écris au support pour la remettre en ligne.";
  if(m==="EMAIL_ATTENDU") return "Écris ton adresse e-mail (pas ton numéro), par exemple awa@gmail.com.";
  if(m==="MDP_ATTENDU") return "Écris ton mot de passe.";
  if(/failed to fetch|networkerror|load failed|fetch/i.test(m)) return "Impossible de joindre le serveur. Vérifie ta connexion Internet. Si le problème continue, préviens le support.";
  if(/invalid login credentials/i.test(m)) return "E-mail ou mot de passe incorrect. Si tu as oublié ton mot de passe, clique sur « Mot de passe oublié ? ».";
  if(/email not confirmed/i.test(m)) return "Ton adresse e-mail n’est pas encore confirmée. Ouvre l’e-mail reçu (regarde aussi les spams) et clique sur le lien.";
  if(/already registered|already been registered|user already exists/i.test(m)) return "Cette adresse e-mail a déjà un compte. Connecte-toi, ou utilise « Mot de passe oublié ? ».";
  if(/rate limit|too many|security purposes/i.test(m)) return "Trop de demandes en peu de temps. Patiente quelques minutes, puis réessaie.";
  if(/invalid api key|apikey|no api key/i.test(m)) return "Erreur de configuration du site (clé). Préviens le support.";
  if(/token has expired|otp.*expired|invalid.*otp|token.*invalid/i.test(m)) return "Code incorrect ou expiré. Demande un nouvel e-mail.";
  if(/password should be|weak password/i.test(m)) return "Mot de passe trop faible : au moins 8 caractères, avec une lettre et un chiffre.";
  if(/signups not allowed/i.test(m)) return "Les inscriptions sont fermées pour le moment.";
  return "Erreur : "+m;
}

/* ---------- Mode démonstration visible ---------- */
document.querySelectorAll("[data-demo]").forEach(function(b){ b.classList.toggle("cache",REEL); });
if(REEL){ var pc=document.querySelector("#f-con .aide"); if(pc) pc.textContent="Connecte-toi avec ton adresse e-mail et ton mot de passe."; }

/* ---------- Écrans du compte : connexion, inscription, récupération ---------- */
var _ocV10=ongletCompte;
ongletCompte=function(o){
  _ocV10(o==="recuperation"||o==="nouveau-mdp"?"connexion":o);
  var rec=o==="recuperation", nv=o==="nouveau-mdp";
  $("f-recup").classList.toggle("cache",!rec); $("f-nouveau").classList.toggle("cache",!nv);
  if(rec||nv){ $("f-con").classList.add("cache"); $("f-ins").classList.add("cache"); }
  var ong=document.querySelector("#v-compte .onglets"); if(ong) ong.classList.toggle("cache",rec||nv);
  if(rec){ $("recup-etape1").classList.remove("cache"); $("recup-etape2").classList.add("cache"); if(!$("r-email").value) $("r-email").value=$("c-id").value; }
};
var EMAIL_RECUP="";
$("r-envoyer").addEventListener("click",async function(){
  var m=$("r-email").value.trim(); if(!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(m)){ $("r-err").textContent="Écris une adresse e-mail valide."; return; }
  $("r-err").textContent="Envoi…"; this.disabled=true;
  try{ if(REEL){ var r=await window.Pageo.motDePasseOublie(m); if(r.error) throw r.error; } EMAIL_RECUP=m; $("r-err").textContent=""; $("r-email-aff").textContent=m; $("recup-etape1").classList.add("cache"); $("recup-etape2").classList.remove("cache"); }
  catch(err){ $("r-err").textContent=msgErreur(err); }
  this.disabled=false;
});
$("r-renvoyer").addEventListener("click",async function(){ if(!EMAIL_RECUP) return; try{ if(REEL){ var r=await window.Pageo.motDePasseOublie(EMAIL_RECUP); if(r.error) throw r.error; } toast("📩 E-mail renvoyé à "+EMAIL_RECUP); }catch(err){ $("r-err2").textContent=msgErreur(err); } });
$("r-verifier").addEventListener("click",async function(){
  var c=$("r-code").value.replace(/\D/g,""); if(c.length<6){ $("r-err2").textContent="Le code a 6 chiffres."; return; }
  $("r-err2").textContent="Vérification…";
  try{ if(REEL){ var r=await window.Pageo.verifierCode(EMAIL_RECUP,c); if(r.error) throw r.error; } $("r-err2").textContent=""; location.hash="#nouveau-mdp"; }
  catch(err){ $("r-err2").textContent=msgErreur(err); }
});
$("n-ok").addEventListener("click",async function(){
  var a=$("n-mdp").value, b=$("n-mdp2").value;
  if(a.length<8||!/[a-z]/i.test(a)||!/\d/.test(a)){ $("n-err").textContent="Au moins 8 caractères, avec une lettre et un chiffre."; return; }
  if(a!==b){ $("n-err").textContent="Les deux mots de passe ne sont pas identiques."; return; }
  $("n-err").textContent="Enregistrement…";
  try{ if(REEL){ var r=await window.Pageo.changerMotDePasse(a); if(r.error) throw r.error; } $("n-err").textContent=""; $("n-mdp").value=$("n-mdp2").value=""; toast("✅ Mot de passe changé. Bienvenue !"); if(REEL) demarrerReel(); else location.hash="#tableau"; }
  catch(err){ $("n-err").textContent=/session|not authenticated|jwt/i.test(err.message||"")?"Le lien a expiré. Recommence « Mot de passe oublié ? ».":msgErreur(err); }
});
if(REEL){ window.Pageo.surRecuperation(function(){ location.hash="#nouveau-mdp"; }); }
/* Aide WhatsApp */
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("[data-aide-connexion]"); if(!a) return; e.preventDefault();
  var num=String(REGLAGES.support||"+226 61 06 66 33").replace(/\D/g,""), m=($("c-id").value||$("r-email").value||"").trim();
  window.open("https://wa.me/"+num+"?text="+encodeURIComponent("Bonjour, je n’arrive pas à me connecter à Pagéo."+(m?" Mon e-mail : "+m:"")),"_blank"); });
/* Réglages publics (numéro du support…) chargés dès l'ouverture */
if(REEL){ window.Pageo.reglages().then(function(r){ if(r.whatsapp_support) REGLAGES.support=r.whatsapp_support; if(r.lien_paiement) REGLAGES.paiement=r.lien_paiement; }).catch(function(){}); }
/* Administration : lien de mot de passe, correction d'e-mail */
document.addEventListener("click",async function(e){ var t=e.target; if(!t.closest||!REEL) return;
  var r=t.closest("[data-reset-us]"); if(r){ var res=await window.Pageo.adminEnvoyerLien(r.dataset.resetUs); toast(res.error?msgErreur(res.error):"📩 Lien envoyé à "+r.dataset.resetUs); return; }
  var m=t.closest("[data-email-us]"); if(m){ var nouv=prompt("Nouvelle adresse e-mail pour ce compte :",m.dataset.emailActuel||""); if(!nouv||nouv===m.dataset.emailActuel) return;
    var res2=await window.Pageo.adminChangerEmail(m.dataset.emailUs,nouv.trim().toLowerCase()); toast(res2.error?"Erreur : la fonction « admin-compte » n’est pas encore installée dans Supabase (voir le guide).":"✅ Adresse e-mail corrigée"); if(!res2.error){ fermerModale(); admin(); } }
});

/* ---------- Image : tous les réglages dans « Contenu » ---------- */
DEFS.image={nom:"Image",ic:"🏞️",ch:[["image","Image","image"],["regl","Taille et forme de l’image","imgcfg"],["legende","Légende (facultatif)","texte"]],c:{image:"",legende:"",forme:"originale"},s:{arrondi:14,padding:12,align:"center",largeur:100}};
DEFS.video.ch=DEFS.video.ch.concat([["regl","Taille de la vidéo","imgcfg-lite"]]);
DEFS.hero.ch=DEFS.hero.ch.concat([["regl","Coins de la bannière","imgcfg-lite"]]);
var FORMES={originale:"",carree:"1/1",ronde:"1/1",paysage:"16/9",portrait:"4/5",bandeau:"3/1"};
RENDUS.image=function(b){ var c=b.c, s=b.s, f=c.forme||"originale", ar=FORMES[f], mg=s.align==="left"?"0 auto 0 0":s.align==="right"?"0 0 0 auto":"0 auto";
  var st='width:'+(s.largeur||100)+'%;margin:'+mg+';border-radius:'+(f==="ronde"?"50%":(s.arrondi||0)+"px")+';'+(ar?'aspect-ratio:'+ar+';object-fit:cover;':'height:auto;')+'display:block';
  return '<div class="cib">'+(c.image?'<img src="'+esc(c.image)+'" alt="'+esc(c.legende)+'" style="'+st+'">':'<div style="'+st.replace("height:auto;","aspect-ratio:4/3;")+';background:#F1EFF8;display:grid;place-items:center;font-size:34px">🏞️</div>')+'</div>'+(c.legende?'<p style="margin:8px 0 0;font-size:.85em;opacity:.75">'+esc(c.legende)+'</p>':''); };
var _chV10=ch;
ch=function(id,lab,type,val,b){
  if(type==="imgcfg"||type==="imgcfg-lite"){ var s=b.s, lite=type==="imgcfg-lite";
    return '<div class="champ large"><label>'+lab+'</label><div class="img-cfg">'+rg("largeur","Taille",s.largeur||100,20,100).replace(" px</label>"," %</label>")+
      (lite?'':'<div class="champ"><label for="c-forme">Forme</label><select id="c-forme" data-c>'+[["originale","Originale"],["carree","Carrée"],["ronde","Ronde"],["paysage","Paysage 16:9"],["portrait","Portrait 4:5"],["bandeau","Bandeau large"]].map(function(x){ return '<option value="'+x[0]+'"'+((b.c.forme||"originale")===x[0]?" selected":"")+'>'+x[1]+'</option>'; }).join("")+'</select></div>')+
      rg("arrondi","Coins arrondis",s.arrondi||0,0,60)+
      (lite?'':sel("align","Position",[["left","À gauche"],["center","Au centre"],["right","À droite"]],s.align||"center")+rg("bordEp","Bordure",s.bordEp||0,0,10)+cl("bordCoul","Couleur de la bordure",s.bordCoul||"#E5E2F0")+sel("ombre","Ombre",[["aucune","Aucune"],["legere","Légère"],["forte","Forte"]],s.ombre||"aucune"))+
      '</div></div>'; }
  return _chV10(id,lab,type,val,b);
};
/* La bordure et l'ombre d'une image s'appliquent à l'image elle-même */
var _stV10=st;
st=function(s){ return _stV10(s); };
RENDUS.image=(function(base){ return function(b){ var h=base(b), s=b.s, o={aucune:"none",legere:"0 4px 14px rgba(0,0,0,.12)",forte:"0 14px 30px rgba(0,0,0,.25)"}[s.ombre||"aucune"]; return h.replace(/display:block/g,"display:block;border:"+(s.bordEp||0)+"px solid "+(s.bordCoul||"#E5E2F0")+";box-shadow:"+o); }; })(RENDUS.image);
var _rbV10=rendreBloc;
rendreBloc=function(b){ var h=_rbV10(b); if(b.t==="image"){ h=h.replace(/border:\d+px solid [^;]+;border-radius:\d+px;box-shadow:[^;]+;/,"border:0;border-radius:0;box-shadow:none;"); } return h; };

/* =====================================================================
   VERSION 11
   ===================================================================== */

/* ---------- 1. Toutes les mesures, toujours (même sans page) ---------- */
metriquesUtiles=function(){ return METRIQUES.filter(function(m){ return m[0]!=="wa"&&m[0]!=="dislikes"; }); };

/* ---------- 2. Bulle des statistiques : petit rond + traits, sans carré ---------- */
survoler=function(C,cx){
  var el=$("cc-"+C.id), z=el.querySelector(".courbe"), r=z.getBoundingClientRect(), n=C.xs.length; if(!n) return;
  var x=(cx-r.left)/r.width*C.W, i=0, best=1e9; C.xs.forEach(function(p,k){ var d=Math.abs(p-x); if(d<best){ best=d; i=k; } });
  var px=C.xs[i], rep=z.querySelector(".rep"); rep.setAttribute("x1",px); rep.setAttribute("x2",px); rep.setAttribute("visibility","visible");
  z.querySelectorAll(".pt").forEach(function(c){ var p=C.pts[c.dataset.k]&&C.pts[c.dataset.k][i]; if(!p) return; c.setAttribute("cx",p[0]); c.setAttribute("cy",p[1]); c.setAttribute("visibility","visible"); });
  var g=C.G.g[i], ms=metriquesUtiles(C), T=214, c0=T/2, n2=ms.length;
  var d1=JOURS[g.a], titre=C.G.mode==="mois"?d1.toLocaleDateString("fr-FR",{month:"short"}):d1.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}), sous=C.G.mode==="mois"?String(d1.getFullYear()):C.G.mode==="semaine"?"semaine":d1.toLocaleDateString("fr-FR",{weekday:"short"});
  var halo=' paint-order="stroke" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"';
  var s='<svg viewBox="0 0 '+T+' '+T+'" width="'+T+'" height="'+T+'"><defs><linearGradient id="br'+C.id+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0EA5E9"/><stop offset="1" stop-color="#6366F1"/></linearGradient></defs>';
  ms.forEach(function(m,k){ var ang=-Math.PI/2+k*2*Math.PI/n2, ca=Math.cos(ang), sa=Math.sin(ang), x1=c0+ca*31, y1=c0+sa*31, x2=c0+ca*54, y2=c0+sa*54, v=somme(serieR(C,m[0],g.a,g.b)), col=COULEURS[m[0]], on=C.actifs[m[0]];
    s+='<line x1="'+x1.toFixed(1)+'" y1="'+y1.toFixed(1)+'" x2="'+x2.toFixed(1)+'" y2="'+y2.toFixed(1)+'" stroke="'+col+'" stroke-width="'+(on?3:2)+'" stroke-linecap="round"/>';
    var ax=Math.abs(ca)<.3?"middle":ca>0?"start":"end", tx=c0+ca*61, ty=c0+sa*61+(sa>.3?11:sa<-.3?-7:3);
    s+='<text x="'+tx.toFixed(1)+'" y="'+ty.toFixed(1)+'" text-anchor="'+ax+'" font-size="13" font-weight="800" fill="'+col+'"'+halo+'>'+nb(v)+'</text>';
    s+='<text x="'+tx.toFixed(1)+'" y="'+(ty+11).toFixed(1)+'" text-anchor="'+ax+'" font-size="9" font-weight="700" fill="#334155"'+halo+'>'+COURTS[m[0]]+'</text>'; });
  s+='<circle cx="'+c0+'" cy="'+c0+'" r="27" fill="url(#br'+C.id+')" stroke="#fff" stroke-width="3"/>';
  s+='<text x="'+c0+'" y="'+(c0+1)+'" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">'+titre+'</text><text x="'+c0+'" y="'+(c0+12)+'" text-anchor="middle" font-size="8.5" font-weight="700" fill="#E0F2FE">'+sous+'</text></svg>';
  var bu=z.querySelector(".bulle-rad"); bu.innerHTML=s; bu.hidden=false;
  var bx=px/C.W*r.width, left=bx+8; if(left+T>r.width) left=bx-T-8; bu.style.left=Math.max(-20,left)+"px"; bu.style.top=Math.max(0,(z.clientHeight-T)/2)+"px";
};

/* ---------- 3. Écran « Créer une page » : deux carrés nets ---------- */
(function(){ var z=document.querySelector(".depart-cartes"); if(!z) return;
  z.innerHTML='<button class="dep-c dep-vierge" data-depart="vide"><span class="dep-i">🎨</span><b>Commencer à partir de zéro</b><small>Ajoute tes blocs un par un.</small><span class="dep-go">Commencer →</span></button>'+
    '<button class="dep-c dep-html" data-depart="html"><span class="dep-i code">&lt;/&gt;</span><b>Commencer à partir d’un code HTML</b><small>Colle ta page déjà prête.</small><span class="dep-go">Coller le code →</span></button>';
})();

/* ---------- 4. Images et vidéos : taille, bordure, lueur floue, support ---------- */
function fxMedia(s,rond){
  var al=s.align||"center", mg=al==="left"?"0 auto 0 0":al==="right"?"0 0 0 auto":"0 auto";
  var ombres=[], extra="", apres="", wrapExtra="", sup=s.support||"aucun";
  var o={legere:"0 4px 14px rgba(0,0,0,.12)",forte:"0 14px 30px rgba(0,0,0,.25)"}[s.ombre||"aucune"]; if(o) ombres.push(o);
  if(+s.lueur>0) ombres.push("0 0 "+s.lueur+"px "+Math.round(s.lueur/3)+"px "+(s.lueurCoul||"#8B5CF6"));
  var bord=(s.bordEp||0)+"px "+(s.bordStyle||"solid")+" "+(s.bordCoul||"#E5E2F0");
  if(sup==="cadre"){ bord="8px solid #fff;border-bottom-width:28px"; ombres.push("0 10px 24px rgba(0,0,0,.18)"); }
  if(sup==="sol"){ apres='<div class="fx-sol"></div>'; extra+="transform:translateY(-6px);"; }
  if(sup==="socle"){ apres='<div class="fx-socle"></div>'; }
  if(sup==="reflet"){ extra+="-webkit-box-reflect:below 3px linear-gradient(transparent 58%,rgba(255,255,255,.38));"; wrapExtra="margin-bottom:22%;"; }
  if(sup==="incline"){ wrapExtra="transform:rotate(-3deg);"; ombres.push("0 14px 28px rgba(0,0,0,.22)"); }
  var rad=rond?"50%":(sup==="cadre"?Math.min(+s.arrondi||0,6):(+s.arrondi||0))+"px";
  return { wrap:"width:"+(s.largeur||100)+"%;margin:"+mg+";position:relative;"+wrapExtra,
           media:"border:"+bord+";border-radius:"+rad+";box-shadow:"+(ombres.join(",")||"none")+";"+extra, apres:apres };
}
RENDUS.image=function(b){ var c=b.c, s=b.s, f=c.forme||"originale", ar=FORMES[f], fx=fxMedia(s,f==="ronde");
  var base="width:100%;display:block;box-sizing:border-box;"+(ar?"aspect-ratio:"+ar+";object-fit:"+(f==="ronde"||c.remplir==="oui"?"cover":"contain")+";background:rgba(0,0,0,.03);":"height:auto;")+fx.media;
  return '<div class="fx-w" style="'+fx.wrap+'">'+(c.image?'<img src="'+esc(c.image)+'" alt="'+esc(c.legende)+'" style="'+base+'">':'<div style="'+base.replace("height:auto;","aspect-ratio:4/3;")+'background:#F1EFF8;display:grid;place-items:center;font-size:34px">🏞️</div>')+fx.apres+'</div>'+
    (c.legende?'<p style="margin:8px 0 0;font-size:.85em;opacity:.75">'+esc(c.legende)+'</p>':''); };
RENDUS.video=function(b,T){ var c=b.c, s=b.s, id=ytId(c.lien), f=c.format||"16/9", s2=Object.assign({},s); if(!s.largeur) s2.largeur=f==="9/16"?70:100;
  var fx=fxMedia(s2,false);
  return T(c.titre)+'<div class="fx-w" style="'+fx.wrap+'"><div class="vid cib" data-video style="aspect-ratio:'+f+';box-sizing:border-box;'+fx.media+'">'+(id?'<img src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85">':'')+'<i style="position:relative">▶</i></div>'+fx.apres+'</div>'+
    (c.appel?'<p style="margin:10px 0 0;text-align:center;font-weight:700">'+esc(c.appel)+'</p>':'')+
    (c.avis==="oui"?'<div class="vid-avis"><button type="button" class="bt an-pouce" data-avis="1">👍 J’aime</button><button type="button" class="bt" data-avis="0">👎 Je n’aime pas</button></div>':''); };
DEFS.image.ch=[["image","Image","image"],["regl","Taille et effets de l’image","fx-img"],["legende","Légende (facultatif)","texte"]];
DEFS.video.s=Object.assign({},DEFS.video.s,{align:"center"});
DEFS.video.ch=DEFS.video.ch.filter(function(x){ return x[2]!=="imgcfg-lite"; }).concat([["regl","Taille et effets de la vidéo","fx-vid"]]);
var _chV11=ch;
ch=function(id,lab,type,val,b){
  if(type!=="fx-img"&&type!=="fx-vid") return _chV11(id,lab,type,val,b);
  var s=b.s, img=type==="fx-img", larg=s.largeur||(!img&&b.c.format==="9/16"?70:100);
  function t(x){ return '<div class="fx-t">'+x+'</div>'; }
  return '<div class="champ large"><label>'+lab+'</label><div class="img-cfg">'+
    t("📏 Taille et forme")+rg("largeur","Taille",larg,20,100).replace(" px</label>"," %</label>")+
    (img?'<div class="champ"><label for="c-forme">Forme</label><select id="c-forme" data-c>'+[["originale","Originale"],["carree","Carrée"],["ronde","Ronde"],["paysage","Paysage 16:9"],["portrait","Portrait 4:5"],["bandeau","Bandeau large"]].map(function(x){ return '<option value="'+x[0]+'"'+((b.c.forme||"originale")===x[0]?" selected":"")+'>'+x[1]+'</option>'; }).join("")+'</select></div>':"")+
    rg("arrondi","Coins arrondis",s.arrondi||0,0,60)+sel("align","Position",[["left","À gauche"],["center","Au centre"],["right","À droite"]],s.align||"center")+
    t("🖼️ Bordure")+rg("bordEp","Épaisseur",s.bordEp||0,0,14)+cl("bordCoul","Couleur",s.bordCoul||"#E5E2F0")+sel("bordStyle","Style",[["solid","Pleine"],["dashed","Pointillés"],["dotted","Points"],["double","Double"]],s.bordStyle||"solid")+
    t("✨ Lueur floue")+rg("lueur","Intensité",s.lueur||0,0,40)+cl("lueurCoul","Couleur de la lueur",s.lueurCoul||"#8B5CF6")+
    t("🪵 Posée sur un support")+sel("support","Support",[["aucun","Aucun"],["sol","Ombre au sol"],["cadre","Cadre photo"],["socle","Socle"],["reflet","Reflet"],["incline","Inclinée"]],s.support||"aucun")+sel("ombre","Ombre",[["aucune","Aucune"],["legere","Légère"],["forte","Forte"]],s.ombre||"aucune")+
    '</div></div>';
};
/* Les effets s'appliquent à l'image ou la vidéo elle-même, pas au cadre du bloc */
var _rbV11=rendreBloc;
rendreBloc=function(b){ var h=_rbV11(b); if(b.t==="video"||b.t==="image"){ h=h.replace(/border:\d+px solid [^;]+;border-radius:\d+px;box-shadow:[^;]+;/,"border:0;border-radius:0;box-shadow:none;"); } return h; };

/* ---------- 5. Déplacer par appui long : blocs, titres, images, vidéos, ingrédients… ---------- */
(function(){
  var ap=$("apercu"), en=null, ignorer=false, ligne=document.createElement("div"), badge=document.createElement("div");
  ligne.className="ligne-depot"; badge.className="badge-align";
  function defileur(){ var p=ap.parentNode; while(p&&p!==document.body){ var cs=getComputedStyle(p); if(/(auto|scroll)/.test(cs.overflowY)&&p.scrollHeight>p.clientHeight) return p; p=p.parentNode; } return document.scrollingElement; }
  ap.addEventListener("contextmenu",function(e){ e.preventDefault(); });
  ap.addEventListener("pointerdown",function(e){
    if(e.button>0||e.target.closest("input,select,textarea")) return;
    var bl=e.target.closest("#apercu > [data-b]"); if(!bl) return;
    var he=e.target.closest(".hero-el"), it=e.target.closest(".ingr [data-it]");
    if(en) finir();
    en={type:he?"hero":it?"ingr":"bloc",el:he||it||bl,bl:bl,b:bloc(bl.dataset.b),x:e.clientX,y:e.clientY,id:e.pointerId,tactile:e.pointerType!=="mouse",actif:false};
    if(en.tactile) en.t=setTimeout(demarrer,450);
  });
  function demarrer(){ if(!en) return; en.actif=true; en.el.classList.add("souleve"); document.body.classList.add("glisse-en-cours");
    if(navigator.vibrate) try{ navigator.vibrate(20); }catch(x){}
    if(en.type==="hero") en.zone=en.el.closest(".hero"); }
  document.addEventListener("pointermove",function(e){ if(!en||e.pointerId!==en.id) return;
    var dx=e.clientX-en.x, dy=e.clientY-en.y, dist=Math.hypot(dx,dy);
    if(!en.actif){ if(en.tactile){ if(dist>9){ clearTimeout(en.t); en=null; } return; } if(dist>6) demarrer(); else return; }
    e.preventDefault();
    var ra=ap.getBoundingClientRect();
    if(en.type==="bloc"){ en.el.style.transform="translate("+dx+"px,"+dy+"px)";
      var cible=null, avant=false; Array.prototype.forEach.call(ap.children,function(x){ if(!x.matches("[data-b]")||x===en.el) return; var r=x.getBoundingClientRect(); if(e.clientY>=r.top&&e.clientY<=r.bottom){ cible=x; avant=e.clientY<r.top+r.height/2; } });
      en.cible=cible; en.avant=avant; en.align=null;
      if(cible){ var r2=cible.getBoundingClientRect(); ligne.style.top=((avant?r2.top:r2.bottom)-ra.top-2)+"px"; if(!ligne.parentNode) ap.appendChild(ligne); if(badge.parentNode) badge.remove(); }
      else { if(ligne.parentNode) ligne.remove();
        if(Math.abs(dx)>70&&Math.abs(dx)>2.2*Math.abs(dy)){ var dep=en.b.s.align||"center"; en.align=dx<0?(dep==="right"?"center":"left"):(dep==="left"?"center":"right"); badge.textContent={left:"⬅ À gauche",center:"⬌ Au centre",right:"À droite ➡"}[en.align]; badge.style.top=(e.clientY-ra.top-46)+"px"; if(!badge.parentNode) ap.appendChild(badge); }
        else if(badge.parentNode) badge.remove(); } }
    if(en.type==="ingr"){ en.el.style.transform="translate("+dx+"px,"+dy+"px)"; var pr=null, dm=1e9;
      en.el.parentNode.querySelectorAll("[data-it]").forEach(function(x){ x.classList.remove("cible-it"); if(x===en.el) return; var r=x.getBoundingClientRect(), d=Math.hypot(e.clientX-(r.left+r.width/2),e.clientY-(r.top+r.height/2)); if(d<dm){ dm=d; pr=x; } });
      if(pr&&dm<90){ pr.classList.add("cible-it"); en.vers=+pr.dataset.it; } else en.vers=null; }
    if(en.type==="hero"&&en.zone){ var z=en.zone.getBoundingClientRect(), px=Math.max(2,Math.min(98,(e.clientX-z.left)/z.width*100)), py=Math.max(2,Math.min(98,(e.clientY-z.top)/z.height*100)); en.el.style.left=px+"%"; en.el.style.top=py+"%"; en.pos=[Math.round(px),Math.round(py)]; }
    var c=defileur(), rc=c===document.scrollingElement?{top:0,bottom:innerHeight}:c.getBoundingClientRect(); if(e.clientY<rc.top+50) c.scrollTop-=14; if(e.clientY>rc.bottom-50) c.scrollTop+=14;
  },{passive:false});
  document.addEventListener("touchmove",function(e){ if(en&&en.actif) e.preventDefault(); },{passive:false});
  function finir(){ if(!en) return; clearTimeout(en.t); var E=en; en=null;
    if(ligne.parentNode) ligne.remove(); if(badge.parentNode) badge.remove(); document.body.classList.remove("glisse-en-cours");
    E.el.classList.remove("souleve"); E.el.style.transform=""; ap.querySelectorAll(".cible-it").forEach(function(x){ x.classList.remove("cible-it"); });
    if(!E.actif) return; ignorer=true; setTimeout(function(){ ignorer=false; },300); ED.sel=E.b.id;
    if(E.type==="bloc"){ if(E.cible){ var de=ED.blocs.findIndex(function(x){ return x.id===E.b.id; }), bl=ED.blocs.splice(de,1)[0], vers=ED.blocs.findIndex(function(x){ return x.id===E.cible.dataset.b; }); ED.blocs.splice(E.avant?vers:vers+1,0,bl); toast("Bloc déplacé ✅"); }
      else if(E.align){ E.b.s.align=E.align; toast({left:"Aligné à gauche ✅",center:"Centré ✅",right:"Aligné à droite ✅"}[E.align]); } }
    if(E.type==="ingr"&&E.vers!=null){ var de2=+E.el.dataset.it, its=E.b.c.items, x=its.splice(de2,1)[0]; its.splice(E.vers,0,x); toast("Ingrédient déplacé ✅"); }
    if(E.type==="hero"&&E.pos){ E.b.c.pos=E.b.c.pos||{}; E.b.c.pos[E.el.dataset.el]=E.pos; }
    rendreEditeur();
  }
  document.addEventListener("pointerup",finir); document.addEventListener("pointercancel",finir);
  window.addEventListener("blur",finir); document.addEventListener("visibilitychange",finir);
  ap.addEventListener("click",function(e){ if(ignorer){ e.stopImmediatePropagation(); e.preventDefault(); } },true);
})();

/* =====================================================================
   VERSION 12
   ===================================================================== */

/* ---------- Messages d'erreur plus clairs ---------- */
var _msgErrV12=msgErreur;
msgErreur=function(err){
  var m=String(err&&(err.message||err.error_description||err)||"");
  if(navigator.onLine===false) return "Pas de connexion Internet. Vérifie tes données mobiles ou ton Wi-Fi, puis réessaie.";
  if(/SESSION_ABSENTE|reading 'id'|reading "id"|of null/i.test(m)) return "Connexion perdue. Vérifie ton Internet, puis réessaie. Si ça continue, déconnecte-toi et reconnecte-toi.";
  if(/jwt expired|refresh token|not authenticated|invalid jwt/i.test(m)) return "Ta session a expiré. Déconnecte-toi puis reconnecte-toi.";
  if(/duplicate key|pages_proprietaire_slug_key/i.test(m)) return "Tu as déjà une page avec ce nom. Change un peu le titre, puis réessaie.";
  if(/payload too large|exceeded the maximum|entity too large/i.test(m)) return "Une image est trop lourde. Choisis une image plus petite.";
  if(/CLES is not defined/i.test(m)) return "Erreur de chargement. Recharge la page (tire vers le bas).";
  return _msgErrV12(err);
};

/* ---------- Lien d'une page ---------- */
/* Adresse des pages publiques : séparée de l'espace vendeur quand elle est activée dans Cloudflare (PAGES_HOST) */
function originePages(){ var m=document.querySelector('meta[name="pageo-pages"]'), h=m&&m.getAttribute("content"); return h?location.protocol+"//"+h:location.origin; }
function lienPage(slug){ return originePages()+"/"+String(USER.code||"").toLowerCase()+"/"+slug; }
function copierTexte(t){
  function secours(){ var z=document.createElement("textarea"); z.value=t; z.setAttribute("readonly",""); z.style.cssText="position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(z); z.select(); z.setSelectionRange(0,t.length); var ok=false; try{ ok=document.execCommand("copy"); }catch(e){} z.remove(); toast(ok?"Lien copié ✅":t); }
  if(navigator.clipboard&&window.isSecureContext) navigator.clipboard.writeText(t).then(function(){ toast("Lien copié ✅"); },secours); else secours();
}
function waPartage(lien,titre){ return "https://wa.me/?text="+encodeURIComponent(titre+"\n👉 "+lien); }

/* Fenêtre « Ta page est en ligne » */
function pageEnLigne(lien,titre,maj){
  ouvrirModale('<div class="enligne"><div class="enligne-ic">'+(maj?"✅":"🎉")+'</div><h2>'+(maj?"Ta page est mise à jour":"Ta page est en ligne !")+'</h2><p class="aide">'+(maj?"Les changements sont visibles tout de suite. Le lien ne change pas.":"Copie ce lien et partage-le partout : Facebook, WhatsApp, TikTok…")+'</p>'+
    '<div class="lien-boite"><span id="el-lien">'+esc(lien)+'</span></div>'+
    '<div class="enligne-btns"><button class="btn btn-grad" id="el-copier">📋 Copier le lien</button><a class="btn btn-ver" target="_blank" rel="noopener" href="'+esc(waPartage(lien,titre))+'">💬 Partager sur WhatsApp</a><a class="btn btn-sec" target="_blank" rel="noopener" href="'+esc(lien)+'">👁 Voir ma page</a></div></div>');
  $("el-copier").addEventListener("click",function(){ copierTexte(lien); });
}

/* ---------- « Mes pages » : bouton Copier sur chaque page ---------- */
var _listeV12=listePages;
listePages=function(){
  _listeV12();
  document.querySelectorAll("#tb-pages tr[data-detail]").forEach(function(tr){
    var p=PAGES[+tr.dataset.detail]; if(!p||!p.slug) return; var z=tr.querySelector(".nom-page > div"); if(!z||z.querySelector(".copie-lien")) return;
    z.insertAdjacentHTML("beforeend",'<button type="button" class="copie-lien" data-copier-lien="'+esc(p.slug)+'" title="Copier le lien de la page">📋 Copier le lien</button>');
  });
};
document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("[data-copier-lien]"); if(!b) return;
  e.preventDefault(); e.stopPropagation(); if(e.stopImmediatePropagation) e.stopImmediatePropagation();
  copierTexte(lienPage(b.dataset.copierLien));
},true);

/* ---------- Détail d'une page : la bonne adresse ---------- */
var _detailV12=detail;
detail=function(i){
  _detailV12(i); var p=PAGES[i]; if(!p) return; var T=TYPES[p.type], l=lienPage(p.slug);
  $("d-info").innerHTML=T.ic+" "+T.nom+" · publiée le "+p.publie.toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})+'<br><a class="lien-detail" href="'+esc(l)+'" target="_blank" rel="noopener">'+esc(l)+'</a>';
  $("d-copier").textContent="📋 Copier le lien";
  $("d-copier").onclick=function(){ copierTexte(l); };
};

/* ---------- Nouvelle page : on repart de zéro ---------- */
var HPARTAGE={titre:"",image:""};
ED.partage={titre:"",image:""};
var _ouvrirEdV12=ouvrirEditeur;
ouvrirEditeur=function(){ ED.idEdition=null; ED.partage={titre:"",image:""}; return _ouvrirEdV12.apply(this,arguments); };
document.addEventListener("click",function(e){ var d=e.target.closest&&e.target.closest('[data-depart="html"]'); if(d){ ED.idEdition=null; HPARTAGE={titre:"",image:""}; $("h-code").value=""; $("h-titre").value=""; delete $("h-titre").dataset.touche; $("h-redir").value=""; majHTML(); setTimeout(majPartageHTML,350); } },true);

/* ---------- Écran Code HTML : bouton « Effacer le code » ---------- */
(function(){
  var imp=$("h-fichier"); if(!imp) return; var lab=imp.closest("label");
  var b=document.createElement("button"); b.type="button"; b.className="btn btn-sec btn-pe btn-effacer"; b.id="h-effacer"; b.textContent="🗑 Effacer le code";
  lab.parentNode.insertBefore(b,lab.nextSibling);
  b.addEventListener("click",function(){
    if(!$("h-code").value.trim()){ toast("Il n’y a pas de code à effacer."); return; }
    ouvrirModale('<div style="text-align:center"><div style="font-size:42px">🗑</div><h2 style="font-size:20px;margin:6px 0">Effacer tout le code ?</h2><p class="aide">Le code collé sera retiré de cet écran. Ta page déjà en ligne ne change pas tant que tu ne publies pas.</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px"><button class="btn btn-sec" id="eff-non">Annuler</button><button class="btn btn-pri" id="eff-oui" style="background:#EF4444">Oui, effacer</button></div></div>');
    $("eff-non").onclick=fermerModale;
    $("eff-oui").onclick=function(){ $("h-code").value=""; if(!ED.idEdition){ $("h-titre").value=""; delete $("h-titre").dataset.touche; } $("h-fichier").value=""; majHTML(); fermerModale(); toast("Code effacé ✅"); setTimeout(majPartageHTML,350); $("h-code").focus(); };
  });
})();

/* ---------- Image et titre de partage (Facebook, WhatsApp) ---------- */
function ytMiniature(l){ var id=ytId(l||""); return id?"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg":""; }
function imageParDefautBlocs(blocs,imgFond){
  blocs=blocs||[]; var trouve=function(f){ for(var i=0;i<blocs.length;i++){ var v=f(blocs[i]); if(v) return v; } return ""; };
  return trouve(function(b){ return b.t==="hero"&&b.c&&b.c.image; })||trouve(function(b){ return b.t==="image"&&b.c&&b.c.image; })||trouve(function(b){ return b.t==="video"&&b.c&&ytMiniature(b.c.lien); })||trouve(function(b){ return b.t==="entete"&&b.c&&b.c.logo; })||imgFond||"";
}
function imageParDefautHTML(h){
  h=h||""; var m=h.match(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i)||h.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i);
  if(m) return m[1]; var r=/<img[^>]+src=["']([^"']+)["']/gi, x; while((x=r.exec(h))){ if(/^(https?:|data:image)/i.test(x[1])) return x[1]; }
  var y=h.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i); return y?"https://i.ytimg.com/vi/"+y[1]+"/hqdefault.jpg":"";
}
async function partageFinal(reg,titre,auto){
  reg=reg||{}; var img=reg.image||"";
  if(/^data:image/.test(img)&&REEL){ img=await window.Pageo.televerserDataUrl(await compresser(img,1200)); reg.image=img; }
  return {titre:(reg.titre||"").trim()||titre, image:img||auto||"", titrePerso:(reg.titre||"").trim(), imagePerso:img};
}
var DESC_TYPE={astuce:"Découvre cette astuce 👉 clique pour voir la vidéo.",vente:"Commande maintenant, livraison rapide 👉 clique pour voir.",inscription:"Inscris-toi gratuitement 👉 clique pour rejoindre."};
function carteFB(titre,image,type){
  return '<div class="fb-carte">'+(image?'<div class="fb-img" style="background-image:url(\''+esc(image).replace(/'/g,"%27")+'\')"></div>':'<div class="fb-img vide">🖼️<small>Pas encore d’image</small></div>')+'<div class="fb-txt"><small>'+esc(location.host.toUpperCase())+'</small><b>'+esc(titre||"Titre de ta page")+'</b><span>'+esc(DESC_TYPE[type]||DESC_TYPE.astuce)+'</span></div></div>';
}
function reglerPartage(mode){
  var html=mode==="html", reg=html?HPARTAGE:ED.partage, tmp={titre:reg.titre||"",image:reg.image||""};
  var titreDef=html?($("h-titre").value.trim()||titreHTML($("h-code").value)||"Ma page"):ED.titre, imgDef=html?imageParDefautHTML($("h-code").value):imageParDefautBlocs(ED.blocs,ED.imgFond), type=html?typeCree:ED.type;
  function rendre(){
    var img=tmp.image||imgDef;
    $("pt-apercu").innerHTML=carteFB(tmp.titre||titreDef,img,type);
    $("pt-src").textContent=tmp.image?"Image choisie par toi":(imgDef?"Image de ta page (automatique)":"Aucune image trouvée dans ta page : choisis-en une.");
    $("pt-auto").hidden=!tmp.image;
  }
  ouvrirModale('<h2 class="titre-modale-pt">🖼️ Image et titre de partage</h2><p class="aide" style="margin:0 0 12px">C’est ce qui s’affiche quand tu colles le lien de ta page sur Facebook (dans les commentaires) ou sur WhatsApp.</p>'+
    '<div id="pt-apercu"></div>'+
    '<div class="champ" style="margin-top:12px"><label for="pt-titre">Titre affiché</label><input id="pt-titre" maxlength="90" placeholder="'+esc(titreDef)+'" value="'+esc(tmp.titre)+'"><small class="aide">Laisse vide pour utiliser le titre de la page.</small></div>'+
    '<div class="champ"><label>Image affichée</label><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><label class="btn btn-sec btn-pe" style="cursor:pointer">📁 Choisir une image<input type="file" id="pt-fichier" accept="image/*" hidden></label><button type="button" class="btn btn-sec btn-pe" id="pt-auto">↺ Reprendre l’image de la page</button></div><small class="aide" id="pt-src"></small><small class="aide" style="display:block;margin-top:4px">💡 Conseil : une image horizontale (format 1200 × 630) s’affiche le mieux.</small></div>'+
    '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:6px"><button class="btn btn-sec" id="pt-annuler">Annuler</button><button class="btn btn-grad" id="pt-ok">Enregistrer</button></div>'+
    '<p class="aide" style="margin:10px 0 0;font-size:12.5px">Ce réglage est enregistré avec ta page quand tu cliques sur « '+(html?"Valider et publier":"Publier")+' ».</p>');
  rendre();
  $("pt-titre").addEventListener("input",function(){ tmp.titre=this.value; rendre(); });
  $("pt-auto").addEventListener("click",function(){ tmp.image=""; rendre(); });
  $("pt-fichier").addEventListener("change",function(){ var f=this.files&&this.files[0]; if(!f) return; if(!/^image\//.test(f.type)){ toast("Choisis une image (jpg, png, webp)."); return; } var r=new FileReader(); r.onload=function(){ compresser(r.result,1200).then(function(d){ tmp.image=d; rendre(); }); }; r.readAsDataURL(f); });
  $("pt-annuler").addEventListener("click",fermerModale);
  $("pt-ok").addEventListener("click",function(){ reg.titre=tmp.titre.trim(); reg.image=tmp.image; fermerModale(); toast("Image et titre de partage enregistrés ✅"); if(html) majPartageHTML(); });
}
/* Bouton dans le créateur visuel */
(function(){ var pub=$("ed-publier"); if(!pub) return; var b=document.createElement("button"); b.className="btn btn-sec"; b.id="ed-partage"; b.type="button"; b.textContent="🖼️ Image de partage"; pub.parentNode.insertBefore(b,pub); b.addEventListener("click",function(){ reglerPartage("ed"); }); })();
/* Encadré dans l'écran Code HTML */
(function(){ var r=$("h-redir"); if(!r) return; var c=r.closest(".champ");
  c.insertAdjacentHTML("afterend",'<div class="champ" style="margin-top:12px"><label>Image et titre de partage</label><div id="h-part-mini"></div><button type="button" class="btn btn-sec btn-pe" id="h-partage" style="margin-top:8px">🖼️ Modifier l’image et le titre</button></div>');
  $("h-partage").addEventListener("click",function(){ reglerPartage("html"); });
  $("h-code").addEventListener("input",function(){ clearTimeout(window._hp); window._hp=setTimeout(majPartageHTML,500); });
  $("h-titre").addEventListener("input",function(){ clearTimeout(window._hp); window._hp=setTimeout(majPartageHTML,300); });
})();
function majPartageHTML(){ var z=$("h-part-mini"); if(!z) return; z.innerHTML=carteFB(HPARTAGE.titre||$("h-titre").value.trim()||titreHTML($("h-code").value)||"Ma page",HPARTAGE.image||imageParDefautHTML($("h-code").value),typeCree); }
var _modifV12=modifierPage;
modifierPage=function(p){ _modifV12(p); setTimeout(majPartageHTML,400); };
setTimeout(majPartageHTML,500);

/* ---------- Courbes « en fils » : fines, nettes, lisibles ---------- */
function pasJoli(x){ if(x<=1) return 1; var p=Math.pow(10,Math.floor(Math.log10(x))), f=x/p; return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p; }
function nbCourt(v){ v=Math.round(v); return v>=1e6?(Math.round(v/1e5)/10+" M").replace(".",","):v>=1e4?Math.round(v/1e3)+" k":nb(v); }
dessinerCourbe=function(C){
  var el=$("cc-"+C.id), B=bornes(C.per), a=B[0], b=B[1], ga=a, gb=b;
  if(a===b){ ga=Math.max(0,a-6); gb=Math.min(NJ-1,a+3); }
  var utiles=metriquesUtiles(C);
  Object.keys(C.actifs).forEach(function(k){ if(!utiles.some(function(m){ return m[0]===k; })) delete C.actifs[k]; });
  if(!Object.keys(C.actifs).length) C.actifs.visites=1;
  var bp=el.querySelector("[data-pp] span"); if(bp) bp.textContent=C.page<0?"Toutes mes pages":PAGES[C.page].titre;
  el.querySelector("[data-pd] span").textContent=nomPeriode(C.per);
  var tot={}; METRIQUES.forEach(function(m){ tot[m[0]]=somme(serieR(C,m[0],a,b)); });
  el.querySelector(".toggles").innerHTML=utiles.map(function(m){ return '<button class="tg" data-m="'+m[0]+'" aria-pressed="'+(!!C.actifs[m[0]])+'" style="--c:'+COULEURS[m[0]]+'"><i></i>'+m[1]+' <b>'+nb(tot[m[0]])+'</b></button>'; }).join("");
  var actifs=utiles.filter(function(m){ return C.actifs[m[0]]; }).map(function(m){ return m[0]; });
  var prec=C._prec, nouveaux=actifs.filter(function(k){ return !prec||!prec[k]; }), partis=prec?Object.keys(prec).filter(function(k){ return prec[k]&&!C.actifs[k]&&utiles.some(function(m){ return m[0]===k; }); }):[];
  var dessines=actifs.concat(partis), G=null, series={};
  dessines.forEach(function(k){ var g=grouper(serieR(C,k,ga,gb),ga); G=G||g; series[k]=g.g.map(function(x){ return x.v; }); });
  if(!G) G=grouper(serieR(C,"visites",ga,gb),ga);
  C.G=G; C.ga=ga; C.gb=gb; C.jourSeul=a===b?a:null;
  var svgEl=el.querySelector("svg"), W=Math.max(280,el.querySelector(".courbe").clientWidth||600), H=svgEl.getBoundingClientRect().height||260, pg=10, pgG=40, ph=24, pb=14;
  svgEl.setAttribute("viewBox","0 0 "+W+" "+H);
  var n=G.g.length, max=0; actifs.forEach(function(k){ max=Math.max(max,Math.max.apply(null,series[k])); }); var vide=max===0; max=pasJoli(Math.max(3,max*1.08)/3)*3;
  function points(v){ return v.map(function(y,i){ return [pgG+(n>1?i*(W-pgG-pg)/(n-1):(W-pgG-pg)/2), H-pb-(y/max)*(H-ph-pb)]; }); }
  C.xs=points(G.g.map(function(){ return 0; })).map(function(p){ return p[0]; }); C.W=W; C.H=H; C.series=series; C.pts={};
  var s='<defs>';
  dessines.forEach(function(k){ s+='<linearGradient id="ai'+C.id+k+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+COULEURS[k]+'" stop-opacity="'+(actifs.length>1?.09:.14)+'"/><stop offset="1" stop-color="'+COULEURS[k]+'" stop-opacity="0"/></linearGradient>'; });
  s+='</defs>';
  for(var q=0;q<=3;q++){ var y=(ph+(H-ph-pb)*q/3).toFixed(1); s+='<text x="'+(pgG-8)+'" y="'+(+y+4)+'" text-anchor="end" font-size="10.5" font-weight="600" fill="#94A3B8">'+nbCourt(max*(3-q)/3)+'</text>'; s+='<line x1="'+pgG+'" x2="'+(W-pg)+'" y1="'+y+'" y2="'+y+'" stroke="#94A3B8" stroke-opacity="'+(q===3?.35:.16)+'" stroke-width="1"'+(q===3?'':' stroke-dasharray="2 5"')+'/>'; }
  if(C.page>=0){ var pub=PAGES[C.page].jour-1, gi=-1; G.g.forEach(function(x,i){ if(pub>=x.a&&pub<=x.b) gi=i; });
    if(gi>=0){ var px=C.xs[gi]; s+='<line x1="'+px+'" x2="'+px+'" y1="'+(ph-6)+'" y2="'+(H-pb)+'" stroke="#6366F1" stroke-opacity=".3" stroke-dasharray="2 4"/><text x="'+Math.min(W-60,px+5)+'" y="'+(ph-9)+'" font-size="10.5" font-weight="700" fill="#6366F1">Publiée</text>'; } }
  dessines.forEach(function(k){ var pts=points(series[k]), l=lisser(pts), part=partis.indexOf(k)>=0, neuf=nouveaux.indexOf(k)>=0; if(!part) C.pts[k]=pts;
    var cl=part?"fil-out":neuf?"fil-in":"";
    if(n>1) s+='<path class="aire '+(part?"aire-out":neuf?"aire-in":"")+'" d="'+l+' L'+pts[n-1][0].toFixed(1)+","+(H-pb)+" L"+pts[0][0].toFixed(1)+","+(H-pb)+' Z" fill="url(#ai'+C.id+k+')"/>';
    s+='<path class="fil '+cl+'" pathLength="1" d="'+l+'" fill="none" stroke="'+COULEURS[k]+'" stroke-width="'+(k==="visites"?1.8:1.5)+'" stroke-linecap="round" stroke-linejoin="round"/>'; });
  var k0=actifs[0], v0=series[k0];
  if(n>2&&v0&&!vide&&Math.max.apply(null,v0)>0){ var im=v0.indexOf(Math.max.apply(null,v0)), bx=C.pts[k0][im][0], by=C.pts[k0][im][1], anc=bx>W-50?"end":bx<50?"start":"middle";
    s+='<circle cx="'+bx+'" cy="'+by+'" r="3" fill="#fff" stroke="'+COULEURS[k0]+'" stroke-width="1.5"/><text x="'+bx+'" y="'+Math.max(10,by-8)+'" text-anchor="'+anc+'" font-size="10.5" font-weight="800" fill="'+COULEURS[k0]+'" paint-order="stroke" stroke="#fff" stroke-width="3" stroke-linejoin="round">max '+nb(v0[im])+'</text>'; }
  if(C.jourSeul!=null){ var gj=-1; G.g.forEach(function(x,i){ if(C.jourSeul>=x.a&&C.jourSeul<=x.b) gj=i; }); if(gj>=0&&C.pts[k0]) s+='<circle cx="'+C.pts[k0][gj][0]+'" cy="'+C.pts[k0][gj][1]+'" r="4" fill="#FF7A1A" stroke="#fff" stroke-width="1.5"/>'; }
  if(vide) s+='<text x="'+(W/2)+'" y="'+((ph+H-pb)/2)+'" text-anchor="middle" font-size="12.5" font-weight="600" fill="#94A3B8">Pas encore de résultats sur cette période</text>';
  s+='<line class="rep" x1="0" x2="0" y1="'+(ph-4)+'" y2="'+(H-pb)+'" stroke="#0F172A" stroke-opacity=".22" stroke-width="1" visibility="hidden"/>';
  actifs.forEach(function(k){ s+='<circle class="pt" data-k="'+k+'" r="3.2" fill="#fff" stroke="'+COULEURS[k]+'" stroke-width="1.8" visibility="hidden"/>'; });
  svgEl.innerHTML=s;
  C._prec={}; actifs.forEach(function(k){ C._prec[k]=1; });
  var z=el.querySelector(".courbe"); if(!z.querySelector(".etiq")) z.insertAdjacentHTML("beforeend",'<div class="etiq" hidden></div>');
  el.querySelector(".axe").innerHTML=n?"<span>"+axeTxt(G.g[0],G.mode)+"</span>"+(n>4?"<span>"+axeTxt(G.g[Math.floor(n/2)],G.mode)+"</span>":"")+"<span>"+axeTxt(G.g[n-1],G.mode)+"</span>":"";
  if(C.surChange) C.surChange(C,tot,a,b);
};
survoler=function(C,cx){
  var el=$("cc-"+C.id), z=el.querySelector(".courbe"), r=z.getBoundingClientRect(), n=C.xs.length; if(!n) return;
  var x=(cx-r.left)/r.width*C.W, i=0, best=1e9; C.xs.forEach(function(p,k){ var d=Math.abs(p-x); if(d<best){ best=d; i=k; } });
  var px=C.xs[i], rep=z.querySelector(".rep"); rep.setAttribute("x1",px); rep.setAttribute("x2",px); rep.setAttribute("visibility","visible");
  z.querySelectorAll(".pt").forEach(function(c){ var p=C.pts[c.dataset.k]&&C.pts[c.dataset.k][i]; if(!p) return; c.setAttribute("cx",p[0]); c.setAttribute("cy",p[1]); c.setAttribute("visibility","visible"); });
  var g=C.G.g[i], d1=JOURS[g.a], titre=C.G.mode==="mois"?d1.toLocaleDateString("fr-FR",{month:"long",year:"numeric"}):C.G.mode==="semaine"?"Semaine du "+d1.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}):d1.toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"});
  var et=z.querySelector(".etiq"); if(!et) return;
  et.innerHTML='<b class="et-j">'+titre+'</b>'+metriquesUtiles(C).map(function(m){ var v=somme(serieR(C,m[0],g.a,g.b)), on=!!C.actifs[m[0]]; return '<div class="et-l'+(on?" on":"")+'"><i style="background:'+COULEURS[m[0]]+'"></i><span>'+COURTS[m[0]]+'</span><b style="color:'+(on?COULEURS[m[0]]:"inherit")+'">'+nb(v)+'</b></div>'; }).join("");
  et.hidden=false;
  var bx=px/C.W*r.width, w=et.offsetWidth, left=bx+12; if(left+w>r.width-4) left=bx-w-12; et.style.left=Math.max(4,left)+"px"; et.style.top="8px";
  var bu=z.querySelector(".bulle-rad"); if(bu) bu.hidden=true;
};
quitter=function(C){ var z=$("cc-"+C.id).querySelector(".courbe"); var et=z.querySelector(".etiq"); if(et) et.hidden=true; var bu=z.querySelector(".bulle-rad"); if(bu) bu.hidden=true; var rp=z.querySelector(".rep"); if(rp) rp.setAttribute("visibility","hidden"); z.querySelectorAll(".pt").forEach(function(c){ c.setAttribute("visibility","hidden"); }); };

/* ---------- Aperçu du code HTML : agrandir au toucher ---------- */
(function(){
  var cadre=$("h-cadre"); if(!cadre) return; var ong=cadre.parentNode.querySelector(".onglets");
  var bt=document.createElement("button"); bt.type="button"; bt.className="btn btn-pri btn-pe"; bt.id="h-agrandir"; bt.textContent="⤢ Agrandir l’aperçu";
  var barre=document.createElement("div"); barre.className="h-barre-ap"; ong.parentNode.insertBefore(barre,ong); barre.appendChild(ong); barre.appendChild(bt);
  cadre.style.position="relative";
  cadre.insertAdjacentHTML("beforeend",'<button type="button" class="h-toucher" id="h-toucher" aria-label="Agrandir l’aperçu"><span>👆 Touche pour agrandir</span></button>');
  var g=document.createElement("div"); g.className="apercu-grand"; g.id="h-grand"; g.hidden=true;
  g.innerHTML='<div class="barre-g"><button class="btn btn-pe" data-hgm="tel">📱 Téléphone</button><button class="btn btn-pe" data-hgm="ordi">💻 Ordinateur</button><button class="btn btn-pe" id="hg-fermer">✕ Réduire</button></div><div class="tel-zone" id="htel-zone"><div class="tel-reel" id="htel-reel"><iframe id="h-apercu-grand" title="Aperçu agrandi de ta page" sandbox="allow-scripts"></iframe></div></div>';
  document.body.appendChild(g);
  function ajuster(){ var t=$("htel-reel"), z=$("htel-zone"); if(t.classList.contains("ordi")){ t.style.transform="none"; z.style.width=""; z.style.height=""; return; } t.style.transform="none"; var w=t.offsetWidth, h=t.offsetHeight, k=Math.min(1,(innerHeight-96)/h,(innerWidth-24)/w); t.style.transform="scale("+k+")"; z.style.width=Math.floor(w*k)+"px"; z.style.height=Math.floor(h*k)+"px"; }
  function ouvrir(){ var src=$("h-apercu").srcdoc||""; $("h-apercu-grand").srcdoc=src; g.hidden=false; ajuster(); document.body.style.overflow="hidden"; }
  function fermer(){ g.hidden=true; document.body.style.overflow=""; $("h-apercu-grand").srcdoc=""; }
  bt.addEventListener("click",ouvrir); $("h-toucher").addEventListener("click",ouvrir); $("hg-fermer").addEventListener("click",fermer);
  g.addEventListener("click",function(e){ var m=e.target.closest("[data-hgm]"); if(m){ $("htel-reel").classList.toggle("ordi",m.dataset.hgm==="ordi"); ajuster(); } if(e.target===g) fermer(); });
  document.addEventListener("keydown",function(e){ if(e.key==="Escape"&&!g.hidden) fermer(); });
  window.addEventListener("resize",function(){ if(!g.hidden) ajuster(); });
  window.addEventListener("hashchange",function(){ if(!g.hidden) fermer(); });
})();

/* =====================================================================
   VERSION 13 — Suppression des pages + limites du plan gratuit
   ===================================================================== */
if(REGLAGES.suppGratuit===undefined) REGLAGES.suppGratuit=true;

var _msgErrV13=msgErreur;
msgErreur=function(err){
  var m=String(err&&(err.message||err.error_description||err)||"");
  if(/SUPPRESSION_PREMIUM/.test(m)) return "La suppression des pages est réservée au Premium.";
  if(/PAGE_SUPPRIMEE/.test(m)) return "Cette page a été supprimée : elle ne peut plus être remise en ligne.";
  if(/INTERDIT/.test(m)) return "Tu n’as pas le droit de faire cette action.";
  if(/LIMITE_GRATUIT/.test(m)) return "Tu as atteint la limite de pages du plan gratuit pour ce mois.";
  return _msgErrV13(err);
};

/* ---------- Ce qui compte dans le plan gratuit ---------- */
function debutMois(){ var m0=new Date(); m0.setDate(1); m0.setHours(0,0,0,0); return m0; }
function supprimeesDuMois(){ var m0=debutMois(); return PAGES.filter(function(p){ return p.supprimee&&p.type!=="boutique"&&p.publie>=m0; }).length; }
pagesActives=function(){ return PAGES.filter(function(p){ return !p.brouillon&&!p.supprimee; }); };
function pagesComptees(){ return pagesActives().length+supprimeesDuMois(); }
peutCreer=function(){ if(etatAbo()!=="gratuit") return true; return pagesComptees()<LIMITE_GRATUIT; };
/* commandes + inscrits + contacts WhatsApp du mois (pages supprimées comprises) */
contactsDuMois=function(){
  if(!REEL) return 64; var m0=debutMois();
  var c=CONTACTS.filter(function(x){ return x.cree&&new Date(x.cree)>=m0; }).length, i0=0;
  for(var i=0;i<NJ;i++){ if(JOURS[i]>=m0){ i0=i; break; } }
  var wa=0; PAGES.forEach(function(p){ if(p.s&&p.s.wa) for(var j=i0;j<NJ;j++) wa+=p.s.wa[j]||0; });
  return c+wa;
};
var _baV13=banniereAbo;
banniereAbo=function(){
  _baV13(); if(etatAbo()!=="gratuit") return;
  var z=$("banniere-abo"), n=contactsDuMois(), np=pagesComptees(), pc=Math.min(100,Math.round(n/LIMITE_CONTACTS*100));
  if(n>=LIMITE_CONTACTS) z.innerHTML='<div class="ban rouge"><span>⛔ <b>Limite gratuite atteinte : '+nb(LIMITE_CONTACTS)+' commandes, inscrits et contacts WhatsApp ce mois-ci.</b> Tes pages sont masquées jusqu’au 1er du mois prochain. Passe en Premium pour les remettre en ligne tout de suite.</span>'+boutonPayer("Passer en Premium","btn-ora")+'</div>';
  else z.innerHTML='<div class="ban info"><span>🚀 Plan gratuit : <b>'+Math.min(np,LIMITE_GRATUIT)+' / '+LIMITE_GRATUIT+' pages</b> ce mois · <span class="jauge-mini"><i style="width:'+pc+'%"></i></span> <b>'+nb(n)+' / '+nb(LIMITE_CONTACTS)+'</b> commandes, inscrits et contacts WhatsApp'+(pc>=80?" · bientôt la limite":"")+'.</span>'+boutonPayer("Passer en Premium")+'</div>';
  var la=document.querySelector(".lat-abo"); if(la) la.innerHTML='<b>Plan gratuit</b>'+Math.min(np,LIMITE_GRATUIT)+' / '+LIMITE_GRATUIT+' pages<br><a href="#abonnement" style="color:#7DD3FC;font-weight:700;text-decoration:none">Passer en Premium →</a>';
};
var _pwV13=paywall;
paywall=function(){ _pwV13(); var p=document.querySelector("#modale .paywall p.aide"); if(p) p.textContent="Le plan gratuit permet "+LIMITE_GRATUIT+" pages par mois. Une page supprimée compte jusqu’à la fin du mois. Prends ton abonnement Premium pour créer autant de pages que tu veux."; };

/* ---------- « Mes pages » : onglet « Supprimées » ---------- */
listePages=function(){
  $("tb-pages").closest("table").classList.add("tb-pages");
  var nbSup=PAGES.filter(function(p){ return p.supprimee; }).length;
  if(filtreType==="supprimees"&&!nbSup) filtreType="tous";
  $("filtre-types").innerHTML=[["tous","Toutes"],["astuce","Astuces"],["vente","Ventes"],["inscription","Inscriptions"]].concat(nbSup?[["supprimees","🗑 Supprimées ("+nbSup+")"]]:[]).map(function(t){ return '<button data-ft="'+t[0]+'" aria-pressed="'+(t[0]===filtreType)+'">'+t[1]+'</button>'; }).join("");
  var q=($("cherche-page").value||"").toLowerCase(), sup=filtreType==="supprimees";
  var l=PAGES.map(function(p,i){ return [p,i]; }).filter(function(x){ var p=x[0]; if(sup!==!!p.supprimee) return false; return (sup||filtreType==="tous"||p.type===filtreType)&&(!q||p.titre.toLowerCase().indexOf(q)>=0); }).sort(function(a,b){ return b[0].jour-a[0].jour; });
  $("tb-pages").innerHTML=l.length?l.map(function(x){ var p=x[0], T=TYPES[p.type], z=function(m){ var v=totalP(p,m); return v?nb(v):'<span class="aide">—</span>'; };
    var puce=p.supprimee?'<span class="puce p-sup">Supprimée</span>':p.brouillon?'<span class="puce p-al">Brouillon</span>':p.pause?'<span class="puce p-er" title="Mise en pause : limite du plan gratuit">En pause</span>':'<span class="puce p-ok">En ligne</span>';
    return '<tr class="ligne-page'+(p.supprimee?" ligne-sup":"")+'" data-detail="'+x[1]+'" tabindex="0"><td><div class="nom-page"><span class="ico-type" style="background:'+T.coul+'">'+T.ic+'</span><div style="min-width:0"><b>'+esc(p.titre)+'</b><small>'+T.nom+(p.supprimee&&p.supprimeLe?" · supprimée le "+p.supprimeLe.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}):"")+'</small>'+(!p.supprimee&&p.slug?'<button type="button" class="copie-lien" data-copier-lien="'+esc(p.slug)+'" title="Copier le lien de la page">📋 Copier le lien</button>':'')+'</div></div></td><td class="n">'+p.publie.toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"})+'</td><td class="n">'+z("visites")+'</td><td class="n">'+z("vues")+'</td><td class="n">'+z("clics")+'</td><td class="n">'+z("wa")+'</td><td class="n">'+z("cmd")+'</td><td class="n">'+z("insc")+'</td><td>'+puce+'</td></tr>'; }).join(""):
    '<tr><td colspan="9" class="aide" style="text-align:center;padding:20px">'+(sup?"Aucune page supprimée.":'Aucune page. <a href="#creer">Crée ta première page</a>.')+'</td></tr>';
};

/* ---------- Détail : bouton « Supprimer la page » ---------- */
(function(){ var m=$("d-modifier"); if(!m) return; var b=document.createElement("button"); b.className="btn btn-sec btn-pe btn-effacer"; b.id="d-supprimer"; b.type="button"; b.textContent="🗑 Supprimer"; m.parentNode.appendChild(b); })();
var _detailV13=detail;
detail=function(i){
  _detailV13(i); var p=PAGES[i]; if(!p) return; var sup=!!p.supprimee;
  ["d-copier","d-modifier","d-supprimer"].forEach(function(id){ var e=$(id); if(e) e.style.display=sup?"none":""; });
  if(sup){ var T=TYPES[p.type]; $("d-info").innerHTML=T.ic+" "+T.nom+" · publiée le "+p.publie.toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})+'<br><span class="info-sup">🗑 Page supprimée'+(p.supprimeLe?" le "+p.supprimeLe.toLocaleDateString("fr-FR",{day:"numeric",month:"long"}):"")+' · le lien ne fonctionne plus. Les résultats restent visibles ici.</span>'; }
  $("d-supprimer").onclick=function(){ demanderSuppression(p); };
};
function demanderSuppression(p){
  var gratuit=etatAbo()==="gratuit";
  if(gratuit&&!REGLAGES.suppGratuit&&p.type!=="boutique"){ ouvrirModale('<div style="text-align:center"><div style="font-size:42px">🔒</div><h2 style="font-size:20px;margin:6px 0">Suppression réservée au Premium</h2><p class="aide">En plan gratuit, tu peux modifier ta page, mais pas la supprimer. Passe en Premium pour gérer tes pages librement.</p><div style="margin-top:14px">'+boutonPayer("Passer en Premium")+'</div></div>'); return; }
  ouvrirModale('<div style="text-align:center"><div style="font-size:42px">🗑</div><h2 style="font-size:20px;margin:6px 0">Supprimer « '+esc(p.titre)+' » ?</h2><p class="aide" style="text-align:left;margin-top:10px">• Le lien de la page ne fonctionnera plus.<br>• Tes résultats, commandes et inscrits sont gardés : tu les retrouves dans « Mes pages » → « Supprimées ».<br>• Une page supprimée ne peut pas être remise en ligne.'+(gratuit?'<br>• <b>Plan gratuit :</b> cette page compte encore dans tes '+LIMITE_GRATUIT+' pages jusqu’à la fin du mois.':'')+'</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px"><button class="btn btn-sec" id="sup-non">Annuler</button><button class="btn btn-pri" id="sup-oui" style="background:#EF4444">Oui, supprimer</button></div></div>');
  $("sup-non").onclick=fermerModale;
  $("sup-oui").onclick=async function(){
    this.disabled=true; this.textContent="Suppression…";
    if(REEL){
      if(navigator.onLine===false){ fermerModale(); toast(msgErreur(new Error("offline"))); return; }
      try{ var r=await window.Pageo.sb.rpc("supprimer_page",{p_id:p.id}); if(r.error) throw r.error; await chargerTout(); appliquerPlan(); }
      catch(err){ fermerModale(); toast(msgErreur(err)); return; }
    } else { p.supprimee=true; p.supprimeLe=new Date(); appliquerPlan(); }
    fermerModale(); location.hash="#pages"; setTimeout(function(){ toast("Page supprimée ✅ Ses résultats restent dans « Supprimées »."); },120);
  };
}

/* ---------- Administration → Réglages : limites du plan gratuit ---------- */
var _adminV13=admin;
admin=function(){
  _adminV13(); if(ongletAdmin!=="reglages") return; var px=$("r-prix"); if(!px||$("r-limpages")) return;
  var ch=px.closest(".champ");
  ch.insertAdjacentHTML("beforebegin",'<div class="champ large regl-gratuit"><div class="fx-t">🎁 Plan gratuit</div></div>'+
    '<div class="champ"><label for="r-limpages">Pages gratuites par mois</label><input id="r-limpages" type="number" min="1" value="'+LIMITE_GRATUIT+'"><span class="aide">Une page supprimée compte jusqu’à la fin du mois.</span></div>'+
    '<div class="champ"><label for="r-limcontacts">Commandes, inscrits et contacts WhatsApp gratuits par mois</label><input id="r-limcontacts" type="number" min="1" value="'+LIMITE_CONTACTS+'"><span class="aide">Limite atteinte : les pages ne s’affichent plus jusqu’au 1er du mois.</span></div>'+
    '<div class="champ"><label for="r-suppgratuit">Suppression des pages en plan gratuit</label><select id="r-suppgratuit"><option value="oui"'+(REGLAGES.suppGratuit?" selected":"")+'>Autorisée</option><option value="non"'+(!REGLAGES.suppGratuit?" selected":"")+'>Réservée au Premium</option></select></div>');
  var ok=$("r-ok"), avant=ok.onclick;
  ok.onclick=function(e){ LIMITE_GRATUIT=Math.max(1,+$("r-limpages").value||3); LIMITE_CONTACTS=Math.max(1,+$("r-limcontacts").value||100); REGLAGES.suppGratuit=$("r-suppgratuit").value!=="non"; appliquerPlan(); banniereAbo(); if(avant) return avant.call(this,e); };
};

/* =====================================================================
   VERSION 14 — Mise à jour A
   ===================================================================== */

/* ---------- Écran Code HTML : option « Boutons J'aime » ---------- */
(function(){ var r=$("h-partage"); if(!r) return; var c=r.closest(".champ");
  c.insertAdjacentHTML("afterend",'<div class="champ" style="margin-top:12px"><label class="case-avis"><input type="checkbox" id="h-avis"> <span><b>Ajouter les boutons 👍 J’aime / 👎 en bas de ma page</b><small class="aide" style="display:block">Les avis arrivent dans tes statistiques.</small></span></label></div>');
})();
document.addEventListener("click",function(e){ var d=e.target.closest&&e.target.closest('[data-depart="html"]'); if(d&&$("h-avis")) $("h-avis").checked=false; },true);

/* ---------- Cartes de chiffres : mini-courbe + comparaison ---------- */
function miniCourbe(v,coul){
  var n=v.length; if(n<2) return ""; var mx=Math.max.apply(null,v)||1, W=100, H=26;
  var pts=v.map(function(y,i){ return (i*W/(n-1)).toFixed(1)+","+(H-2-(y/mx)*(H-4)).toFixed(1); });
  return '<svg class="mini-c" viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+pts.join(" ")+' '+W+','+H+' 0,'+H+'" fill="'+coul+'" fill-opacity=".1" stroke="none"/><polyline points="'+pts.join(" ")+'" fill="none" stroke="'+coul+'" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
function ecart(C,k,a,b){
  var l=b-a+1, pa=a-l, pb=a-1; if(pb<0) return null; pa=Math.max(0,pa);
  var avant=somme(serieR(C,k,pa,pb)), maint=somme(serieR(C,k,a,b));
  if(!avant&&!maint) return {t:"=",c:"neutre",txt:"stable"};
  if(!avant) return {t:"↑",c:"hausse",txt:"nouveau"};
  var p=Math.round((maint-avant)/avant*100); return {t:p>0?"↑":p<0?"↓":"=",c:p>0?"hausse":p<0?"baisse":"neutre",txt:(p>0?"+":"")+p+" %"};
}
function puceEcart(e){ return e?'<em class="ec '+e.c+'" title="Par rapport à la période d’avant">'+e.t+" "+e.txt+'</em>':""; }
chiffresPeriode=function(cible,C,tot,a,b){
  var ps=pagesDe(C), aVente=ps.some(function(p){return p.type!=="inscription";}), aInsc=ps.some(function(p){return p.type==="inscription";});
  var cmd=CONTACTS.filter(function(c){ return c.type==="Commande"&&ps.indexOf(c.page)>=0; });
  function carte(lib,k,val,sous){ var coul=COULEURS[k]; return '<div class="chiffre ch2" style="--cc:'+coul+'"><span>'+lib+'</span><div class="ch2-v"><b>'+val+'</b>'+puceEcart(ecart(C,k,a,b))+'</div>'+(sous?'<small>'+sous+'</small>':'')+miniCourbe(serieR(C,k,a,b),coul)+'</div>'; }
  var h=carte("Visites","visites",nb(tot.visites))+carte("Vues de la vidéo","vues",nb(tot.vues))+carte("Clics sur le bouton","clics",nb(tot.clics));
  if(aVente) h+=carte("Commandes","cmd",nb(tot.cmd),cmd.filter(function(c){return c.statut==="Confirmée"||c.statut==="Livrée";}).length+" confirmées · "+cmd.filter(function(c){return c.statut==="Non confirmée";}).length+" à confirmer");
  if(aInsc) h+=carte("Inscrits","insc",nb(tot.insc),"");
  var av=tot.likes+tot.dislikes;
  h+=carte("Avis","likes",'<span class="avis-v">👍 '+nb(tot.likes)+'<span class="avis-non">👎 '+nb(tot.dislikes)+'</span></span>',av?Math.round(tot.likes/av*100)+" % d’avis positifs":"");
  $(cible).innerHTML=h;
};

/* ---------- Grand graphique : titre, résumé à droite (ordinateur) ---------- */
var _creerCV14=creerCourbe;
creerCourbe=function(id,opt){
  var el=$("cc-"+id);
  var C=_creerCV14(id,opt);
  if(!el.querySelector(".cc-titre")){ el.insertAdjacentHTML("afterbegin",'<div class="cc-titre"><b>📈 Analyse des résultats</b><span class="cc-sous"></span></div>'); el.insertAdjacentHTML("beforeend",'<div class="cc-cote"></div>'); }
  dessinerCourbe(C); return C;
};
var _dessV14=dessinerCourbe;
dessinerCourbe=function(C){
  _dessV14(C); var el=$("cc-"+C.id); if(!el) return; var B=bornes(C.per), a=B[0], b=B[1], l=b-a+1;
  var st=el.querySelector(".cc-sous"); if(st) st.textContent=nomPeriode(C.per)+(a-l>=0||a>0?" · comparé à la période d’avant":"");
  var z=el.querySelector(".cc-cote"); if(!z) return;
  z.innerHTML='<h4>Résumé de la période</h4>'+metriquesUtiles(C).map(function(m){ var k=m[0], v=somme(serieR(C,k,a,b)); return '<div class="cote-l'+(C.actifs[k]?" on":"")+'" data-m2="'+k+'" style="--c:'+COULEURS[k]+'"><i></i><span>'+m[1]+'</span><b>'+nb(v)+'</b>'+puceEcart(ecart(C,k,a,b))+'</div>'; }).join("")+'<p class="aide" style="margin:10px 0 0;font-size:12px">Touche une ligne pour afficher sa courbe.</p>';
};
document.addEventListener("click",function(e){ var r=e.target.closest&&e.target.closest("[data-m2]"); if(!r) return; var cc=r.closest(".courbe-carte"), id=cc&&+cc.id.replace("cc-",""), C=COURBES[id]; if(!C) return; var k=r.dataset.m2; C.actifs[k]=C.actifs[k]?0:1; if(!Object.keys(C.actifs).some(function(x){ return C.actifs[x]; })) C.actifs[k]=1; dessinerCourbe(C); });

/* ---------- Mes pages : galerie des vidéos et images ---------- */
var VUE_PAGES="liste";
function mediaPage(p){
  var c=p.contenu||{}, bl=c.blocs||p.blocs||[], v=null;
  for(var i=0;i<bl.length;i++){ if(bl[i].t==="video"&&bl[i].c){ var id=ytId(bl[i].c.lien); if(id){ v="https://i.ytimg.com/vi/"+id+"/hqdefault.jpg"; break; } if(bl[i].c.lien) { v=""; break; } } }
  if(v!==null) return {video:true,img:v||(c.partage&&c.partage.image)||imageParDefautBlocs(bl,c.imgFond)};
  if(p.mode==="html"){ var h=p.html||"", yt=/(?:youtube\.com|youtu\.be)/i.test(h)||/<video/i.test(h); return {video:yt,img:(c.partage&&c.partage.image)||imageParDefautHTML(h)}; }
  return {video:false,img:(c.partage&&c.partage.image)||imageParDefautBlocs(bl,c.imgFond)};
}
function galeriePages(){
  var z=$("galerie-pages"); if(!z) return; var q=($("cherche-page").value||"").toLowerCase(), sup=filtreType==="supprimees";
  var l=PAGES.map(function(p,i){ return [p,i]; }).filter(function(x){ var p=x[0]; if(sup!==!!p.supprimee) return false; return (sup||filtreType==="tous"||p.type===filtreType)&&(!q||p.titre.toLowerCase().indexOf(q)>=0); }).sort(function(a,b){ return b[0].jour-a[0].jour; });
  z.innerHTML=l.length?l.map(function(x){ var p=x[0], T=TYPES[p.type], m=mediaPage(p);
    return '<button type="button" class="gal-carte'+(p.supprimee?" gal-sup":"")+'" data-detail="'+x[1]+'"><div class="gal-media"'+(m.img?' style="background-image:url(\''+esc(m.img).replace(/'/g,"%27")+'\')"':'')+'>'+(m.img?'':'<span class="gal-ic">'+T.ic+'</span>')+(m.video?'<span class="gal-play" aria-label="Vidéo">▶</span>':'')+'<span class="gal-type">'+T.nom.replace("Page ","")+'</span></div><div class="gal-txt"><b>'+esc(p.titre)+'</b><div class="gal-stats"><span title="Visites">👁 '+nb(totalP(p,"visites"))+'</span><span title="Vues de la vidéo">▶ '+nb(totalP(p,"vues"))+'</span><span title="J’aime">👍 '+nb(totalP(p,"likes"))+'</span><span title="Clics">🖱 '+nb(totalP(p,"clics"))+'</span></div></div></button>'; }).join(""):'<p class="aide" style="grid-column:1/-1;text-align:center;padding:20px">Aucune page ici.</p>';
}
(function(){
  var tb=$("tb-pages"); if(!tb) return; var carte=tb.closest(".carte")||tb.closest("table");
  carte.insertAdjacentHTML("beforebegin",'<div class="vue-pages" role="group" aria-label="Affichage"><button data-vuep="liste" aria-pressed="true">📋 Liste</button><button data-vuep="galerie" aria-pressed="false">🎬 Vidéos et images</button></div>');
  carte.insertAdjacentHTML("afterend",'<div class="galerie-pages" id="galerie-pages" hidden></div>');
  document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-vuep]"); if(!b) return; VUE_PAGES=b.dataset.vuep; document.querySelectorAll("[data-vuep]").forEach(function(x){ x.setAttribute("aria-pressed",x===b); }); appliquerVue(); });
  function appliquerVue(){ var g=VUE_PAGES==="galerie"; carte.style.display=g?"none":""; $("galerie-pages").hidden=!g; if(g) galeriePages(); }
  var _lpV14=listePages; listePages=function(){ _lpV14(); appliquerVue(); };
})();

/* ---------- Créateur : cadre des blocs ---------- */
var _rregV14=rendreReglages;
rendreReglages=function(){
  _rregV14.apply(this,arguments); if(ONGLET_REG!=="bordure") return;
  var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b) return;
  var sans=!+b.s.marge&&!+b.s.arrondi&&b.s.ombre==="aucune"&&!+b.s.bordEp;
  [(petit()?$("reglages-mobile"):$("reglages")).querySelector(".reg-grille")].filter(Boolean).forEach(function(g){
    g.insertAdjacentHTML("afterbegin",'<div class="champ large"><label>Cadre du bloc</label><div class="choix-cadre"><button type="button" data-cadre-bloc="avec" aria-pressed="'+!sans+'">🧩 Avec cadre</button><button type="button" data-cadre-bloc="sans" aria-pressed="'+sans+'">▭ Sans cadre (collé au fond)</button></div></div>');
  });
};
document.addEventListener("click",function(e){ var x=e.target.closest&&e.target.closest("[data-cadre-bloc]"); if(!x) return; var b=ED.blocs.filter(function(y){ return y.id===ED.sel; })[0]; if(!b) return;
  if(x.dataset.cadreBloc==="sans"){ b.s.marge=0; b.s.arrondi=0; b.s.ombre="aucune"; b.s.bordEp=0; } else { b.s.marge=10; b.s.arrondi=16; b.s.ombre="legere"; }
  rendreEditeur(); toast(x.dataset.cadreBloc==="sans"?"Bloc sans cadre ✅":"Bloc avec cadre ✅"); });

/* ---------- Créateur sur téléphone : l'aperçu reste visible pendant les réglages ---------- */
(function(){
  var f=$("feuille-reg"); if(!f) return;
  function maj(){ var ouvert=!f.hidden&&petit()&&location.hash==="#editeur"; document.body.classList.toggle("reg-mobile",ouvert); }
  new MutationObserver(maj).observe(f,{attributes:true,attributeFilter:["hidden"]});
  window.addEventListener("hashchange",maj);
  var _ofV14=ouvrirFeuille;
  ouvrirFeuille=function(){ _ofV14.apply(this,arguments); maj();
    if(document.body.classList.contains("reg-mobile")){ var c=document.querySelector("#s-editeur .ed-centre"); if(c){ var haut=document.querySelector(".barre-haut"); var dec=(haut?haut.getBoundingClientRect().height:56)+4; var y=c.parentNode.getBoundingClientRect().top+scrollY-dec; if(Math.abs(scrollY-y)>8) window.scrollTo({top:y,behavior:"smooth"}); } setTimeout(voirBloc,350); } };
})();

/* =====================================================================
   VERSION 15 — Mise à jour B1
   ===================================================================== */
function choixBadgeMemo(){ try{ return localStorage.getItem("pageo-badge")==="non"; }catch(e){ return false; } }
function memoriserBadge(non){ try{ localStorage.setItem("pageo-badge",non?"non":"oui"); }catch(e){} }
var HBADGE={masquer:choixBadgeMemo()};
ED.badge={masquer:choixBadgeMemo()};
var BADGE_TEXTE="Tu es e-commerçant, formateur ou entrepreneur web ? Crée ta page comme celle-ci avec Pagéo.";
function estPremiumMoi(){ return typeof etatAbo==="function"&&etatAbo()!=="gratuit"; }

/* ---------- 1. Vidéos : miniature + petit bouton ▶ ---------- */
function estFichierVideo(u){ return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(u||"")); }
var _rvV15=RENDUS.video;
RENDUS.video=function(b,T){
  var c=b.c; if(!estFichierVideo(c.lien)) return _rvV15(b,T);
  var s=b.s, f=c.format||"16/9", s2=Object.assign({},s); if(!s.largeur) s2.largeur=f==="9/16"?70:100; var fx=fxMedia(s2,false);
  return T(c.titre)+'<div class="fx-w" style="'+fx.wrap+'"><div class="vid vid-f cib" data-vfichier="'+esc(c.lien)+'" style="aspect-ratio:'+f+';box-sizing:border-box;'+fx.media+'"><video src="'+esc(vidQ(c.lien))+'#t=0.5" preload="metadata" muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video><i style="position:relative">▶</i></div>'+fx.apres+'</div>'+
    (c.appel?'<p style="margin:10px 0 0;text-align:center;font-weight:700">'+esc(c.appel)+'</p>':'')+
    (c.avis==="oui"?'<div class="vid-avis"><button type="button" class="bt an-pouce" data-avis="1">👍 J’aime</button><button type="button" class="bt" data-avis="0">👎 Je n’aime pas</button></div>':'');
};
document.addEventListener("click",function(e){
  var v=e.target.closest&&e.target.closest("[data-vfichier]"); if(!v||v.querySelector("video[controls]")) return;
  e.preventDefault(); e.stopPropagation();
  v.innerHTML='<video src="'+esc(vidQ(v.dataset.vfichier))+'" controls autoplay playsinline style="position:absolute;inset:0;width:100%;height:100%;background:#000"></video>';
},true);
/* Importer une vidéo depuis le téléphone ou l'ordinateur */
var _chV15=ch;
ch=function(id,lab,type,val,b){
  var h=_chV15(id,lab,type,val,b);
  if(b&&b.t==="video"&&id==="c-lien") h+='<div class="champ large"><label class="btn btn-sec btn-pe" style="cursor:pointer;width:fit-content">📁 Importer une vidéo (mp4, 50 Mo max)<input type="file" accept="video/mp4,video/webm,video/quicktime" data-import-video hidden></label><small class="aide">Ou colle un lien YouTube / TikTok au-dessus.</small></div>';
  return h;
};
async function envoyerVideo(fichier,dossier){
  if(fichier.size>50*1024*1024) throw new Error("VIDEO_TROP_LOURDE");
  if(!REEL) return URL.createObjectURL(fichier);
  return window.Pageo.televerserFichier(fichier,dossier||"videos");
}
document.addEventListener("change",async function(e){
  var inp=e.target; if(!inp.matches||!inp.matches("[data-import-video]")) return; var f=inp.files&&inp.files[0]; if(!f) return;
  var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b) return;
  toast("Envoi de la vidéo… garde la page ouverte");
  try{ b.c.lien=await envoyerVideo(f,"videos"); rendreEditeur(); toast("Vidéo importée ✅"); }
  catch(err){ toast(/VIDEO_TROP_LOURDE/.test(String(err.message))?"Vidéo trop lourde (50 Mo maximum). Raccourcis-la ou mets-la sur YouTube.":msgErreur(err)); }
});

/* ---------- 2. Vidéo publicitaire de Pagéo ---------- */
var _monterPubV15=monterPub;
monterPub=function(el){
  var src=REGLAGES.video||"", yt=ytId(src);
  if(!src) return _monterPubV15(el);
  var visiteur=el.dataset.pub==="visiteur";
  el.classList.add("pub2");
  el.innerHTML='<div class="pub-ecran pub-169">'+(yt?'<iframe data-yt src="https://www.youtube.com/embed/'+yt+'?autoplay=1&mute=1&playsinline=1&enablejsapi=1&controls=0&rel=0&modestbranding=1&loop=1&playlist='+yt+'" allow="autoplay;encrypted-media;fullscreen" title="Vidéo de présentation de Pagéo"></iframe>':'<video muted playsinline preload="metadata" src="'+esc(src)+'"></video>')+
    '<button type="button" class="pub-indice" data-pub-son aria-label="Activer le son"><span class="pub-main">👆</span><span class="pub-ind-txt">Touche pour le son 🔊</span></button><button type="button" class="pub-son-bt" data-pub-coupe hidden aria-label="Couper le son">🔊</button></div>'+
    '<div class="pub-bas"><span>'+(visiteur?"Découvre Pagéo":"À la une")+'</span><div class="barre"><i></i></div></div>';
  var v=el.querySelector("video"), ifr=el.querySelector("iframe"), barre=el.querySelector(".barre i"), ind=el.querySelector("[data-pub-son]"), coupe=el.querySelector("[data-pub-coupe]"), tm=null, sonActif=false;
  function yt(cmd){ try{ ifr.contentWindow.postMessage(JSON.stringify({event:"command",func:cmd,args:[]}),"*"); }catch(x){} }
  function jouer(){ if(v){ var p=v.play(); if(p&&p.catch) p.catch(function(){}); } else yt("playVideo"); }
  function pause(){ if(v) v.pause(); else yt("pauseVideo"); }
  function son(on){ sonActif=on; if(v){ v.muted=!on; if(on) jouer(); } else { yt(on?"unMute":"mute"); if(on) yt("playVideo"); } ind.hidden=on; coupe.hidden=!on; coupe.textContent=on?"🔊":"🔇"; }
  ind.addEventListener("click",function(e){ e.stopPropagation(); son(true); });
  coupe.addEventListener("click",function(e){ e.stopPropagation(); son(!sonActif); coupe.hidden=false; ind.hidden=true; });
  if(v){
    /* Vidéo illisible (format non pris en charge, lien cassé) : on remet les diapositives */
    v.addEventListener("error",function(){ var sv=REGLAGES.video; REGLAGES.video=""; el.classList.remove("pub2"); _monterPubV15(el); REGLAGES.video=sv; if(USER&&USER.admin&&!window._pubErr){ window._pubErr=1; toast("⚠️ La vidéo publicitaire ne peut pas être lue. Utilise un fichier .mp4 (H.264) ou un lien YouTube."); } });
    v.addEventListener("timeupdate",function(){ if(v.duration) barre.style.width=(v.currentTime/v.duration*100)+"%"; });
    v.addEventListener("ended",function(){ clearTimeout(tm); tm=setTimeout(function(){ v.currentTime=0; jouer(); },4000); });
    v.addEventListener("click",function(){ son(!sonActif); });
  } else barre.style.width="100%";
  /* Démarre quand la vidéo est visible, se met en pause quand elle sort de l'écran */
  if("IntersectionObserver" in window){ new IntersectionObserver(function(en){ en.forEach(function(x){ if(x.isIntersecting&&x.intersectionRatio>=.45) jouer(); else pause(); }); },{threshold:[0,.45,1]}).observe(el); }
  else jouer();
};

/* ---------- 3. Notifications : vraies inscriptions et commandes ---------- */
DEFS.preuve.ch=[["action","Ce qui est montré","choix:auto=Inscriptions et commandes|inscrire=Seulement les inscriptions|commander=Seulement les commandes"]];
DEFS.preuve.c.action="auto";
RENDUS.preuve=function(b){
  var ac=/^(inscrire|commander)$/.test(b.c.action)?b.c.action:"auto";
  return '<div class="preuve" data-preuve2="'+ac+'"><div class="preuve-bulle" hidden></div><span class="aide preuve-info">🔔 Sur ta page en ligne : les <b>vraies</b> inscriptions et commandes (prénom + ville), sans jamais montrer le téléphone.</span></div>';
};
function ilYaPreuve(d){ var m=Math.max(1,Math.round((Date.now()-new Date(d))/60000)); return m<60?"il y a "+m+" min":m<1440?"il y a "+Math.round(m/60)+" h":"il y a "+Math.round(m/1440)+" j"; }
function bullePreuve(bu,ico,html){ bu.innerHTML='<span class="pv-ico">'+ico+'</span><span>'+html+'</span>'; bu.hidden=false; bu.classList.remove("sort","entre"); void bu.offsetWidth; bu.classList.add("entre"); setTimeout(function(){ bu.classList.add("sort"); },4200); }
function lancerPreuves2(){
  document.querySelectorAll("[data-preuve2]").forEach(function(el){
    if(el._lance) return; el._lance=1; var bu=el.querySelector(".preuve-bulle"), filtre=el.dataset.preuve2, pub=window.PAGEO_PUBLIC&&el.closest("#pg-public");
    if(!pub){ /* aperçu du créateur : un exemple */ setTimeout(function(){ if(document.body.contains(el)) bullePreuve(bu,filtre==="commander"?"🛒":"✅","<b>Exemple :</b> Awa de Bobo-Dioulasso "+(filtre==="commander"?"vient de commander":"vient de s’inscrire")+"<br><small>Sur ta page : tes vrais clients</small>"); },1500); return; }
    var P=window.PAGEO_PUBLIC;
    fetch(P.url+"/rest/v1/rpc/preuves_page",{method:"POST",headers:{apikey:P.cle,"Content-Type":"application/json"},body:JSON.stringify({p_page:P.id})}).then(function(r){ return r.ok?r.json():null; }).then(function(d){
      if(!d) return; var liste=(d.liste||[]).filter(function(x){ return filtre==="auto"||(filtre==="commander")===(x.type==="commande"); });
      var file=[];
      var nbSem=+d.semaine||0; if(nbSem>=3) file.push(function(){ bullePreuve(bu,"🔥","<b>"+nbSem+" personnes</b> "+(filtre==="commander"?"ont commandé":filtre==="inscrire"?"se sont inscrites":"nous ont rejoints")+" cette semaine"); });
      liste.forEach(function(x){ var pn=String(x.prenom||"").trim(); if(!pn||/^client$/i.test(pn)) pn="Quelqu’un"; pn=pn.charAt(0).toUpperCase()+pn.slice(1).toLowerCase();
        file.push(function(){ bullePreuve(bu,x.type==="commande"?"🛒":"✅","<b>"+esc(pn)+"</b>"+(x.ville?" de "+esc(x.ville):"")+" "+(x.type==="commande"?"vient de commander":"vient de s’inscrire")+"<br><small>"+ilYaPreuve(x.cree_le)+"</small>"); }); });
      if(!file.length) return; var n=0;
      function suite(){ if(n>=Math.min(4,file.length)||!document.body.contains(el)) return; file[n++](); setTimeout(suite,45000+Math.random()*45000); }
      setTimeout(suite,20000);
    }).catch(function(){});
  });
}
setInterval(lancerPreuves2,1500);

/* ---------- 4. Badge « Créé avec Pagéo » ---------- */
function badgeVisible(bd){ return !(bd&&bd.masquer); }
function badgePageo(bd,premium,code,force){
  bd=bd||{}; if(!force&&!badgeVisible(bd,premium)) return "";
  var lien=location.origin+"/?ref="+encodeURIComponent(String(code||"").toUpperCase()), t=(REGLAGES.badgeTexte||"").trim(), txt=t&&t.length<=60?t:"Crée ta page comme celle-ci avec Pagéo";
  /* barre fine et discrète, qui s'accorde avec toutes les pages */
  return '<style>.bdg-p{font-family:system-ui,-apple-system,sans-serif;display:flex;justify-content:center;margin:16px auto 8px;padding:0 10px}.bdg-p a{display:inline-flex;align-items:center;gap:8px;max-width:100%;padding:7px 8px 7px 14px;border-radius:999px;background:rgba(255,255,255,.92);border:1px solid rgba(21,17,46,.12);color:#15112E;box-shadow:0 4px 14px rgba(0,0,0,.12);text-decoration:none;font-size:12.5px;line-height:1.2;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.bdg-p .bdg-t{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bdg-p b{flex:none;background:linear-gradient(90deg,#5B2BE0,#F97316);color:#fff;font-weight:800;padding:5px 10px;border-radius:999px;font-size:12px}</style>'+
    '<div class="bdg-p"><a href="'+esc(lien)+'" target="_blank" rel="noopener"><span class="bdg-t">✨ '+esc(txt)+'</span><b>Essayer →</b></a></div>';
}
/* Réglages du badge : créateur visuel (onglet « Page ») */
function champsBadge(bd,prefixe){
  return '<div class="champ large regl-badge"><label>Badge « Créé avec Pagéo »</label>'+
    '<label class="case-avis"><input type="checkbox" data-badge-aff="'+prefixe+'" '+(bd.masquer?"":"checked")+'> <span><b>Ajouter le badge en bas de ma page</b><small class="aide" style="display:block">Il s’ajoute à la publication (il n’apparaît pas pendant la création). Son bouton contient ton lien de parrainage : chaque inscription te rapporte une commission. C’est toi qui choisis.</small></span></label></div>';
}
var _rregV15=rendreReglages;
rendreReglages=function(){
  _rregV15.apply(this,arguments); var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0];
  if(b&&ONGLET_REG!=="page") return;
  var R=petit()?$("reglages-mobile"):$("reglages"), g=R&&R.querySelector(".reg-grille"); if(!g||g.querySelector(".regl-badge")) return;
  g.insertAdjacentHTML("beforeend",champsBadge(ED.badge||{},"ed"));
};
document.addEventListener("change",function(e){ var t=e.target;
  if(t.matches&&t.matches("[data-badge-aff]")){ var o=t.dataset.badgeAff==="ed"?ED.badge:HBADGE; o.masquer=!t.checked; memoriserBadge(!t.checked); toast(t.checked?"Le badge sera ajouté à la publication ✅":"Pas de badge sur cette page ✅"); }
});
/* Le badge apparaît aussi dans l'aperçu */
var _raV15=rendreApercu;
rendreApercu=function(){ _raV15.apply(this,arguments); };
/* Écran Code HTML */
(function(){ var r=$("h-avis"); if(!r) return; var c=r.closest(".champ"); c.insertAdjacentHTML("afterend",'<div id="h-badge-z"></div>'); })();
function majBadgeHTML(){ var z=$("h-badge-z"); if(z) z.innerHTML=champsBadge(HBADGE,"html"); }
setTimeout(majBadgeHTML,300);
window.addEventListener("hashchange",function(){ if(location.hash==="#html") setTimeout(majBadgeHTML,60); });
document.addEventListener("click",function(e){ var d=e.target.closest&&e.target.closest('[data-depart="html"]'); if(d){ HBADGE={masquer:choixBadgeMemo()}; setTimeout(majBadgeHTML,80); } },true);
var _oeV15=ouvrirEditeur;
ouvrirEditeur=function(){ ED.badge={masquer:choixBadgeMemo()}; return _oeV15.apply(this,arguments); };

/* ---------- 5. Formulaire dans une fenêtre ---------- */
["commande","inscription"].forEach(function(t){ var d=DEFS[t]; if(!d||d.ch.some(function(x){ return x[0]==="affichage"; })) return;
  d.ch=d.ch.concat([["affichage","Affichage du formulaire","choix:page=Directement dans la page|fenetre=Un bouton qui ouvre le formulaire en grand"],["boutonOuvrir","Texte du bouton (si « fenêtre »)","texte"]]);
  d.c.affichage="page"; d.c.boutonOuvrir=t==="commande"?"🛒 Je commande":"✍️ Je m’inscris"; });
var _rbV15=rendreBloc;
rendreBloc=function(b){
  var h=_rbV15(b); if((b.t!=="commande"&&b.t!=="inscription")||b.c.affichage!=="fenetre") return h;
  var i=h.indexOf(">")+1, inner=h.slice(i,h.length-6), s=b.s;
  var txt=b.c.boutonOuvrir||(b.t==="commande"?"🛒 Je commande":"✍️ Je m’inscris");
  return h.slice(0,i)+'<div style="text-align:center"><button type="button" class="bt fen-ouvrir" data-fen-ouvrir style="background:'+s.accent+';color:'+s.texteBtn+'">'+esc(txt)+'</button></div><div class="fen-fond" data-fen hidden><div class="fen-boite" style="background:'+(s.transparent||!s.fond||s.fond==="transparent"?"#fff":s.fond)+';color:'+s.texte+'"><button type="button" class="fen-x" data-fen-fermer aria-label="Fermer">✕</button>'+inner+'</div></div></div>';
};
function ouvrirFen(bloc){ var f=bloc&&bloc.querySelector("[data-fen]"); if(!f) return false; f.hidden=false; if(!f.closest("#apercu")) document.body.style.overflow="hidden"; var i=f.querySelector("input,select,textarea"); if(i&&!f.closest("#apercu")) setTimeout(function(){ i.focus(); },150); return true; }
document.addEventListener("click",function(e){
  var o=e.target.closest&&e.target.closest("[data-fen-ouvrir]"); if(o){ e.preventDefault(); e.stopPropagation(); ouvrirFen(o.closest("[data-b]")); return; }
  var x=e.target.closest&&e.target.closest("[data-fen-fermer]"); if(x||(e.target.matches&&e.target.matches("[data-fen]"))){ var f=(x||e.target).closest("[data-fen]"); if(f){ f.hidden=true; document.body.style.overflow=""; } return; }
  /* « Commander » (en-tête ou menu ☰) : ouvre la fenêtre si le formulaire y est rangé */
  var a=e.target.closest&&e.target.closest("[data-aller-commande]"); if(a){ var racine=a.closest(".pg"), fb=racine&&racine.querySelector("[data-fen]"); if(fb){ e.preventDefault(); e.stopImmediatePropagation(); fermerMenus(); ouvrirFen(fb.closest("[data-b]")); } }
},true);
document.addEventListener("keydown",function(e){ if(e.key==="Escape") document.querySelectorAll("[data-fen]:not([hidden])").forEach(function(f){ f.hidden=true; document.body.style.overflow=""; }); });

/* ---------- 6. Menu ☰ Service client dans l'en-tête ---------- */
DEFS.entete.ch=DEFS.entete.ch.concat([["menu","Menu ☰ Service client (à droite)","menu-sc"],["numAppel","Numéro pour « Appeler » (si différent)","texte"]]);
DEFS.entete.c.menu={wa:false,tel:false,cmd:false}; DEFS.entete.c.numAppel="";
var _chMenuV15=ch;
ch=function(id,lab,type,val,b){
  if(type!=="menu-sc") return _chMenuV15(id,lab,type,val,b);
  var m=val||{}; function cs(k,t){ return '<label class="case-menu"><input type="checkbox" data-menu-sc="'+k+'" '+(m[k]?"checked":"")+'> '+t+'</label>'; }
  return '<div class="champ large"><label>'+lab+'</label><div class="cases-menu">'+cs("wa","💬 WhatsApp")+cs("tel","📞 Appeler")+cs("cmd","🛒 Commander")+'</div><small class="aide">Coche ce que tes clients verront en touchant ☰. Rien de coché = pas de menu.</small></div>';
};
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-menu-sc]")) return; var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b) return; b.c.menu=Object.assign({},b.c.menu||{}); b.c.menu[t.dataset.menuSc]=t.checked; rendreApercu(); });
var _reV15=RENDUS.entete;
RENDUS.entete=function(b,T,bt){
  var h=_reV15(b,T,bt), c=b.c, m=c.menu||{}; if(!m.wa&&!m.tel&&!m.cmd) return h;
  var tel=String(c.numAppel||c.numero||"").replace(/[^\d+]/g,"");
  var pan='<div class="et-panneau" hidden><b class="et-p-titre">Service client</b>'+(m.wa?'<a class="et-p-l" data-wa href="#">💬 WhatsApp</a>':'')+(m.tel&&tel?'<a class="et-p-l" data-appel href="tel:'+esc(tel)+'">📞 Appeler</a>':'')+(m.cmd?'<a class="et-p-l" data-aller-commande href="#">🛒 Commander</a>':'')+'</div>';
  var menu='<button type="button" class="et-menu" data-et-menu aria-label="Service client" aria-expanded="false" style="color:'+(b.s.texte||"#fff")+'"><i></i><i></i><i></i></button>'+pan;
  return h.slice(0,h.length-6)+menu+'</div>';
};
function fermerMenus(){ document.querySelectorAll(".et-panneau:not([hidden])").forEach(function(p){ p.hidden=true; var bt=p.parentNode.querySelector("[data-et-menu]"); if(bt) bt.setAttribute("aria-expanded","false"); }); }
document.addEventListener("click",function(e){
  var bt=e.target.closest&&e.target.closest("[data-et-menu]");
  if(bt){ e.preventDefault(); e.stopPropagation(); var p=bt.parentNode.querySelector(".et-panneau"), ouvrir=p.hidden; fermerMenus(); p.hidden=!ouvrir; bt.setAttribute("aria-expanded",String(ouvrir)); return; }
  if(!(e.target.closest&&e.target.closest(".et-panneau"))) fermerMenus();
  else if(e.target.closest("[data-appel]")&&window.PAGEO_PUBLIC&&e.target.closest("#pg-public")){ if(unJour("pageo-appel-"+PAGEO_PUBLIC.id)){ window.Pageo.compter(PAGEO_PUBLIC.id,"clics"); } }
},true);
document.addEventListener("click",function(e){ if(e.target.closest&&e.target.closest(".et-panneau [data-wa]")) setTimeout(fermerMenus,50); });

/* Administration : importer la vidéo publicitaire */
var _adminV15=admin;
admin=function(){ _adminV15(); if(ongletAdmin!=="reglages") return; var r=$("r-video"); if(!r||$("r-video-imp")) return;
  r.insertAdjacentHTML("afterend",'<label class="btn btn-sec btn-pe" id="r-video-imp" style="cursor:pointer;margin-top:6px;width:fit-content">📁 Importer une vidéo (mp4, 50 Mo max)<input type="file" accept="video/mp4,video/webm,video/quicktime" hidden></label><small class="aide" style="display:block">Format conseillé : horizontal 16:9, environ 1 à 2 minutes. Tu peux aussi coller un lien YouTube.</small>');
  $("r-video-imp").querySelector("input").addEventListener("change",async function(){ var f=this.files&&this.files[0]; if(!f) return; toast("Envoi de la vidéo…");
    try{ r.value=await envoyerVideo(f,"pub"); toast("Vidéo importée ✅ Clique sur « Enregistrer »."); }catch(err){ toast(/VIDEO_TROP_LOURDE/.test(String(err.message))?"Vidéo trop lourde (50 Mo maximum).":msgErreur(err)); } });
};

/* =====================================================================
   VERSION 16 — Produits universels, commande simple, chiffre d'affaires
   ===================================================================== */

/* ---------- Outils prix ---------- */
function prixDe(t){ var m=String(t||"").match(/(\d[\d\s.\u202f\u00a0]*\d|\d)\s*(f\s?cfa|fcfa|cfa|f\b|xof|gnf|ngn|ghs|€|eur|\$|frs?)?/gi); if(!m) return 0; var v=m[m.length-1].replace(/[^\d]/g,""); return +v||0; }
function devisePrix(t){ var m=String(t||"").match(/(f\s?cfa|fcfa|cfa|xof|gnf|ngn|ghs|€|eur|\$)/i); if(!m) return ""; var d=m[1].toUpperCase().replace(/\s/g,""); return d==="CFA"||d==="XOF"||d==="FCFA"?"FCFA":d==="€"?"EUR":d==="$"?"USD":d; }
function prixAff(v,dev){ return nb(Math.round(+v||0))+" "+(dev||"FCFA"); }

/* ---------- Animations des boutons ---------- */
var ANIMS_BT=[["aucune","Aucune"],["pulse","Pulsation"],["coeur","Battement de cœur"],["rebond","Rebond"],["brille","Reflet qui passe"],["lueur","Lueur"],["secousse","Secousse"],["vague","Balancement"],["fleche","Flèche qui avance"],["degrade","Couleurs qui bougent"]];
function classeAnimBt(a){ return a&&a!=="aucune"?" bta-"+a:""; }
/* Animation du bloc : on propose aussi les nouvelles animations */
var _rregV16=rendreReglages;
rendreReglages=function(){ _rregV16.apply(this,arguments); if(ONGLET_REG!=="animation") return; var R=petit()?$("reglages-mobile"):$("reglages"), sl=R&&R.querySelector('select[id$="anim"]'); if(!sl) return;
  ["coeur","lueur","vague","fleche","degrade"].forEach(function(k){ if(sl.querySelector('option[value="'+k+'"]')) return; var o=document.createElement("option"); o.value=k; o.textContent=ANIMS_BT.filter(function(x){ return x[0]===k; })[0][1]; sl.appendChild(o); });
  var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(b) sl.value=b.s.anim||"aucune"; };

/* ---------- Bloc « Produits à vendre » ---------- */
function champsSimples(){ var c=champsDefaut(); Object.keys(c).forEach(function(k){ c[k]=[0,0]; }); c.tel=[1,1]; c.nom=[1,0]; c.ville=[1,0]; return c; }
function articleVide(n){ return {nom:"Article "+n,prix:"10000",prixBarre:"",desc:"",options:"",images:[]}; }
DEFS.catalogue={nom:"Produits à vendre",ic:"🛍️",
  ch:[["titre","Titre (facultatif)","texte"],["mode","Affichage","choix:plusieurs=Plusieurs articles au choix|seul=Un seul produit"],["articles","Mes articles","articles"],
      ["disposition","Disposition des articles","choix:2=2 par ligne|1=1 par ligne|3=3 par ligne|defile=Défilement avec le doigt"],["tailleImg","Taille des images","choix:grande=Grande|moyenne=Moyenne|pleine=Toute la largeur"],["forme","Forme des images","choix:carre=Carrée|portrait=Portrait (idéal pour les habits)|paysage=Paysage"],
      ["monnaie","Monnaie","texte"],["livraison","Frais de livraison (0 = aucun)","nombre"],["boutonTxt","Texte du bouton","texte"],["animBt","Animation du bouton","choix:"+ANIMS_BT.map(function(a){ return a[0]+"="+a[1]; }).join("|")],
      ["champs","Infos demandées au client (✔ = affiché, * = obligatoire)","formcfg"],["destination","Où envoyer la commande ?","choixdest"],["numero","Ton numéro WhatsApp","texte"],["merci","Message après la commande","zone"]],
  c:{titre:"",mode:"plusieurs",articles:[articleVide(1),articleVide(2)],disposition:"2",tailleImg:"grande",forme:"carre",monnaie:"FCFA",livraison:"0",boutonTxt:"Commander",animBt:"pulse",champs:champsSimples(),destination:"whatsapp",numero:"",merci:"Merci ! Le vendeur t’appelle très vite pour confirmer ta commande.",bouton:"✅ Valider ma commande"},
  s:{fond:"#ffffff",texte:"#15112E",accent:"#FF7A1A",texteBtn:"#ffffff",arrondi:18,padding:14,marge:10,align:"left"}};
(function(){ var ordre=Object.keys(DEFS).filter(function(t){ return t!=="catalogue"; }), i=ordre.indexOf("commande"); ordre.splice(i<0?0:i,0,"catalogue");
  var h=ordre.map(function(t){ return '<button data-ajout="'+t+'"><span>'+DEFS[t].ic+'</span>'+DEFS[t].nom+(t==="catalogue"?' <em class="nouveau">Nouveau</em>':'')+'</button>'; }).join("");
  if($("palette")) $("palette").innerHTML=h; if($("tuiles")) $("tuiles").innerHTML=h; })();
var RATIOS={carre:"1/1",portrait:"4/5",paysage:"4/3"};
function photosArticle(a){ return (a.images||[]).filter(Boolean); }
function galerieArticle(a,ratio,grand){
  var ph=photosArticle(a);
  if(!ph.length) return '<div class="art-photo vide" style="aspect-ratio:'+ratio+'">🛍️</div>';
  return '<div class="art-photo'+(ph.length>1?" multi":"")+'" style="aspect-ratio:'+ratio+'"><div class="art-defil">'+ph.map(function(src){ return '<img src="'+esc(src)+'" alt="'+esc(a.nom)+'" loading="lazy">'; }).join("")+'</div>'+(ph.length>1?'<div class="art-points">'+ph.map(function(_,i){ return '<i'+(i?'':' class="on"')+'></i>'; }).join("")+'</div>':'')+'</div>';
}
function prixBloc(a,dev,accent){ var p=prixDe(a.prix), pb=prixDe(a.prixBarre); return '<div class="art-prix"><b style="color:'+accent+'">'+prixAff(p,dev)+'</b>'+(pb>p?'<s>'+prixAff(pb,dev)+'</s><em class="art-promo">-'+Math.round((pb-p)/pb*100)+' %</em>':'')+'</div>'; }
RENDUS.catalogue=function(b,T){
  var c=b.c, s=b.s, arts=(c.articles||[]).filter(function(a){ return a&&(a.nom||photosArticle(a).length); }), dev=c.monnaie||"FCFA", ratio=RATIOS[c.forme]||"1/1";
  var cls="bt bt-cmd"+classeAnimBt(c.animBt), st="background:"+s.accent+";color:"+s.texteBtn;
  if(!arts.length) return T(c.titre)+'<p class="aide" style="text-align:center">Ajoute tes articles dans les réglages du bloc.</p>';
  if(c.mode==="seul"){ var a=arts[0];
    return '<div class="art-seul taille-'+(c.tailleImg||"grande")+'">'+galerieArticle(a,ratio,true)+'<div class="art-infos">'+(c.titre?'<p class="art-sur">'+esc(c.titre)+'</p>':'')+'<h3 class="art-nom">'+esc(a.nom)+'</h3>'+prixBloc(a,dev,s.accent)+(a.desc?'<p class="art-desc">'+txtRiche(a.desc)+'</p>':'')+'<button type="button" class="'+cls+'" data-commander="0" style="'+st+'">'+esc(c.boutonTxt||"Commander")+'</button></div></div>'; }
  var disp=c.disposition||"2";
  return T(c.titre)+'<div class="art-grille disp-'+disp+' taille-'+(c.tailleImg||"grande")+'">'+arts.map(function(a,i){
    return '<div class="art-carte" data-art-choix="'+i+'">'+galerieArticle(a,ratio,false)+'<span class="art-coche" aria-hidden="true">✓</span><div class="art-c-txt"><b class="art-nom">'+esc(a.nom)+'</b>'+prixBloc(a,dev,s.accent)+'<button type="button" class="'+cls+' bt-pe" data-commander="'+i+'" style="'+st+'">'+esc(c.boutonTxt||"Commander")+'</button></div></div>'; }).join("")+'</div>';
};
/* Défilement des photos : petits points */
document.addEventListener("scroll",function(e){ var d=e.target; if(!d.classList||!d.classList.contains("art-defil")) return; var i=Math.round(d.scrollLeft/d.clientWidth); d.parentNode.querySelectorAll(".art-points i").forEach(function(p,k){ p.classList.toggle("on",k===i); }); },true);
/* Choisir un article (il s'entoure) */
document.addEventListener("click",function(e){ var c=e.target.closest&&e.target.closest("[data-art-choix]"); if(!c||e.target.closest("[data-commander]")) return; c.parentNode.querySelectorAll(".art-carte.choisie").forEach(function(x){ x.classList.remove("choisie"); }); c.classList.add("choisie"); },true);

/* ---------- Fenêtre de commande ---------- */
function blocDe(el){ var r=el.closest("[data-b]"); if(!r) return null; var id=r.dataset.b;
  if(r.closest("#apercu")) return ED.blocs.filter(function(x){ return x.id===id; })[0];
  return (window.PAGEO_BLOCS||{})[id]; }
function lignesOptions(t){ return lignes(t).map(function(l){ var p=l.split(":"); return p.length>1?[p[0].trim(),p.slice(1).join(":").split(",").map(function(x){ return x.trim(); }).filter(Boolean)]:null; }).filter(Boolean); }
function ouvrirCommande(el,i){
  var b=blocDe(el); if(!b) return; var c=b.c, s=b.s, arts=(c.articles||[]).filter(function(a){ return a&&(a.nom||photosArticle(a).length); }), a=arts[i]; if(!a) return;
  var dev=c.monnaie||"FCFA", prix=prixDe(a.prix), liv=+c.livraison||0, opts=lignesOptions(a.options), racine=el.closest("[data-b]");
  var fb={id:b.id,t:"catalogue",c:{titre:"",champs:Object.assign({},c.champs||champsSimples(),{produit:[0,0],quantite:[0,0]}),produitsTxt:"",zonesTxt:c.zonesTxt||"",bouton:c.bouton||"✅ Valider ma commande"},s:s};
  var form=formCommande(fb).replace(/^<h3[^>]*>[\s\S]*?<\/h3>/,"");
  var cachés='<input type="hidden" name="produit"><input type="hidden" name="quantite" value="1"><input type="hidden" name="montant">';
  form=form.replace(/(<form[^>]*>)/,"$1"+cachés);
  var html='<div class="fen-fond fen-cmd" data-fen><div class="fen-boite" style="background:#fff;color:#15112E"><button type="button" class="fen-x" data-fen-fermer aria-label="Fermer">✕</button>'+
    '<div class="cmd-art">'+(photosArticle(a)[0]?'<img src="'+esc(photosArticle(a)[0])+'" alt="">':'<span class="cmd-art-ic">🛍️</span>')+'<div><b>'+esc(a.nom)+'</b><span style="color:'+s.accent+'">'+prixAff(prix,dev)+'</span></div></div>'+
    opts.map(function(o,k){ return '<div class="cmd-opt"><span>'+esc(o[0])+'</span><div class="cmd-opt-l">'+o[1].map(function(v,j){ return '<button type="button" class="opt-bt'+(j?"":" on")+'" data-opt="'+k+'">'+esc(v)+'</button>'; }).join("")+'</div></div>'; }).join("")+
    '<div class="cmd-qte"><span>Quantité</span><div class="qte-bt"><button type="button" data-qte="-1" aria-label="Moins">−</button><b class="qte-v">1</b><button type="button" data-qte="1" aria-label="Plus">+</button></div></div>'+
    '<div class="cmd-total">'+(liv?'<div><span>Livraison</span><span>'+prixAff(liv,dev)+'</span></div>':'')+'<div class="tot"><span>Total</span><b class="tot-v" style="color:'+s.accent+'"></b></div></div>'+
    '<p class="cmd-info">📝 Laisse ton numéro, le vendeur t’appelle pour confirmer.</p>'+form+'</div></div>';
  var ancien=racine.querySelector(".fen-cmd"); if(ancien) ancien.remove();
  racine.insertAdjacentHTML("beforeend",html);
  var fen=racine.querySelector(".fen-cmd"); fen._art=a; fen._prix=prix; fen._liv=liv; fen._dev=dev; majCommande(fen);
  if(!fen.closest("#apercu")){ document.body.style.overflow="hidden"; var t=fen.querySelector('input[name="tel"]'); if(t) setTimeout(function(){ t.focus(); },200); }
}
function majCommande(fen){
  var q=+fen.querySelector(".qte-v").textContent||1, choix=[].map.call(fen.querySelectorAll(".cmd-opt"),function(o){ var on=o.querySelector(".opt-bt.on"); return o.querySelector("span").textContent+" : "+(on?on.textContent:""); });
  var tot=fen._prix*q+fen._liv, f=fen.querySelector("form"); if(!f) return;
  f.produit.value=fen._art.nom+(choix.length?" ("+choix.join(", ")+")":"")+" – "+prixAff(fen._prix,fen._dev); f.quantite.value=q; f.montant.value=tot;
  fen.querySelector(".tot-v").textContent=prixAff(tot,fen._dev);
}
document.addEventListener("click",function(e){
  var c=e.target.closest&&e.target.closest("[data-commander]"); if(c){ e.preventDefault(); e.stopPropagation(); var carte=c.closest(".art-carte"); if(carte){ carte.parentNode.querySelectorAll(".choisie").forEach(function(x){ x.classList.remove("choisie"); }); carte.classList.add("choisie"); } ouvrirCommande(c,+c.dataset.commander); return; }
  var q=e.target.closest&&e.target.closest("[data-qte]"); if(q){ var fen=q.closest(".fen-cmd"), v=fen.querySelector(".qte-v"); v.textContent=Math.max(1,Math.min(99,(+v.textContent||1)+(+q.dataset.qte))); majCommande(fen); return; }
  var o=e.target.closest&&e.target.closest(".opt-bt"); if(o){ o.parentNode.querySelectorAll(".opt-bt").forEach(function(x){ x.classList.toggle("on",x===o); }); majCommande(o.closest(".fen-cmd")); return; }
},true);

/* ---------- Éditeur des articles ---------- */
var _chV16=ch;
ch=function(id,lab,type,val,b){
  if(type!=="articles") return _chV16(id,lab,type,val,b);
  var arts=val||[];
  return '<div class="champ large"><label>'+lab+'</label><div class="ed-arts">'+arts.map(function(a,i){
    return '<div class="ed-art"><div class="ed-art-h"><b>Article '+(i+1)+'</b><span><button type="button" data-art-mv="'+i+':-1" title="Monter">↑</button><button type="button" data-art-mv="'+i+':1" title="Descendre">↓</button><button type="button" data-art-sup="'+i+'" title="Supprimer">🗑</button></span></div>'+
      '<div class="ed-art-ph">'+photosArticle(a).map(function(src,j){ return '<span class="ed-ph"><img src="'+esc(src)+'" alt=""><button type="button" data-art-ph-sup="'+i+':'+j+'" aria-label="Retirer">✕</button></span>'; }).join("")+'<label class="ed-ph-ajout">＋ Photo<input type="file" accept="image/*" multiple data-art-ph="'+i+'" hidden></label></div>'+
      '<input data-art="'+i+'" data-k="nom" value="'+esc(a.nom||"")+'" placeholder="Nom de l’article">'+
      '<div class="ed-art-2"><input data-art="'+i+'" data-k="prix" value="'+esc(a.prix||"")+'" placeholder="Prix (ex. 15000)" inputmode="numeric"><input data-art="'+i+'" data-k="prixBarre" value="'+esc(a.prixBarre||"")+'" placeholder="Ancien prix (promo)" inputmode="numeric"></div>'+
      '<textarea data-art="'+i+'" data-k="desc" rows="2" placeholder="Petite description (facultatif)">'+esc(a.desc||"")+'</textarea>'+
      '<textarea data-art="'+i+'" data-k="options" rows="2" placeholder="Choix pour le client (facultatif), un par ligne :&#10;Taille : S, M, L, XL&#10;Couleur : Noir, Blanc">'+esc(a.options||"")+'</textarea></div>'; }).join("")+
    '<button type="button" class="btn btn-sec btn-pe" data-art-ajout>＋ Ajouter un article</button></div></div>';
};
function blocSel(){ return ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; }
document.addEventListener("input",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-art]")) return; var b=blocSel(); if(!b) return; b.c.articles[+t.dataset.art][t.dataset.k]=t.value; clearTimeout(window._artT); window._artT=setTimeout(rendreApercu,350); });
document.addEventListener("click",function(e){ var b, t=e.target;
  if(t.closest("[data-art-ajout]")){ b=blocSel(); b.c.articles=(b.c.articles||[]).concat([articleVide((b.c.articles||[]).length+1)]); rendreEditeur(); return; }
  var x=t.closest("[data-art-sup]"); if(x){ b=blocSel(); if(b.c.articles.length<=1) return toast("Garde au moins un article."); b.c.articles.splice(+x.dataset.artSup,1); rendreEditeur(); return; }
  var m=t.closest("[data-art-mv]"); if(m){ b=blocSel(); var p=m.dataset.artMv.split(":"), i=+p[0], j=i+(+p[1]); if(j<0||j>=b.c.articles.length) return; var a=b.c.articles.splice(i,1)[0]; b.c.articles.splice(j,0,a); rendreEditeur(); return; }
  var ps=t.closest("[data-art-ph-sup]"); if(ps){ b=blocSel(); var q=ps.dataset.artPhSup.split(":"); b.c.articles[+q[0]].images.splice(+q[1],1); rendreEditeur(); return; }
});
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-art-ph]")) return; var b=blocSel(); if(!b) return; var a=b.c.articles[+t.dataset.artPh], fs=[].slice.call(t.files||[]).slice(0,8);
  Promise.all(fs.map(function(f){ return new Promise(function(ok){ var r=new FileReader(); r.onload=function(){ compresser(r.result,1400).then(ok); }; r.readAsDataURL(f); }); })).then(function(l){ a.images=(a.images||[]).concat(l).slice(0,8); rendreEditeur(); toast(l.length>1?l.length+" photos ajoutées ✅":"Photo ajoutée ✅"); }); });

/* ---------- Page publique : les blocs sont connus pour la fenêtre de commande ---------- */
var _rbPubV16=rendreBloc;
rendreBloc=function(b){ if(window.PAGEO_PUBLIC){ window.PAGEO_BLOCS=window.PAGEO_BLOCS||{}; PAGEO_BLOCS[b.id]=b; } return _rbPubV16(b); };

/* « Commander » de l'en-tête ou du menu ☰ : va aux produits s'il n'y a pas de formulaire */
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("[data-aller-commande]"); if(!a) return; var r=a.closest(".pg"); if(!r||r.querySelector("form[data-commande],[data-fen]")) return; var z=r.querySelector(".art-grille,.art-seul"); if(!z) return; e.preventDefault(); e.stopImmediatePropagation(); if(typeof fermerMenus==="function") fermerMenus(); z.scrollIntoView({behavior:"smooth",block:"start"}); z.classList.remove("art-appel"); void z.offsetWidth; z.classList.add("art-appel"); },true);
/* ---------- Boutons 👍 / 👎 plus jolis ---------- */
/* (le style est dans la feuille de style ; chaque clic est compté une fois par visiteur) */

/* ---------- Tableau de bord : chiffre d'affaires ---------- */
function commandesPeriode(ps,a,b){ var d1=JOURS[a], d2=new Date(JOURS[b].getTime()+JOUR_MS); return CONTACTS.filter(function(c){ if(c.type!=="Commande"||ps.indexOf(c.page)<0) return false; var t=c.cree?new Date(c.cree):null; return !t||(t>=d1&&t<d2); }); }
function sommeMontants(l){ return l.reduce(function(s,c){ return s+(+c.montant||0); },0); }
/* Le chiffre d'affaires est maintenant dans « Mes ventes » (js50.js) */

/* ---------- Écran Commandes : montant visible et modifiable ---------- */
var _cmdV16=commandes;
commandes=function(){
  _cmdV16();
  var cmd=CONTACTS.filter(function(c){ return c.type==="Commande"&&c.statut!=="Annulée"; }), dev=(cmd.filter(function(c){ return c.devise; })[0]||{}).devise||"FCFA";
  $("cmd-chiffres").insertAdjacentHTML("afterbegin",chiffre("💰 Total commandé",prixAff(sommeMontants(cmd),dev),"","#16A34A")+chiffre("🚚 Livré (encaissé)",prixAff(sommeMontants(cmd.filter(function(c){ return c.statut==="Livrée"; })),dev),"","#0EA5E9"));
  document.querySelectorAll("#tb-cmd tr[data-fiche]").forEach(function(tr){ var c=CONTACTS[+tr.dataset.fiche]; if(!c||c.type!=="Commande") return; var td=tr.children[2]; if(!td) return;
    td.insertAdjacentHTML("beforeend",'<br><button type="button" class="montant-bt" data-montant="'+tr.dataset.fiche+'">'+(+c.montant>0?"💰 "+prixAff(c.montant,c.devise):"💰 Montant à saisir")+' ✏️</button>'); });
};
document.addEventListener("click",function(e){ var m=e.target.closest&&e.target.closest("[data-montant]"); if(!m) return; e.preventDefault(); e.stopPropagation(); var c=CONTACTS[+m.dataset.montant]; if(!c) return;
  ouvrirModale('<h2 style="font-size:19px;margin:0 0 6px">💰 Montant de la commande</h2><p class="aide" style="margin:0 0 12px">'+esc(c.nom||"Client")+' · '+esc(c.produit||c.page.titre)+'</p><div class="champ"><label for="mt-v">Montant total ('+esc(c.devise||"FCFA")+')</label><input id="mt-v" type="number" min="0" inputmode="numeric" value="'+(+c.montant||"")+'"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn btn-sec" id="mt-non">Annuler</button><button class="btn btn-grad" id="mt-ok">Enregistrer</button></div>');
  $("mt-non").onclick=fermerModale; $("mt-v").focus();
  $("mt-ok").onclick=async function(){ var v=Math.max(0,+$("mt-v").value||0); if(REEL&&c.id){ try{ var r=await window.Pageo.sb.from("contacts").update({montant:v}).eq("id",c.id); if(r.error) throw r.error; }catch(err){ return toast(msgErreur(err)); } } c.montant=v; fermerModale(); toast("Montant enregistré ✅"); commandes(); };
},true);

/* =====================================================================
   VERSION 17 — Badge au moment de publier + vidéo publicitaire (plan B)
   ===================================================================== */

/* ---------- 1. Avant de publier : ajouter le badge ou non ? ---------- */
var _publierOk=true; /* plus de question avant de publier : le badge se règle dans Mon profil */
document.addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("#ed-publier,#h-publier"); if(!b||_publierOk) return;
  if(b.id==="h-publier"&&$("h-code").value.trim().length<20) return; /* le message habituel s'affiche */
  e.preventDefault(); e.stopImmediatePropagation();
  var reg=b.id==="ed-publier"?ED.badge:HBADGE, oui=!reg.masquer;
  ouvrirModale('<div class="bdg-choix"><h2>Dernière étape avant de publier</h2><p class="aide">Veux-tu ajouter le badge « Créé avec Pagéo » en bas de ta page ?</p>'+
    '<label class="bdg-opt"><input type="radio" name="bdg" value="oui"'+(oui?" checked":"")+'><span><b>Oui, l’ajouter</b><small>Son bouton contient ton lien de parrainage : chaque personne qui s’inscrit grâce à ta page te rapporte une commission.</small></span></label>'+
    '<label class="bdg-opt"><input type="radio" name="bdg" value="non"'+(oui?"":" checked")+'><span><b>Non, ne pas l’ajouter</b><small>Ta page s’affiche sans le badge. Tu pourras changer d’avis plus tard.</small></span></label>'+
    '<div class="bdg-apercu-mini">'+badgePageo({},false,USER.code||"",true)+'</div>'+
    '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:12px"><button class="btn btn-sec" id="bdg-annuler">Annuler</button><button class="btn btn-grad" id="bdg-go">🚀 Publier ma page</button></div></div>');
  $("bdg-annuler").onclick=fermerModale;
  $("bdg-go").onclick=function(){ var non=document.querySelector('input[name="bdg"]:checked').value==="non"; reg.masquer=non; memoriserBadge(non); window._badgeAjoute=!non; fermerModale(); _publierOk=true; try{ b.click(); } finally { _publierOk=false; } };
},true);
/* Fenêtre « Ta page est en ligne » : on rappelle le badge */
var _pelV17=pageEnLigne;
pageEnLigne=function(lien,titre,maj){ _pelV17(lien,titre,maj); var z=document.querySelector("#modale .enligne"); if(!z) return;
  z.insertAdjacentHTML("beforeend",'<p class="aide bdg-rappel">'+(USER.badge!==false?"🏷️ Le badge « Créé avec Pagéo » est affiché en bas de ta page. Tu peux le désactiver dans Mon profil.":"Ta page est publiée sans le badge Pagéo (désactivé dans Mon profil).")+'</p>'); };

/* ---------- 2. Administration : la phrase du badge ---------- */
var _adminV17=admin;
admin=function(){ _adminV17(); if(ongletAdmin!=="reglages"||$("r-badge")) return; var g=document.querySelector(".regl-gratuit"); if(!g) return;
  g.insertAdjacentHTML("beforebegin",'<div class="champ large"><label for="r-badge">Phrase du badge « Créé avec Pagéo » (en bas des pages)</label><textarea id="r-badge" rows="2" maxlength="180" placeholder="'+esc(BADGE_TEXTE)+'">'+esc(REGLAGES.badgeTexte||"")+'</textarea><span class="aide">Seul toi peux la modifier. Laisse vide pour la phrase par défaut.</span></div>');
  var ok=$("r-ok"), avant=ok.onclick; ok.onclick=function(e){ REGLAGES.badgeTexte=$("r-badge").value.trim(); if(avant) return avant.call(this,e); };
};

/* ---------- 3. Vidéo publicitaire : diapositives d'abord, puis la vidéo en fondu ---------- */
function videoPubConnue(){
  try{ if(REGLAGES._charge){ if(REGLAGES.video) localStorage.setItem("pageo-video-pub",REGLAGES.video); else localStorage.removeItem("pageo-video-pub"); return REGLAGES.video||""; }
       return REGLAGES.video||localStorage.getItem("pageo-video-pub")||""; }catch(e){ return REGLAGES.video||""; }
}
monterPub=function(el){
  var src=videoPubConnue();
  if(el._src===src&&(src?el.querySelector(".pub-couche"):el.querySelector(".pub-ecran"))) return; /* déjà en place : on ne recommence pas */
  el._src=src;
  var sv=REGLAGES.video; REGLAGES.video=""; el.classList.remove("pub2"); _monterPubV15(el); REGLAGES.video=sv; /* les diapositives */
  if(!src) return;
  var yt=ytId(src), ecran=el.querySelector(".pub-ecran"); if(!ecran) return; ecran.classList.add("pub-169");
  ecran.insertAdjacentHTML("beforeend",'<div class="pub-couche">'+(yt?'<iframe src="https://www.youtube.com/embed/'+yt+'?autoplay=1&mute=1&playsinline=1&enablejsapi=1&controls=0&rel=0&modestbranding=1&loop=1&playlist='+yt+'" allow="autoplay;encrypted-media;fullscreen" title="Vidéo de présentation de Pagéo"></iframe>':'<video muted playsinline autoplay preload="auto" src="'+esc(src)+'"></video>')+
    '<button type="button" class="pub-indice" hidden aria-label="Activer le son"><span class="pub-main">👆</span><span class="pub-ind-txt">Touche pour le son 🔊</span></button><button type="button" class="pub-son-bt" hidden aria-label="Couper le son">🔊</button></div>');
  var couche=ecran.querySelector(".pub-couche"), v=couche.querySelector("video"), ifr=couche.querySelector("iframe"), ind=couche.querySelector(".pub-indice"), coupe=couche.querySelector(".pub-son-bt"), tm=null, sonActif=false, prete=false;
  function cmdYt(c){ try{ ifr.contentWindow.postMessage(JSON.stringify({event:"command",func:c,args:[]}),"*"); }catch(x){} }
  function jouer(){ if(v){ var p=v.play(); if(p&&p.catch) p.catch(function(){}); } else cmdYt("playVideo"); }
  function pause(){ if(v) v.pause(); else cmdYt("pauseVideo"); }
  function devientPrete(){ if(prete) return; prete=true; couche.classList.add("prete"); ind.hidden=sonActif;
    var bas=el.querySelector(".pub-bas"); if(bas) bas.innerHTML='<span>'+(el.dataset.pub==="visiteur"?"Découvre Pagéo":"À la une")+'</span><div class="barre"><i style="width:'+(v?0:100)+'%"></i></div>'; }
  function son(on){ sonActif=on; if(v){ v.muted=!on; if(on) jouer(); } else { cmdYt(on?"unMute":"mute"); if(on) cmdYt("playVideo"); } ind.hidden=on; coupe.hidden=!on; coupe.textContent=on?"🔊":"🔇"; }
  ind.addEventListener("click",function(e){ e.stopPropagation(); son(true); });
  coupe.addEventListener("click",function(e){ e.stopPropagation(); son(!sonActif); coupe.hidden=false; ind.hidden=true; });
  if(v){
    v.addEventListener("playing",devientPrete);
    v.addEventListener("click",function(){ son(!sonActif); });
    v.addEventListener("timeupdate",function(){ var bi=el.querySelector(".pub-bas .barre i"); if(bi&&v.duration&&prete) bi.style.width=(v.currentTime/v.duration*100)+"%"; });
    v.addEventListener("ended",function(){ clearTimeout(tm); tm=setTimeout(function(){ v.currentTime=0; jouer(); },4000); });
    v.addEventListener("error",function(){ couche.remove(); el._src=""; if(USER&&USER.admin&&!window._pubErr){ window._pubErr=1; toast("⚠️ La vidéo publicitaire ne peut pas être lue. Utilise un fichier .mp4 (H.264) ou un lien YouTube."); } });
  } else ifr.addEventListener("load",function(){ setTimeout(devientPrete,1200); });
  if("IntersectionObserver" in window){ new IntersectionObserver(function(en){ en.forEach(function(x){ if(x.isIntersecting&&x.intersectionRatio>=.45) jouer(); else pause(); }); },{threshold:[0,.45,1]}).observe(el); } else jouer();
};

/* =====================================================================
   VERSION 18 — Produits avancés, liaison des produits, vidéo qui vend
   ===================================================================== */

/* ---------- 1. Nouveaux réglages du bloc Produits ---------- */
(function(){ var d=DEFS.catalogue, ch=d.ch, i=ch.findIndex(function(x){ return x[0]==="disposition"; });
  ch[i]=["disposition","Disposition des articles","choix:carrousel=Un par un, avec ‹ suivant ›|2=2 par ligne|1=1 par ligne|3=3 par ligne|defile=Défilement avec le doigt"];
  ch.splice(i+1,0,["fleches","Flèches ‹ › pour passer d’un article / d’une photo à l’autre","choix:oui=Oui|non=Non"],["multi","Le client peut prendre plusieurs articles","choix:non=Non, un article par commande|oui=Oui, plusieurs d’un coup (couleurs, tailles…)"],["prixPos","Affichage du prix","choix:dessous=Sous l’image|cote=À côté du nom|photo=Étiquette sur la photo|cache=Masqué (le client demande le prix)"],["modeCmd","Commande","choix:bouton=Un bouton « Commander »|formulaire=Le formulaire directement sous le produit"]);
  Object.assign(d.c,{disposition:"carrousel",fleches:"oui",multi:"non",prixPos:"dessous",modeCmd:"bouton"}); })();
function articlesDe(b){
  if(!b) return [];
  if(b.t==="catalogue"){ var l=(b.c.articles||[]).filter(function(a){ return a&&(a.nom||photosArticle(a).length); }); return b.c.mode==="seul"?l.slice(0,1):l; }
  if(b.t==="video"&&b.c.vendre==="oui"){ var im=b.c.lien&&ytId(b.c.lien)?"https://i.ytimg.com/vi/"+ytId(b.c.lien)+"/hqdefault.jpg":""; return [{nom:b.c.vNom||"Mon produit",prix:b.c.vPrix||"",desc:"",options:b.c.vOptions||"",images:im?[im]:[]}]; }
  return [];
}
function etiquettePrix(a,c,accent){ var p=prixDe(a.prix), pb=prixDe(a.prixBarre), dev=c.monnaie||"FCFA"; return '<span class="art-etiq" style="background:'+accent+'">'+prixAff(p,dev)+(pb>p?' <s>'+prixAff(pb,dev)+'</s>':'')+'</span>'; }
function boutonArticle(b,i,petit){ var c=b.c, s=b.s, cls="bt bt-cmd"+classeAnimBt(c.animBt)+(petit?" bt-pe":""), st="background:"+s.accent+";color:"+s.texteBtn;
  if(c.prixPos==="cache") return '<button type="button" class="'+cls+'" data-demande-prix="'+i+'" style="background:#22C55E;color:#fff">💬 Demander le prix</button>';
  return '<button type="button" class="'+cls+'" data-commander="'+i+'" style="'+st+'">'+esc(c.boutonTxt||"Commander")+'</button>'; }
function stepperArticle(i){ return '<div class="art-mq"><button type="button" data-mq="'+i+':-1" aria-label="Moins">−</button><b data-mqv="'+i+'">0</b><button type="button" data-mq="'+i+':1" aria-label="Plus">+</button></div>'; }
function fleches(){ return '<button type="button" class="art-fl g" data-defil="-1" aria-label="Précédent">‹</button><button type="button" class="art-fl d" data-defil="1" aria-label="Suivant">›</button>'; }
function photoArticle(a,ratio,c,accent){ var h=galerieArticle(a,ratio,false); if(photosArticle(a).length>1&&c.fleches!=="non"&&(c.mode==="seul"||c.disposition==="1")) h=h.replace(/<\/div>$/,fleches()+'</div>'); if(c.prixPos==="photo"&&c.prixPos!=="cache") h=h.replace(/<\/div>$/,etiquettePrix(a,c,accent)+'</div>'); return h; }
function prixSelon(a,c,accent){ return c.prixPos==="dessous"?prixBloc(a,c.monnaie||"FCFA",accent):""; }
function nomSelon(a,c,accent,balise){ balise=balise||"b"; if(c.prixPos==="cote") return '<div class="art-nom-l"><'+balise+' class="art-nom">'+esc(a.nom)+'</'+balise+'>'+prixBloc(a,c.monnaie||"FCFA",accent)+'</div>'; return '<'+balise+' class="art-nom">'+esc(a.nom)+'</'+balise+'>'; }
RENDUS.catalogue=function(b,T){
  var c=b.c, s=b.s, arts=articlesDe(b), ratio=RATIOS[c.forme]||"1/1", multi=c.multi==="oui", inline=c.modeCmd==="formulaire";
  if(!arts.length) return T(c.titre)+'<p class="aide" style="text-align:center">Ajoute tes articles dans les réglages du bloc.</p>';
  if(c.mode==="seul"){ var a=arts[0];
    return '<div class="art-seul taille-'+(c.tailleImg||"grande")+'">'+photoArticle(a,ratio,c,s.accent)+'<div class="art-infos">'+(c.titre?'<p class="art-sur">'+esc(c.titre)+'</p>':'')+nomSelon(a,c,s.accent,"h3")+prixSelon(a,c,s.accent)+(a.desc?'<p class="art-desc">'+txtRiche(a.desc)+'</p>':'')+(inline&&c.prixPos!=="cache"?'<div class="cmd-inline" data-cmd-inline="0"></div>':boutonArticle(b,0,false))+'</div></div>'; }
  var disp=c.disposition||"carrousel", zoneFl=(disp==="carrousel"||disp==="defile")&&c.fleches!=="non";
  var cartes=arts.map(function(a,i){
    return '<div class="art-carte" data-art-choix="'+i+'">'+photoArticle(a,ratio,c,s.accent)+'<span class="art-coche" aria-hidden="true">✓</span><div class="art-c-txt">'+nomSelon(a,c,s.accent)+prixSelon(a,c,s.accent)+(disp==="carrousel"&&a.desc?'<p class="art-desc">'+txtRiche(a.desc)+'</p>':'')+(multi&&c.prixPos!=="cache"?stepperArticle(i):inline&&c.prixPos!=="cache"?'<button type="button" class="art-choisir" data-art-choix-bt="'+i+'">Choisir</button>':boutonArticle(b,i,disp!=="carrousel"&&disp!=="1"))+'</div></div>'; }).join("");
  return T(c.titre)+'<div class="art-zone'+(zoneFl?" avec-fl":"")+'"><div class="art-grille disp-'+disp+' taille-'+(c.tailleImg||"grande")+'">'+cartes+'</div>'+(zoneFl?fleches():'')+(disp==="carrousel"?'<div class="art-compteur"><b>1</b> / '+arts.length+'</div>':'')+'</div>'+
    (multi&&c.prixPos!=="cache"?'<button type="button" class="art-barre" data-art-barre hidden style="background:'+s.accent+';color:'+s.texteBtn+'"></button>':'')+
    (inline&&!multi&&c.prixPos!=="cache"?'<div class="cmd-inline" data-cmd-inline="0"></div>':'')+(inline&&multi?'<div class="cmd-inline" data-cmd-inline-multi></div>':'');
};

/* ---------- 2. La vidéo qui vend ---------- */
DEFS.video.ch=DEFS.video.ch.concat([["vendre","🛒 Vendre avec cette vidéo","choix:non=Non|oui=Oui : nom, prix et commande sous la vidéo"],["vNom","Nom du produit","texte"],["vPrix","Prix (ex. 15000)","texte"],["vOptions","Choix pour le client (facultatif, ex. Taille : S, M, L)","zone"],["vCmd","Commande","choix:bouton=Un bouton « Commander »|formulaire=Le formulaire directement sous la vidéo"],["numero","Ton numéro WhatsApp (pour recevoir les commandes)","texte"],["champs","Infos demandées au client","formcfg"]]);
Object.assign(DEFS.video.c,{vendre:"non",vNom:"",vPrix:"",vOptions:"",vCmd:"bouton",numero:"",champs:champsSimples(),destination:"whatsapp",merci:"Merci ! Le vendeur t’appelle très vite pour confirmer ta commande.",boutonTxt:"🛒 Commander",animBt:"pulse",monnaie:"FCFA"});
var _rvV18=RENDUS.video;
RENDUS.video=function(b,T){
  var h=_rvV18(b,T), c=b.c; if(c.vendre!=="oui") return h; var a=articlesDe(b)[0], s=b.s, acc=s.accent||"#FF7A1A";
  if(!c.destination) c.destination="whatsapp"; if(!c.champs) c.champs=champsSimples();
  return h+'<div class="vid-vente"><div class="art-nom-l"><b class="art-nom">'+esc(a.nom)+'</b>'+(prixDe(a.prix)?prixBloc(a,c.monnaie||devisePrix(a.prix)||"FCFA",acc):'')+'</div>'+(c.vCmd==="formulaire"?'<div class="cmd-inline" data-cmd-inline="0"></div>':'<button type="button" class="bt bt-cmd'+classeAnimBt(c.animBt||"pulse")+'" data-commander="0" style="background:'+acc+';color:'+(s.texteBtn||"#fff")+'">'+esc(c.boutonTxt||"🛒 Commander")+'</button>')+'</div>';
};

/* ---------- 3. Le panneau de commande (fenêtre ou directement dans la page) ---------- */
function panneauCommande(b,lignes,inline){
  var c=b.c, s=b.s, acc=s.accent||"#FF7A1A", liv=+c.livraison||0;
  var fb={id:b.id,t:"catalogue",c:{titre:"",champs:Object.assign({},c.champs||champsSimples(),{produit:[0,0],quantite:[0,0]}),produitsTxt:"",zonesTxt:c.zonesTxt||"",bouton:c.bouton||"✅ Valider ma commande"},s:s};
  var form=formCommande(fb).replace(/^<h3[^>]*>[\s\S]*?<\/h3>/,"").replace(/(<form[^>]*>)/,'$1<input type="hidden" name="produit"><input type="hidden" name="quantite" value="1"><input type="hidden" name="montant"><input type="hidden" name="photo">');
  var l=lignes.map(function(x,k){ var a=x.a, ph=photosArticle(a)[0], opts=lignesOptions(a.options);
    return '<div class="cmd-ligne" data-ligne="'+k+'"><div class="cmd-art">'+(ph?'<img src="'+esc(ph)+'" alt="">':'<span class="cmd-art-ic">🛍️</span>')+'<div><b>'+esc(a.nom)+'</b><span style="color:'+acc+'">'+prixAff(prixDe(a.prix),c.monnaie||"FCFA")+'</span></div></div>'+
      opts.map(function(o,i){ return '<div class="cmd-opt"><span>'+esc(o[0])+'</span><div class="cmd-opt-l">'+o[1].map(function(v,j){ return '<button type="button" class="opt-bt'+(j?"":" on")+'" data-opt="'+i+'">'+esc(v)+'</button>'; }).join("")+'</div></div>'; }).join("")+
      '<div class="cmd-qte"><span>Quantité</span><div class="qte-bt"><button type="button" data-qte="-1" aria-label="Moins">−</button><b class="qte-v">'+(x.q||1)+'</b><button type="button" data-qte="1" aria-label="Plus">+</button></div></div></div>'; }).join("");
  var corps=l+'<div class="cmd-total">'+(liv?'<div><span>Livraison</span><span>'+prixAff(liv,c.monnaie||"FCFA")+'</span></div>':'')+'<div class="tot"><span>Total</span><b class="tot-v" style="color:'+acc+'"></b></div></div><p class="cmd-info">📝 Laisse ton numéro, le vendeur t’appelle pour confirmer.</p>'+form;
  return inline?'<div class="cmd-panneau en-ligne">'+corps+'</div>':'<div class="fen-fond fen-cmd" data-fen><div class="fen-boite cmd-panneau" style="background:#fff;color:#15112E"><button type="button" class="fen-x" data-fen-fermer aria-label="Fermer">✕</button>'+corps+'</div></div>';
}
function preparerPanneau(pan,b,lignes){ var fp=pan.querySelector('form'), ph=(photosArticle(lignes[0].a)||[]).filter(function(u){ return /^https?:/i.test(u); })[0]; if(fp&&fp.photo) fp.photo.value=ph||''; pan._lignes=lignes; pan._prixs=lignes.map(function(x){ return prixDe(x.a.prix); }); pan._liv=+b.c.livraison||0; pan._dev=b.c.monnaie||devisePrix(lignes[0]&&lignes[0].a.prix)||"FCFA"; majCommande(pan); }
majCommande=function(pan){
  pan=pan.classList.contains("cmd-panneau")?pan:(pan.querySelector(".cmd-panneau")||pan);
  var f=pan.querySelector("form"); if(!f||!pan._lignes) return; var tot=pan._liv, nbArt=0, txt=[];
  pan.querySelectorAll(".cmd-ligne").forEach(function(li,k){ var q=+li.querySelector(".qte-v").textContent||1, a=pan._lignes[k].a, choix=[].map.call(li.querySelectorAll(".cmd-opt"),function(o){ var on=o.querySelector(".opt-bt.on"); return on?on.textContent:""; }).filter(Boolean);
    tot+=pan._prixs[k]*q; nbArt+=q; txt.push(a.nom+(choix.length?" ("+choix.join(", ")+")":"")+" × "+q+(pan._prixs[k]?" – "+prixAff(pan._prixs[k],pan._dev):"")); });
  f.produit.value=txt.join(" ; "); f.quantite.value=nbArt; f.montant.value=tot>0?tot:"";
  var tv=pan.querySelector(".tot-v"); if(tv) tv.textContent=tot>0?prixAff(tot,pan._dev):"Prix à confirmer";
};
ouvrirCommande=function(el,i,lignes){
  var racine=el.closest("[data-b]"), b=blocDe(el); if(!b||!racine) return; var arts=articlesDe(b); lignes=lignes||(arts[i]?[{a:arts[i],q:1}]:[]); if(!lignes.length) return;
  var ancien=racine.querySelector(".fen-cmd"); if(ancien) ancien.remove();
  racine.insertAdjacentHTML("beforeend",panneauCommande(b,lignes,false));
  var fen=racine.querySelector(".fen-cmd"); preparerPanneau(fen.querySelector(".cmd-panneau"),b,lignes);
  if(!fen.closest("#apercu")){ document.body.style.overflow="hidden"; var t=fen.querySelector('input[name="tel"]'); if(t) setTimeout(function(){ t.focus(); },200); }
};
function remplirInline(z){ var r=z.closest("[data-b]"), b=blocDe(z); if(!b) return; var arts=articlesDe(b), lignes;
  if(z.hasAttribute("data-cmd-inline-multi")){ var q=r._q||{}; lignes=Object.keys(q).filter(function(k){ return q[k]>0; }).map(function(k){ return {a:arts[+k],q:q[k]}; }); if(!lignes.length){ z.innerHTML='<p class="aide cmd-vide">👆 Choisis tes articles avec <b>+</b>, puis remplis tes infos ici.</p>'; return; } }
  else lignes=[{a:arts[+(z.dataset.cmdInline||0)]||arts[0],q:1}];
  if(!lignes[0]||!lignes[0].a) return;
  z.innerHTML=panneauCommande(b,lignes,true); preparerPanneau(z.querySelector(".cmd-panneau"),b,lignes); }
setInterval(function(){ document.querySelectorAll("[data-cmd-inline]:not(.pret),[data-cmd-inline-multi]:not(.pret)").forEach(function(z){ z.classList.add("pret"); remplirInline(z); }); },700);

/* ---------- 4. Clics : choisir, plusieurs articles, flèches, demander le prix ---------- */
function majBarre(r){ var b=blocDe(r), arts=articlesDe(b), q=r._q||{}, n=0, tot=0; Object.keys(q).forEach(function(k){ n+=q[k]; tot+=prixDe(arts[+k].prix)*q[k]; });
  var bar=r.querySelector("[data-art-barre]"); if(bar){ bar.hidden=!n; bar.innerHTML='<span class="ab-g">🛒 '+n+' article'+(n>1?"s":"")+(tot?' · <b>'+prixAff(tot,b.c.monnaie||"FCFA")+'</b>':'')+'</span><span class="ab-d">Commander →</span>'; }
  var zi=r.querySelector("[data-cmd-inline-multi]"); if(zi) remplirInline(zi); }
document.addEventListener("click",function(e){
  var t=e.target; if(!t.closest) return;
  var mq=t.closest("[data-mq]"); if(mq){ e.preventDefault(); e.stopPropagation(); var r=mq.closest("[data-b]"), p=mq.dataset.mq.split(":"), i=+p[0]; r._q=r._q||{}; r._q[i]=Math.max(0,Math.min(99,(r._q[i]||0)+(+p[1]))); var v=r.querySelector('[data-mqv="'+i+'"]'); if(v) v.textContent=r._q[i]; var carte=mq.closest(".art-carte"); if(carte) carte.classList.toggle("choisie",r._q[i]>0); majBarre(r); return; }
  var bar=t.closest("[data-art-barre]"); if(bar){ e.preventDefault(); e.stopPropagation(); var r2=bar.closest("[data-b]"), b2=blocDe(r2), a2=articlesDe(b2), q2=r2._q||{}; ouvrirCommande(bar,0,Object.keys(q2).filter(function(k){ return q2[k]>0; }).map(function(k){ return {a:a2[+k],q:q2[k]}; })); return; }
  var cb=t.closest("[data-art-choix-bt]"); if(cb){ e.preventDefault(); e.stopPropagation(); var r3=cb.closest("[data-b]"), z=r3.querySelector("[data-cmd-inline]"); r3.querySelectorAll(".art-carte.choisie").forEach(function(x){ x.classList.remove("choisie"); }); cb.closest(".art-carte").classList.add("choisie"); if(z){ z.dataset.cmdInline=cb.dataset.artChoixBt; remplirInline(z); z.scrollIntoView({behavior:"smooth",block:"center"}); } return; }
  var df=t.closest("[data-defil]"); if(df){ e.preventDefault(); e.stopPropagation(); var zone=df.parentNode, cible=zone.querySelector(".art-grille,.art-defil"); if(cible) cible.scrollBy({left:(+df.dataset.defil)*cible.clientWidth*(cible.classList.contains("art-grille")&&!cible.classList.contains("disp-carrousel")?.75:1),behavior:"smooth"}); return; }
  var dp=t.closest("[data-demande-prix]"); if(dp){ e.preventDefault(); e.stopPropagation(); var b4=blocDe(dp), a4=articlesDe(b4)[+dp.dataset.demandePrix], num=String(b4.c.numero||"").replace(/\D/g,"");
    if(!num){ toast(dp.closest("#apercu")?"Ajoute ton numéro WhatsApp dans les réglages du bloc.":"Le vendeur n’a pas encore mis son numéro."); return; }
    if(dp.closest("#apercu")){ toast("Aperçu : le client écrira sur ton WhatsApp pour demander le prix."); return; }
    if(window.PAGEO_PUBLIC&&unJour("pageo-wa-"+PAGEO_PUBLIC.id)){ window.Pageo.compter(PAGEO_PUBLIC.id,"wa"); contactClic(PAGEO_PUBLIC.id,"whatsapp","Demande de prix : "+a4.nom); }
    var lien="https://wa.me/"+num+"?text="+encodeURIComponent("Bonjour, quel est le prix de « "+a4.nom+" » ? Je l’ai vu sur ta page."); setTimeout(function(){ if(window.pageoOuvrirApp) window.pageoOuvrirApp(lien); else location.href=lien; },180); return; }
},true);
/* Compteur « 2 / 5 » du carrousel */
document.addEventListener("scroll",function(e){ var g=e.target; if(!g.classList||!g.classList.contains("disp-carrousel")) return; var n=g.parentNode.querySelector(".art-compteur b"); if(n) n.textContent=Math.round(g.scrollLeft/g.clientWidth)+1; },true);

/* ---------- 5. Liaison des produits : tout bouton « Commander » sait quel produit ---------- */
function produitsPage(racine){ var l=[]; racine.querySelectorAll("[data-b]").forEach(function(el){ var b=blocDe(el); articlesDe(b).forEach(function(a,i){ l.push({el:el,b:b,i:i,a:a}); }); }); return l; }
DEFS.entete.ch=DEFS.entete.ch.concat([["produitLie","Produit commandé par le bouton « Commander »","produitlie"]]);
var _chV18=ch;
ch=function(id,lab,type,val,b){
  if(type!=="produitlie") return _chV18(id,lab,type,val,b);
  var opts=[['',"Automatique (Pagéo choisit, ou demande au client)"]]; ED.blocs.forEach(function(x){ articlesDe(x).forEach(function(a,i){ opts.push([x.id+":"+i,(x.t==="video"?"🎬 ":"🛍️ ")+a.nom]); }); });
  return '<div class="champ large"><label for="'+id+'">'+lab+'</label><select id="'+id+'">'+opts.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===(val||"")?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select><small class="aide">Le client verra directement ce produit (photo, nom, prix) en touchant « Commander ».</small></div>';
};
function choisirProduit(racine,l){
  var z=racine.querySelector(".pg")||racine; var ancien=document.getElementById("choix-produit"); if(ancien) ancien.remove();
  z.insertAdjacentHTML("beforeend",'<div class="fen-fond" id="choix-produit" data-fen><div class="fen-boite" style="background:#fff;color:#15112E"><button type="button" class="fen-x" data-fen-fermer aria-label="Fermer">✕</button><h3 style="margin:0 0 12px;font-size:18px">Quel produit veux-tu ?</h3><div class="choix-l">'+l.map(function(p,k){ var ph=photosArticle(p.a)[0]; return '<button type="button" class="choix-p" data-choix-p="'+k+'">'+(ph?'<img src="'+esc(ph)+'" alt="">':'<span class="cmd-art-ic">🛍️</span>')+'<span><b>'+esc(p.a.nom)+'</b>'+(prixDe(p.a.prix)?'<em>'+prixAff(prixDe(p.a.prix),p.b.c.monnaie||"FCFA")+'</em>':'')+'</span><i>›</i></button>'; }).join("")+'</div></div></div>');
  var f=document.getElementById("choix-produit"); f._l=l; if(!f.closest("#apercu")) document.body.style.overflow="hidden";
}
window.addEventListener("click",function(e){
  var t=e.target; if(!t.closest) return;
  var cp=t.closest("[data-choix-p]"); if(cp){ e.preventDefault(); e.stopPropagation(); var f=cp.closest("#choix-produit"), p=f._l[+cp.dataset.choixP]; f.remove(); ouvrirCommande(p.el,p.i); return; }
  var a=t.closest("[data-aller-commande]"); if(!a) return; var racine=a.closest(".pg"); if(!racine) return;
  var et=a.closest("[data-b]"), be=blocDe(et), lie=be&&be.c&&be.c.produitLie;
  if(lie){ var pp=lie.split(":"), el=racine.querySelector('[data-b="'+pp[0]+'"]'); if(el&&articlesDe(blocDe(el))[+pp[1]]){ e.preventDefault(); e.stopPropagation(); if(typeof fermerMenus==="function") fermerMenus(); ouvrirCommande(el,+pp[1]); return; } }
  if(racine.querySelector("form[data-commande]:not(.cmd-panneau form)")&&!racine.querySelector('[data-b] .fen-fond[data-fen]:not(.fen-cmd)')) return; /* un vrai bloc Commande : comportement habituel */
  var l=produitsPage(racine); if(!l.length) return;
  e.preventDefault(); e.stopPropagation(); if(typeof fermerMenus==="function") fermerMenus();
  if(l.length===1) ouvrirCommande(l[0].el,l[0].i); else choisirProduit(racine,l);
},true);

/* ---------- 6. Badge : un réglage du compte (activé par défaut) ---------- */
if(USER.badge===undefined) USER.badge=true;
badgeVisible=function(){ return window.PAGEO_PUBLIC?PAGEO_PUBLIC.badge!==false:USER.badge!==false; };
champsBadge=function(){ return '<div class="champ large regl-badge"><label>Badge « Créé avec Pagéo »</label><p class="aide" style="margin:0">Réglé pour toutes tes pages dans <a href="#profil">Mon profil</a> : <b>'+(USER.badge!==false?"activé ✅":"désactivé")+'</b>.</p></div>'; };
function carteBadgeProfil(){
  var s=$("s-profil"); if(!s) return; var z=$("profil-badge");
  var h='<div class="carte" id="profil-badge" style="margin-top:14px"><h3 style="margin:0 0 6px">🏷️ Badge « Créé avec Pagéo »</h3><label class="case-avis"><input type="checkbox" id="pf-badge"'+(USER.badge!==false?" checked":"")+'> <span><b>Afficher le badge en bas de toutes mes pages</b><small class="aide" style="display:block">Son bouton contient ton lien de parrainage : chaque personne qui s’inscrit grâce à tes pages te rapporte une commission. Si tu le désactives, il disparaît de toutes tes pages, même celles déjà publiées.</small></span></label></div>';
  if(z) z.outerHTML=h; else { var cs=s.querySelectorAll(".carte"), dern=cs.length?cs[cs.length-1]:s.lastElementChild; dern.insertAdjacentHTML("afterend",h); }
  $("pf-badge").addEventListener("change",async function(){ var v=this.checked, el=this;
    if(REEL){ try{ var r=await window.Pageo.sb.from("profils").update({badge:v}).eq("id",USER.id); if(r.error) throw r.error; }catch(err){ el.checked=!v; return toast(/badge/.test(String(err.message))?"Exécute d’abord le fichier SQL n° 11 dans Supabase.":msgErreur(err)); } }
    USER.badge=v; toast(v?"Badge activé sur toutes tes pages ✅":"Badge désactivé sur toutes tes pages ✅"); });
}
window.addEventListener("hashchange",function(){ if(location.hash==="#profil") setTimeout(carteBadgeProfil,80); });
if(location.hash==="#profil") setTimeout(carteBadgeProfil,400);

/* Quantité et choix dans le panneau (fenêtre ou dans la page) */
window.addEventListener("click",function(e){
  var t=e.target; if(!t.closest) return; var pan=t.closest(".cmd-panneau"); if(!pan) return;
  var q=t.closest("[data-qte]"); if(q){ e.preventDefault(); e.stopPropagation(); var v=q.closest(".cmd-ligne").querySelector(".qte-v"); v.textContent=Math.max(1,Math.min(99,(+v.textContent||1)+(+q.dataset.qte))); majCommande(pan); return; }
  var o=t.closest(".opt-bt"); if(o){ e.preventDefault(); e.stopPropagation(); o.parentNode.querySelectorAll(".opt-bt").forEach(function(x){ x.classList.toggle("on",x===o); }); majCommande(pan); }
},true);
/* Vidéo : les réglages de vente n'apparaissent que si « Vendre avec cette vidéo » est activé */
var _rregV18=rendreReglages;
rendreReglages=function(){ _rregV18.apply(this,arguments); var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b||b.t!=="video"||ONGLET_REG!=="contenu") return;
  var R=petit()?$("reglages-mobile"):$("reglages"); if(!R) return; var off=b.c.vendre!=="oui";
  ["c-vNom","c-vPrix","c-vOptions","c-vCmd","c-numero"].forEach(function(id){ var x=R.querySelector("#"+id); if(x){ var c=x.closest(".champ"); if(c) c.style.display=off?"none":""; } });
  [].forEach.call(R.querySelectorAll(".champ"),function(c){ if(/Infos demandées/.test(c.textContent)&&c.querySelector("input[type=checkbox]")) c.style.display=off?"none":""; });
  var v=R.querySelector("#c-vendre"); if(v&&!v._ok){ v._ok=1; v.addEventListener("change",function(){ setTimeout(rendreReglages,60); }); } };

/* =====================================================================
   VERSION 19 — Connexion fiable + groupe Pagéo
   ===================================================================== */

/* ---------- 1. Sur le vrai site : jamais de faux mode démonstration ---------- */
if(!REEL&&window.PAGEO_SITE){
  var ecranHS=document.createElement("div"); ecranHS.id="pageo-hors-ligne";
  ecranHS.innerHTML='<div class="hs-boite"><div class="hs-ic">📡</div><h1>Connexion à Pagéo impossible</h1><p>Ton téléphone n’arrive pas à joindre Pagéo pour le moment.</p><ul><li>Vérifie ta connexion Internet (données mobiles ou Wi-Fi).</li><li>Si tu as ouvert le lien depuis WhatsApp, Facebook ou TikTok, ouvre-le plutôt dans <b>Chrome</b> (les ⋮ en haut → « Ouvrir dans Chrome »).</li><li>Mets à jour ton navigateur s’il est ancien.</li></ul><button type="button" id="hs-reessayer">🔄 Réessayer</button><p class="hs-petit">Aucune donnée n’a été perdue.</p></div>';
  document.documentElement.classList.remove("ouvre-mode"); document.body.appendChild(ecranHS); document.documentElement.style.overflow="hidden";
  document.getElementById("hs-reessayer").addEventListener("click",function(){ location.reload(); });
}

/* ---------- 2. Connexion et inscription : pas d'attente sans fin ---------- */
var _msgErrV19=msgErreur;
msgErreur=function(err){ var m=String(err&&(err.message||err)||""); if(/DELAI_DEPASSE/.test(m)) return "Pagéo ne répond pas. Vérifie ton Internet, puis réessaie."; return _msgErrV19(err); };
function avecDelai(promesse,ms){ return Promise.race([promesse,new Promise(function(_,non){ setTimeout(function(){ non(new Error("DELAI_DEPASSE")); },ms); })]); }
if(REEL){ ["connecter","inscrire"].forEach(function(k){ var f=window.Pageo[k]; if(typeof f==="function") window.Pageo[k]=function(){ return avecDelai(f.apply(window.Pageo,arguments),45000); }; }); } /* plus long que les 2 essais automatiques (voir demandeFiable) */

/* ---------- 3. Carte « Rejoindre le groupe Pagéo » ---------- */
var GROUPE_TEXTE="Rejoins le groupe Pagéo : on t’apprend à bien utiliser tes pages, tu poses tes questions et tu découvres les erreurs courantes à éviter.";
function carteGroupe(){
  var anc=$("carte-groupe"); if(anc) anc.remove();
  var lien=REGLAGES.groupe||""; if(!lien) return;
  try{ if(localStorage.getItem("pageo-groupe-ferme")===lien) return; }catch(e){}
  var ch=$("chiffres"); if(!ch) return;
  ch.insertAdjacentHTML("beforebegin",'<div class="carte-groupe" id="carte-groupe"><div class="cg-ic">💬</div><div class="cg-txt"><b>Rejoins le groupe Pagéo</b><p>'+esc(REGLAGES.groupeTexte||GROUPE_TEXTE)+'</p></div><a class="btn cg-bt" href="'+esc(lien)+'" target="_blank" rel="noopener">Rejoindre le groupe</a><button type="button" class="cg-x" id="cg-x" aria-label="Fermer" title="J’ai déjà rejoint, ne plus afficher">✕</button></div>');
  $("cg-x").addEventListener("click",function(){ try{ localStorage.setItem("pageo-groupe-ferme",lien); }catch(e){} $("carte-groupe").remove(); toast("D’accord, la carte ne s’affichera plus."); });
}
window.addEventListener("hashchange",function(){ if(location.hash==="#tableau"||location.hash==="") setTimeout(carteGroupe,120); });
setTimeout(carteGroupe,600);
var _ctV19=chargerTout;
chargerTout=async function(){ var r=await _ctV19.apply(this,arguments); setTimeout(carteGroupe,50); return r; };
/* Administration → Réglages : lien et texte du groupe */
var _adminV19=admin;
admin=function(){ _adminV19(); if(ongletAdmin!=="reglages"||$("r-groupe")) return; var g=document.querySelector(".regl-gratuit"); if(!g) return;
  g.insertAdjacentHTML("beforebegin",'<div class="champ"><label for="r-groupe">Lien du groupe Pagéo (WhatsApp, Telegram…)</label><input id="r-groupe" placeholder="https://chat.whatsapp.com/…" value="'+esc(REGLAGES.groupe||"")+'"><span class="aide">Affiché dans le tableau de bord de chaque utilisateur. Vide = pas de carte.</span></div><div class="champ"><label for="r-groupe-txt">Texte de la carte du groupe</label><textarea id="r-groupe-txt" rows="2" maxlength="220" placeholder="'+esc(GROUPE_TEXTE)+'">'+esc(REGLAGES.groupeTexte||"")+'</textarea></div>');
  var ok=$("r-ok"), avant=ok.onclick; ok.onclick=function(e){ REGLAGES.groupe=$("r-groupe").value.trim(); REGLAGES.groupeTexte=$("r-groupe-txt").value.trim(); carteGroupe(); if(avant) return avant.call(this,e); };
};

/* =====================================================================
   VERSION 20 — Sécurité : code secret à 4 chiffres + reconnexion
   ===================================================================== */
var SECU={pinMin:15,inactJours:7,mdpJours:30};
var SECU_CLES={actif:"pageo-actif",mdp:"pageo-mdp-date",email:"pageo-email",essais:"pageo-pin-essais",msg:"pageo-secu-msg"};
function lsG(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lsS(k,v){ try{ if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} }
function clePin(){ return "pageo-pin-"+(USER.id||"x"); }
async function hachePin(pin){ var t=(USER.id||"")+":"+pin+":pageo";
  try{ var b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)); return Array.from(new Uint8Array(b)).map(function(x){ return x.toString(16).padStart(2,"0"); }).join(""); }
  catch(e){ var h=0; for(var i=0;i<t.length;i++){ h=(h*31+t.charCodeAt(i))|0; } return "s"+h; } }
function maintenant(){ return Date.now(); }
function noterActivite(){ if(!document.body.classList.contains("verrou-actif")) lsS(SECU_CLES.actif,String(maintenant())); }
var _actT=0; ["pointerdown","keydown","scroll","touchstart"].forEach(function(ev){ document.addEventListener(ev,function(){ var n=maintenant(); if(n-_actT>20000){ _actT=n; noterActivite(); } },{passive:true,capture:true}); });

/* ---------- Après chaque connexion avec le mot de passe ---------- */
if(REEL){ ["connecter","inscrire"].forEach(function(k){ var f=window.Pageo[k]; if(typeof f!=="function") return;
  window.Pageo[k]=async function(){ var r=await f.apply(window.Pageo,arguments); if(k==="connecter"&&r&&r.user&&lsG("pageo-pin-oublie")===r.user.id) lsS("pageo-pin-oublie","ok:"+r.user.id); /* code oublié + bon mot de passe : il pourra en choisir un nouveau */
    lsS(SECU_CLES.mdp,String(maintenant())); lsS(SECU_CLES.actif,String(maintenant())); lsS(SECU_CLES.essais,null); return r; }; }); }

/* ---------- Au démarrage : faut-il redemander le mot de passe ? ---------- */
async function forcerMotDePasse(raison){
  lsS(SECU_CLES.msg,raison||"Pour ta sécurité, entre à nouveau ton mot de passe."); lsS(SECU_CLES.essais,null);
  try{ await window.Pageo.sb.auth.signOut({scope:"local"}); }catch(e){}
  oublierSession();
  var deja=false; try{ deja=sessionStorage.getItem("pageo-force")==="1"; sessionStorage.setItem("pageo-force","1"); }catch(e){}
  if(deja){ try{ sessionStorage.removeItem("pageo-force"); }catch(e){} location.hash="#connexion"; messageConnexion(); return; } /* pas de boucle de rechargement */
  _rechargementSecu=true; location.hash="#connexion"; location.reload();
}
var _rechargementSecu=false; /* le message doit survivre au rechargement */
function messageConnexion(){ if(_rechargementSecu) return; var m=lsG(SECU_CLES.msg); if(!m) return; lsS(SECU_CLES.msg,null); var e=$("c-err"); if(e){ e.textContent="🔒 "+m; } var em=lsG(SECU_CLES.email), ci=$("c-id"); if(em&&ci&&!ci.value) ci.value=em; setTimeout(function(){ var p=$("c-mdp"); if(p) p.focus(); },200); }
var _drV20=demarrerReel;
demarrerReel=async function(){
  if(typeof PUBLIC!=="undefined"&&PUBLIC) return _drV20.apply(this,arguments);
  var lu=await lireSession(), s=lu.session;
  if(lu.souci&&!/access_token|type=|nouveau-mdp|recuperation|connexion|inscription/.test(location.hash)){ ecranSouci(lu.souci); return; }
  if(s){ var n=maintenant(), dm=+lsG(SECU_CLES.mdp)||0, da=+lsG(SECU_CLES.actif)||0;
    if(!dm){ lsS(SECU_CLES.mdp,String(n)); dm=n; } if(!da) da=n;
    if(n-dm>SECU.mdpJours*864e5) return forcerMotDePasse("Cela fait plus de "+SECU.mdpJours+" jours : pour ta sécurité, entre à nouveau ton mot de passe.");
    if(n-da>SECU.inactJours*864e5) return forcerMotDePasse("Tu n’es pas venu depuis plus de "+SECU.inactJours+" jours : pour ta sécurité, entre à nouveau ton mot de passe."); }
  try{ sessionStorage.removeItem("pageo-force"); }catch(e){}
  var r=await _drV20.apply(this,arguments);
  if($("ecran-souci")) return r; /* le compte n’est pas encore ouvert */
  if(!s) s=(await lireSession()).session;
  if(s&&USER.id){ if(USER.email) lsS(SECU_CLES.email,USER.email); verifierCode(true); } else messageConnexion();
  return r;
};
window.addEventListener("hashchange",function(){ if(location.hash==="#connexion") setTimeout(messageConnexion,60); });

/* ---------- Écran du code (créer / entrer) ---------- */
function ecranCode(mode){
  var ancien=$("verrou"); if(ancien) ancien.remove();
  var prenom=esc(USER.prenom||"");
  var titres={creer:["🔐","Crée ton code secret","<b>Choisis 4 chiffres faciles à retenir pour toi</b> (mais pas 1234 ni 0000).<br>Ce code protège ton compte : Pagéo te le demandera quand tu reviens après "+SECU.pinMin+" minutes d’absence.<br><span class=\"vr-fort\">Garde-le bien et ne le donne à personne.</span>"],
              confirmer:["🔁","Retape ton code","Tape <b>les mêmes 4 chiffres</b> une deuxième fois, pour être sûr que tu ne t’es pas trompé."],
              entrer:["🔒",(prenom?"Bonjour "+prenom+" 👋":"Bon retour 👋"),"Entre <b>ton code secret à 4 chiffres</b> pour ouvrir ton espace."]};
  var t=titres[mode];
  document.body.insertAdjacentHTML("beforeend",'<div id="verrou" class="verrou" data-mode="'+mode+'" role="dialog" aria-modal="true" aria-labelledby="vr-t"><div class="vr-boite"><div class="vr-ic">'+t[0]+'</div><h1 id="vr-t">'+t[1]+'</h1><p class="vr-txt">'+t[2]+'</p>'+(mode==="creer"?'<p class="vr-etape">Étape 1 sur 2</p>':mode==="confirmer"?'<p class="vr-etape">Étape 2 sur 2</p>':'')+'<div class="vr-points" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p class="vr-err" role="alert"></p><div class="vr-clavier">'+
    [1,2,3,4,5,6,7,8,9,"",0,"⌫"].map(function(k){ return k===""?'<span></span>':'<button type="button" data-vk="'+k+'" aria-label="'+(k==="⌫"?"Effacer":k)+'">'+k+'</button>'; }).join("")+'</div>'+
    (mode==="entrer"?'<button type="button" class="vr-lien" id="vr-oubli">J’ai oublié mon code → me reconnecter avec mon mot de passe</button>':'')+'</div></div>');
  document.body.classList.add("verrou-actif"); document.documentElement.style.overflow="hidden";
  var v=$("verrou"); v._code=""; return v;
}
function fermerVerrou(){ var v=$("verrou"); if(v) v.remove(); document.body.classList.remove("verrou-actif"); document.documentElement.style.overflow=""; lsS(SECU_CLES.actif,String(maintenant())); }
var _codeTemp="";
function codeFaible(c){ return /^(\d)\1{3}$/.test(c)||c==="1234"||c==="4321"||c==="0123"||c==="9876"; }
async function codeComplet(v){
  var c=v._code, mode=v.dataset.mode, err=v.querySelector(".vr-err");
  if(mode==="creer"){ if(codeFaible(c)){ err.textContent="Ce code est trop facile à deviner. Choisis-en un autre."; return razCode(v); } _codeTemp=c; ecranCode("confirmer"); return; }
  if(mode==="confirmer"){ if(c!==_codeTemp){ _codeTemp=""; var n=ecranCode("creer"); n.querySelector(".vr-err").textContent="Les deux codes ne sont pas pareils. Recommence."; return; }
    lsS(clePin(),await hachePin(c)); _codeTemp=""; lsS("pageo-pin-oublie",null); fermerVerrou(); toast("Code secret enregistré ✅ Garde-le bien."); return; }
  if(await hachePin(c)===lsG(clePin())){ lsS(SECU_CLES.essais,null); fermerVerrou(); return; }
  var e=(+lsG(SECU_CLES.essais)||0)+1; lsS(SECU_CLES.essais,String(e));
  if(e>=3) return forcerMotDePasse("3 codes faux de suite : pour ta sécurité, entre ton mot de passe.");
  v.classList.remove("secoue"); void v.offsetWidth; v.classList.add("secoue"); err.textContent="Code incorrect. Il te reste "+(3-e)+" essai"+(3-e>1?"s":"")+"."; razCode(v);
}
function razCode(v){ v._code=""; v.querySelectorAll(".vr-points i").forEach(function(i){ i.classList.remove("on"); }); }
function toucheCode(k){ var v=$("verrou"); if(!v) return; if(k==="⌫"){ v._code=v._code.slice(0,-1); } else if(v._code.length<4){ v._code+=String(k); v.querySelector(".vr-err").textContent=""; }
  v.querySelectorAll(".vr-points i").forEach(function(i,n){ i.classList.toggle("on",n<v._code.length); });
  if(v._code.length===4) setTimeout(function(){ codeComplet(v); },120); }
document.addEventListener("click",function(e){ var k=e.target.closest&&e.target.closest("[data-vk]"); if(k){ e.preventDefault(); toucheCode(k.dataset.vk==="⌫"?"⌫":+k.dataset.vk); return; }
  if(e.target.closest&&e.target.closest("#vr-oubli")){ e.preventDefault(); lsS("pageo-pin-oublie",USER.id||null); forcerMotDePasse("Entre ton mot de passe, puis choisis un nouveau code."); lsS(clePin(),null); } },true);
document.addEventListener("keydown",function(e){ if(!$("verrou")) return; if(/^\d$/.test(e.key)){ e.preventDefault(); toucheCode(+e.key); } else if(e.key==="Backspace"){ e.preventDefault(); toucheCode("⌫"); } });

/* ---------- Quand faut-il demander le code ? ---------- */
function verifierCode(demarrage){
  if(!REEL||(typeof PUBLIC!=="undefined"&&PUBLIC)||!USER.id||$("verrou")) return;
  if(!lsG(clePin())){ ecranCode("creer"); return; }
  var da=+lsG(SECU_CLES.actif)||0; if(maintenant()-da>SECU.pinMin*60000) ecranCode("entrer"); else if(demarrage) noterActivite();
}
document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") verifierCode(false); else noterActivite(); });
setInterval(function(){ if(document.visibilityState==="visible") verifierCode(false); },30000);

/* ---------- Réglages (administration) ---------- */
var _ctV20=chargerTout;
chargerTout=async function(){ var r=await _ctV20.apply(this,arguments); try{ var rg=await window.Pageo.reglages(); SECU.pinMin=+rg.secu_code_minutes||15; SECU.inactJours=+rg.secu_inactif_jours||7; SECU.mdpJours=+rg.secu_mdp_jours||30; }catch(e){} return r; };
var _adminV20=admin;
admin=function(){ _adminV20(); if(ongletAdmin!=="reglages"||$("r-secu-min")) return; var g=document.querySelector(".regl-gratuit"); if(!g) return;
  g.insertAdjacentHTML("beforebegin",'<div class="champ large regl-gratuit" style="margin-top:6px"><div class="fx-t">🔐 Sécurité des comptes</div></div>'+
    '<div class="champ"><label for="r-secu-min">Code à 4 chiffres demandé après (minutes d’absence)</label><input id="r-secu-min" type="number" min="1" value="'+SECU.pinMin+'"></div>'+
    '<div class="champ"><label for="r-secu-inact">Mot de passe redemandé après (jours sans venir)</label><input id="r-secu-inact" type="number" min="1" value="'+SECU.inactJours+'"></div>'+
    '<div class="champ"><label for="r-secu-mdp">Mot de passe redemandé au plus tard après (jours)</label><input id="r-secu-mdp" type="number" min="1" value="'+SECU.mdpJours+'"></div>');
};
/* Enregistrement (avant le bouton habituel, sans le bloquer) */
window.addEventListener("click",function(e){ if(!(e.target.closest&&e.target.closest("#r-ok"))||!$("r-secu-min")) return;
  SECU.pinMin=Math.max(1,+$("r-secu-min").value||15); SECU.inactJours=Math.max(1,+$("r-secu-inact").value||7); SECU.mdpJours=Math.max(1,+$("r-secu-mdp").value||30);
  if(REEL) window.Pageo.enregistrerReglages({secu_code_minutes:String(SECU.pinMin),secu_inactif_jours:String(SECU.inactJours),secu_mdp_jours:String(SECU.mdpJours)}).catch(function(err){ toast(msgErreur(err)); });
},true);

/* ---------- Mon profil : changer le code, déconnecter partout ---------- */
function carteSecuProfil(){
  var s=$("s-profil"); if(!s||!REEL) return; var z=$("profil-secu"); if(z) z.remove();
  var cs=s.querySelectorAll(".carte"), dern=cs.length?cs[cs.length-1]:s.lastElementChild;
  dern.insertAdjacentHTML("afterend",'<div class="carte" id="profil-secu" style="margin-top:14px"><h3 style="margin:0 0 6px">🔐 Sécurité</h3><p class="aide" style="margin:0 0 12px">Ton code secret est demandé après '+SECU.pinMin+' minutes d’absence. Si ton téléphone est perdu ou prêté, déconnecte ton compte partout.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-sec" id="pf-code">🔢 Changer mon code</button><button type="button" class="btn btn-sec" id="pf-partout" style="color:#DC2626">🚪 Se déconnecter de tous les appareils</button></div></div>');
  $("pf-code").onclick=function(){ ecranCode("creer"); };
  $("pf-partout").onclick=function(){ ouvrirModale('<div style="text-align:center"><div style="font-size:42px">🚪</div><h2 style="font-size:20px;margin:6px 0">Se déconnecter partout ?</h2><p class="aide">Tous les appareils connectés à ton compte (téléphones, ordinateurs) devront entrer à nouveau le mot de passe. Toi aussi.</p><div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px"><button class="btn btn-sec" id="dp-non">Annuler</button><button class="btn btn-pri" id="dp-oui" style="background:#EF4444">Oui, partout</button></div></div>');
    $("dp-non").onclick=fermerModale;
    $("dp-oui").onclick=async function(){ this.disabled=true; try{ await window.Pageo.sb.auth.signOut({scope:"global"}); }catch(err){} lsS(SECU_CLES.msg,"Ton compte a été déconnecté de tous les appareils. Entre ton mot de passe."); location.hash="#connexion"; location.reload(); }; };
}
window.addEventListener("hashchange",function(){ if(location.hash==="#profil") setTimeout(carteSecuProfil,120); });
if(location.hash==="#profil") setTimeout(carteSecuProfil,900);

/* =====================================================================
   VERSION 21 — Rien ne se perd : WhatsApp, clics d'inscription, 1 fois par jour,
   connexion qui réagit tout de suite
   ===================================================================== */
/* Une seule fois par personne, par élément et par jour */
function unJour(cle){ try{ var k="pg1-"+cle+"-"+new Date().toISOString().slice(0,10); if(localStorage.getItem(k)) return false; localStorage.setItem(k,"1"); }catch(e){} return true; }
/* Départ vers WhatsApp / clic d'inscription : une vraie ligne dans « Commandes » */
function contactClic(pageId,canal,message){ return; /* V33 : un clic n’est plus enregistré comme commande ou inscrit (pas de numéro) */
}
function contactClicAncien(pageId,canal,message){
  if(!REEL||!window.Pageo) return;
  try{ fetch(window.Pageo.url+"/rest/v1/rpc/contact_clic",{method:"POST",keepalive:true,headers:{apikey:window.Pageo.cle,"Content-Type":"application/json"},body:JSON.stringify({p_page:pageId,p_canal:canal,p_message:String(message||"").slice(0,500)})}).catch(function(){}); }catch(e){}
}
/* Page d'inscription (créateur visuel) : un clic sur « Réserver ma place », « Je m'inscris »… compte comme inscription */
document.addEventListener("click",function(e){
  if(!window.PAGEO_PUBLIC) return; var a=e.target.closest&&e.target.closest("#pg-public a,#pg-public button"); if(!a||a.closest("form")||a.closest("[data-fen]")||a.hasAttribute("data-wa")||a.hasAttribute("data-commander")) return;
  if(PAGEO_PUBLIC.type!=="inscription") return;
  var tx=String(a.textContent||"").replace(/\s+/g," ").trim(); if(!/r[ée]serv|inscri|rejoin|ma place|particip|je veux/i.test(tx)) return;
  if(unJour("pageo-inscr-"+PAGEO_PUBLIC.id)) contactClic(PAGEO_PUBLIC.id,"clic","A cliqué sur « "+tx.slice(0,60)+" »");
},true);
/* Le menu ☰ et les boutons WhatsApp de l'en-tête passent déjà par le même chemin (data-wa) */

/* Commandes : étiquette du canal */
var _cmdV21=commandes;
commandes=function(){ _cmdV21(); document.querySelectorAll("#tb-cmd tr[data-fiche]").forEach(function(tr){ var c=CONTACTS[+tr.dataset.fiche]; if(!c||!c.canal||c.canal==="formulaire") return; var td=tr.children[0]; if(td&&!td.querySelector(".canal")) td.insertAdjacentHTML("beforeend",'<br><span class="canal">'+(c.canal==="whatsapp"?"💬 Via WhatsApp":"👆 Clic « Réserver »")+'</span>'); }); };

/* ---------- Connexion : on voit tout de suite que ça marche ---------- */
/* L'écran est déjà dans la page (body.html) : il se montre dès la première seconde, avec le logo */
function ecranOuverture(on){ document.documentElement.classList.toggle("ouvre-mode",!!on); if(!on) document.querySelectorAll("#ouverture .ouv-lent").forEach(function(x){ x.remove(); }); }
/* L'écran d'ouverture disparaît dès que l'espace est prêt (sans attendre) */
var _drV21=demarrerReel;
demarrerReel=async function(){
  var lent=setTimeout(function(){ var z=document.querySelector("#ouverture .ouv-b"); if(z&&!z.querySelector(".ouv-lent")) z.insertAdjacentHTML("beforeend",'<p class="ouv-lent">La connexion Internet est lente…<br><button type="button" onclick="location.reload()">🔄 Réessayer</button></p>'); },12000);
  try{ return await _drV21.apply(this,arguments); }
  finally{ clearTimeout(lent); ecranOuverture(false); }
};

/* =====================================================================
   VERSION 22 — Partie A : texte riche, épaisseur des polices, images jamais coupées
   ===================================================================== */

/* ---------- Texte : titres, sous-titres, couleurs ---------- */
var TAILLES_FONT={1:".75em",2:".88em",3:"1em",4:"1.15em",5:"1.35em",6:"1.7em",7:"2.2em"};
function nettoyerRiche(html){
  var t=document.createElement("template"); t.innerHTML=String(html||"");
  var OK={H2:1,H3:1,H4:1,P:1,DIV:1,BR:1,B:1,STRONG:1,I:1,EM:1,U:1,SPAN:1,MARK:1,UL:1,OL:1,LI:1,FONT:1,A:1};
  function propre(n){
    [].slice.call(n.childNodes).forEach(function(x){
      if(x.nodeType===3) return; if(x.nodeType!==1){ x.remove(); return; }
      if(/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|SVG|MATH)$/i.test(x.tagName)){ x.remove(); return; }
      if(!OK[x.tagName]){ var f=document.createDocumentFragment(); while(x.firstChild) f.appendChild(x.firstChild); x.replaceWith(f); return propre(n); }
      var st=x.style, garde=[];
      if(st.color) garde.push("color:"+st.color); if(st.backgroundColor) garde.push("background-color:"+st.backgroundColor);
      if(st.textAlign&&/^(left|center|right|justify)$/.test(st.textAlign)) garde.push("text-align:"+st.textAlign);
      if(st.fontSize&&/^[\d.]+(em|px|rem|%)$/.test(st.fontSize)) garde.push("font-size:"+st.fontSize);
      if(x.tagName==="FONT"){ var sp=document.createElement("span"); if(/^[#\w(),.% ]+$/.test(x.getAttribute("color")||"")) garde.push("color:"+x.getAttribute("color")); if(x.getAttribute("size")) garde.push("font-size:"+(TAILLES_FONT[x.getAttribute("size")]||"1em")); while(x.firstChild) sp.appendChild(x.firstChild); x.replaceWith(sp); x=sp; }
      var al=x.getAttribute&&x.getAttribute("align"); if(al&&/^(left|center|right)$/.test(al)) garde.push("text-align:"+al);
      var href=x.tagName==="A"?x.getAttribute("href"):null;
      [].slice.call(x.attributes).forEach(function(a){ x.removeAttribute(a.name); });
      if(garde.length) x.setAttribute("style",garde.join(";"));
      if(href&&/^(https?:|mailto:|tel:)/i.test(href)){ x.setAttribute("href",href); x.setAttribute("target","_blank"); x.setAttribute("rel","noopener"); }
      propre(x);
    });
  }
  propre(t.content); return t.innerHTML;
}
DEFS.texte.ch=[["riche","Texte","riche"]];
DEFS.texte.c={riche:"<h2>Ton titre</h2><p>Écris ici ton texte. Sélectionne un mot pour le mettre en <b>gras</b> ou en couleur.</p>"};
var _rtV22=RENDUS.texte;
RENDUS.texte=function(b,T){ if(b.c.riche) return '<div class="riche">'+nettoyerRiche(b.c.riche)+'</div>'; return _rtV22(b,T); };
var _chV22=ch;
ch=function(id,lab,type,val,b){
  if(type!=="riche") return _chV22(id,lab,type,val,b);
  var dep=val||(b&&b.c.texte?txtRiche(b.c.texte).replace(/\n/g,"<br>"):"");
  var bt=function(cmd,arg,txt,titre){ return '<button type="button" data-rc="'+cmd+'"'+(arg?' data-ra="'+arg+'"':'')+' title="'+titre+'">'+txt+'</button>'; };
  return '<div class="champ large"><label>'+lab+'</label><div class="rc-barre" role="toolbar" aria-label="Mise en forme du texte">'+
    bt("formatBlock","h2","T1","Grand titre")+bt("formatBlock","h3","T2","Sous-titre")+bt("formatBlock","h4","T3","Petit titre")+bt("formatBlock","p","¶","Texte normal")+'<span class="rc-sep"></span>'+
    bt("bold","","<b>G</b>","Gras")+bt("italic","","<i>I</i>","Italique")+bt("underline","","<u>S</u>","Souligné")+'<span class="rc-sep"></span>'+
    '<label class="rc-coul" title="Couleur du texte">🎨<input type="color" data-rcc="foreColor" value="#E11D48"></label><label class="rc-coul" title="Surligner">🖍<input type="color" data-rcc="hiliteColor" value="#FDE68A"></label>'+
    '<select data-rcs title="Taille du texte sélectionné"><option value="">Taille</option><option value="2">Petite</option><option value="3">Normale</option><option value="5">Grande</option><option value="6">Très grande</option><option value="7">Énorme</option></select><span class="rc-sep"></span>'+
    bt("justifyLeft","","⬅","Aligner à gauche")+bt("justifyCenter","","⬌","Centrer")+bt("justifyRight","","➡","Aligner à droite")+bt("removeFormat","","⌫","Enlever la mise en forme")+
    '</div><div class="rc-zone riche" contenteditable="true" data-riche="1" role="textbox" aria-multiline="true">'+nettoyerRiche(dep)+'</div><small class="aide">Sélectionne un mot ou une phrase, puis choisis un style.</small></div>';
};
function blocTexteSel(){ return ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; }
function sauverRiche(z){ var b=blocTexteSel(); if(!b) return; b.c.riche=nettoyerRiche(z.innerHTML); clearTimeout(window._rcT); window._rcT=setTimeout(rendreApercu,300); }
document.addEventListener("input",function(e){ var z=e.target.closest&&e.target.closest("[data-riche]"); if(z) sauverRiche(z); });
document.addEventListener("mousedown",function(e){ if(e.target.closest&&e.target.closest(".rc-barre button")) e.preventDefault(); },true);
document.addEventListener("click",function(e){ var bt=e.target.closest&&e.target.closest("[data-rc]"); if(!bt) return; e.preventDefault(); var z=bt.closest(".champ").querySelector("[data-riche]"); z.focus();
  try{ document.execCommand("styleWithCSS",false,bt.dataset.rc==="hiliteColor"); }catch(x){}
  document.execCommand(bt.dataset.rc,false,bt.dataset.ra?"<"+bt.dataset.ra+">":null); sauverRiche(z); });
document.addEventListener("change",function(e){ var t=e.target; var z=t.closest&&t.closest(".champ")&&t.closest(".champ").querySelector("[data-riche]"); if(!z) return;
  if(t.matches("[data-rcc]")){ z.focus(); document.execCommand(t.dataset.rcc,false,t.value); sauverRiche(z); }
  if(t.matches("[data-rcs]")&&t.value){ z.focus(); document.execCommand("fontSize",false,t.value); t.value=""; sauverRiche(z); } });
/* Le texte collé depuis ailleurs est nettoyé */
document.addEventListener("paste",function(e){ var z=e.target.closest&&e.target.closest("[data-riche]"); if(!z) return; e.preventDefault(); var tx=(e.clipboardData||window.clipboardData).getData("text/plain"); document.execCommand("insertText",false,tx); },true);

/* ---------- Épaisseur des polices ---------- */
var _rregV22=rendreReglages;
rendreReglages=function(){ _rregV22.apply(this,arguments); if(ONGLET_REG!=="couleurs") return; var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b) return;
  var R=petit()?$("reglages-mobile"):$("reglages"), g=R&&R.querySelector(".reg-grille"); if(!g||g.querySelector("[data-poids]")) return;
  g.insertAdjacentHTML("beforeend",'<div class="champ"><label>Épaisseur de l’écriture</label><select data-poids>'+[["","Comme la police"],["300","Fine"],["400","Normale"],["600","Semi-grasse"],["800","Grasse"]].map(function(o){ return '<option value="'+o[0]+'"'+((b.s.poids||"")===o[0]?" selected":"")+'>'+o[1]+'</option>'; }).join("")+'</select></div>'); };
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-poids]")) return; var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b) return; b.s.poids=t.value; rendreApercu(); });
var _rbV22=rendreBloc;
rendreBloc=function(b){ var h=_rbV22(b); if(!b.s||!b.s.poids) return h; return h.replace(/^<div /,'<div data-poids="'+b.s.poids+'" '); };

/* ---------- Images jamais coupées ---------- */
if(DEFS.image&&!DEFS.image.ch.some(function(x){ return x[0]==="remplir"; })){ DEFS.image.ch=DEFS.image.ch.concat([["remplir","Si l’image n’a pas la forme choisie","choix:non=Image entière (jamais coupée)|oui=Remplir la forme (peut couper les bords)"]]); DEFS.image.c.remplir="non"; }

/* =====================================================================
   VERSION 23 — Créateur : ↶ Annuler / ↷ Rétablir
   ===================================================================== */
var HIST={avant:[],apres:[],courant:null,bloque:false,t:null};
function etatED(){ return JSON.stringify({blocs:ED.blocs,fond:ED.fond,imgFond:ED.imgFond,espace:ED.espace,titre:ED.titre}); }
function histoReset(){ HIST.avant=[]; HIST.apres=[]; HIST.courant=etatED(); majBoutonsHist(); }
function histoNoter(){
  if(HIST.bloque||location.hash!=="#editeur") return;
  var e=etatED(); if(HIST.courant===null){ HIST.courant=e; return; } if(e===HIST.courant) return;
  var avant=HIST.courant, nbAvant=(JSON.parse(avant).blocs||[]).length, nbApres=ED.blocs.length;
  /* les frappes rapides (texte) sont regroupées en une seule étape */
  var regroupe=HIST.frappe&&Date.now()-HIST.frappe<1200&&HIST.t&&Date.now()-HIST.t<1500&&nbAvant===nbApres;
  if(!regroupe){ HIST.avant.push(avant); if(HIST.avant.length>50) HIST.avant.shift(); }
  HIST.t=Date.now(); HIST.courant=e; HIST.apres=[]; majBoutonsHist();
  if(nbApres<nbAvant) toastAnnuler(nbAvant-nbApres>1?"Blocs supprimés":"Bloc supprimé");
}
function histoAppliquer(e){ var o=JSON.parse(e); HIST.bloque=true; ED.blocs=o.blocs; ED.fond=o.fond; ED.imgFond=o.imgFond; ED.espace=o.espace; ED.titre=o.titre;
  if(ED.sel&&!ED.blocs.some(function(b){ return b.id===ED.sel; })) ED.sel=null;
  try{ rendreEditeur(); }finally{ HIST.bloque=false; } HIST.courant=e; HIST.t=null; majBoutonsHist(); }
function annuler(){ if(!HIST.avant.length) return; HIST.apres.push(HIST.courant); histoAppliquer(HIST.avant.pop()); toast("↶ Action annulée"); }
function retablir(){ if(!HIST.apres.length) return; HIST.avant.push(HIST.courant); histoAppliquer(HIST.apres.pop()); toast("↷ Action rétablie"); }
function majBoutonsHist(){ var a=$("ed-annuler"), r=$("ed-retablir"); if(a) a.disabled=!HIST.avant.length; if(r) r.disabled=!HIST.apres.length; }
/* Boutons dans la barre du créateur */
(function(){ var pub=$("ed-partage")||$("ed-publier"); if(!pub) return;
  pub.insertAdjacentHTML("beforebegin",'<span class="hist-bts" role="group" aria-label="Historique"><button type="button" class="btn btn-sec" id="ed-annuler" title="Annuler (Ctrl + Z)" aria-label="Annuler" disabled>↶</button><button type="button" class="btn btn-sec" id="ed-retablir" title="Rétablir (Ctrl + Y)" aria-label="Rétablir" disabled>↷</button></span>');
  $("ed-annuler").addEventListener("click",annuler); $("ed-retablir").addEventListener("click",retablir); })();
/* On note chaque changement, quelle que soit sa source */
var _reV23=rendreEditeur; rendreEditeur=function(){ var r=_reV23.apply(this,arguments); histoNoter(); return r; };
var _raV23=rendreApercu; rendreApercu=function(){ var r=_raV23.apply(this,arguments); histoNoter(); return r; };
document.addEventListener("input",function(e){ if(location.hash==="#editeur"&&e.target.closest&&e.target.closest("#reglages,#reglages-mobile,#feuille-reg")){ HIST.frappe=Date.now(); clearTimeout(window._hT); window._hT=setTimeout(histoNoter,500); } });
/* Nouvelle page ou page modifiée : on repart d'un historique vide */
var _oeV23=ouvrirEditeur; ouvrirEditeur=function(){ var r=_oeV23.apply(this,arguments); setTimeout(histoReset,0); return r; };
var _mpV23=modifierPage; modifierPage=function(p){ var r=_mpV23.apply(this,arguments); setTimeout(histoReset,50); return r; };
window.addEventListener("hashchange",function(){ if(location.hash==="#editeur"&&HIST.courant===null) histoReset(); });
/* Raccourcis clavier (le texte en cours de frappe garde son propre « annuler ») */
document.addEventListener("keydown",function(e){ if(location.hash!=="#editeur"||!(e.ctrlKey||e.metaKey)) return; var t=e.target;
  if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  var k=e.key.toLowerCase(); if(k==="z"&&!e.shiftKey){ e.preventDefault(); annuler(); } else if(k==="y"||(k==="z"&&e.shiftKey)){ e.preventDefault(); retablir(); } });
/* Message « Bloc supprimé — Annuler » */
function toastAnnuler(txt){ var z=$("toast-annuler"); if(z) z.remove();
  /* V34 : message bref et discret ; pour revenir en arrière → bouton ↶ Annuler de la barre (ou Ctrl+Z) */
  document.body.insertAdjacentHTML("beforeend",'<div id="toast-annuler" role="status">🗑 '+txt+'</div>');
  z=$("toast-annuler"); clearTimeout(window._taT); window._taT=setTimeout(function(){ if(z) z.remove(); },1500); }

/* =====================================================================
   VERSION 24 — Partie B : sections, rangées (côte à côte), bouton Commander
   La liste des blocs reste la même (aucune page existante n'est cassée) :
   - un bloc « Section » porte le fond ;
   - les blocs qui suivent et qui ont « Dans la section » passent DEDANS ;
   - « À côté du bloc suivant » range deux ou trois blocs sur une même rangée.
   ===================================================================== */
DEFS.section={nom:"Section",ic:"📦",ch:[["titre","Titre de la section (facultatif)","texte"],["image","Image de fond (facultatif)","image"],["voile","Assombrir l’image de fond","choix:0=Non|0.25=Un peu|0.45=Moyen|0.65=Beaucoup"]],
  c:{titre:"",image:"",voile:"0.25"},s:{fond:"#F5F3FF",texte:"#15112E",padding:18,arrondi:20,marge:10,ombre:"aucune",bordEp:0,align:"left"}};
DEFS.boutoncmd={nom:"Bouton Commander",ic:"🛒",ch:[["texte","Texte du bouton","texte"],["animBt","Animation du bouton","choix:"+ANIMS_BT.map(function(a){ return a[0]+"="+a[1]; }).join("|")],["sous","Petite phrase sous le bouton (facultatif)","texte"]],
  c:{texte:"🛒 Je commande maintenant",animBt:"pulse",sous:"Livraison rapide · Paiement à la livraison"},s:{fond:"transparent",transparent:true,accent:"#FF7A1A",texteBtn:"#ffffff",padding:8,align:"center"}};
(function(){ var ordre=Object.keys(DEFS).filter(function(t){ return t!=="section"&&t!=="boutoncmd"; }); ordre.unshift("section"); var i=ordre.indexOf("catalogue"); ordre.splice(i<0?1:i+1,0,"boutoncmd");
  var h=ordre.map(function(t){ return '<button data-ajout="'+t+'"><span>'+DEFS[t].ic+'</span>'+DEFS[t].nom+(t==="section"||t==="boutoncmd"?' <em class="nouveau">Nouveau</em>':'')+'</button>'; }).join("");
  if($("palette")) $("palette").innerHTML=h; if($("tuiles")) $("tuiles").innerHTML=h; })();

RENDUS.section=function(b){ var c=b.c; return (c.titre?'<h2 class="sec-titre">'+esc(c.titre)+'</h2>':'')+'<div class="sec-contenu"></div>'; };
RENDUS.boutoncmd=function(b){ var c=b.c, s=b.s; return '<div class="bcmd"><button type="button" class="bt bt-cmd'+classeAnimBt(c.animBt)+'" data-cmd-auto style="background:'+s.accent+';color:'+s.texteBtn+'">'+esc(c.texte||"🛒 Commander")+'</button>'+(c.sous?'<small class="bcmd-sous">'+esc(c.sous)+'</small>':'')+'</div>'; };
/* Image de fond de la section */
var _rbV24=rendreBloc;
rendreBloc=function(b){ var h=_rbV24(b); if(b.t!=="section"||!b.c.image) return h; var v=+b.c.voile||0;
  return h.replace(/^(<div[^>]*?style=")([^"]*)"/,function(m,a,st){ return a+st+";background-image:linear-gradient(rgba(0,0,0,"+v+"),rgba(0,0,0,"+v+")),url('"+String(b.c.image).replace(/'/g,"%27")+"');background-size:cover;background-position:center\""; }); };

/* ---------- Assemblage : sections et rangées ---------- */
function sectionAuDessus(blocs,i){ for(var j=i-1;j>=0;j--){ if(blocs[j].t==="section") return j; if(!(blocs[j].s&&blocs[j].s.dans)) return -1; } return -1; }
function organiserSections(conteneur,blocs){
  if(!conteneur||!blocs||!blocs.length) return;
  var parId={}; [].forEach.call(conteneur.querySelectorAll("[data-b]"),function(el){ if(!parId[el.dataset.b]) parId[el.dataset.b]=el; });
  var zone=null;
  blocs.forEach(function(b,i){ var el=parId[b.id]; if(!el) return;
    if(b.t==="section"){ zone=el.querySelector(".sec-contenu"); el.classList.add("sec-bloc"); return; }
    if(b.s&&b.s.dans&&zone&&sectionAuDessus(blocs,i)>=0){ zone.appendChild(el); el.classList.add("sec-membre"); } else zone=null; });
  /* rangées « côte à côte » */
  var rang=null;
  blocs.forEach(function(b){ var el=parId[b.id]; if(!el||b.t==="section") { rang=null; return; }
    if(rang&&rang.parentNode===el.parentNode){ rang.appendChild(el); }
    else if(b.s&&b.s.cote){ rang=document.createElement("div"); rang.className="rangee"; el.parentNode.insertBefore(rang,el); rang.appendChild(el); }
    if(!(b.s&&b.s.cote)) rang=null; });
  [].forEach.call(conteneur.querySelectorAll(".rangee"),function(r){ r.style.setProperty("--n",Math.min(3,r.children.length)); });
  if(conteneur.id==="apercu") [].forEach.call(conteneur.querySelectorAll(".sec-contenu"),function(z){ if(!z.children.length) z.innerHTML='<p class="sec-vide">Section vide : ajoute des éléments juste en dessous, puis coche « Dans la section ».</p>'; });
}
var _raV24=rendreApercu;
rendreApercu=function(){ var r=_raV24.apply(this,arguments); organiserSections($("apercu"),ED.blocs); return r; };
var _appV24=afficherPagePublique;
afficherPagePublique=async function(){ var r=await _appV24.apply(this,arguments); var pg=$("pg-public"); if(pg&&window.PAGEO_BLOCS&&!window.PAGEO_LEGER) organiserSections(pg,Object.keys(PAGEO_BLOCS).map(function(k){ return PAGEO_BLOCS[k]; })); return r; };

/* ---------- Réglages : « Dans la section » et « À côté du bloc suivant » ---------- */
var _rregV24=rendreReglages;
rendreReglages=function(){ _rregV24.apply(this,arguments); if(ONGLET_REG!=="contenu") return; var i=ED.blocs.findIndex(function(x){ return x.id===ED.sel; }); if(i<0) return; var b=ED.blocs[i];
  var R=petit()?$("reglages-mobile"):$("reglages"), g=R&&R.querySelector(".reg-grille"); if(!g||g.querySelector(".place-bloc")) return;
  var possible=b.t!=="section"&&(i>0&&(ED.blocs[i-1].t==="section"||(ED.blocs[i-1].s&&ED.blocs[i-1].s.dans&&sectionAuDessus(ED.blocs,i-1)>=0)));
  var h='<div class="champ large place-bloc"><label>Place de ce bloc</label>';
  if(b.t==="section") h+='<p class="aide" style="margin:0 0 8px">Pour remplir la section : ajoute des blocs juste en dessous, puis coche « Dans la section » sur chacun. Les nouveaux blocs ajoutés pendant que la section est choisie y vont tout seuls.</p><button type="button" class="btn btn-sec btn-pe" data-sec-ajout>＋ Ajouter un élément dans cette section</button>';
  else { h+='<label class="case-avis"><input type="checkbox" data-place="dans" '+(b.s.dans?"checked":"")+(possible||b.s.dans?"":" disabled")+'> <span><b>📦 Dans la section au-dessus</b><small class="aide" style="display:block">'+(possible||b.s.dans?"Le bloc prend le fond de la section, sans séparation.":"Il faut d’abord un bloc Section juste au-dessus.")+'</small></span></label>';
    h+='<label class="case-avis" style="margin-top:8px"><input type="checkbox" data-place="cote" '+(b.s.cote?"checked":"")+'> <span><b>↔ À côté du bloc suivant</b><small class="aide" style="display:block">Sur ordinateur, les deux blocs se mettent sur la même rangée (3 au maximum). Sur téléphone, ils restent l’un sous l’autre.</small></span></label>'; }
  g.insertAdjacentHTML("afterbegin",h+'</div>'); };
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-place]")) return; var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b) return; b.s[t.dataset.place]=t.checked; rendreApercu(); });
/* Ajouter un bloc pendant qu'une section (ou un de ses blocs) est choisie : il va dans la section */
var _ajoutSec=null;
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("#palette [data-ajout],#tuiles [data-ajout]"); if(!a) return;
  var i=ED.blocs.findIndex(function(x){ return x.id===ED.sel; }), b=ED.blocs[i];
  _ajoutSec=(b&&(b.t==="section"||(b.s&&b.s.dans)))&&a.dataset.ajout!=="section"?true:false; },true);
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("#palette [data-ajout],#tuiles [data-ajout]"); if(!a||!_ajoutSec) return; _ajoutSec=null;
  setTimeout(function(){ var n=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(n&&n.t!=="section"){ n.s.dans=true; n.s.fond="transparent"; n.s.transparent=true; rendreEditeur(); } },0); });
document.addEventListener("click",function(e){ if(!(e.target.closest&&e.target.closest("[data-sec-ajout]"))) return; e.preventDefault(); var p=$("tuiles")||$("palette"); if(p){ p.scrollIntoView({behavior:"smooth",block:"center"}); p.classList.remove("sec-appel"); void p.offsetWidth; p.classList.add("sec-appel"); } toast("Choisis l’élément à ajouter : il ira dans la section."); });

/* ---------- Bouton Commander : relié tout seul au produit de sa section ---------- */
function produitsProches(el){
  var sec=el.closest(".sec-contenu"), racine=el.closest(".pg"), zone=sec||racine; if(!zone) return [];
  var l=[]; [].forEach.call(zone.querySelectorAll("[data-b]"),function(x){ var b=blocDe(x); articlesDe(b).forEach(function(a,i){ l.push({el:x,b:b,i:i,a:a}); }); });
  if(!l.length&&sec&&racine) [].forEach.call(racine.querySelectorAll("[data-b]"),function(x){ var b=blocDe(x); articlesDe(b).forEach(function(a,i){ l.push({el:x,b:b,i:i,a:a}); }); });
  return l;
}
document.addEventListener("click",function(e){ var bt=e.target.closest&&e.target.closest("[data-cmd-auto]"); if(!bt) return; e.preventDefault(); e.stopPropagation();
  var l=produitsProches(bt); if(!l.length){ toast(bt.closest("#apercu")?"Ajoute un bloc « Produits à vendre » (dans la même section) : le bouton s’y reliera tout seul.":"Produit bientôt disponible."); return; }
  if(window.PAGEO_PUBLIC&&unJour("pageo-bcmd-"+PAGEO_PUBLIC.id)) window.Pageo.compter(PAGEO_PUBLIC.id,"clics");
  if(l.length===1) ouvrirCommande(l[0].el,l[0].i); else choisirProduit(bt.closest(".pg")||document.body,l); },true);

/* =====================================================================
   VERSION 25 — « Que fait ce bouton ? » : WhatsApp, lien, formulaire puis lien, appel, descendre
   Les boutons déjà créés restent des boutons WhatsApp (action par défaut).
   ===================================================================== */
DEFS.bouton.nom="Bouton";
DEFS.bouton.ch=[
  ["action","Que fait ce bouton ?","choix:whatsapp=💬 Écrire sur WhatsApp|lien=🔗 Ouvrir un lien|formulaire=📝 Ouvrir le formulaire de la page|appel=📞 Appeler|bas=⬇️ Descendre au bloc suivant"],
  ["texte","Texte du bouton","texte"],
  ["numero","Numéro (WhatsApp ou appel)","texte"],
  ["message","Message pré-écrit (WhatsApp)","texte"],
  ["lien","Lien à ouvrir (si « Ouvrir un lien »)","texte"],
  ["onglet","Où s’ouvre le lien ?","choix:nouveau=Dans un nouvel onglet|meme=Dans la même page"],
  ["apres","Après l’envoi du formulaire, aller vers (facultatif)","texte"],
  ["animBt","Animation du bouton","choix:"+ANIMS_BT.map(function(a){ return a[0]+"="+a[1]; }).join("|")]
];
DEFS.bouton.c.action=DEFS.bouton.c.action||"whatsapp"; DEFS.bouton.c.onglet="nouveau";
RENDUS.bouton=function(b,T,bt){
  var c=b.c, a=c.action||"whatsapp", st=bt||("background:"+(b.s.accent||"#22C55E")+";color:#fff");
  if(a==="whatsapp") return '<div class="cib"><a class="bt" href="#" data-wa style="'+st+'">'+esc(c.texte)+'</a></div>'; /* identique à avant */
  var cl="bt"+(typeof classeAnimBt==="function"?classeAnimBt(c.animBt):"");
  if(a==="lien"){ var u=/^https?:\/\//i.test(c.lien||"")?c.lien:"#"; return '<div class="cib"><a class="'+cl+'" href="'+esc(u)+'" data-btlien'+(c.onglet==="meme"?'':' target="_blank" rel="noopener"')+' style="'+st+'">'+esc(c.texte||"Ouvrir")+'</a></div>'; }
  if(a==="appel"){ var n=String(c.numero||"").replace(/[^\d+]/g,""); return '<div class="cib"><a class="'+cl+'" href="tel:'+esc(n)+'" data-appel style="'+st+'">'+esc(c.texte||"📞 Appeler")+'</a></div>'; }
  if(a==="formulaire") return '<div class="cib"><button type="button" class="'+cl+'" data-btform style="'+st+'">'+esc(c.texte||"Je m’inscris")+'</button></div>';
  return '<div class="cib"><button type="button" class="'+cl+'" data-btbas style="'+st+'">'+esc(c.texte||"⬇️ En savoir plus")+'</button></div>';
};
/* Le formulaire de la page : on l'ouvre (fenêtre) ou on y descend, et on garde le lien « après l'envoi » */
function blocFormulaire(depuis){
  var racine=depuis.closest(".pg")||document, l=[].slice.call(racine.querySelectorAll("[data-b]"));
  return l.filter(function(x){ var b=blocDe(x); return b&&(b.t==="commande"||b.t==="inscription"||b.t==="formulaire"); })[0]||null;
}
document.addEventListener("click",function(e){
  var t=e.target; if(!t.closest) return; var dansApercu=!!t.closest("#apercu");
  var bf=t.closest("[data-btform]"); if(bf){ e.preventDefault(); e.stopPropagation();
    var el=blocFormulaire(bf); if(!el){ toast(dansApercu?"Ajoute un bloc Formulaire (inscription ou commande) dans la page : ce bouton l’ouvrira.":"Formulaire bientôt disponible."); return; }
    var bb=blocDe(bf.closest("[data-b]")), bForm=blocDe(el); if(bb&&bb.c.apres&&/^https?:\/\//i.test(bb.c.apres)&&bForm){ bForm.c.redirection=bb.c.apres; }
    if(window.PAGEO_PUBLIC&&unJour("pageo-btform-"+PAGEO_PUBLIC.id)) window.Pageo.compter(PAGEO_PUBLIC.id,"clics");
    var o=el.querySelector("[data-fen-ouvrir]"); if(o&&typeof ouvrirFen==="function"){ ouvrirFen(el); return; }
    el.scrollIntoView({behavior:"smooth",block:"center"}); setTimeout(function(){ var i=el.querySelector("input,select,textarea"); if(i) i.focus(); },500); return; }
  var bl=t.closest("[data-btlien]"); if(bl){ if(dansApercu){ e.preventDefault(); toast("Sur la vraie page : ouvre "+(bl.getAttribute("href")==="#"?"le lien (à coller dans le réglage)":bl.getAttribute("href"))); return; }
    if(bl.getAttribute("href")==="#"){ e.preventDefault(); return; }
    if(window.PAGEO_PUBLIC&&unJour("pageo-btlien-"+PAGEO_PUBLIC.id)) window.Pageo.compter(PAGEO_PUBLIC.id,"clics"); return; }
  var bd=t.closest("[data-btbas]"); if(bd){ e.preventDefault(); var cur=bd.closest("[data-b]"), suiv=cur&&cur.nextElementSibling; while(suiv&&!suiv.hasAttribute("data-b")) suiv=suiv.nextElementSibling; if(suiv) suiv.scrollIntoView({behavior:"smooth",block:"start"}); return; }
  var ba=t.closest("a[data-appel]"); if(ba&&dansApercu){ e.preventDefault(); toast("Sur la vraie page : lance l’appel."); }
},true);

/* =====================================================================
   VERSION 26 — Relancer ses inscrits : message personnalisé + lien, relance en série
   ===================================================================== */
var RELANCE={msg:"",lien:"",serie:null};
var MSG_DEFAUT="Bonjour {prenom} 👋, c’est {moi}. Merci pour ton inscription à « {page} ». Pour la suite, clique ici : {lien}";
function chargerRelance(){ if(!REEL||!window.Pageo||!USER.id) return; window.Pageo.sb.from("profils").select("relance_message, relance_lien").eq("id",USER.id).maybeSingle().then(function(r){ if(r&&r.data){ RELANCE.msg=r.data.relance_message||""; RELANCE.lien=r.data.relance_lien||""; } if(location.hash==="#commandes") commandes(); }); }
function messageRelance(c){ var p=String(c.nom||"").trim().split(/\s+/)[0]||"";
  return (RELANCE.msg||MSG_DEFAUT).replace(/\{prenom\}/g,p).replace(/\{nom\}/g,c.nom||"").replace(/\{page\}/g,(c.page&&c.page.titre)||"").replace(/\{lien\}/g,RELANCE.lien||"").replace(/\{moi\}/g,((USER.prenom||"")+" "+(USER.nom||"")).trim()); }
function lienWaRelance(c){ return "https://wa.me/"+String(c.tel||"").replace(/\D/g,"")+"?text="+encodeURIComponent(messageRelance(c)); }
function inscritsARelancer(){ return CONTACTS.filter(function(c){ return c.type==="Inscrit"&&!c.relanceLe&&!c.converti&&String(c.tel||"").replace(/\D/g,"").length>=8; }); }
async function noterRelance(c){ c.relanceLe=new Date().toISOString(); if(REEL&&c.id){ try{ await window.Pageo.sb.from("contacts").update({relance_le:c.relanceLe}).eq("id",c.id); }catch(e){} } }
/* Carte de relance au-dessus du tableau + colonne « Relance » pour les inscrits */
var _cmdV26=commandes;
commandes=function(){ _cmdV26.apply(this,arguments);
  var ins=CONTACTS.filter(function(c){ return c.type==="Inscrit"; }); var z=$("relance-carte");
  if(!ins.length){ if(z) z.remove(); return; }
  var faits=ins.filter(function(c){ return c.relanceLe; }).length, ok=ins.filter(function(c){ return c.converti; }).length, aFaire=inscritsARelancer().length;
  if(!z){ $("cmd-chiffres").insertAdjacentHTML("afterend",'<div class="carte relance" id="relance-carte"></div>'); z=$("relance-carte"); }
  if(!z.dataset.ouvert){ z.innerHTML='<div class="rl-tete"><div><b>💬 Relancer mes inscrits</b><br><span class="aide">'+aFaire+' à relancer · '+faits+' relancé'+(faits>1?"s":"")+' · '+ok+' ✅ ont suivi</span></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sec btn-pe" id="rl-reg">✏️ Mon message</button>'+(aFaire?'<button class="btn btn-pri btn-pe" id="rl-serie">▶ Relancer en série ('+aFaire+')</button>':'')+'</div></div>'; }
  [].forEach.call(document.querySelectorAll("#tb-cmd tr[data-fiche]"),function(tr){ var c=CONTACTS[+tr.dataset.fiche]; if(!c||c.type!=="Inscrit"||tr.querySelector(".rl-l")) return; var td=tr.children[3]; if(!td) return;
    td.insertAdjacentHTML("beforeend",'<div class="rl-l">'+(c.converti?'<span class="rl-ok">✅ A suivi</span>':(c.relanceLe?'<span class="rl-fait">💬 Relancé le '+new Date(c.relanceLe).toLocaleDateString("fr-FR",{day:"numeric",month:"short"})+'</span>':'<span class="rl-non">⏳ Pas encore relancé</span>'))+
      '<div style="display:flex;gap:4px;margin-top:4px;flex-wrap:wrap"><a class="mini-bt" data-rl-un="'+tr.dataset.fiche+'" href="'+esc(lienWaRelance(c))+'" target="_blank" rel="noopener">'+(c.relanceLe?"💬 Relancer encore":"💬 Relancer")+'</a><button class="mini-bt" data-rl-ok="'+tr.dataset.fiche+'">'+(c.converti?"↩︎":"✅ A suivi")+'</button></div></div>'); });
};
function ecranMessage(){ var z=$("relance-carte"); z.dataset.ouvert="1";
  z.innerHTML='<b>✏️ Mon message de relance</b><p class="aide" style="margin:4px 0 8px">Les mots entre accolades se remplacent tout seuls : <code>{prenom}</code> <code>{nom}</code> <code>{page}</code> <code>{lien}</code> <code>{moi}</code></p>'+
    '<textarea id="rl-msg" rows="4" style="width:100%">'+esc(RELANCE.msg||MSG_DEFAUT)+'</textarea><label class="lab" style="margin-top:8px;display:block">Mon lien à envoyer (groupe, inscription SDA, Chariow, site…)</label><input id="rl-lien" class="sel" style="width:100%" placeholder="https://…" value="'+esc(RELANCE.lien)+'">'+
    '<p class="aide" style="margin:8px 0">Aperçu : <i id="rl-apercu"></i></p><div style="display:flex;gap:8px"><button class="btn btn-pri btn-pe" id="rl-ok">Enregistrer</button><button class="btn btn-sec btn-pe" id="rl-annul">Annuler</button></div>';
  var maj=function(){ var m=RELANCE.msg, l=RELANCE.lien; RELANCE.msg=$("rl-msg").value; RELANCE.lien=$("rl-lien").value.trim(); $("rl-apercu").textContent=messageRelance({nom:"Awa Traoré",page:{titre:"Ma formation"}}); RELANCE.msg=m; RELANCE.lien=l; };
  $("rl-msg").oninput=maj; $("rl-lien").oninput=maj; maj();
  $("rl-annul").onclick=function(){ delete z.dataset.ouvert; commandes(); };
  $("rl-ok").onclick=async function(){ var m=$("rl-msg").value.trim(), l=$("rl-lien").value.trim(); if(l&&!/^https?:\/\//i.test(l)){ toast("Le lien doit commencer par https://"); return; }
    RELANCE.msg=m; RELANCE.lien=l; if(REEL){ try{ var r=await window.Pageo.sb.from("profils").update({relance_message:m,relance_lien:l}).eq("id",USER.id); if(r.error) throw r.error; }catch(err){ toast(msgErreur(err)); return; } }
    delete z.dataset.ouvert; commandes(); toast("Message enregistré ✅"); };
}
/* Relance en série : un inscrit après l'autre */
function serieSuivant(){ RELANCE.passes=RELANCE.passes||new Set(); var l=inscritsARelancer().filter(function(x){ return !RELANCE.passes.has(x); }); var b=$("rl-barre"); if(!l.length){ if(b) b.remove(); RELANCE.serie=null; toast("🎉 Tous tes inscrits ont été relancés !"); commandes(); return; }
  var c=l[0]; RELANCE.serie={c:c,total:RELANCE.serie?RELANCE.serie.total:l.length};
  if(!b){ document.body.insertAdjacentHTML("beforeend",'<div id="rl-barre" role="status"></div>'); b=$("rl-barre"); }
  var fait=RELANCE.serie.total-l.length;
  b.innerHTML='<span>💬 Relance '+(fait+1)+' / '+RELANCE.serie.total+' : <b>'+esc(c.nom)+'</b></span><a class="btn btn-pri btn-pe" id="rl-go" href="'+esc(lienWaRelance(c))+'" target="_blank" rel="noopener">Ouvrir WhatsApp</a><button class="btn btn-sec btn-pe" id="rl-saute">Passer</button><button class="rl-x" id="rl-stop" aria-label="Arrêter">✕</button>';
  $("rl-go").onclick=function(){ noterRelance(c).then(function(){ commandes(); }); setTimeout(serieSuivant,400); };
  $("rl-saute").onclick=function(){ RELANCE.passes.add(c); serieSuivant(); };
  $("rl-stop").onclick=function(){ b.remove(); RELANCE.serie=null; commandes(); };
}
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest) return;
  if(t.closest("#rl-reg")){ e.preventDefault(); ecranMessage(); return; }
  if(t.closest("#rl-serie")){ e.preventDefault(); if(!RELANCE.lien&&!RELANCE.msg){ toast("Écris d’abord ton message et ton lien ✏️"); ecranMessage(); return; } RELANCE.serie=null; RELANCE.passes=new Set(); serieSuivant(); return; }
  var u=t.closest("[data-rl-un]"); if(u){ e.stopPropagation(); var c=CONTACTS[+u.dataset.rlUn]; if(c) noterRelance(c).then(function(){ commandes(); }); return; }
  var k=t.closest("[data-rl-ok]"); if(k){ e.preventDefault(); e.stopPropagation(); var c2=CONTACTS[+k.dataset.rlOk]; if(!c2) return; c2.converti=!c2.converti; if(REEL&&c2.id){ window.Pageo.sb.from("contacts").update({converti:c2.converti}).eq("id",c2.id).then(function(){}); } commandes(); return; }
},true);
window.addEventListener("hashchange",function(){ if(location.hash==="#commandes"&&!RELANCE._charge){ RELANCE._charge=true; chargerRelance(); } });
if(location.hash==="#commandes"){ RELANCE._charge=true; setTimeout(chargerRelance,1200); }

/* =====================================================================
   VERSION 27 — Ouverture plus rapide : toutes les demandes à la base partent EN MÊME TEMPS
   (avant : l'une après l'autre). Les données et les calculs restent exactement les mêmes.
   ===================================================================== */
var _ctV27=chargerTout;
chargerTout=async function(){
  var P=window.Pageo; if(!REEL||!P) return _ctV27.apply(this,arguments);
  var noms=["reglages","lienPaiementPourMoi","mesPages","contacts","mesFilleuls","mesCommissions"], orig={};
  noms.forEach(function(n){ if(typeof P[n]!=="function") return; orig[n]=P[n];
    var pr=orig[n].call(P); pr.catch(function(){}); /* la demande part tout de suite */
    P[n]=function(){ P[n]=orig[n]; return pr; }; /* le premier appel reçoit la réponse déjà en route */ });
  try{ return await _ctV27.apply(this,arguments); }
  finally{ noms.forEach(function(n){ if(orig[n]) P[n]=orig[n]; }); }
};

/* =====================================================================
   VERSION 29 — Code secret gardé dans le compte (créé une seule fois) +
   relancer les inscrits depuis la cloche des notifications
   ===================================================================== */
/* 1. Le code secret suit le compte : nouveau téléphone ou nouvelle adresse → pas besoin de le recréer */
var _vcV29=verifierCode, PIN_SYNC=false;
verifierCode=function(demarrage){
  if(!REEL||(typeof PUBLIC!=="undefined"&&PUBLIC)||!USER.id||$("verrou")) return;
  /* Code oublié, mot de passe retapé : on choisit un nouveau code (avant : l’ancien code était redemandé sans fin) */
  if(lsG("pageo-pin-oublie")==="ok:"+USER.id){ ecranCode("creer"); return; }
  if(lsG(clePin())||PIN_SYNC) return _vcV29.apply(this,arguments);
  PIN_SYNC=true; var args=arguments, self=this;
  window.Pageo.sb.from("profils").select("pin_hash").eq("id",USER.id).maybeSingle().then(function(r){
    if(r&&r.data&&r.data.pin_hash){ lsS(clePin(),r.data.pin_hash); lsS(SECU_CLES.actif,null); /* → « Entre ton code » */ }
    _vcV29.apply(self,args);
  },function(){ _vcV29.apply(self,args); });
};
/* Quand le code est créé ou changé ici, il est aussi gardé dans le compte */
var _lsSV29=lsS;
lsS=function(k,v){ _lsSV29(k,v); if(REEL&&USER.id&&k===clePin()&&v&&window.Pageo){ window.Pageo.sb.from("profils").update({pin_hash:v}).eq("id",USER.id).then(function(){},function(){}); } };

/* 2. La cloche : les nouveaux inscrits aussi, avec « 💬 Relancer » */
var _rnV29=rendreNotifs;
rendreNotifs=function(){ _rnV29.apply(this,arguments);
  var lim=Date.now()-7*864e5, ins=CONTACTS.filter(function(c){ return c.type==="Inscrit"&&!c.lu&&!c.converti&&!c.relanceLe&&(!c.cree||new Date(c.cree).getTime()>lim); }); if(!ins.length) return;
  var n=$("nb-notifs"), avant=+(n.textContent||0); n.textContent=avant+ins.length; n.style.display="";
  var p=$("panneau-notifs"), tete=p.querySelector("b");
  var h=ins.slice(0,30).map(function(c){ var i=CONTACTS.indexOf(c), rel=typeof lienWaRelance==="function"&&String(c.tel||"").replace(/\D/g,"").length>=8;
    return '<div class="notif notif-ins"><a href="#commandes" data-notif="'+i+'">👥 <b>Nouvel inscrit</b> : '+esc(c.nom||"")+'<br><span class="aide">'+esc((c.page&&c.page.titre)||"")+(c.relanceLe?" · 💬 déjà relancé":"")+'</span></a>'+
      (rel?'<a class="mini-bt" data-rl-un="'+i+'" href="'+esc(lienWaRelance(c))+'" target="_blank" rel="noopener">💬 Relancer</a>':'')+'</div>'; }).join("");
  if(tete) tete.insertAdjacentHTML("afterend",h); else p.insertAdjacentHTML("afterbegin",h);
};
/* Toucher « Relancer » dans la cloche marque l'inscrit comme lu et relancé */
function luEnBase(c){ if(!c) return; c.lu=true; if(REEL&&c.id&&window.Pageo){ window.Pageo.marquerLu(c.id).then(function(){},function(){}); } }
document.addEventListener("click",function(e){ var u=e.target.closest&&e.target.closest("#panneau-notifs [data-rl-un], #panneau-notifs [data-notif]"); if(!u) return; luEnBase(CONTACTS[+(u.dataset.rlUn||u.dataset.notif)]); setTimeout(rendreNotifs,300); },true);

/* =====================================================================
   VERSION 30 — Notifications des commandes et inscriptions sur le téléphone
   ===================================================================== */
var VAPID_PUBLIC="BMG0KEHydc4K-EwHRCeTI5ELAhikpiYBLTjMCTMopU2a2BHYH1HSSxG4AuTY4thOw_Ia8I4Mplonv2wT-ENf9GE";
try{ if(!document.querySelector('link[rel=manifest]')) document.head.insertAdjacentHTML("beforeend",'<link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icone-pageo-192.png">'); }catch(e){}
window.addEventListener("beforeinstallprompt",function(e){ e.preventDefault(); }); /* pas de bandeau « installer » qui charge l'écran */
function pushPossible(){ return REEL&&location.protocol==="https:"&&"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window; }
function estIphone(){ return /iphone|ipad/i.test(navigator.userAgent); }
function estInstalle(){ return window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true; }
function cleServeur(){ var s=VAPID_PUBLIC.replace(/-/g,"+").replace(/_/g,"/"); s+="===".slice((s.length+3)%4); return Uint8Array.from(atob(s),function(c){ return c.charCodeAt(0); }); }
async function etatPush(){ if(!pushPossible()) return "impossible"; if(Notification.permission==="denied") return "refuse";
  try{ var reg=await navigator.serviceWorker.getRegistration("/"); var ab=reg&&await reg.pushManager.getSubscription(); return ab&&Notification.permission==="granted"?"actif":"inactif"; }catch(e){ return "inactif"; } }
async function activerPush(){
  if(estIphone()&&!estInstalle()){ guideIphonePageo(); return; }
  if(!pushPossible()){ toast("Ton téléphone ne permet pas les notifications ici. Ouvre monpageo.com dans Chrome."); return; }
  var r=await Notification.requestPermission(); if(r!=="granted"){ toast("Notifications refusées. Tu peux les autoriser dans les réglages du navigateur."); bandeauPush(); return; }
  try{ var reg=await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready;
    var ab=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:cleServeur()});
    var j=ab.toJSON(); var res=await window.Pageo.sb.from("push_abonnements").upsert({user_id:USER.id,endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth},{onConflict:"endpoint"}); if(res.error) throw res.error;
    toast("🔔 C’est activé ! Tes commandes arriveront sur ce téléphone."); }catch(err){ toast("Activation impossible : "+(msgErreur?msgErreur(err):err.message)); }
  bandeauPush(); }
async function desactiverPush(){ try{ var reg=await navigator.serviceWorker.getRegistration("/"); var ab=reg&&await reg.pushManager.getSubscription(); if(ab){ await window.Pageo.sb.from("push_abonnements").delete().eq("endpoint",ab.endpoint); await ab.unsubscribe(); } toast("Notifications désactivées sur ce téléphone."); }catch(e){} bandeauPush(); }
function guideIphonePageo(){ ouvrirModale('<div><div style="font-size:40px;text-align:center">📲</div><h2 style="font-size:20px;text-align:center;margin:6px 0 10px">Sur iPhone : une petite étape avant</h2><ol style="line-height:1.9;padding-left:20px;margin:0"><li>Ouvre <b>monpageo.com</b> dans <b>Safari</b></li><li>Touche <b>Partager</b> ⬆️ en bas</li><li>Choisis <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b></li><li>Ouvre Pagéo depuis l’icône, puis touche <b>« Activer »</b></li></ol><p class="aide" style="margin-top:10px">C’est une règle d’Apple : sur iPhone, les notifications marchent seulement depuis l’icône.</p><button class="btn btn-pri" style="width:100%;margin-top:10px" id="gi-ok">J’ai compris</button></div>'); $("gi-ok").onclick=fermerModale; }
/* Le bandeau dans le tableau de bord */
async function bandeauPush(){ var z=$("push-bandeau"); var e=await etatPush(); var t=$("s-tableau"); if(!t) return;
  if(e==="actif"||e==="impossible"||lsG("pageo-push-plus-tard")===new Date().toISOString().slice(0,10)){ if(z) z.remove(); return; }
  if(!z){ var hero=t.querySelector(".hero-tb"); if(!hero) return; hero.insertAdjacentHTML("afterend",'<div class="carte push-bandeau" id="push-bandeau"></div>'); z=$("push-bandeau"); }
  z.innerHTML='<span class="pb-ic">🔔</span><div><b>Reçois tes commandes sur ton téléphone</b><br><span class="aide">'+(e==="refuse"?"Les notifications sont bloquées : autorise-les dans les réglages du navigateur (🔒 à côté de l’adresse).":"Chaque nouvelle commande ou inscription s’affiche sur ton écran, même si Pagéo est fermé.")+'</span></div>'+(e==="refuse"?"":'<button class="btn btn-pri btn-pe" id="pb-oui">Activer</button>')+'<button class="pb-x" id="pb-non" aria-label="Plus tard">✕</button>';
  if($("pb-oui")) $("pb-oui").onclick=activerPush; $("pb-non").onclick=function(){ lsS("pageo-push-plus-tard",new Date().toISOString().slice(0,10)); z.remove(); }; }
window.addEventListener("hashchange",function(){ if(location.hash==="#tableau") setTimeout(bandeauPush,300); if(location.hash==="#profil") setTimeout(cartePushProfil,300); });
setTimeout(function(){ if(location.hash==="#tableau"||location.hash==="") bandeauPush(); },2500);
/* Dans Mon profil : l'état et un bouton */
async function cartePushProfil(){ var s=$("s-profil"); if(!s||!REEL) return; var z=$("profil-push"); if(z) z.remove(); var e=await etatPush();
  var ancre=$("profil-secu")||s.lastElementChild; ancre.insertAdjacentHTML("afterend",'<div class="carte" id="profil-push" style="margin-top:14px"><h3 style="margin:0 0 6px">🔔 Notifications sur ce téléphone</h3><p class="aide" style="margin:0 0 10px">'+(e==="actif"?"✅ Activées : tes commandes et inscriptions arrivent sur ce téléphone.":e==="refuse"?"⛔ Bloquées dans les réglages du navigateur.":e==="impossible"?"Ce navigateur ne permet pas les notifications.":"Désactivées sur ce téléphone.")+'</p>'+(e==="actif"?'<button class="btn btn-sec btn-pe" id="pp-non">Désactiver</button>':e==="inactif"?'<button class="btn btn-pri btn-pe" id="pp-oui">Activer</button>':'')+'</div>');
  if($("pp-oui")) $("pp-oui").onclick=function(){ activerPush().then(cartePushProfil); }; if($("pp-non")) $("pp-non").onclick=function(){ desactiverPush().then(cartePushProfil); }; }
/* En ouvrant Pagéo depuis une notification : directement sur les commandes */
if(location.hash==="#commandes"&&REEL) setTimeout(function(){ if(typeof commandes==="function") commandes(); },1500);

/* =====================================================================
   VERSION 31 — Le vendeur confirme la commande au client par WhatsApp (message pré-écrit)
   ===================================================================== */
var MSG_CMD_DEFAUT="Bonjour {prenom} 👋, c’est {moi}. J’ai bien reçu ta commande sur ma page « {page} » : {produit}{total}. Je te contacte pour la livraison 🚚. Merci pour ta confiance !";
var MSG_CMD="";
function chargerMsgCmd(){ if(!REEL||!USER.id) return; window.Pageo.sb.from("profils").select("relance_cmd_message").eq("id",USER.id).maybeSingle().then(function(r){ if(r&&r.data&&r.data.relance_cmd_message) MSG_CMD=r.data.relance_cmd_message; },function(){}); }
setTimeout(chargerMsgCmd,1800);
function messageCmd(c){ var p=String(c.nom||"").trim().split(/\s+/)[0]||"";
  return (MSG_CMD||MSG_CMD_DEFAUT).replace(/\{prenom\}/g,p).replace(/\{nom\}/g,c.nom||"").replace(/\{page\}/g,(c.page&&c.page.titre)||"").replace(/\{produit\}/g,c.produit||"ton article")
    .replace(/\{total\}/g,c.montant?" ("+nb(c.montant)+" "+(c.devise||"FCFA")+")":"").replace(/\{moi\}/g,((USER.prenom||"")+" "+(USER.nom||"")).trim()); }
function lienWaCmd(c){ return "https://wa.me/"+String(c.tel||"").replace(/\D/g,"")+"?text="+encodeURIComponent(messageCmd(c)); }
function telOk(c){ return String(c.tel||"").replace(/\D/g,"").length>=8; }
/* Dans la liste des commandes : un bouton sous chaque commande */
var _cmdV31=commandes;
commandes=function(){ _cmdV31.apply(this,arguments);
  [].forEach.call(document.querySelectorAll("#tb-cmd tr[data-fiche]"),function(tr){ var i=+tr.dataset.fiche, c=CONTACTS[i]; if(!c||c.type==="Inscrit"||!telOk(c)||tr.querySelector(".cc-l")) return; var td=tr.children[3]; if(!td) return;
    td.insertAdjacentHTML("beforeend",'<div class="cc-l"><a class="mini-bt" data-cc="'+i+'" href="'+esc(lienWaCmd(c))+'" target="_blank" rel="noopener">💬 Confirmer au client</a></div>'); });
  var z=$("relance-carte"); if(z&&!z.dataset.ouvert&&!z.querySelector("#cc-reg")){ var t=z.querySelector(".rl-tete>div:last-child"); if(t) t.insertAdjacentHTML("afterbegin",'<button class="btn btn-sec btn-pe" id="cc-reg">✏️ Message des commandes</button>'); }
};
/* Dans la cloche : chaque nouvelle commande avec « Confirmer au client » */
var _rnV31=rendreNotifs;
rendreNotifs=function(){ _rnV31.apply(this,arguments);
  [].forEach.call(document.querySelectorAll("#panneau-notifs [data-notif]"),function(a){ var i=+a.dataset.notif, c=CONTACTS[i]; if(!c||c.type==="Inscrit"||!telOk(c)) return; var box=a.parentNode; if(box.querySelector("[data-cc]")) return;
    a.insertAdjacentHTML("afterend",'<a class="mini-bt cc-notif" data-cc="'+i+'" href="'+esc(lienWaCmd(c))+'" target="_blank" rel="noopener">💬 Confirmer au client</a>'); });
};
/* Modifier le message des commandes */
function ecranMsgCmd(){ ouvrirModale('<div><h2 style="font-size:19px;margin:0 0 6px">✏️ Message de confirmation des commandes</h2><p class="aide" style="margin:0 0 8px">Les mots entre accolades se remplacent tout seuls : <code>{prenom}</code> <code>{produit}</code> <code>{total}</code> <code>{page}</code> <code>{moi}</code></p>'+
  '<textarea id="cc-msg" rows="5" style="width:100%">'+esc(MSG_CMD||MSG_CMD_DEFAUT)+'</textarea><p class="aide" style="margin:8px 0">Aperçu : <i id="cc-ap"></i></p><div style="display:flex;gap:8px"><button class="btn btn-pri" id="cc-ok">Enregistrer</button><button class="btn btn-sec" id="cc-an">Annuler</button></div></div>');
  var ap=function(){ var m=MSG_CMD; MSG_CMD=$("cc-msg").value; $("cc-ap").textContent=messageCmd({nom:"Awa Traoré",produit:"Robe wax × 1",montant:12500,devise:"FCFA",page:{titre:"Ma boutique"}}); MSG_CMD=m; }; $("cc-msg").oninput=ap; ap();
  $("cc-an").onclick=fermerModale;
  $("cc-ok").onclick=async function(){ var m=$("cc-msg").value.trim(); if(REEL){ try{ var r=await window.Pageo.sb.from("profils").update({relance_cmd_message:m}).eq("id",USER.id); if(r.error) throw r.error; }catch(err){ toast(msgErreur(err)); return; } } MSG_CMD=m; fermerModale(); commandes(); toast("Message enregistré ✅"); }; }
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest) return;
  if(t.closest("#cc-reg")){ e.preventDefault(); ecranMsgCmd(); return; }
  var k=t.closest("[data-cc]"); if(k){ e.stopPropagation(); var c=CONTACTS[+k.dataset.cc]; if(c){ luEnBase(c); setTimeout(rendreNotifs,300); } }
},true);

/* =====================================================================
   VERSION 32 — Pixels de suivi (Facebook, TikTok, Google) + vidéo publicitaire
   sans démarrage automatique, avec la barre de lecture (YouTube, Vimeo, Drive, Facebook, fichier)
   ===================================================================== */
/* ---------- 1. Pixels ---------- */
function codePixels(px){ if(!px) return ""; var h="";
  var fb=String(px.fb||"").replace(/\D/g,""), tt=String(px.tiktok||"").replace(/[^A-Za-z0-9]/g,""), ga=String(px.ga||"").replace(/[^A-Za-z0-9-]/g,"");
  if(fb) h+="<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','"+fb+"');fbq('track','PageView');<\/script>";
  if(tt) h+="<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie'];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var r='https://analytics.tiktok.com/i18n/pixel/events.js';ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=r;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var s=d.createElement('script');s.type='text/javascript';s.async=!0;s.src=r+'?sdkid='+e+'&lib='+t;var a=d.getElementsByTagName('script')[0];a.parentNode.insertBefore(s,a)};ttq.load('"+tt+"');ttq.page();}(window,document,'ttq');<\/script>";
  if(ga) h+="<script async src=\"https://www.googletagmanager.com/gtag/js?id="+ga+"\"><\/script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','"+ga+"');<\/script>";
  if(px.autre) h+=String(px.autre);
  return h; }
/* Inscription = Lead ; commande = Purchase (avec le montant) */
function pixelEvenement(ev,d){ d=d||{}; var v=+d.montant||0, cur=(d.devise&&/^[A-Z]{3}$/.test(d.devise))?d.devise:"XOF", o=v?{value:v,currency:cur}:{};
  try{ if(window.fbq) fbq("track",ev,o); }catch(e){}
  try{ if(window.ttq) ttq.track(ev==="Purchase"?"CompletePayment":"SubmitForm",o); }catch(e){}
  try{ if(window.gtag) gtag("event",ev==="Purchase"?"purchase":"generate_lead",o); }catch(e){} }
/* Page publique : on demande les pixels du vendeur tout de suite */
try{ if(typeof PUBLIC!=="undefined"&&PUBLIC&&PUBLIC.code&&window.Pageo&&window.Pageo.sb){ window.PIXELS_PAGE=donneesRecues()?Promise.resolve(donneesRecues().pixels||null):window.Pageo.sb.rpc("pixels_page",{p_code:PUBLIC.code}).then(function(r){ return r&&r.data||null; },function(){ return null; }); } }catch(e){}
/* Pages normales (blocs) : on installe les pixels quand la page est affichée */
(function poser(){ var n=0, t=setInterval(function(){ n++; if(n>40) clearInterval(t);
  if(!window.PAGEO_PUBLIC||!window.PIXELS_PAGE||window._pixelsPoses) return; clearInterval(t); window._pixelsPoses=true;
  window.PIXELS_PAGE.then(function(px){ var h=codePixels(px); if(!h) return; window.pageoPixel=pixelEvenement;
    try{ document.head.appendChild(document.createRange().createContextualFragment(h)); }catch(e){} }); },250); })();
/* Mon profil : « Mes pixels de suivi » (valables pour toutes mes pages) */
var MES_PIXELS=null;
async function cartePixels(){ var s=$("s-profil"); if(!s||$("profil-pixels")) return;
  if(REEL&&MES_PIXELS===null){ try{ var r=await window.Pageo.sb.from("profils").select("pixels").eq("id",USER.id).maybeSingle(); MES_PIXELS=(r.data&&r.data.pixels)||{}; }catch(e){ MES_PIXELS={}; } }
  var px=MES_PIXELS||{}, ancre=$("profil-push")||$("profil-secu")||s.lastElementChild; if(!ancre||$("profil-pixels")) return;
  ancre.insertAdjacentHTML("afterend",'<div class="carte" id="profil-pixels" style="margin-top:14px"><h3 style="margin:0 0 6px">📈 Mes pixels de suivi</h3><p class="aide" style="margin:0 0 10px">Valables pour <b>toutes tes pages</b>. Pagéo envoie automatiquement : la <b>visite</b>, l’<b>inscription</b> (Lead) et la <b>commande</b> (Purchase, avec le montant).</p>'+
    '<label class="lab">Pixel Facebook (Meta) — l’identifiant (chiffres)</label><input id="px-fb" class="sel" style="width:100%" inputmode="numeric" placeholder="Ex. : 123456789012345" value="'+esc(px.fb||"")+'">'+
    '<label class="lab" style="margin-top:8px;display:block">Pixel TikTok — l’identifiant</label><input id="px-tt" class="sel" style="width:100%" placeholder="Ex. : CABC123DEF456GHI" value="'+esc(px.tiktok||"")+'">'+
    '<label class="lab" style="margin-top:8px;display:block">Google Analytics — l’identifiant</label><input id="px-ga" class="sel" style="width:100%" placeholder="Ex. : G-ABC123XYZ" value="'+esc(px.ga||"")+'">'+
    '<label class="lab" style="margin-top:8px;display:block">Autre code de suivi (facultatif, pour les connaisseurs)</label><textarea id="px-au" rows="3" style="width:100%" placeholder="&lt;script&gt;…&lt;/script&gt;">'+esc(px.autre||"")+'</textarea>'+
    '<button class="btn btn-pri btn-pe" id="px-ok" style="margin-top:10px">Enregistrer mes pixels</button></div>');
  $("px-ok").onclick=async function(){ var v={fb:$("px-fb").value.replace(/\D/g,""),tiktok:$("px-tt").value.trim().replace(/[^A-Za-z0-9]/g,""),ga:$("px-ga").value.trim().toUpperCase().replace(/[^A-Z0-9-]/g,""),autre:$("px-au").value.trim()};
    if(v.ga&&!/^(G|UA|AW)-/.test(v.ga)){ toast("L’identifiant Google commence par G- (ex. : G-ABC123XYZ)."); return; }
    if(REEL){ try{ var r=await window.Pageo.sb.from("profils").update({pixels:v}).eq("id",USER.id); if(r.error) throw r.error; }catch(err){ toast(msgErreur(err)); return; } }
    MES_PIXELS=v; toast("Pixels enregistrés ✅ Ils sont actifs sur toutes tes pages."); };
}
window.addEventListener("hashchange",function(){ if(location.hash==="#profil") setTimeout(cartePixels,350); });
if(location.hash==="#profil") setTimeout(cartePixels,1500);

/* ---------- 2. Vidéo publicitaire : pas de démarrage automatique, barre de lecture, tous les liens ---------- */
function lecteurVideo(u){ u=String(u||"").trim(); var m;
  if((m=u.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/))) return '<iframe src="https://www.youtube.com/embed/'+m[1]+'?rel=0&modestbranding=1&playsinline=1" allow="encrypted-media;fullscreen;picture-in-picture" allowfullscreen title="Vidéo"></iframe>';
  if((m=u.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return '<iframe src="https://player.vimeo.com/video/'+m[1]+'?title=0&byline=0&portrait=0" allow="fullscreen;picture-in-picture" allowfullscreen title="Vidéo"></iframe>';
  if((m=u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/))) return '<iframe src="https://drive.google.com/file/d/'+m[1]+'/preview" allow="fullscreen" allowfullscreen title="Vidéo"></iframe>';
  if(/facebook\.com|fb\.watch/i.test(u)) return '<iframe src="https://www.facebook.com/plugins/video.php?href='+encodeURIComponent(u)+'&show_text=false" allow="encrypted-media;fullscreen;picture-in-picture" allowfullscreen title="Vidéo"></iframe>';
  if((m=u.match(/tiktok\.com\/.*video\/(\d+)/))) return '<iframe src="https://www.tiktok.com/embed/v2/'+m[1]+'" allow="fullscreen" allowfullscreen title="Vidéo"></iframe>';
  return '<video src="'+esc(vidQ(u))+'" controls playsinline preload="metadata"></video>'; }
var _monterPubV32=monterPub;
function idsVideo(u){ var m; u=String(u||"");
  if((m=u.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/))) return {t:"yt",id:m[1]};
  if((m=u.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return {t:"vimeo",id:m[1]};
  return {t:"autre"}; }
monterPub=function(el){
  /* Tableau de bord : plus de vidéo publicitaire */
  if(el.dataset.pub!=="visiteur"){ el.style.display="none"; el.innerHTML=""; return; }
  var src=(typeof videoPubConnue==="function"?videoPubConnue():REGLAGES.video)||"";
  if(!src||!/^https?:\/\//i.test(src)) return _monterPubV32(el);
  if(el._src32===src&&el.querySelector(".pub-lecteur")) return; el._src32=src; var vieille=el.querySelector(".pb2"); if(vieille) vieille.remove();
  var v=idsVideo(src), img=v.t==="yt"?"https://img.youtube.com/vi/"+v.id+"/hqdefault.jpg":"", fich=v.t==="autre"&&!/drive\.google|facebook\.com|fb\.watch|tiktok\.com/i.test(src);
  el.classList.add("pub2");
  /* L'affiche : une image + un grand bouton qui donne envie de cliquer */
  el.innerHTML='<div class="pub-ecran pub-169 pub-lecteur'+(/youtube\.com\/shorts\//i.test(src)?" debout":"")+'">'+(fich?'<video class="pub-img" src="'+esc(src)+'#t=0.5" muted playsinline preload="metadata" tabindex="-1" aria-hidden="true"></video>':'')+'<button type="button" class="pub-affiche"'+(img?' style="background-image:url('+img+')"':fich?' style="background:none"':'')+' aria-label="Regarder la vidéo de présentation"><span class="pub-voile"></span><span class="pub-play"><span>▶</span></span><span class="pub-invite">Regarde comment Pagéo fait vendre <b>(1 min)</b></span></button></div>';
  var ecran=el.querySelector(".pub-lecteur"), im=ecran.querySelector(".pub-img");
  /* La vidéo garde sa vraie forme : une vidéo de téléphone (debout) n'est plus coupée */
  if(im) im.addEventListener("loadedmetadata",function(){ if(im.videoWidth) ecran.classList.toggle("debout",im.videoHeight>im.videoWidth*1.1); });
  /* Image YouTube plus nette quand elle existe */
  if(img){ var hd=new Image(); hd.onload=function(){ var a=ecran.querySelector(".pub-affiche"); if(a&&hd.naturalWidth>400) a.style.backgroundImage="url("+hd.src+")"; }; hd.src=img.replace("hqdefault","maxresdefault"); }
  ecran.querySelector(".pub-affiche").onclick=function(){
    var h;
    if(v.t==="yt") h='<iframe src="https://www.youtube.com/embed/'+v.id+'?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1&origin='+encodeURIComponent(location.origin)+'" allow="autoplay;encrypted-media;fullscreen;picture-in-picture" allowfullscreen title="Vidéo"></iframe>';
    else if(v.t==="vimeo") h='<iframe src="https://player.vimeo.com/video/'+v.id+'?autoplay=1&title=0&byline=0&portrait=0" allow="autoplay;fullscreen;picture-in-picture" allowfullscreen title="Vidéo"></iframe>';
    else h=lecteurVideo(src).replace("<video ","<video autoplay ");
    ecran.innerHTML=h+'<button type="button" class="pub-fin" hidden><span>↺</span> Revoir la vidéo</button>'; ecran._joue=v.t; ecran._duree=0;
    barrePub(el,ecran,v); };
};
/* La barre sous la vidéo : « Découvre Pagéo » + la ligne qui avance (on peut la faire glisser) + Revoir */
function envoyerLecteur(ec,cmd,arg){ var f=ec.querySelector("iframe"), vd=ec.querySelector("video");
  if(vd){ if(cmd==="seek") vd.currentTime=arg; else if(cmd==="play") vd.play(); return; } if(!f||!f.contentWindow) return;
  if(ec._joue==="yt") f.contentWindow.postMessage(JSON.stringify(cmd==="seek"?{event:"command",func:"seekTo",args:[arg,true]}:{event:"command",func:"playVideo",args:""}),"*");
  else if(ec._joue==="vimeo") f.contentWindow.postMessage(JSON.stringify(cmd==="seek"?{method:"setCurrentTime",value:arg}:{method:"play"}),"*"); }
function barrePub(el,ec,v){ var old=el.querySelector(".pb2"); if(old) old.remove();
  el.insertAdjacentHTML("beforeend",'<div class="pb2"><span class="pb2-t">Découvre Pagéo</span><input type="range" class="pb2-ligne" min="0" max="1000" value="0" aria-label="Avancer ou reculer dans la vidéo"><button type="button" class="pb2-revoir">↺ Revoir</button></div>');
  var lg=el.querySelector(".pb2-ligne"), maj=function(t,d){ if(d>0){ ec._duree=d; if(!lg._tient){ lg.value=Math.round(t/d*1000); lg.style.setProperty("--p",(t/d*100)+"%"); } } };
  ec._maj=maj; ec._fin=function(){ var b=ec.querySelector(".pub-fin"); if(b) b.hidden=false; lg.value=1000; lg.style.setProperty("--p","100%"); };
  lg.addEventListener("input",function(){ lg._tient=true; lg.style.setProperty("--p",(lg.value/10)+"%"); });
  lg.addEventListener("change",function(){ lg._tient=false; if(ec._duree) envoyerLecteur(ec,"seek",lg.value/1000*ec._duree); var b=ec.querySelector(".pub-fin"); if(b) b.hidden=true; envoyerLecteur(ec,"play"); });
  var revoir=function(){ var b=ec.querySelector(".pub-fin"); if(b) b.hidden=true; envoyerLecteur(ec,"seek",0); envoyerLecteur(ec,"play"); };
  el.querySelector(".pb2-revoir").onclick=revoir; ec.querySelector(".pub-fin").onclick=revoir;
  var f=ec.querySelector("iframe"), vd=ec.querySelector("video");
  if(vd){ vd.addEventListener("timeupdate",function(){ maj(vd.currentTime,vd.duration); }); vd.addEventListener("ended",ec._fin); return; }
  if(f) f.addEventListener("load",function(){ try{
    if(v.t==="yt") f.contentWindow.postMessage('{"event":"listening","id":1,"channel":"widget"}',"*");
    if(v.t==="vimeo"){ f.contentWindow.postMessage('{"method":"addEventListener","value":"timeupdate"}',"*"); f.contentWindow.postMessage('{"method":"addEventListener","value":"finish"}',"*"); }
  }catch(e){} }); }
/* Les lecteurs YouTube et Vimeo nous disent où en est la vidéo */
window.addEventListener("message",function(e){ if(!/youtube\.com|vimeo\.com/.test(e.origin||"")) return; var d=e.data; try{ if(typeof d==="string") d=JSON.parse(d); }catch(x){ return; } if(!d) return;
  var ec=null; [].forEach.call(document.querySelectorAll(".pub-lecteur"),function(x){ var f=x.querySelector("iframe"); if(f&&f.contentWindow===e.source) ec=x; }); if(!ec||!ec._maj) return;
  if(d.event==="infoDelivery"&&d.info){ if(d.info.currentTime!=null) ec._maj(d.info.currentTime,d.info.duration||ec._duree); if(d.info.playerState===0) ec._fin(); }
  if(d.event==="timeupdate"&&d.data) ec._maj(d.data.seconds,d.data.duration);
  if(d.event==="finish") ec._fin(); });
/* La vidéo s'arrête quand on quitte la page ou qu'elle sort de l'écran */
function pauseVideosPub(){ [].forEach.call(document.querySelectorAll(".pub-lecteur"),function(ec){
  var f=ec.querySelector("iframe"), vd=ec.querySelector("video");
  if(vd){ try{ vd.pause(); }catch(e){} return; } if(!f) return;
  if(ec._joue==="yt") f.contentWindow&&f.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}',"*");
  else if(ec._joue==="vimeo") f.contentWindow&&f.contentWindow.postMessage('{"method":"pause"}',"*");
  else { var p=ec.closest("[data-pub]"); if(p){ p._src32=null; monterPub(p); } } }); }
document.addEventListener("visibilitychange",function(){ if(document.hidden) pauseVideosPub(); });
window.addEventListener("pagehide",pauseVideosPub);
window.addEventListener("hashchange",pauseVideosPub);
if("IntersectionObserver" in window){ var _obsPub=new IntersectionObserver(function(l){ l.forEach(function(x){ if(!x.isIntersecting) pauseVideosPub(); }); },{threshold:0.25});
  setInterval(function(){ [].forEach.call(document.querySelectorAll(".pub-lecteur"),function(ec){ if(!ec._obs){ ec._obs=1; _obsPub.observe(ec); } }); },1000); }

/* =====================================================================
   VERSION 36 — Page publique : écran neutre jusqu'à ce que la page soit prête
   ===================================================================== */
(function(){ var r=document.documentElement; if(!r.classList.contains("pg-mode")) return;
  var pret=function(){ if(document.getElementById("v-public")||!document.getElementById("v-accueil")){ r.classList.add("pg-pret"); return true; } return false; };
  if(pret()) return; var o=new MutationObserver(function(){ if(pret()) o.disconnect(); }); o.observe(document.body,{childList:true,subtree:false});
  setTimeout(function(){ r.classList.add("pg-pret"); },12000); /* sécurité */ })();

/* =====================================================================
   VERSION 37 — « Un souci avec cette page ? » : discret, gentil, réglable par l'administrateur
   ===================================================================== */
/* Réglage : gratuit (pages du plan gratuit seulement, par défaut) · tous · aucun */
function montrerSouci(page){ var m=REGLAGES.signalement||"gratuit"; if(m==="aucun") return false; if(m==="tous") return true; return !(page&&page.premium); }
function fenetreSouci(page){ var z=document.getElementById("souci-fen"); if(z) z.remove();
  var raisons=[["arnaque","🚫 Arnaque ou fausse promesse"],["livraison","📦 Commande jamais reçue"],["choquant","😟 Contenu choquant ou interdit"],["autre","✍️ Autre chose"]];
  document.body.insertAdjacentHTML("beforeend",'<div id="souci-fen" class="souci-fond" role="dialog" aria-modal="true"><div class="souci-boite"><button type="button" class="souci-x" aria-label="Fermer">✕</button>'+
    '<div class="souci-ic">🛟</div><h2>Un souci avec cette page ?</h2><p class="souci-p">Dis-nous ce qui ne va pas. Notre équipe vérifie chaque message, en toute discrétion.</p>'+
    '<div class="souci-choix">'+raisons.map(function(r){ return '<button type="button" data-souci="'+r[0]+'">'+r[1]+'</button>'; }).join("")+'</div>'+
    '<textarea id="souci-txt" rows="3" placeholder="Explique en quelques mots (facultatif)"></textarea><button type="button" class="souci-ok" disabled>Envoyer</button></div></div>');
  z=document.getElementById("souci-fen"); var choix="";
  var fermer=function(){ z.remove(); }; z.querySelector(".souci-x").onclick=fermer; z.addEventListener("click",function(e){ if(e.target===z) fermer(); });
  [].forEach.call(z.querySelectorAll("[data-souci]"),function(b){ b.onclick=function(){ choix=b.textContent; [].forEach.call(z.querySelectorAll("[data-souci]"),function(x){ x.classList.toggle("on",x===b); }); z.querySelector(".souci-ok").disabled=false; }; });
  z.querySelector(".souci-ok").onclick=function(){ var t=z.querySelector("#souci-txt").value.trim(); try{ window.Pageo.signaler(page.id,(choix+(t?" — "+t:"")).slice(0,500)); }catch(e){}
    z.querySelector(".souci-boite").innerHTML='<div class="souci-ic">🙏</div><h2>Merci !</h2><p class="souci-p">Ton message a bien été envoyé. Notre équipe va vérifier cette page.</p><button type="button" class="souci-ok">Fermer</button>'; z.querySelector(".souci-ok").onclick=fermer; };
}
/* Administration → Réglages : où afficher le lien */
setInterval(function(){ var b=document.getElementById("r-badge"); if(!b||document.getElementById("r-signal")) return; var ch=b.closest(".champ"); if(!ch) return;
  var v=REGLAGES.signalement||"gratuit";
  ch.insertAdjacentHTML("afterend",'<div class="champ large"><label for="r-signal">Lien « Un souci avec cette page ? » (en bas des pages)</label><select id="r-signal"><option value="gratuit">Pages du plan gratuit seulement (conseillé)</option><option value="tous">Toutes les pages (gratuit et Premium)</option><option value="aucun">Masqué partout</option></select><p class="aide" style="margin:4px 0 0">Permet aux visiteurs de signaler une arnaque. Les messages arrivent dans « Signalements ».</p></div>');
  document.getElementById("r-signal").value=v; },800);

/* =====================================================================
   VERSION 38 — Message rassurant (Facebook/Instagram) avant d'ouvrir WhatsApp
   + Commandes et inscrits par période, avec la date et l'heure
   ===================================================================== */
/* ---------- 1. « Pas de panique ! Touche Continuer » ---------- */
function rassurerFacebook(){
  var fb=/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||"");
  var appDe=function(h){ h=String(h||""); return /wa\.me|whatsapp/i.test(h)?"WhatsApp":/^tel:/i.test(h)?"le téléphone":/t\.me\/|telegram/i.test(h)?"Telegram":""; };
  /* Ouvre un lien ; depuis Facebook/Instagram vers une application : d'abord la carte, puis la personne confirme */
  window.pageoOuvrirApp=function(url,suite){ var app=appDe(url); if(!fb||!app){ if(suite) suite(); else location.href=url; return; } carte(app,url,suite); };
  function carte(app,url,suite){ var z=document.getElementById("fb-rassure"); if(z) z.remove();
    z=document.createElement("div"); z.id="fb-rassure"; z.setAttribute("role","dialog");
    z.setAttribute("style","position:fixed!important;inset:0!important;z-index:2147483647!important;background:rgba(10,8,25,.62)!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:18px!important;box-sizing:border-box!important;margin:0!important;font-family:system-ui,-apple-system,sans-serif!important");
    z.innerHTML='<div style="position:relative;width:100%;max-width:420px;box-sizing:border-box;background:#fff;color:#15112E;border-radius:24px;padding:26px 20px 20px;box-shadow:0 24px 60px rgba(0,0,0,.45);text-align:center;border-top:6px solid #22C55E">'+
      '<button type="button" data-fr-x aria-label="Fermer" style="position:absolute;right:10px;top:10px;width:36px;height:36px;border-radius:50%;border:0;background:#F1F5F9;color:#475569;font-size:16px;cursor:pointer">✕</button>'+
      '<div style="font-size:60px;line-height:1">😊👍</div>'+
      '<p style="margin:14px 0 8px;font-size:26px;font-weight:900;color:#15112E">Pas de panique !</p>'+
      '<p style="margin:0;font-size:18px;line-height:1.55;color:#334155">Facebook va te demander la permission d’ouvrir <b>'+app+'</b>.<br>C’est tout à fait normal 🙂</p>'+
      '<p style="margin:16px 0 0;display:inline-block;background:#DCFCE7;color:#166534;font-weight:800;font-size:17px;border-radius:999px;padding:9px 16px">Ensuite, touche « Continuer » ✅</p>'+
      '<button type="button" data-fr-ok style="margin-top:20px;width:100%;border:0;border-radius:16px;padding:18px 14px;background:#22C55E;color:#fff;font:900 19px system-ui,-apple-system,sans-serif;cursor:pointer;box-shadow:0 10px 24px rgba(34,197,94,.4)">J’ai compris, ouvrir '+app+'</button></div>';
    (document.documentElement||document.body).appendChild(z);
    z.querySelector("[data-fr-x]").onclick=function(){ z.remove(); };
    z.querySelector("[data-fr-ok]").onclick=function(){ var b=this; b.textContent="Touche « Continuer » ✅"; b.style.background="#DCFCE7"; b.style.color="#166534"; b.style.boxShadow="none";
      /* la carte reste affichée pendant la question de Facebook ; elle s'en va quand la personne revient */
      var parti=false; var vis=function(){ if(document.hidden){ parti=true; } else if(parti){ var y=document.getElementById("fb-rassure"); if(y) y.remove(); document.removeEventListener("visibilitychange",vis); } };
      document.addEventListener("visibilitychange",vis);
      if(suite) suite(); else location.href=url; };
  }
  if(!fb) return;
  try{ var _wo=window.open; window.open=function(u){ if(appDe(u)&&/^(https?:|tel:)/i.test(String(u||""))){ carte(appDe(u),String(u)); return null; } return _wo.apply(window,arguments); }; }catch(e){}
  document.addEventListener("click",function(e){ var t=e.target; if(!t.closest||t.closest("#fb-rassure")) return;
    var a=t.closest("a[href]"), h=a?a.getAttribute("href")||"":"", app=appDe(h);
    if(app&&/^(https?:|tel:)/i.test(h)){ e.preventDefault(); e.stopImmediatePropagation(); carte(app,h); return; }
    var w=t.closest("[data-wa]"); if(w&&!w._frOk){ e.preventDefault(); e.stopImmediatePropagation(); carte("WhatsApp","",function(){ w._frOk=true; w.click(); setTimeout(function(){ w._frOk=false; },1500); }); }
  },true);
}
rassurerFacebook();

/* ---------- 2. Commandes et inscrits par période ---------- */
var PERIODE_CMD="jour", DATE_CMD="";
function jourDe(d){ var x=new Date(d); return x.getFullYear()+"-"+(x.getMonth()+1)+"-"+x.getDate(); }
function dansPeriode(c){ if(PERIODE_CMD==="tout"||!c.cree) return PERIODE_CMD==="tout"; var t=new Date(c.cree), n=new Date();
  if(PERIODE_CMD==="jour") return jourDe(t)===jourDe(n);
  if(PERIODE_CMD==="hier"){ var h=new Date(n); h.setDate(n.getDate()-1); return jourDe(t)===jourDe(h); }
  if(PERIODE_CMD==="7j") return n-t<=7*864e5;
  if(PERIODE_CMD==="date"&&DATE_CMD){ var p=DATE_CMD.split("-"); return jourDe(t)===(+p[0])+"-"+(+p[1])+"-"+(+p[2]); }
  return true; }
function heureLisible(d){ if(!d) return ""; var t=new Date(d), n=new Date(), h=new Date(n); h.setDate(n.getDate()-1);
  var hh=t.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}).replace(":"," h ");
  if(jourDe(t)===jourDe(n)) return "Aujourd’hui à "+hh; if(jourDe(t)===jourDe(h)) return "Hier à "+hh;
  return t.toLocaleDateString("fr-FR",{day:"numeric",month:"short"})+" à "+hh; }
var _cmdV38=commandes;
commandes=function(){ _cmdV38.apply(this,arguments);
  var f=$("filtre-cmd"); if(!f) return; var z=$("periode-cmd");
  if(!z){ f.insertAdjacentHTML("afterend",'<div class="periode" id="periode-cmd"></div>'); z=$("periode-cmd"); }
  z.innerHTML=[["jour","Aujourd’hui"],["hier","Hier"],["7j","7 derniers jours"],["tout","Tout"]].map(function(p){ return '<button type="button" data-per="'+p[0]+'" aria-pressed="'+(PERIODE_CMD===p[0])+'">'+p[1]+'</button>'; }).join("")+
    '<label style="display:inline-flex;align-items:center;gap:6px">📅 <input type="date" id="date-cmd" value="'+(PERIODE_CMD==="date"?DATE_CMD:"")+'"></label>';
  /* les lignes de la période, avec la date et l'heure */
  var vis=0;
  [].forEach.call(document.querySelectorAll("#tb-cmd tr[data-fiche]"),function(tr){ var c=CONTACTS[+tr.dataset.fiche]; if(!c) return; var ok=dansPeriode(c); tr.style.display=ok?"":"none"; if(ok) vis++;
    var td=tr.children[0]; if(td&&!td.querySelector(".heure-cmd")) td.insertAdjacentHTML("beforeend",'<span class="heure-cmd">🕒 '+heureLisible(c.cree)+'</span>'); });
  var vide=$("cmd-vide-per"); if(vide) vide.remove();
  if(!vis&&document.querySelector("#tb-cmd tr[data-fiche]")) $("tb-cmd").insertAdjacentHTML("beforeend",'<tr id="cmd-vide-per"><td colspan="6" class="aide" style="text-align:center;padding:18px">Rien pour cette période. Choisis « Tout » ou une autre date.</td></tr>');
  /* les chiffres du haut suivent la période */
  var per=CONTACTS.filter(dansPeriode), cmd=per.filter(function(c){ return c.type==="Commande"; });
  $("cmd-chiffres").innerHTML=chiffre("À confirmer",nb(cmd.filter(function(c){return c.statut==="Non confirmée";}).length))+chiffre("Confirmées",nb(cmd.filter(function(c){return c.statut==="Confirmée";}).length))+chiffre("Livrées",nb(cmd.filter(function(c){return c.statut==="Livrée";}).length))+chiffre("Inscrits",nb(per.filter(function(c){return c.type==="Inscrit";}).length));
};
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-per]"); if(!b) return; PERIODE_CMD=b.dataset.per; DATE_CMD=""; commandes(); });
document.addEventListener("change",function(e){ if(e.target&&e.target.id==="date-cmd"){ DATE_CMD=e.target.value; PERIODE_CMD=DATE_CMD?"date":"tout"; commandes(); } });

/* =====================================================================
   VERSION 39 — Pages à la bonne taille dans Facebook, cases à 16 px,
   images des pages HTML compressées et mises en ligne à part
   ===================================================================== */
/* ---------- 1. Facebook/Instagram agrandissent le texte (taille de police du téléphone) : on remet la page à la bonne taille ---------- */
function corrigerTailleTexte(){
  if(!/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||"")) return;
  try{ var s=document.createElement("span"); s.textContent="M"; s.setAttribute("style","position:absolute!important;visibility:hidden!important;font-size:100px!important;line-height:1!important;padding:0!important;margin:0!important;left:-9999px;top:0");
    (document.body||document.documentElement).appendChild(s);
    var cs=parseFloat(getComputedStyle(s).fontSize)||100, f=cs/100; s.remove();
    if(f>1.06&&f<2.5){ document.documentElement.style.zoom=String(Math.round(1000/f)/1000); document.documentElement.setAttribute("data-zoom-corrige",String(f)); }
  }catch(e){} }
corrigerTailleTexte();

/* ---------- 2. Images collées dans un code HTML : compressées et mises en ligne à part (page légère + miniature) ---------- */
function compresserDataUrl(src){ return new Promise(function(ok){ var im=new Image(); im.onload=function(){
    var k=Math.min(1,1600/Math.max(im.width,im.height)), c=document.createElement("canvas"); c.width=Math.max(1,Math.round(im.width*k)); c.height=Math.max(1,Math.round(im.height*k));
    var x=c.getContext("2d"); x.drawImage(im,0,0,c.width,c.height); var w=c.toDataURL("image/webp",.82);
    ok(/^data:image\/webp/.test(w)?w:c.toDataURL(/^data:image\/png/.test(src)?"image/png":"image/jpeg",.82)); };
  im.onerror=function(){ ok(null); }; im.src=src; }); }
var _optiEnCours=false;
document.addEventListener("click",async function(e){
  var b=e.target.closest&&e.target.closest("#h-publier"); if(!b||b._optiOk||!REEL||!window.Pageo) return;
  var zone=$("h-code"), h=zone?zone.value:""; var liste=h.match(/data:image\/(?:png|jpe?g|webp);base64,[A-Za-z0-9+\/=]{20000,}/g);
  if(!liste||!liste.length) return;
  e.preventDefault(); e.stopImmediatePropagation(); if(_optiEnCours) return; _optiEnCours=true;
  var uniques=liste.filter(function(x,i){ return liste.indexOf(x)===i; }), faits=0, avant=h.length;
  toast("⚙️ Optimisation des images de ta page… (0/"+uniques.length+")");
  for(var i=0;i<uniques.length;i++){ try{ var c=await compresserDataUrl(uniques[i]); if(c){ var url=await window.Pageo.televerserDataUrl(c); h=h.split(uniques[i]).join(url); faits++; toast("⚙️ Optimisation des images de ta page… ("+faits+"/"+uniques.length+")"); } }catch(err){} }
  zone.value=h; try{ zone.dispatchEvent(new Event("input",{bubbles:true})); }catch(x){}
  _optiEnCours=false;
  if(faits) toast("✅ Images optimisées : page "+Math.max(1,Math.round((1-h.length/avant)*100))+" % plus légère.");
  b._optiOk=true; b.click(); setTimeout(function(){ b._optiOk=false; },1500);
},true);

/* ---------- 3. Pages en code HTML : choix du pays (drapeau + indicatif) devant la case du numéro, pays détecté tout seul ---------- */
function paysTelephone(){
  try{
    var noms=null; try{ noms=new Intl.DisplayNames(["fr"],{type:"region"}); }catch(e){}
    var dr=function(c){ return String.fromCodePoint.apply(null,c.split("").map(function(x){ return 127397+x.charCodeAt(0); })); };
    var prio=["BF","CI","SN","ML","BJ","TG","NE","CM","GN","GA","CG","CD","TD","CF","MR","MA","DZ","TN","FR","BE","CA","CH"];
    var l=INDICATIFS.split(",").map(function(x){ var c=x.slice(0,2); var n=c; try{ n=noms?noms.of(c):c; }catch(e){} return {code:c,indic:"+"+x.slice(2),nom:n}; });
    l.sort(function(a,b){ var ia=prio.indexOf(a.code), ib=prio.indexOf(b.code); if(ia>=0||ib>=0) return (ia<0?99:ia)-(ib<0?99:ib); return a.nom.localeCompare(b.nom,"fr"); });
    var tz=""; try{ tz=Intl.DateTimeFormat().resolvedOptions().timeZone||""; }catch(e){}
    var moi=TZ[tz]; if(!moi){ var r=((navigator.language||"").split("-")[1]||"").toUpperCase(); moi=l.some(function(p){ return p.code===r; })?r:"BF"; }
    var champs=document.querySelectorAll('form input[type="tel"], form input[name*="tel" i], form input[name*="phone" i], form input[name*="whatsapp" i], form input[name*="numero" i], form input[placeholder*="numéro" i], form input[placeholder*="téléphone" i], form input[placeholder*="whatsapp" i]');
    [].forEach.call(champs,function(inp){
      var f=inp.form; if(!f||f._pgPays||inp.type==="hidden") return;
      /* le vendeur a déjà son propre choix du pays (liste, drapeau, indicatif +226…) : on ne touche à rien */
      var txtF=(f.innerText||f.textContent||"")+" "+(inp.placeholder||"")+" "+(inp.value||"");
      if(f.querySelector('select[name*="pays" i], select[name*="country" i], select[name*="indic" i], [class*="pays" i], [class*="country" i], [class*="indic" i], [class*="flag" i], [class*="drapeau" i], [class*="dial" i], [id*="pays" i], [id*="country" i], [id*="indic" i], [data-country], [data-pays]')) return;
      if(/\+\s?\d{1,4}\b/.test(txtF)||/[\u{1F1E6}-\u{1F1FF}]{2}/u.test(txtF)) return;
      var st=getComputedStyle(inp), cur=l.filter(function(p){ return p.code===moi; })[0]||l[0];
      var sel=document.createElement("select"); sel.setAttribute("aria-label","Pays");
      sel.innerHTML=l.map(function(p){ return '<option value="'+p.code+'"'+(p.code===cur.code?" selected":"")+'>'+dr(p.code)+" "+p.indic+" · "+p.nom+'</option>'; }).join("");
      sel.setAttribute("style","flex:0 0 auto;width:auto;max-width:38%;box-sizing:border-box;margin:0;border:"+st.border+";border-radius:"+st.borderRadius+";background:"+st.backgroundColor+";color:"+st.color+";font-size:"+st.fontSize+";padding:0 6px;height:"+inp.offsetHeight+"px");
      var box=document.createElement("span"); box.setAttribute("style","display:flex;gap:6px;align-items:stretch;width:100%;box-sizing:border-box;margin:"+st.margin);
      inp.parentNode.insertBefore(box,inp); box.appendChild(sel); box.appendChild(inp); inp.style.flex="1 1 auto"; inp.style.minWidth="0"; inp.style.margin="0";
      var maj=function(){ var p=l.filter(function(x){ return x.code===sel.value; })[0]; f._pgPays={code:p.code,indic:p.indic}; };
      sel.addEventListener("change",maj); maj();
      /* affichage court dans la case une fois choisi : drapeau + indicatif */
      var court=function(){ [].forEach.call(sel.options,function(o){ var p=l.filter(function(x){ return x.code===o.value; })[0]; o.textContent=dr(p.code)+" "+p.indic; }); };
      sel.addEventListener("focus",function(){ [].forEach.call(sel.options,function(o){ var p=l.filter(function(x){ return x.code===o.value; })[0]; o.textContent=dr(p.code)+" "+p.indic+" · "+p.nom; }); });
      sel.addEventListener("blur",court); sel.addEventListener("change",court); court();
    });
  }catch(e){}
}


/* ---------- 4. Pages en code HTML : on retire ce qui bloque l'inscription (sans toucher au design) ---------- */
function assouplirFormulaires(){
  try{
    [].forEach.call(document.querySelectorAll('form input[type="tel"], form input[name*="tel" i], form input[id*="tel" i], form input[name*="phone" i], form input[name*="whatsapp" i], form input[id*="numero" i]'),function(i){ if(i.type==="hidden") return; ["pattern","minlength","maxlength"].forEach(function(a){ i.removeAttribute(a); }); });
    [].forEach.call(document.querySelectorAll('form input[type="email"]'),function(i){ i.removeAttribute("required"); if(i.placeholder&&!/facultatif/i.test(i.placeholder)) i.placeholder=i.placeholder+" (facultatif)"; });
  }catch(e){}
}

/* =====================================================================
   VERSION 40 — Relance en 3 messages (inscrits ET commandes), avec la vidéo
   et le lien de la page du produit. Un toucher par personne, message déjà écrit.
   ===================================================================== */
var SEQ_DEFAUT={
  ins:["Salut {prenom} 👋 Ton inscription à « {page} » est bien validée ! 🎉 Regarde d’abord cette courte vidéo 👉 {video}",
       "Tu as pu regarder la vidéo, {prenom} ? 😊 Rejoins maintenant le groupe ici 👉 {lien}",
       "{prenom}, as-tu pu rejoindre le groupe ? Il reste peu de places 🔥 👉 {lien}"],
  cmd:["Bonjour {prenom} 👋, c’est {moi}. Ta commande sur « {page} » est bien confirmée : {produit}{total}. Revois ton produit ici 👉 {page_lien}",
       "{prenom}, je prépare ta livraison 🚚 Tu seras disponible quand pour la recevoir{ville_txt} ?",
       "Bonjour {prenom} 😊 As-tu bien reçu ta commande ? Merci pour ta confiance 🙏"]};
var SEQ={ins:SEQ_DEFAUT.ins.slice(),cmd:SEQ_DEFAUT.cmd.slice(),video:"",lien:""};
function chargerSeq(){ if(!REEL||!window.Pageo||!USER.id) return;
  window.Pageo.sb.from("profils").select("relances, relance_message, relance_lien, relance_cmd_message").eq("id",USER.id).maybeSingle().then(function(r){ var d=r&&r.data||{}, j=d.relances||{};
    ["ins","cmd"].forEach(function(k){ if(j[k]&&j[k].length) SEQ[k]=[0,1,2].map(function(i){ return j[k][i]||SEQ_DEFAUT[k][i]; }); });
    if(!(j.ins&&j.ins.length)&&d.relance_message) SEQ.ins[0]=d.relance_message;   /* ancien message gardé */
    if(!(j.cmd&&j.cmd.length)&&d.relance_cmd_message) SEQ.cmd[0]=d.relance_cmd_message;
    SEQ.video=j.video||""; SEQ.lien=j.lien||d.relance_lien||""; if(typeof RELANCE!=="undefined"){ RELANCE.msg=RELANCE.msg||SEQ.ins[0]; RELANCE.lien=RELANCE.lien||SEQ.lien; } if(location.hash==="#commandes") commandes(); },function(){}); }
setTimeout(chargerSeq,1700);
function lienDeLaPageDe(c){ var p=c.page||{}; return p.slug?lienPage(p.slug):""; }
function texteSeq(c,k,n){ var m=(SEQ[k][n-1]||SEQ_DEFAUT[k][n-1]||""), pr=String(c.nom||"").trim().split(/\s+/)[0]||"";
  m=m.replace(/\{prenom\}/g,pr).replace(/\{nom\}/g,c.nom||"").replace(/\{page\}/g,(c.page&&c.page.titre)||"").replace(/\{page_lien\}/g,lienDeLaPageDe(c))
     .replace(/\{lien\}/g,SEQ.lien||"").replace(/\{video\}/g,SEQ.video||"").replace(/\{produit\}/g,c.produit||"ton article")
     .replace(/\{total\}/g,c.montant?" ("+nb(c.montant)+" "+(c.devise||"FCFA")+")":"").replace(/\{ville_txt\}/g,c.ville?" à "+c.ville:"").replace(/\{ville\}/g,c.ville||"")
     .replace(/\{moi\}/g,((USER.prenom||"")+" "+(USER.nom||"")).trim());
  return m.replace(/\s*👉\s*$/,"").replace(/\s{2,}/g," ").trim(); }   /* un lien vide ne laisse pas de « 👉 » tout seul */
function etapeSuivante(c){ return Math.min(3,(c.relanceEtape||0)+1); }
/* Les fonctions déjà utilisées (cloche, liste, relance en série) envoient maintenant le bon message de la suite */
messageRelance=function(c){ return texteSeq(c,"ins",etapeSuivante(c)); };
messageCmd=function(c){ return texteSeq(c,"cmd",etapeSuivante(c)); };
inscritsARelancer=function(){ var auj=new Date().toDateString(); return CONTACTS.filter(function(c){ return c.type==="Inscrit"&&!c.converti&&(c.relanceEtape||0)<3&&String(c.tel||"").replace(/\D/g,"").length>=8&&!(c.relanceLe&&new Date(c.relanceLe).toDateString()===auj); }); };
noterRelance=async function(c){ c.relanceEtape=etapeSuivante(c); c.relanceLe=new Date().toISOString(); if(REEL&&c.id){ try{ await window.Pageo.sb.from("contacts").update({relance_le:c.relanceLe,relance_etape:c.relanceEtape}).eq("id",c.id); }catch(e){} } };
document.addEventListener("click",function(e){ var k=e.target.closest&&e.target.closest("[data-cc]"); if(!k) return; var c=CONTACTS[+k.dataset.cc]; if(c&&(c.relanceEtape||0)<3) noterRelance(c).then(function(){ setTimeout(commandes,400); }); },true);
/* Dans la liste : où en est chaque personne, et le bouton du message suivant */
var _cmdV40=commandes;
commandes=function(){ _cmdV40.apply(this,arguments);
  [].forEach.call(document.querySelectorAll("#tb-cmd tr[data-fiche]"),function(tr){ var c=CONTACTS[+tr.dataset.fiche]; if(!c) return; var e=c.relanceEtape||0, quand=c.relanceLe?new Date(c.relanceLe).toLocaleDateString("fr-FR",{day:"numeric",month:"short"}):"";
    var st=e?(e>=3?"✅ 3 messages envoyés":"💬 Message "+e+"/3 envoyé le "+quand):"⏳ Pas encore relancé";
    var b=tr.querySelector("[data-rl-un],[data-cc]"); if(b){ if(e>=3){ b.textContent="✅ Terminé"; b.style.opacity=".6"; } else { b.textContent="💬 Message "+(e+1); b.href=c.type==="Inscrit"?lienWaRelance(c):lienWaCmd(c); } }
    var s=tr.querySelector(".rl-non,.rl-fait"); if(s){ s.textContent=st; s.className=e?"rl-fait":"rl-non"; }
    else if(b&&c.type!=="Inscrit"&&!tr.querySelector(".seq-st")) b.insertAdjacentHTML("beforebegin",'<span class="seq-st '+(e?"rl-fait":"rl-non")+'">'+st+'</span><br>'); });
  var t=document.querySelector("#rl-reg"); if(t) t.textContent="✏️ Mes 3 messages";
  var t2=document.querySelector("#cc-reg"); if(t2) t2.remove();
};
/* Modifier les 6 messages, le lien de la vidéo et le lien du groupe */
ecranMessage=function(onglet){ var o=onglet==="cmd"?"cmd":"ins";
  var bloc=function(k,i){ return '<label class="lab" style="display:block;margin:10px 0 4px">Message '+(i+1)+(k==="ins"?["  · Bienvenue + vidéo","  · Le groupe","  · Le rappel"][i]:["  · Confirmation + produit","  · La livraison","  · Après la livraison"][i])+'</label><textarea data-seq="'+k+i+'" rows="3" style="width:100%">'+esc(SEQ[k][i])+'</textarea>'; };
  ouvrirModale('<div><h2 style="font-size:19px;margin:0 0 6px">✏️ Mes 3 messages de relance</h2><p class="aide" style="margin:0 0 10px">Mots magiques : <code>{prenom}</code> <code>{page}</code> <code>{video}</code> <code>{lien}</code> <code>{page_lien}</code> <code>{produit}</code> <code>{total}</code> <code>{ville}</code> <code>{moi}</code></p>'+
    '<label class="lab">🎬 Lien de ma vidéo (YouTube, page Pagéo…)</label><input id="seq-video" class="sel" style="width:100%" placeholder="https://…" value="'+esc(SEQ.video)+'">'+
    '<label class="lab" style="display:block;margin-top:8px">🔗 Lien du groupe (ou d’inscription SDA, de paiement…)</label><input id="seq-lien" class="sel" style="width:100%" placeholder="https://chat.whatsapp.com/…" value="'+esc(SEQ.lien)+'">'+
    '<div class="seq-onglets" style="display:flex;gap:6px;margin:14px 0 4px"><button type="button" class="btn btn-pe '+(o==="ins"?"btn-pri":"btn-sec")+'" data-seqo="ins">👥 Inscrits</button><button type="button" class="btn btn-pe '+(o==="cmd"?"btn-pri":"btn-sec")+'" data-seqo="cmd">🛒 Commandes</button></div>'+
    '<div data-seqz="ins"'+(o==="ins"?"":" hidden")+'>'+[0,1,2].map(function(i){ return bloc("ins",i); }).join("")+'</div><div data-seqz="cmd"'+(o==="cmd"?"":" hidden")+'>'+[0,1,2].map(function(i){ return bloc("cmd",i); }).join("")+'</div>'+
    '<p class="aide" style="margin:10px 0">💡 Dans WhatsApp, un lien de vidéo YouTube ou de page Pagéo s’affiche avec sa <b>miniature cliquable</b>.</p>'+
    '<div style="display:flex;gap:8px"><button class="btn btn-pri" id="seq-ok">Enregistrer</button><button class="btn btn-sec" id="seq-an">Annuler</button></div></div>');
  [].forEach.call(document.querySelectorAll("[data-seqo]"),function(b){ b.onclick=function(){ [].forEach.call(document.querySelectorAll("[data-seqz]"),function(z){ z.hidden=z.dataset.seqz!==b.dataset.seqo; }); [].forEach.call(document.querySelectorAll("[data-seqo]"),function(x){ x.className="btn btn-pe "+(x===b?"btn-pri":"btn-sec"); }); }; });
  $("seq-an").onclick=fermerModale;
  $("seq-ok").onclick=async function(){ var v=$("seq-video").value.trim(), l=$("seq-lien").value.trim();
    if((v&&!/^https?:\/\//i.test(v))||(l&&!/^https?:\/\//i.test(l))){ toast("Les liens doivent commencer par https://"); return; }
    var n={ins:[],cmd:[],video:v,lien:l}; [].forEach.call(document.querySelectorAll("[data-seq]"),function(t){ var k=t.dataset.seq.slice(0,3), i=+t.dataset.seq.slice(3); n[k][i]=t.value.trim()||SEQ_DEFAUT[k][i]; });
    if(REEL){ try{ var r=await window.Pageo.sb.from("profils").update({relances:n,relance_lien:l}).eq("id",USER.id); if(r.error) throw r.error; }catch(err){ toast(msgErreur(err)); return; } }
    SEQ.ins=n.ins; SEQ.cmd=n.cmd; SEQ.video=v; SEQ.lien=l; if(typeof RELANCE!=="undefined"){ RELANCE.lien=l; RELANCE.msg=n.ins[0]; }
    fermerModale(); commandes(); toast("Messages enregistrés ✅"); };
};
ecranMsgCmd=function(){ ecranMessage("cmd"); };

/* =====================================================================
   VERSION 41 — Éditeur : aperçu stable, écriture directe sur l'aperçu,
   colonnes faciles (à côté, colonne à droite, largeurs, sur téléphone)
   ===================================================================== */
function posDans(el,c){ return el.getBoundingClientRect().top-c.getBoundingClientRect().top+c.scrollTop; }
/* ---------- 1. Aperçu stable : le bloc modifié reste à la même place à l'écran ---------- */
function zoneDefil(){ var a=$("apercu"); for(var p=a&&a.parentElement;p&&p!==document.body;p=p.parentElement){ var o=getComputedStyle(p).overflowY; if(/(auto|scroll)/.test(o)&&p.scrollHeight>p.clientHeight+2) return p; } return document.scrollingElement||document.documentElement; }
function posZ(el,z){ var r=el.getBoundingClientRect().top; return (z===document.scrollingElement||z===document.documentElement)?r+window.scrollY:r-z.getBoundingClientRect().top+z.scrollTop; }
var _raV41=rendreApercu;
/* Le redessin garde seulement la position à l'intérieur de l'aperçu : la page, elle, ne bouge jamais */
rendreApercu=function(){ var c=$("cadre"), haut=c?c.scrollTop:0; var r=_raV41.apply(this,arguments); if(c) c.scrollTop=haut; preparerEcritureDirecte(); placerBarre(); return r; };
/* On ne fait défiler que si le bloc choisi est caché, et sans glisser */
voirBloc=function(){ setTimeout(function(){ var el=document.querySelector('#apercu [data-b="'+ED.sel+'"]'); if(!el) return; var r=el.getBoundingClientRect();
  if(r.top<70||r.top>innerHeight-80){ var z=zoneDefil(); z.scrollTop=Math.max(0,posZ(el,z)-90); } placerBarre(); },40); };
/* Toucher le bloc déjà choisi ne redessine rien (on peut écrire tranquillement) */
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest||!t.closest("#apercu")) return; var p=t.closest("[data-b]");
  if(p&&p.dataset.b===ED.sel&&(t.closest("[contenteditable=true]")||!t.closest("input,select,button,summary,a"))){ e.stopImmediatePropagation(); placerBarre(); } },true);

/* ---------- 2. Écrire directement sur l'aperçu (blocs Texte) ---------- */
function preparerEcritureDirecte(){ var b=ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; if(!b||b.t!=="texte") return;
  var el=document.querySelector('#apercu [data-b="'+b.id+'"] .riche'); if(!el||el.isContentEditable) return;
  if(!b.c.riche) b.c.riche=nettoyerRiche(el.innerHTML);
  el.setAttribute("contenteditable","true"); el.setAttribute("spellcheck","true"); el.classList.add("riche-direct");
  el.addEventListener("input",function(){ b.c.riche=nettoyerRiche(el.innerHTML); var z=document.querySelector("#reglages [data-riche]"); if(z&&document.activeElement!==z) z.innerHTML=b.c.riche; ED._modifie=true; });
  el.addEventListener("keydown",function(ev){ if(ev.key==="Enter"&&ev.shiftKey){ ev.preventDefault(); document.execCommand("insertLineBreak"); } }); }
/* Ce qu'on écrit dans le panneau de réglages ne redessine plus tout l'aperçu à chaque lettre */
sauverRiche=function(z){ var b=blocTexteSel(); if(!b) return; b.c.riche=nettoyerRiche(z.innerHTML); var el=document.querySelector('#apercu [data-b="'+b.id+'"] .riche'); if(el&&document.activeElement!==el) el.innerHTML=b.c.riche; };

/* ---------- 3. La barre au-dessus du bloc choisi ---------- */
function blocSel(){ return ED.blocs.filter(function(x){ return x.id===ED.sel; })[0]; }
function placerBarre(){ var c=$("cadre"), b=blocSel(), z=$("edit-barre"); if(!c||!b){ if(z) z.remove(); return; }
  var el=document.querySelector('#apercu [data-b="'+b.id+'"]'); if(!el){ if(z) z.remove(); return; }
  if(!z){ z=document.createElement("div"); z.id="edit-barre"; c.appendChild(z); }
  var i=ED.blocs.indexOf(b), s=b.s||{}, suiv=ED.blocs[i+1], section=ED.blocs.slice(0,i).some(function(x){ return x.t==="section"; });
  var txt=b.t==="texte"?'<div class="eb-l">'+
      '<button data-eb="formatBlock" data-ea="h2" title="Grand titre">T1</button><button data-eb="formatBlock" data-ea="h3" title="Sous-titre">T2</button><button data-eb="formatBlock" data-ea="h4" title="Petit titre">T3</button><button data-eb="formatBlock" data-ea="p" title="Texte normal">¶</button><i></i>'+
      '<button data-eb="bold" title="Gras"><b>G</b></button><button data-eb="italic" title="Italique"><i>I</i></button><button data-eb="underline" title="Souligné"><u>S</u></button><i></i>'+
      '<label title="Couleur des mots choisis">🎨<input type="color" data-ec="foreColor" value="#E11D48"></label><label title="Surligner">🖍<input type="color" data-ec="hiliteColor" value="#FDE68A"></label>'+
      '<select data-es title="Taille des mots choisis"><option value="">Taille</option><option value="2">Petite</option><option value="3">Normale</option><option value="5">Grande</option><option value="6">Très grande</option><option value="7">Énorme</option></select><i></i>'+
      '<button data-eb="justifyLeft" title="À gauche">⬅</button><button data-eb="justifyCenter" title="Centrer">⬌</button><button data-eb="justifyRight" title="À droite">➡</button><button data-eb="insertLineBreak" title="Aller à la ligne">↵</button><button data-eb="removeFormat" title="Enlever la mise en forme">⌫</button></div>':"";
  var parts={"1":"Étroite","1.5":"Moyenne","2":"Large"}, part=String(s.colFr||"1");
  z.innerHTML=txt+'<div class="eb-l">'+
    '<button data-eo="cote" class="'+(s.cote?"on":"")+'" title="Placer ce bloc et le suivant sur la même rangée"'+(suiv?"":" disabled")+'>⬌ À côté du suivant</button>'+
    '<button data-eo="col" title="Ajouter une colonne à droite de ce bloc">➕ Colonne à droite</button>'+
    '<select data-eo="fr" title="Largeur de ce bloc dans la rangée">'+Object.keys(parts).map(function(k){ return '<option value="'+k+'"'+(k===part?" selected":"")+'>↔ '+parts[k]+'</option>'; }).join("")+'</select>'+
    '<button data-eo="tel" class="'+(s.colTel?"on":"")+'" title="Garder la rangée côte à côte sur téléphone">📱 Côte à côte sur téléphone</button>'+
    (section&&b.t!=="section"?'<button data-eo="dans" class="'+(s.dans?"on":"")+'" title="Mettre ce bloc dans la section au-dessus">📦 Dans la section</button>':"")+'</div>';
  var pe=posDans(el,c), top=pe-z.offsetHeight-6; z.style.top=(top<4?pe+el.offsetHeight+6:top)+"px"; }
document.addEventListener("mousedown",function(e){ if(e.target.closest&&e.target.closest("#edit-barre button")) e.preventDefault(); },true);
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest) return; var bt=t.closest("#edit-barre [data-eb]"), bo=t.closest("#edit-barre [data-eo]"); if(!bt&&!bo) return; e.preventDefault(); e.stopPropagation();
  var b=blocSel(); if(!b) return;
  if(bt){ var el=document.querySelector('#apercu [data-b="'+b.id+'"] .riche'); if(!el) return; el.focus(); try{ document.execCommand("styleWithCSS",false,false); }catch(x){}
    document.execCommand(bt.dataset.eb,false,bt.dataset.ea?"<"+bt.dataset.ea+">":null); b.c.riche=nettoyerRiche(el.innerHTML); return; }
  var o=bo.dataset.eo, i=ED.blocs.indexOf(b); b.s=b.s||{};
  if(o==="cote"){ b.s.cote=!b.s.cote; }
  else if(o==="tel"){ b.s.colTel=!b.s.colTel; }
  else if(o==="dans"){ b.s.dans=!b.s.dans; }
  else if(o==="col"){ var n=nouveauBloc("texte"); n.c.riche="<p>Nouvelle colonne : écris ici.</p>"; if(b.s.dans){ n.s.dans=true; } b.s.cote=true; ED.blocs.splice(i+1,0,n); ED.sel=n.id; }
  rendreEditeur(); },true);
document.addEventListener("change",function(e){ var t=e.target; if(!t.closest||!t.closest("#edit-barre")) return; var b=blocSel(); if(!b) return;
  if(t.matches("[data-eo=fr]")){ b.s.colFr=t.value; rendreEditeur(); return; }
  var el=document.querySelector('#apercu [data-b="'+b.id+'"] .riche'); if(!el) return; el.focus();
  if(t.matches("[data-ec]")){ try{ document.execCommand("styleWithCSS",false,t.dataset.ec==="hiliteColor"); }catch(x){} document.execCommand(t.dataset.ec,false,t.value); }
  if(t.matches("[data-es]")&&t.value){ document.execCommand("fontSize",false,t.value); t.value=""; }
  b.c.riche=nettoyerRiche(el.innerHTML); },true);

/* ---------- 4. Les rangées : largeur de chaque colonne, et côte à côte sur téléphone ---------- */
var _osV41=organiserSections;
organiserSections=function(conteneur,blocs){ var r=_osV41.apply(this,arguments);
  [].forEach.call(conteneur.querySelectorAll(".rangee"),function(rg){ var frs=[], tel=false;
    [].forEach.call(rg.children,function(ch){ var b=ch.dataset&&ch.dataset.b?blocs.filter(function(x){ return x.id===ch.dataset.b; })[0]:null; var s=(b&&b.s)||{}; frs.push((parseFloat(s.colFr)||1)+"fr"); if(s.colTel) tel=true; });
    rg.style.setProperty("--cols",frs.map(function(f){ return "minmax(0,"+f+")"; }).join(" ")); rg.classList.toggle("rangee-tel",tel); });
  return r; };

/* =====================================================================
   VERSION 42 — Sections : ajouter une rangée de 1, 2 ou 3 colonnes d'un coup ;
   fenêtre de commande sans « Commander » en double ; bannière pro : textes réglables
   (largeur à tirer, alignement, couleur, taille, gras)
   ===================================================================== */
/* ---------- 1. Section : « Ajouter une rangée » avec 1, 2 ou 3 colonnes ---------- */
var RANGEES_PRETES=[
  {nom:"1 élément au choix",ic:"➕",t:null},
  {nom:"Texte seul",ic:"📝",t:["texte"]},
  {nom:"Image + texte",ic:"🖼️📝",t:["image","texte"]},
  {nom:"Image + prix",ic:"🖼️💰",t:["image","prix"]},
  {nom:"2 colonnes de texte",ic:"📝📝",t:["texte","texte"]},
  {nom:"3 colonnes de texte",ic:"📝📝📝",t:["texte","texte","texte"]},
  {nom:"2 images",ic:"🖼️🖼️",t:["image","image"]}];
function finDeSection(iSec){ var j=iSec+1; while(j<ED.blocs.length&&ED.blocs[j].s&&ED.blocs[j].s.dans&&ED.blocs[j].t!=="section") j++; return j; }
function choisirRangee(sec){ var iSec=ED.blocs.indexOf(sec); if(iSec<0) return;
  ouvrirModale('<div><h2 style="font-size:19px;margin:0 0 6px">➕ Ajouter dans la section</h2><p class="aide" style="margin:0 0 12px">Choisis la rangée à ajouter. Tu pourras ensuite modifier chaque élément.</p><div class="rg-choix">'+
    RANGEES_PRETES.map(function(r,i){ var n=r.t?r.t.length:1; return '<button type="button" class="rg-carte" data-rgp="'+i+'"><span class="rg-cols" style="--n:'+n+'">'+Array(n+1).join("<i></i>")+'</span><b>'+r.ic+' '+r.nom+'</b></button>'; }).join("")+'</div></div>');
  [].forEach.call(document.querySelectorAll("[data-rgp]"),function(bt){ bt.onclick=function(){ var r=RANGEES_PRETES[+bt.dataset.rgp]; fermerModale();
    if(!r.t){ ED.sel=sec.id; ED._ajoutDansSection=sec.id; var p=$("tuiles")||$("palette"); if(p) p.scrollIntoView({behavior:"smooth",block:"center"}); toast("Choisis l’élément : il ira dans la section."); return; }
    var pos=finDeSection(iSec), nv=r.t.map(function(t,k){ var b=nouveauBloc(t==="prix"?"texte":t); b.s=b.s||{}; b.s.dans=true; if(k<r.t.length-1) b.s.cote=true; if(r.nom==="Image + prix"||r.nom==="2 images") b.s.colTel=true;
      if(t==="prix") b.c.riche="<h3>Nom du produit</h3><p><span style=\"font-size:1.4em\"><b>12 500 FCFA</b></span></p><p>Livraison rapide · Paiement à la livraison</p>";
      else if(t==="texte"&&r.t.length>1) b.c.riche="<h3>Titre</h3><p>Écris ici ton texte.</p>"; return b; });
    Array.prototype.splice.apply(ED.blocs,[pos,0].concat(nv)); ED.sel=nv[0].id; rendreEditeur(); voirBloc(); }; });
}
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-sec-ajout]"); if(!b) return; e.preventDefault(); e.stopImmediatePropagation(); var s=blocSel(); if(s&&s.t==="section") choisirRangee(s); },true);
/* La barre au-dessus d'une section propose aussi « Ajouter une rangée » */
var _pbV42=placerBarre;
placerBarre=function(){ _pbV42.apply(this,arguments); var b=blocSel(), z=$("edit-barre"); if(!b||!z) return;
  var l=z.querySelector(".eb-l:last-child"); if(!l) return;
  if(b.t==="section"&&!l.querySelector("[data-eo-rg]")) l.insertAdjacentHTML("afterbegin",'<button data-eo-rg title="Ajouter une rangée de 1, 2 ou 3 colonnes dans cette section">➕ Ajouter une rangée</button>');
  var i=ED.blocs.indexOf(b), sec=null; for(var k=i-1;k>=0;k--){ if(ED.blocs[k].t==="section"){ sec=ED.blocs[k]; break; } if(!(ED.blocs[k].s&&ED.blocs[k].s.dans)) break; }
  if(b.s&&b.s.dans&&sec&&!l.querySelector("[data-eo-rg2]")) l.insertAdjacentHTML("beforeend",'<button data-eo-rg2 title="Ajouter une autre rangée dans cette section">➕ Rangée en dessous</button>'); };
document.addEventListener("click",function(e){ var t=e.target; if(!t.closest) return; var a=t.closest("#edit-barre [data-eo-rg]"), c=t.closest("#edit-barre [data-eo-rg2]"); if(!a&&!c) return; e.preventDefault(); e.stopImmediatePropagation();
  var b=blocSel(); if(a&&b) return choisirRangee(b); var i=ED.blocs.indexOf(b); for(var k=i-1;k>=0;k--){ if(ED.blocs[k].t==="section") return choisirRangee(ED.blocs[k]); } },true);
/* « 1 élément au choix » : l'élément ajouté va dans la section */
var _nbV42=nouveauBloc;
nouveauBloc=function(t,theme){ var b=_nbV42.apply(this,arguments); if(ED._ajoutDansSection&&t!=="section"){ b.s=b.s||{}; b.s.dans=true; ED._ajoutDansSection=null; } return b; };

/* ---------- 2. Fenêtre du formulaire : pas de « Commander » en double ---------- */
var _rbV42=rendreBloc;
rendreBloc=function(b){ var h=_rbV42.apply(this,arguments);
  if((b.t==="commande"||b.t==="inscription")&&b.c&&b.c.affichage==="fenetre"){ var i=h.indexOf('class="fen-boite"'); if(i>0){ var avant=h.slice(0,i), apres=h.slice(i);
      apres=apres.replace(/<h3 class="tt"[^>]*>([\s\S]*?)<\/h3>/,function(m0,txt){ var t=String(txt).replace(/<[^>]+>/g,"").toLowerCase(); return /command|inscri|réserv|reserv|je veux|achet/.test(t)?"":m0; }); h=avant+apres; } }
  return h; };

/* ---------- 3. Bannière pro : textes réglables ---------- */
DEFS.hero.ch=DEFS.hero.ch.concat([
  ["titreLarg","Largeur du titre (%) — plus petit = le texte descend ligne par ligne","nombre"],
  ["titreAlign","Alignement du titre","choix:center=Centré|left=À gauche|right=À droite"],
  ["titreTaille","Taille du titre (px)","nombre"],
  ["titreCoul","Couleur du titre","couleur"],
  ["titreGras","Épaisseur du titre","choix:800=Très gras|600=Gras|400=Normal"],
  ["sousLarg","Largeur du petit texte (%) — 0 = automatique","nombre"],
  ["sousCoul","Couleur du petit texte","couleur"],
  ["sousFond","Fond du petit texte","choix:pastille=Pastille blanche|aucun=Sans fond"]]);
var _rhV42=RENDUS.hero;
RENDUS.hero=function(b){ var h=_rhV42.apply(this,arguments), c=b.c;
  var tl=Math.max(15,Math.min(100,+c.titreLarg||88)), ta=c.titreAlign||"center", tt=+c.titreTaille||0, tc=c.titreCoul||"", tg=c.titreGras||"800";
  var stT="width:"+tl+"%;text-align:"+ta+";font-weight:"+tg+";white-space:normal;"+(tt?"font-size:"+Math.max(10,Math.min(90,tt))+"px;":"")+(tc?"color:"+tc+";":"");
  h=h.replace(/(<div class="hero-el hero-titre" data-el="titre" style=")/,"$1"+stT);
  var sl=+c.sousLarg||0, sc=c.sousCoul||"", sf=c.sousFond||"pastille";
  var stS=(sl?"width:"+Math.max(10,Math.min(100,sl))+"%;white-space:normal;text-align:"+ta+";":"")+(sc?"color:"+sc+";":"")+(sf==="aucun"?"background:none;box-shadow:none;padding:0;text-shadow:0 2px 10px rgba(0,0,0,.55);":"");
  h=h.replace(/(<div class="hero-el hero-sous" data-el="sous" style=")/,"$1"+stS);
  return h; };
/* Dans l'éditeur : une poignée ↔ pour élargir ou resserrer le titre en tirant */
function poigneesHero(){ var b=blocSel(); if(!b||b.t!=="hero") return; var bloc=document.querySelector('#apercu [data-b="'+b.id+'"]'); if(!bloc) return;
  [["titre","titreLarg",88],["sous","sousLarg",0]].forEach(function(x){ var el=bloc.querySelector(".hero-"+x[0]); if(!el||el.querySelector(".hero-poignee")) return;
    var p=document.createElement("span"); p.className="hero-poignee"; p.title="Tire pour élargir ou resserrer le texte"; p.textContent="↔"; el.appendChild(p);
    p.addEventListener("pointerdown",function(ev){ ev.preventDefault(); ev.stopPropagation(); var hero=bloc.querySelector(".hero"), W=hero.getBoundingClientRect().width, x0=ev.clientX, w0=el.getBoundingClientRect().width;
      var bouge=function(m){ var w=Math.max(0.12*W,Math.min(W,w0+(m.clientX-x0)*2)); var pc=Math.round(w/W*100); el.style.width=pc+"%"; el.style.whiteSpace="normal"; b.c[x[1]]=String(pc); };
      var fin=function(){ document.removeEventListener("pointermove",bouge); document.removeEventListener("pointerup",fin); rendreEditeur(); };
      document.addEventListener("pointermove",bouge); document.addEventListener("pointerup",fin); }); }); }
var _raV42=rendreApercu; rendreApercu=function(){ var r=_raV42.apply(this,arguments); poigneesHero(); return r; };
/* Champ « couleur » dans les réglages du contenu */
var _chV42=ch;
ch=function(id,lab,type,val,b){ if(type!=="couleur") return _chV42.apply(this,arguments);
  return '<div class="champ"><label for="'+id+'">'+lab+'</label><div style="display:flex;gap:8px;align-items:center"><input id="'+id+'" data-c type="color" value="'+esc(/^#[0-9a-f]{6}$/i.test(val||"")?val:"#ffffff")+'" style="width:56px;height:38px;padding:2px"><small class="aide">'+(val?"":"(couleur d’origine)")+'</small></div></div>'; };

/* =====================================================================
   VERSION 43 — Les outils reviennent dans le panneau de gauche (rien sur l'aperçu) ;
   « Ajouter une rangée » : 1, 2 ou 3 colonnes, et l'élément de chaque colonne au choix
   ===================================================================== */
/* ---------- 1. Plus de barre ni d'écriture sur l'aperçu : l'aperçu reste propre et ne bouge pas ---------- */
placerBarre=function(){ var z=$("edit-barre"); if(z) z.remove(); };
preparerEcritureDirecte=function(){};

/* ---------- 2. Panneau de gauche : les colonnes, sous « Place de ce bloc » ---------- */
var _rregV43=rendreReglages;
rendreReglages=function(){ _rregV43.apply(this,arguments); if(ONGLET_REG!=="contenu") return; var b=blocSel(); if(!b) return;
  var R=petit()?$("reglages-mobile"):$("reglages"), pl=R&&R.querySelector(".place-bloc"); if(!pl||pl.querySelector(".col-outils")) return;
  if(b.t==="section"){ var bt=pl.querySelector("[data-sec-ajout]"); if(bt) bt.textContent="➕ Ajouter une rangée (1, 2 ou 3 colonnes)"; return; }
  var s=b.s||{}, fr=String(s.colFr||"1"), dansSec=!!s.dans;
  pl.insertAdjacentHTML("beforeend",'<div class="col-outils"><label class="lab">Largeur de ce bloc dans la rangée</label>'+
    '<select data-pl="fr"><option value="1"'+(fr==="1"?" selected":"")+'>↔ Étroite</option><option value="1.5"'+(fr==="1.5"?" selected":"")+'>↔ Moyenne</option><option value="2"'+(fr==="2"?" selected":"")+'>↔ Large</option></select>'+
    '<label class="case-avis" style="margin-top:8px"><input type="checkbox" data-pl="tel"'+(s.colTel?" checked":"")+'> <span><b>📱 Côte à côte aussi sur téléphone</b><small class="aide" style="display:block">Sinon, sur téléphone, les colonnes se mettent l’une sous l’autre.</small></span></label>'+
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn btn-sec btn-pe" data-plb="col">➕ Colonne à droite</button>'+(dansSec?'<button type="button" class="btn btn-sec btn-pe" data-plb="rg">➕ Rangée en dessous</button>':'')+'</div></div>'); };
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-pl]")) return; var b=blocSel(); if(!b) return; b.s=b.s||{};
  if(t.dataset.pl==="fr") b.s.colFr=t.value; if(t.dataset.pl==="tel") b.s.colTel=t.checked; rendreApercu(); });
document.addEventListener("click",function(e){ var t=e.target.closest&&e.target.closest("[data-plb]"); if(!t) return; e.preventDefault(); var b=blocSel(); if(!b) return; var i=ED.blocs.indexOf(b);
  if(t.dataset.plb==="col"){ choisirElement(function(type){ var n=nouveauBloc(type); n.s=n.s||{}; if(b.s.dans) n.s.dans=true; if(b.s.colTel) n.s.colTel=true; b.s.cote=true; ED.blocs.splice(i+1,0,n); ED.sel=n.id; rendreEditeur(); }); return; }
  if(t.dataset.plb==="rg"){ for(var k=i;k>=0;k--){ if(ED.blocs[k].t==="section") return choisirRangee(ED.blocs[k]); } } });

/* ---------- 3. Choisir les éléments : 1, 2 ou 3 colonnes ---------- */
function typesProposes(){ return Object.keys(DEFS).filter(function(k){ return k!=="section"&&DEFS[k]&&DEFS[k].nom; }); }
function optionsTypes(sel){ return typesProposes().map(function(k){ return '<option value="'+k+'"'+(k===sel?" selected":"")+'>'+(DEFS[k].ic||"")+" "+esc(DEFS[k].nom)+'</option>'; }).join("")+'<option value="prix"'+(sel==="prix"?" selected":"")+'>💰 Nom + prix</option>'; }
function choisirElement(ok){ ouvrirModale('<div><h2 style="font-size:19px;margin:0 0 10px">➕ Quel élément dans la nouvelle colonne ?</h2><select id="ce-t" class="sel" style="width:100%">'+optionsTypes("texte")+'</select><div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-pri" id="ce-ok">Ajouter</button><button class="btn btn-sec" id="ce-an">Annuler</button></div></div>');
  $("ce-an").onclick=fermerModale; $("ce-ok").onclick=function(){ var t=$("ce-t").value; fermerModale(); ok(t==="prix"?"texte":t); if(t==="prix"){ var b=blocSel(); if(b) { b.c.riche="<h3>Nom du produit</h3><p><span style=\"font-size:1.4em\"><b>12 500 FCFA</b></span></p>"; rendreEditeur(); } } }; }
choisirRangee=function(sec){ var iSec=ED.blocs.indexOf(sec); if(iSec<0) return; var n=2, choix=["image","prix","texte"];
  var dessin=function(){ var z=$("rg-cols-choix"); if(!z) return; z.innerHTML=[0,1,2].slice(0,n).map(function(i){ return '<div class="rg-col"><span>Colonne '+(i+1)+'</span><select data-rgc="'+i+'">'+optionsTypes(choix[i])+'</select></div>'; }).join(""); };
  ouvrirModale('<div><h2 style="font-size:19px;margin:0 0 6px">➕ Ajouter une rangée dans la section</h2><p class="aide" style="margin:0 0 10px">1. Choisis le nombre de colonnes. 2. Choisis l’élément de chaque colonne.</p>'+
    '<div class="rg-n">'+[1,2,3].map(function(k){ return '<button type="button" data-rgn="'+k+'" class="rg-nb'+(k===n?" on":"")+'"><span class="rg-cols" style="--n:'+k+'">'+Array(k+1).join("<i></i>")+'</span>'+k+' colonne'+(k>1?"s":"")+'</button>'; }).join("")+'</div>'+
    '<div id="rg-cols-choix" class="rg-cols-choix"></div>'+
    '<label class="case-avis" style="margin-top:10px"><input type="checkbox" id="rg-tel" checked> <span><b>📱 Côte à côte aussi sur téléphone</b></span></label>'+
    '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-pri" id="rg-ok">Ajouter la rangée</button><button class="btn btn-sec" id="rg-an">Annuler</button></div></div>');
  dessin();
  [].forEach.call(document.querySelectorAll("[data-rgn]"),function(bt){ bt.onclick=function(){ n=+bt.dataset.rgn; [].forEach.call(document.querySelectorAll("[data-rgn]"),function(x){ x.classList.toggle("on",x===bt); }); dessin(); }; });
  document.getElementById("rg-cols-choix").addEventListener("change",function(e){ var s=e.target.closest("[data-rgc]"); if(s) choix[+s.dataset.rgc]=s.value; });
  $("rg-an").onclick=fermerModale;
  $("rg-ok").onclick=function(){ var tel=$("rg-tel").checked, types=choix.slice(0,n); fermerModale();
    var pos=finDeSection(iSec), nv=types.map(function(t,k){ var b=nouveauBloc(t==="prix"?"texte":t); b.s=b.s||{}; b.s.dans=true; if(k<types.length-1) b.s.cote=true; if(tel&&n>1) b.s.colTel=true;
      if(t==="prix") b.c.riche="<h3>Nom du produit</h3><p><span style=\"font-size:1.4em\"><b>12 500 FCFA</b></span></p><p>Livraison rapide · Paiement à la livraison</p>"; return b; });
    Array.prototype.splice.apply(ED.blocs,[pos,0].concat(nv)); ED.sel=nv[0].id; rendreEditeur(); voirBloc(); toast("Rangée ajoutée ✅ Touche chaque élément pour le modifier."); }; };

/* ---------- 4. Lien Chariow d'un affilié : on refuse le lien de son espace affilié (connexion) ---------- */
function lienChariowValide(v){ v=String(v||"").trim(); if(!v) return ""; if(!/^https:\/\//i.test(v)) return "Le lien doit commencer par https://";
  if(/affiliate\.|\/affiliate(\/|$)|\/login|\/signin|\/auth|\/dashboard|\/register|\/signup/i.test(v)) return "Ce lien ouvre ton espace affilié (connexion), pas la page de paiement. Copie le lien d’affiliation du produit Pagéo (celui qui ouvre « Finaliser votre achat »).";
  return ""; }
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("#enr-chariow"); if(!b) return; var err=lienChariowValide(($("lien-chariow")||{}).value);
  if(err){ e.preventDefault(); e.stopImmediatePropagation(); toast(err); } },true);

/* ---------- 5. Lien de paiement de l'abonnement : jamais l'espace affilié, et informations déjà remplies (si Chariow les accepte) ---------- */
lienPaiement=function(){ var l=USER.parrainChariow||""; if(l&&lienChariowValide(l)) l=""; l=l||REGLAGES.paiement||""; if(!l) return "";
  try{ var u=new URL(l), tel=String(USER.tel||USER.telephone||"").replace(/[^\d+]/g,""); try{ if(tel&&tel.charAt(0)!=="+"){ var pp=pays(USER.pays||"BF"); if(pp&&pp[1]) tel=String(pp[1]).replace(/\s/g,"")+tel; } }catch(x){}
    var p={email:USER.email||"",first_name:USER.prenom||"",last_name:USER.nom||"",name:((USER.prenom||"")+" "+(USER.nom||"")).trim(),phone:tel};
    Object.keys(p).forEach(function(k){ if(p[k]&&!u.searchParams.has(k)) u.searchParams.set(k,p[k]); }); return u.toString(); }catch(e){ return l; } };

/* =====================================================================
   VERSION 44 — Aperçu immobile ; rien ne déborde des colonnes ;
   TOUS les textes se mettent en forme mot par mot (taille, couleur, police, gras, à la ligne) ;
   bannière pro : fond en couleur unie ou en dégradé
   ===================================================================== */
/* ---------- 1. L'aperçu ne défile plus jamais tout seul ---------- */
voirBloc=function(){};

/* ---------- 2. Le nettoyage garde aussi la police et l'épaisseur choisies ---------- */
var POLICES=[["","Police par défaut"],["Poppins","Poppins (moderne)"],["Montserrat","Montserrat (affiche)"],["Bebas Neue","Bebas Neue (TITRE)"],["Playfair Display","Playfair (élégante)"],["Pacifico","Pacifico (écrite)"],["Roboto Slab","Roboto Slab (sérieuse)"]];
(function(){ try{ var l=document.createElement("link"); l.rel="stylesheet"; l.href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Montserrat:wght@600;800&family=Pacifico&family=Playfair+Display:wght@700&family=Poppins:wght@500;700&family=Roboto+Slab:wght@600&display=swap"; document.head.appendChild(l); }catch(e){} })();
nettoyerRiche=function(html){
  var t=document.createElement("template"); t.innerHTML=String(html||"");
  var OK={H2:1,H3:1,H4:1,P:1,DIV:1,BR:1,B:1,STRONG:1,I:1,EM:1,U:1,SPAN:1,MARK:1,UL:1,OL:1,LI:1,FONT:1,A:1};
  var polices=POLICES.map(function(p){ return p[0]; }).filter(Boolean);
  function propre(n){ [].slice.call(n.childNodes).forEach(function(x){
      if(x.nodeType===3) return; if(x.nodeType!==1){ x.remove(); return; }
      if(/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|SVG|MATH)$/i.test(x.tagName)){ x.remove(); return; }
      if(!OK[x.tagName]){ var f=document.createDocumentFragment(); while(x.firstChild) f.appendChild(x.firstChild); x.replaceWith(f); return propre(n); }
      var st=x.style, garde=[];
      if(st.color) garde.push("color:"+st.color); if(st.backgroundColor) garde.push("background-color:"+st.backgroundColor);
      if(st.textAlign&&/^(left|center|right|justify)$/.test(st.textAlign)) garde.push("text-align:"+st.textAlign);
      if(st.fontSize&&/^[\d.]+(em|px|rem|%)$/.test(st.fontSize)) garde.push("font-size:"+st.fontSize);
      if(st.fontWeight&&/^(400|500|600|700|800|900|bold|normal)$/.test(st.fontWeight)) garde.push("font-weight:"+st.fontWeight);
      var ff=String(st.fontFamily||"").split(",")[0].replace(/["']/g,"").trim(); if(ff&&polices.indexOf(ff)>=0) garde.push('font-family:"'+ff+'",sans-serif');
      if(x.tagName==="FONT"){ var sp=document.createElement("span"); if(/^[#\w(),.% ]+$/.test(x.getAttribute("color")||"")) garde.push("color:"+x.getAttribute("color")); if(x.getAttribute("size")) garde.push("font-size:"+((typeof TAILLES_FONT!=="undefined"&&TAILLES_FONT[x.getAttribute("size")])||"1em")); while(x.firstChild) sp.appendChild(x.firstChild); x.replaceWith(sp); x=sp; }
      var al=x.getAttribute&&x.getAttribute("align"); if(al&&/^(left|center|right)$/.test(al)) garde.push("text-align:"+al);
      var href=x.tagName==="A"?x.getAttribute("href"):null;
      [].slice.call(x.attributes).forEach(function(a){ x.removeAttribute(a.name); });
      if(garde.length) x.setAttribute("style",garde.join(";"));
      if(href&&/^(https?:|mailto:|tel:)/i.test(href)){ x.setAttribute("href",href); x.setAttribute("target","_blank"); x.setAttribute("rel","noopener"); }
      propre(x); }); }
  propre(t.content); return t.innerHTML; };

/* ---------- 3. Tous les textes des blocs : une petite zone avec sa barre d'outils ---------- */
function champRiche(k,type){ return (type==="texte"||type==="zone")&&!/lien|url|video|vid|num|tel|whats|mail|code|slug|image|img|prix|montant|date|heure|redir|groupe|devise|pixel|cle|badge|bouton|place|lab/i.test(k); }
var _chV44=ch;
ch=function(id,lab,type,val,b){ var k=String(id).slice(2); if(!b||!champRiche(k,type)) return _chV44.apply(this,arguments);
  var html=b.c[k+"_html"]||esc(val||"").replace(/\n/g,"<br>");
  return '<div class="champ large"><label>'+lab+'</label><div class="rf">'+
    '<div class="rf-barre"><button type="button" data-rf="moins" title="Réduire les mots choisis">A−</button><button type="button" data-rf="plus" title="Agrandir les mots choisis">A+</button>'+
    ["#E11D48","#F59E0B","#16A34A","#2563EB","#7C3AED","#111827","#FFFFFF"].map(function(c){ return '<button type="button" class="rf-pastille" data-rfcol="'+c+'" title="Mettre les mots choisis dans cette couleur" style="background:'+c+'"></button>'; }).join("")+
    '<label title="Autre couleur">🎨<input type="color" data-rfc="color" value="#E11D48"></label><button type="button" data-rf="sanscouleur" title="Enlever la couleur des mots choisis (ou de tout le texte)">🚫 Couleur</button>'+
    '<button type="button" data-rf="gras" title="Gras"><b>G</b></button>'+
    '<select data-rfp title="Police des mots choisis">'+POLICES.map(function(p){ return '<option value="'+esc(p[0])+'">'+esc(p[1])+'</option>'; }).join("")+'</select>'+
    '<button type="button" data-rf="ligne" title="Aller à la ligne (comme Entrée)">↵</button><button type="button" data-rf="effacer" title="Enlever la mise en forme">⌫</button></div>'+
    '<div class="rf-zone" contenteditable="true" data-rfk="'+esc(k)+'" spellcheck="true">'+html+'</div><small class="aide">Sélectionne un mot pour le changer · Entrée = aller à la ligne</small></div></div>'; };
var _rfT=null;
function rfSauver(z){ var b=blocSel(); if(!b) return; var k=z.dataset.rfk; var h=nettoyerRiche(z.innerHTML);
  b.c[k+"_html"]=h; var tmp=document.createElement("div"); tmp.innerHTML=h.replace(/<br\s*\/?>/gi," ").replace(/<\/(p|div|h2|h3|h4)>/gi," "); b.c[k]=tmp.textContent.replace(/\s+/g," ").trim();
  clearTimeout(_rfT); _rfT=setTimeout(function(){ rendreApercu(); rendreListe(); },250); }
document.addEventListener("input",function(e){ var z=e.target.closest&&e.target.closest(".rf-zone"); if(z) rfSauver(z); },true);
document.addEventListener("keydown",function(e){ var z=e.target.closest&&e.target.closest(".rf-zone"); if(z&&e.key==="Enter"){ e.preventDefault(); document.execCommand("insertLineBreak"); rfSauver(z); } },true);
function rfStyle(z,prop,val){ var s=getSelection(); if(!s.rangeCount||s.isCollapsed||!z.contains(s.anchorNode)){ toast("Sélectionne d’abord les mots à changer."); return false; }
  var r=s.getRangeAt(0), sp=document.createElement("span"); sp.style[prop]=val; try{ sp.appendChild(r.extractContents()); r.insertNode(sp); s.removeAllRanges(); var r2=document.createRange(); r2.selectNodeContents(sp); s.addRange(r2); }catch(x){ return false; } return true; }
function rfTailleActuelle(z){ var s=getSelection(), n=s.anchorNode; n=n&&n.nodeType===3?n.parentNode:n; var px=parseFloat(getComputedStyle(n||z).fontSize)||16, base=parseFloat(getComputedStyle(z).fontSize)||16; return px/base; }
document.addEventListener("mousedown",function(e){ if(e.target.closest&&e.target.closest(".rf-barre button")) e.preventDefault(); },true);
document.addEventListener("click",function(e){ var pc=e.target.closest&&e.target.closest("[data-rfcol]"); if(pc){ e.preventDefault(); var zz=zoneDe(pc); if(rfStyle(zz,"color",pc.dataset.rfcol)) rfSauver(zz); } },true);
document.addEventListener("click",function(e){ var bt=e.target.closest&&e.target.closest("[data-rf]"); if(!bt||bt.dataset.rf==="plus"||bt.dataset.rf==="moins") return; e.preventDefault(); var z=zoneDe(bt); var a=bt.dataset.rf;
  if(a==="sanscouleur"){ var sel=getSelection(), r=sel.rangeCount&&!sel.isCollapsed&&z.contains(sel.anchorNode)?sel.getRangeAt(0):null;
    [].forEach.call(z.querySelectorAll("[style]"),function(n){ if(r&&!r.intersectsNode(n)) return; n.style.color=""; if(!n.getAttribute("style")||!n.getAttribute("style").trim()){ n.removeAttribute("style"); if(n.tagName==="SPAN"){ var f=document.createDocumentFragment(); while(n.firstChild) f.appendChild(n.firstChild); n.replaceWith(f); } } });
    [].forEach.call(z.querySelectorAll("font[color]"),function(n){ if(!r||r.intersectsNode(n)) n.removeAttribute("color"); }); rfSauver(z); return; }
  if(a==="ligne"){ z.focus(); document.execCommand("insertLineBreak"); }
  else if(a==="gras"){ z.focus(); document.execCommand("bold"); }
  else if(a==="effacer"){ z.focus(); document.execCommand("removeFormat"); }
  else return; /* A− / A+ : gérés par l’échelle de tailles (version 47) */
  rfSauver(z); },true);
document.addEventListener("change",function(e){ var t=e.target; if(!t.closest||!t.closest(".rf-barre")) return; var z=zoneDe(t);
  if(t.matches("[data-rfc]")){ if(rfStyle(z,"color",t.value)) rfSauver(z); }
  if(t.matches("[data-rfp]")){ if(rfStyle(z,"fontFamily",t.value?'"'+t.value+'",sans-serif':"inherit")) rfSauver(z); t.value=""; } },true);
/* Le rendu remplace le texte simple par le texte mis en forme (pages et aperçu) */
var _rbV44=rendreBloc;
rendreBloc=function(b){ var h=_rbV44.apply(this,arguments), c=b&&b.c; if(!c) return h;
  Object.keys(c).forEach(function(k){ if(!/_html$/.test(k)) return; var cle=k.slice(0,-5), plain=c[cle]; if(!plain||!c[k]) return;
    var e=esc(plain), i=h.indexOf(">"+e+"<"); if(i<0) i=h.indexOf(">"+e.replace(/\n/g,"<br>")+"<"); if(i<0) return;
    h=h.slice(0,i+1)+nettoyerRiche(c[k])+h.slice(i+1+e.length); });
  return h; };

/* ---------- 4. Bannière pro : fond flou, couleur unie ou dégradé ---------- */
DEFS.hero.ch=DEFS.hero.ch.concat([["fondType","Arrière-plan de la bannière","choix:flou=Image floutée|couleur=Couleur unie|degrade=Dégradé"],["fondCoul","Couleur du fond","couleur"],["fondCoul2","2ᵉ couleur (dégradé)","couleur"]]);
var _rhV44=RENDUS.hero;
RENDUS.hero=function(b){ var h=_rhV44.apply(this,arguments), c=b.c, t=c.fondType||"flou"; if(t==="flou") return h;
  var c1=/^#[0-9a-f]{6}$/i.test(c.fondCoul||"")?c.fondCoul:"#0F172A", c2=/^#[0-9a-f]{6}$/i.test(c.fondCoul2||"")?c.fondCoul2:"#7C3AED";
  var fond=t==="couleur"?"background:"+c1:"background:linear-gradient(135deg,"+c1+","+c2+")";
  return h.replace(/<div class="hero-bg" style="[^"]*"><\/div>/,'<div class="hero-bg" style="'+fond+'"></div>').replace(/<div class="hero-voile" style="[^"]*"><\/div>/,""); };

/* =====================================================================
   VERSION 45 — Retour à la simplicité : plus de rangées ni de colonnes.
   Une section = un fond, et on y ajoute les éléments qu'on veut, les uns sous les autres.
   ===================================================================== */
/* « Ajouter un élément dans cette section » : le prochain élément choisi va dans la section */
choisirRangee=function(sec){ ED.sel=sec.id; ED._ajoutDansSection=sec.id; var p=$("tuiles")||$("palette"); if(p) p.scrollIntoView({behavior:"smooth",block:"start"}); toast("Choisis l’élément à ajouter : il ira dans la section."); };
/* Le panneau de gauche : plus d'outils de colonnes ; « À côté du bloc suivant » seulement s'il est déjà coché (pour pouvoir le décocher) */
var _rregV45=rendreReglages;
rendreReglages=function(){ _rregV45.apply(this,arguments); var b=blocSel(); if(!b) return; var R=petit()?$("reglages-mobile"):$("reglages"); if(!R) return;
  [].forEach.call(R.querySelectorAll(".col-outils"),function(x){ x.remove(); });
  var c=R.querySelector('[data-place="cote"]'); if(c&&!(b.s&&b.s.cote)){ var l=c.closest("label"); if(l) l.remove(); }
  var bt=R.querySelector("[data-sec-ajout]"); if(bt) bt.textContent="➕ Ajouter un élément dans cette section"; };

/* =====================================================================
   VERSION 46 — Sections comme avant : un fond, et des blocs les uns sous les autres.
   Plus aucune colonne (les anciennes « à côté » sont remises l'une sous l'autre).
   ===================================================================== */
var _osV46=organiserSections;
organiserSections=function(conteneur,blocs){ (blocs||[]).forEach(function(b){ if(b&&b.s){ b.s.cote=false; b.s.colTel=false; b.s.colFr=undefined; } }); return _osV46.apply(this,arguments); };
var _rregV46=rendreReglages;
rendreReglages=function(){ _rregV46.apply(this,arguments); var R=petit()?$("reglages-mobile"):$("reglages"); if(!R) return;
  [].forEach.call(R.querySelectorAll('[data-place="cote"]'),function(c){ var l=c.closest("label"); if(l) l.remove(); });
  [].forEach.call(R.querySelectorAll(".col-outils"),function(x){ x.remove(); }); };

/* =====================================================================
   VERSION 47 — Éditeur sur ordinateur : la barre du haut disparaît (l'aperçu remonte),
   Publier / ↶ ↷ / Voir ma page au-dessus de l'aperçu, Image de partage et Annuler à gauche ;
   l'aperçu reste accroché à l'écran, la colonne des blocs défile seule.
   A− / A+ : une échelle de tailles, un cran à la fois, sans empiler.
   ===================================================================== */
function rangerEditeur(){ if(petit()) return; var pub=$("ed-publier"); if(!pub) return; var haut=pub.parentElement, barre=document.querySelector("#s-editeur .ed-barre-ap"), gauche=document.querySelector("#s-editeur .ed-gauche");
  if(!barre||!gauche) return;
  var zoneG=$("ed-actions-g"); if(!zoneG){ zoneG=document.createElement("div"); zoneG.id="ed-actions-g"; zoneG.className="ed-actions-g"; gauche.insertBefore(zoneG,gauche.firstChild); }
  var zoneA=$("ed-actions-ap"); if(!zoneA){ zoneA=document.createElement("div"); zoneA.id="ed-actions-ap"; zoneA.className="ed-actions-ap"; barre.appendChild(zoneA); }
  [].slice.call(haut.children).forEach(function(el){ var t=(el.textContent||"").trim();
    if(/Annuler|Image de partage|Miniature/i.test(t)) zoneG.appendChild(el); else zoneA.appendChild(el); });
  [].slice.call(barre.querySelectorAll("button,a")).forEach(function(el){ if(el.parentElement!==zoneA&&/Voir ma page|↶|↷/.test(el.textContent||"")) zoneA.insertBefore(el,zoneA.firstChild); });
  var ord=function(re){ return [].slice.call(zoneA.children).filter(function(x){ return re.test(x.textContent||""); }); };
  ord(/↶/).concat(ord(/↷/),ord(/Voir ma page/)).forEach(function(x){ zoneA.appendChild(x); }); zoneA.appendChild(pub);
  var ent=document.querySelector("#s-editeur > .ent"); if(ent){ ent.classList.add("ent-ed-reduite"); var ti=$("ed-titre-aff"), ty=$("ed-type-aff"); if(!$("ed-titre-g")){ zoneG.insertAdjacentHTML("afterbegin",'<div id="ed-titre-g" class="ed-titre-g"></div>'); } $("ed-titre-g").innerHTML="<b>"+esc((ti&&ti.textContent)||"")+"</b><small>"+esc((ty&&ty.textContent)||"")+"</small>"; }
  document.body.classList.add("ed-range"); }
var _reV47=rendreEditeur; rendreEditeur=function(){ var r=_reV47.apply(this,arguments); setTimeout(rangerEditeur,0); return r; };
window.addEventListener("hashchange",function(){ setTimeout(rangerEditeur,80); }); window.addEventListener("resize",function(){ setTimeout(rangerEditeur,80); }); setTimeout(rangerEditeur,600);

/* ---------- A− / A+ : échelle de tailles ---------- */
var TAILLES=[[0.75,"Très petit"],[0.875,"Petit"],[1,"Normal"],[1.25,"Moyen"],[1.5,"Grand"],[1.85,"Très grand"],[2.25,"Énorme"]];
function crans(em){ var i=0,d=99; TAILLES.forEach(function(t,k){ var x=Math.abs(t[0]-em); if(x<d){ d=x; i=k; } }); return i; }
function spanTaille(z){ var s=getSelection(); if(!s.rangeCount) return null; var n=s.getRangeAt(0).commonAncestorContainer; n=n.nodeType===3?n.parentNode:n;
  while(n&&n!==z){ if(n.tagName==="SPAN"&&n.style&&n.style.fontSize) return n; n=n.parentNode; } return null; }
function majEtiquette(z){ var l=document.querySelector(".rf-commune .rf-taille")||(z&&z.closest(".rf")&&z.closest(".rf").querySelector(".rf-taille")); if(!l) return; var sp=spanTaille(z), em=sp?parseFloat(sp.style.fontSize)||1:1; l.textContent=TAILLES[crans(em)][1]; }
document.addEventListener("selectionchange",function(){ var a=document.activeElement; if(a&&a.classList&&a.classList.contains("rf-zone")) majEtiquette(a); });
document.addEventListener("click",function(e){ var bt=e.target.closest&&e.target.closest('[data-rf="plus"],[data-rf="moins"]'); if(!bt) return; e.preventDefault(); e.stopImmediatePropagation();
  var z=zoneDe(bt), s=getSelection(); if(!s.rangeCount||s.isCollapsed||!z.contains(s.anchorNode)){ toast("Sélectionne d’abord les mots à agrandir ou réduire."); return; }
  var pas=bt.dataset.rf==="plus"?1:-1, sp=spanTaille(z), r=s.getRangeAt(0);
  var memeTexte=sp&&sp.textContent===r.toString();
  if(sp&&memeTexte){ var i=Math.max(0,Math.min(TAILLES.length-1,crans(parseFloat(sp.style.fontSize)||1)+pas)); sp.style.fontSize=TAILLES[i][0]+"em"; }
  else { var base=sp?crans(parseFloat(sp.style.fontSize)||1):2, i2=Math.max(0,Math.min(TAILLES.length-1,base+pas)); var frag=r.extractContents(); [].forEach.call(frag.querySelectorAll?frag.querySelectorAll("span"):[],function(x){ x.style.fontSize=""; });
    var n=document.createElement("span"); n.style.fontSize=(sp?(TAILLES[i2][0]/(parseFloat(sp.style.fontSize)||1)).toFixed(3):TAILLES[i2][0])+"em"; n.appendChild(frag); r.insertNode(n); s.removeAllRanges(); var r2=document.createRange(); r2.selectNodeContents(n); s.addRange(r2); }
  rfSauver(z); majEtiquette(z); },true);
/* l'étiquette de taille entre A− et A+ */
var _chV47=ch;
ch=function(id,lab,type,val,b){ var h=_chV47.apply(this,arguments); return h.replace('<button type="button" data-rf="plus"','<span class="rf-taille">Normal</span><button type="button" data-rf="plus"'); };

/* =====================================================================
   VERSION 48 — La vitrine : sur ordinateur, l'éditeur tient dans l'écran, la page ne défile plus ;
   l'aperçu a une taille fixe (on fait défiler son intérieur) ; la colonne de gauche défile seule.
   Une seule barre de mise en forme, en haut des réglages, pour le texte touché.
   ===================================================================== */
/* ---------- la zone de texte visée : celle de la barre, sinon la dernière touchée ---------- */
function zoneDe(el){ var r=el&&el.closest&&el.closest(".rf"); if(r) return r.querySelector(".rf-zone"); return (window._rfZ&&document.contains(window._rfZ))?window._rfZ:document.querySelector(".rf-zone"); }
document.addEventListener("focusin",function(e){ var z=e.target.closest&&e.target.closest(".rf-zone"); if(!z) return; window._rfZ=z; [].forEach.call(document.querySelectorAll(".rf-zone.rf-active"),function(x){ x.classList.remove("rf-active"); }); z.classList.add("rf-active"); var n=$("rf-cible"); if(n){ var l=z.closest(".champ")&&z.closest(".champ").querySelector("label"); n.textContent=l?l.textContent:"Texte"; } });
/* la sélection est gardée, même quand on touche la couleur ou la police */
document.addEventListener("selectionchange",function(){ var s=getSelection(); if(!s.rangeCount) return; var z=s.anchorNode&&(s.anchorNode.nodeType===3?s.anchorNode.parentNode:s.anchorNode); z=z&&z.closest&&z.closest(".rf-zone"); if(z&&!s.isCollapsed){ window._rfR=s.getRangeAt(0).cloneRange(); window._rfZ=z; } });
var _rfsV48=rfStyle;
rfStyle=function(z,prop,val){ var s=getSelection(); if((!s.rangeCount||s.isCollapsed||!z.contains(s.anchorNode))&&window._rfR&&z.contains(window._rfR.startContainer)){ s.removeAllRanges(); s.addRange(window._rfR); } return _rfsV48.apply(this,arguments); };
document.addEventListener("mousedown",function(e){ var b=e.target.closest&&e.target.closest(".rf-commune [data-rf]"); if(!b) return; var z=zoneDe(b), s=getSelection(); if(window._rfR&&z&&z.contains(window._rfR.startContainer)&&(!s.rangeCount||!z.contains(s.anchorNode))){ s.removeAllRanges(); s.addRange(window._rfR); } },true);

/* ---------- une seule barre, en haut des réglages ---------- */
var _rregV48=rendreReglages;
rendreReglages=function(){ _rregV48.apply(this,arguments); var R=petit()?$("reglages-mobile"):$("reglages"); if(!R) return; var bars=R.querySelectorAll(".rf .rf-barre"); if(!bars.length) return;
  var com=document.createElement("div"); com.className="rf-commune"; com.innerHTML='<div class="rf-commune-t">✏️ Mise en forme · <b id="rf-cible">touche un texte, puis sélectionne des mots</b></div>';
  com.appendChild(bars[0]); [].forEach.call(R.querySelectorAll(".rf .rf-barre"),function(b){ b.remove(); });
  var g=R.querySelector(".reg-grille")||R; g.parentNode.insertBefore(com,g); window._rfZ=null; };

/* ---------- la vitrine : l'éditeur tient dans l'écran ---------- */
function vitrine(){ var ed=$("s-editeur"), ouvert=ed&&!ed.classList.contains("cache")&&!petit(); document.body.classList.toggle("ed-ouvert",!!ouvert); if(!ouvert) return;
  var e=$("ed"); if(!e) return; var y=e.getBoundingClientRect().top+window.scrollY; document.documentElement.style.setProperty("--ed-haut",Math.max(360,innerHeight-y-12)+"px"); window.scrollTo(0,0); }
setInterval(function(){ var ed=$("s-editeur"); var o=ed&&!ed.classList.contains("cache")&&!petit(); if(o!==document.body.classList.contains("ed-ouvert")) vitrine(); },400);
window.addEventListener("resize",vitrine); window.addEventListener("hashchange",function(){ setTimeout(vitrine,120); });

/* =====================================================================
   VERSION 49 — La mise en forme des textes devient un onglet à part : « ✏️ Textes ».
   L'onglet Contenu garde des cases simples, comme avant.
   ===================================================================== */
var _crV49=champRiche;
champRiche=function(k,type){ return !!window._rfOn&&_crV49(k,type); };
function champsTexte(b){ var d=DEFS[b.t]; return (d&&d.ch||[]).filter(function(f){ return _crV49(f[0],f[2]); }); }
var _rregV49=rendreReglages;
rendreReglages=function(){ var b=blocSel(), voulu=ONGLET_REG, aTextes=b&&champsTexte(b).length;
  if(voulu==="textes"&&!aTextes) ONGLET_REG="contenu";
  if(ONGLET_REG==="textes") ONGLET_REG="contenu", window._ongTextes=true; else window._ongTextes=false;
  _rregV49.apply(this,arguments);
  var R=petit()?$("reglages-mobile"):$("reglages"); if(!R||!b) return;
  var tabs=R.querySelector(".reg-onglets");
  if(tabs&&aTextes&&!tabs.querySelector('[data-ong="textes"]')){ var bt=document.createElement("button"); bt.setAttribute("data-ong","textes"); bt.textContent="✏️ Textes"; var ap=tabs.children[1]; tabs.insertBefore(bt,ap||null); }
  if(window._ongTextes){ ONGLET_REG="textes";
    [].forEach.call(R.querySelectorAll(".reg-onglets [data-ong]"),function(x){ x.setAttribute("aria-pressed",String(x.dataset.ong==="textes")); });
    var g=R.querySelector(".reg-grille"); if(!g) return; window._rfOn=true;
    g.innerHTML=champsTexte(b).map(function(f){ return ch("c-"+f[0],f[1],f[2],b.c[f[0]],b); }).join("");
    window._rfOn=false;
    var bars=g.querySelectorAll(".rf .rf-barre"); if(bars.length){ var com=document.createElement("div"); com.className="rf-commune"; com.innerHTML='<div class="rf-commune-t">1. Touche un texte · 2. Sélectionne des mots · 3. Choisis : <b id="rf-cible"></b></div>'; com.appendChild(bars[0]); [].forEach.call(g.querySelectorAll(".rf .rf-barre"),function(x){ x.remove(); }); g.parentNode.insertBefore(com,g); }
    window._rfZ=null; return; }
  /* Contenu : une petite note sur les textes déjà mis en forme */
  [].forEach.call(R.querySelectorAll(".reg-grille [data-c]"),function(inp){ var k=inp.id.slice(2); if(b.c[k+"_html"]&&!inp.parentNode.querySelector(".note-mef")) inp.insertAdjacentHTML("afterend",'<small class="aide note-mef">✨ Mis en forme dans l’onglet <b>✏️ Textes</b> (si tu modifies ici, la mise en forme est retirée).</small>'); });
};
/* Modifier un texte dans « Contenu » retire sa mise en forme (sinon l'ancien texte reviendrait) */
document.addEventListener("input",function(e){ var t=e.target; if(!t.matches||!t.matches("[data-c]")) return; var b=blocSel(); if(!b) return; var k=t.id.slice(2); if(b.c[k+"_html"]) delete b.c[k+"_html"]; },true);

/* =====================================================================
   VERSION 50 — Formulaires HTML vérifiés à la publication ; relances vertes,
   modifiables et illimitées ; tableau de bord : voir une page en 1 toucher ;
   dupliquer une page ; deux pages ne peuvent plus avoir le même nom.
   ===================================================================== */
/* ---------- 1. À la publication d'une page HTML : ce que Pagéo a vérifié et ajusté ---------- */
function analyserFormulaire(h){ var n=[]; h=String(h||"");
  if(!/<form[\s>]/i.test(h)) return n;
  if(/\/\^\\?\[?[0-9]-[0-9]\]\\d\{\d+\}\$\/|\/\^0\[[0-9]+\]\\d|p\[4\]\.test|pattern=/.test(h)) n.push("Ton formulaire avait des règles de numéro trop strictes : <b>tous les vrais numéros</b>, de tous les pays, sont maintenant acceptés.");
  if(/type=["']email["'][^>]*required|required[^>]*type=["']email["']|verifierEmail\(true\)/i.test(h)) n.push("L’adresse e-mail devient <b>facultative</b> : moins de cases à remplir, plus d’inscrits.");
  if(!/(\+226|drapeau|indicatif|choix-pays|country)/i.test(h)) n.push("Le <b>choix du pays avec le drapeau</b> est ajouté devant le numéro, et le pays du visiteur est détecté tout seul.");
  n.push("Les <b>faux numéros</b> (00000000, 12345678…) sont refusés avec un message clair, pour que tu puisses relancer tes inscrits.");
  return n; }
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("#h-publier"); if(!b) return; window._pgNotes=analyserFormulaire(($("h-code")||{}).value); },true);
var _pelV50=pageEnLigne;
pageEnLigne=function(){ var r=_pelV50.apply(this,arguments); var n=window._pgNotes; window._pgNotes=null;
  if(n&&n.length){ var m=document.querySelector("#modale .modale-boite, #modale > div, #modale"); if(m) m.insertAdjacentHTML("beforeend",'<div class="note-form"><b>🔧 Pagéo a vérifié ton formulaire</b><ul>'+n.map(function(x){ return "<li>"+x+"</li>"; }).join("")+'</ul><small>Le design de ta page n’a pas été modifié.</small></div>'); }
  return r; };

/* ---------- 2. Relances : boutons verts, message modifiable, illimitées ---------- */
noterRelance=async function(c){ c.relanceEtape=(c.relanceEtape||0)+1; c.relanceLe=new Date().toISOString(); if(REEL&&c.id){ try{ await window.Pageo.sb.from("contacts").update({relance_le:c.relanceLe,relance_etape:c.relanceEtape}).eq("id",c.id); }catch(e){} } };
inscritsARelancer=function(){ var auj=new Date().toDateString(); return CONTACTS.filter(function(c){ return c.type==="Inscrit"&&!c.converti&&String(c.tel||"").replace(/\D/g,"").length>=8&&!(c.relanceLe&&new Date(c.relanceLe).toDateString()===auj); }); };
var _cmdV50=commandes;
commandes=function(){ _cmdV50.apply(this,arguments);
  [].forEach.call(document.querySelectorAll("#tb-cmd tr[data-fiche]"),function(tr){ var c=CONTACTS[+tr.dataset.fiche]; if(!c) return; var e=c.relanceEtape||0, quand=c.relanceLe?new Date(c.relanceLe).toLocaleDateString("fr-FR",{day:"numeric",month:"short"}):"";
    var b=tr.querySelector("[data-rl-un],[data-cc]"); if(b){ b.className=(b.className||"").replace(/\bbtn-[a-z]+\b/g,"")+" btn-relance"; b.textContent="💬 Relancer"; b.removeAttribute("target"); b.style.opacity=""; }
    var s=tr.querySelector(".rl-non,.rl-fait,.seq-st"); var t=e?("✅ Relancé "+e+" fois · le "+quand):"⏳ Pas encore relancé"; if(s){ s.textContent=t; s.className=(s.classList.contains("seq-st")?"seq-st ":"")+(e?"rl-fait":"rl-non"); } }); };
function fenetreRelance(c){ var k=c.type==="Inscrit"?"ins":"cmd", n=Math.min(3,(c.relanceEtape||0)+1), tel=String(c.tel||"").replace(/\D/g,"");
  if(tel.length<8){ toast("Ce contact n’a pas de numéro WhatsApp valide."); return; }
  var noms=k==="ins"?["Bienvenue + vidéo","Le groupe","Le rappel"]:["Confirmation + produit","La livraison","Après la livraison"];
  ouvrirModale('<div class="stack"><h2 style="font-size:19px;margin:0 0 4px">💬 Relancer '+esc(c.nom||"ce contact")+'</h2><p class="aide" style="margin:0 0 10px">'+(c.relanceEtape?"Déjà relancé "+c.relanceEtape+" fois.":"Première relance.")+' Choisis un message, modifie-le si tu veux, puis envoie.</p>'+
    '<div class="rl-choix">'+[1,2,3].map(function(i){ return '<button type="button" class="btn btn-pe '+(i===n?"btn-pri":"btn-sec")+'" data-rlm="'+i+'">'+i+'. '+noms[i-1]+'</button>'; }).join("")+'<button type="button" class="btn btn-pe btn-sec" data-rlm="0">✍️ Mon message</button></div>'+
    '<textarea id="rl-texte" rows="6" style="width:100%;margin-top:10px">'+esc(texteSeq(c,k,n))+'</textarea>'+
    '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-relance" id="rl-envoyer" style="flex:1">💬 Envoyer sur WhatsApp</button><button class="btn btn-sec" id="rl-annuler">Annuler</button></div></div>');
  [].forEach.call(document.querySelectorAll("[data-rlm]"),function(bt){ bt.onclick=function(){ var i=+bt.dataset.rlm; [].forEach.call(document.querySelectorAll("[data-rlm]"),function(x){ x.className="btn btn-pe "+(x===bt?"btn-pri":"btn-sec"); }); $("rl-texte").value=i?texteSeq(c,k,i):""; $("rl-texte").focus(); }; });
  $("rl-annuler").onclick=fermerModale;
  $("rl-envoyer").onclick=async function(){ var t=$("rl-texte").value.trim(); if(!t){ toast("Écris le message à envoyer."); return; } window.open("https://wa.me/"+tel+"?text="+encodeURIComponent(t),"_blank"); await noterRelance(c); fermerModale(); commandes(); toast("Relance envoyée ✅"); }; }
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("#tb-cmd [data-rl-un], #tb-cmd [data-cc]"); if(!b) return; e.preventDefault(); e.stopImmediatePropagation();
  var tr=b.closest("tr[data-fiche]"), c=tr?CONTACTS[+tr.dataset.fiche]:null; if(c) fenetreRelance(c); },true);

/* ---------- 3. Tableau de bord : choisir une page et voir ses résultats ---------- */
function totalPage(p,k){ var a=p&&p.s&&p.s[k]; return a?a.reduce(function(x,y){ return x+(+y||0); },0):0; }
var _tbV50=tableau;
tableau=function(){ var r=_tbV50.apply(this,arguments); var sec=$("s-tableau"); if(!sec) return r; var z=$("tb-choix-page"); if(z) z.remove();
  var ps=PAGES.map(function(p,i){ return {p:p,i:i}; }).filter(function(x){ return !x.p.supprimee; }); if(!ps.length) return r;
  var h='<div class="carte tb-choix" id="tb-choix-page"><label for="tb-page-sel"><b>📄 Voir les résultats d’une page</b></label><select id="tb-page-sel"><option value="">Choisis une page…</option>'+
    ps.map(function(x){ var p=x.p, v=totalPage(p,"visites"), ins=totalPage(p,"insc"), cm=totalPage(p,"cmd"); return '<option value="'+x.i+'">'+esc(p.titre)+' — '+v+' visite'+(v>1?"s":"")+(ins?' · '+ins+' inscrit'+(ins>1?"s":""):"")+(cm?' · '+cm+' commande'+(cm>1?"s":""):"")+'</option>'; }).join("")+'</select></div>';
  var hero=sec.querySelector(".hero-tb"); if(hero) hero.insertAdjacentHTML("afterend",h); else sec.insertAdjacentHTML("afterbegin",h);
  $("tb-page-sel").onchange=function(){ if(this.value==="") return; pageCourante=+this.value; if(location.hash==="#detail") route(); else location.hash="#detail"; };
  return r; };

/* ---------- 4. Deux pages ne peuvent pas avoir le même nom ---------- */
function nomPris(titre,saufId){ var t=String(titre||"").trim().toLowerCase(); return !!t&&PAGES.some(function(p){ return !p.supprimee&&(saufId==null||p.id!==saufId)&&String(p.titre||"").trim().toLowerCase()===t; }); }
function nomLibre(base){ base=String(base||"Ma page").trim(); if(!nomPris(base)) return base; for(var k=2;k<100;k++){ var n=base+" "+k; if(!nomPris(n)) return n; } return base+" "+Date.now(); }
function slugLibre(titre){ var b=slugDe(titre), s=b, k=2; while(PAGES.some(function(p){ return p.slug===s; })){ s=b+"-"+k; k++; } return s; }
(function attendrePageo(){ if(!window.Pageo||!window.Pageo.creerPage){ return setTimeout(attendrePageo,300); }
  var _cp=window.Pageo.creerPage.bind(window.Pageo), _mp=window.Pageo.majPage.bind(window.Pageo);
  window.Pageo.creerPage=async function(ch){ if(ch&&ch.titre&&nomPris(ch.titre)) throw new Error("NOM_PRIS:"+nomLibre(ch.titre)); return _cp(ch); };
  window.Pageo.majPage=async function(id,ch){ if(ch&&ch.titre&&nomPris(ch.titre,id)) return {error:{message:"NOM_PRIS:"+nomLibre(ch.titre)}}; return _mp(id,ch); }; })();
var _meV50=msgErreur;
msgErreur=function(err){ var m=String(err&&err.message||err||""); if(m.indexOf("NOM_PRIS:")===0) return "Une de tes pages porte déjà ce nom. Choisis-en un autre, par exemple « "+m.slice(9)+" »."; return _meV50.apply(this,arguments); };

/* ---------- 5. Dupliquer une page ---------- */
var _lpV50=listePages;
listePages=function(){ _lpV50.apply(this,arguments);
  document.querySelectorAll("#tb-pages tr[data-detail]").forEach(function(tr){ var p=PAGES[+tr.dataset.detail]; if(!p||p.supprimee) return; var z=tr.querySelector(".nom-page > div"); if(!z||z.querySelector("[data-dupliquer]")) return;
    z.insertAdjacentHTML("beforeend",'<button type="button" class="copie-lien" data-dupliquer="'+tr.dataset.detail+'" title="Créer une copie de cette page">📄 Dupliquer</button>'); }); };
document.addEventListener("click",async function(e){ var b=e.target.closest&&e.target.closest("[data-dupliquer]"); if(!b) return; e.preventDefault(); e.stopImmediatePropagation();
  var p=PAGES[+b.dataset.dupliquer]; if(!p) return; var nom=prompt("Nom de la copie :",nomLibre(p.titre+" (copie)")); if(nom===null) return; nom=nom.trim(); if(!nom) return;
  if(nomPris(nom)) return toast("Une de tes pages porte déjà ce nom. Essaie « "+nomLibre(nom)+" ».");
  if(!REEL){ toast("Mode démonstration : la copie n’est pas enregistrée."); return; }
  try{ var r=await window.Pageo.sb.from("pages").select("*").eq("id",p.id).single(); if(r.error) throw r.error; var o=r.data||{};
    ["id","proprietaire","created_at","cree_le","publie_le","maj_le","supprime_le","statut","slug","titre"].forEach(function(k){ delete o[k]; });
    o.titre=nom; o.slug=slugLibre(nom); o.statut="en_ligne";
    await window.Pageo.creerPage(o); toast("Copie créée ✅ « "+nom+" » : ouvre-la pour la modifier."); await chargerTout(); if(location.hash!=="#pages") location.hash="#pages"; else listePages();
  }catch(err){ toast(msgErreur(err)); } },true);


/* ---------- 6. « Dupliquer » aussi sur l'écran « Résultats de la page » ---------- */
(function(){ var m=$("d-modifier"); if(!m||$("d-dupliquer")) return; var b=document.createElement("button"); b.className="btn btn-sec btn-pe"; b.id="d-dupliquer"; b.type="button"; b.textContent="📄 Dupliquer";
  m.parentNode.insertBefore(b,m.nextSibling);
  b.onclick=function(){ var t=document.createElement("button"); t.setAttribute("data-dupliquer",String(pageCourante)); t.style.display="none"; document.body.appendChild(t); t.click(); t.remove(); }; })();
var _dtV50=detail;
detail=function(i){ var r=_dtV50.apply(this,arguments); var p=PAGES[i], b=$("d-dupliquer"); if(b) b.style.display=(p&&p.supprimee)?"none":""; return r; };

/* =====================================================================
   VERSION 51 — Éditeur sur téléphone : l'aperçu reste en haut, fixe ; les blocs défilent dessous.
   L'aperçu suit le bloc choisi (à l'intérieur). Sections pleine largeur ; un bloc n'entre dans une
   section que si on l'a demandé ; un bloc dans une section garde son propre fond.
   ===================================================================== */
/* ---------- 1. Un bloc n'entre dans une section que par « ➕ Ajouter un élément dans cette section » ---------- */
document.addEventListener("click",function(e){ var a=e.target.closest&&e.target.closest("#palette [data-ajout],#tuiles [data-ajout]"); if(!a) return; _ajoutSec=!!ED._ajoutDansSection; },true);

/* ---------- 2. Section pleine largeur ; fond propre d'un bloc dans une section ---------- */
var _osV51=organiserSections;
organiserSections=function(conteneur,blocs){ var r=_osV51.apply(this,arguments);
  [].forEach.call(conteneur.querySelectorAll(".sec-membre[data-b]"),function(el){ var b=(blocs||[]).filter(function(x){ return x.id===el.dataset.b; })[0], s=b&&b.s||{};
    if(s.fond&&s.fond!=="transparent"){ el.style.setProperty("background",s.fond,"important"); el.style.setProperty("border-radius",(s.arrondi||14)+"px","important"); el.style.setProperty("padding",(s.padding||16)+"px","important"); } });
  return r; };

/* ---------- 3. L'aperçu suit le bloc choisi (il défile à l'intérieur, la page ne bouge pas) ---------- */
voirBloc=function(){ setTimeout(function(){ var c=$("cadre"), el=ED.sel?document.querySelector('#apercu [data-b="'+ED.sel+'"]'):null; if(!c||!el) return;
  var rc=c.getBoundingClientRect(), re=el.getBoundingClientRect(); if(re.top>=rc.top+8&&re.bottom<=rc.bottom-8) return;
  c.scrollTop=Math.max(0,c.scrollTop+(re.top-rc.top)-12); },60); };

/* ---------- 4. Téléphone : l'aperçu fixe en haut, les boutons au-dessus de l'aperçu ---------- */
function vitrineTel(){ var ed=$("s-editeur"), ouvert=ed&&!ed.classList.contains("cache")&&petit(); document.body.classList.toggle("ed-tel",!!ouvert); var cd=$("cadre"); if(!ouvert){ if(cd&&cd.dataset.hTel){ cd.style.height=""; delete cd.dataset.hTel; } return; }
  setTimeout(function(){ var zz=document.querySelector("#s-editeur .ed-zone"), c=$("cadre"); if(!zz||!c) return; var h=Math.max(160,Math.round(zz.getBoundingClientRect().bottom-c.getBoundingClientRect().top-8)); c.style.setProperty("height",h+"px","important"); c.dataset.hTel="1"; },0);
  var bh=document.querySelector(".barre-haut"), top=bh?Math.max(0,Math.round(bh.getBoundingClientRect().bottom)):0; document.documentElement.style.setProperty("--ed-tel-top",top+"px");
  var pub=$("ed-publier"), barre=document.querySelector("#s-editeur .ed-barre-ap"); if(!pub||!barre) return;
  var z=$("ed-actions-tel"); if(!z){ z=document.createElement("div"); z.id="ed-actions-tel"; z.className="ed-actions-tel"; barre.parentNode.insertBefore(z,barre); }
  var haut=pub.parentElement; if(haut!==z) [].slice.call(haut.children).forEach(function(x){ z.appendChild(x); });
  [].slice.call(barre.querySelectorAll("button")).forEach(function(x){ if(/↶|↷|Voir ma page/.test(x.textContent||"")) z.insertBefore(x,z.firstChild); }); z.insertBefore(pub,z.firstChild); }
setInterval(vitrineTel,600); window.addEventListener("resize",vitrineTel); window.addEventListener("hashchange",function(){ setTimeout(vitrineTel,120); });

/* Clavier ouvert : le téléphone fait défiler pour montrer la case. On ramène tout à sa place (aperçu en haut, réglages dessous). */
document.addEventListener("focusin",function(e){ if(!document.body.classList.contains("ed-tel")) return; var f=e.target.closest&&e.target.closest("#feuille-reg,#feuille-ajout"); if(!f) return;
  setTimeout(function(){ if(window.scrollY) window.scrollTo(0,0); var r=e.target.getBoundingClientRect(), fr=f.getBoundingClientRect(); if(r.bottom>fr.bottom-8||r.top<fr.top) f.scrollTop+=r.top-fr.top-20; },250); });

/* =====================================================================
   VERSION 52 — Ouverture du compte plus rapide (connexion lente)
   - Le code HTML des pages n'est plus téléchargé avant l'ouverture du tableau de bord :
     il arrive juste après, en arrière-plan (une seule demande pour toutes les pages en code HTML).
   - Si on ouvre une page en code HTML pour la modifier avant que son code soit arrivé,
     on attend son code (jamais d'éditeur vide : ton code ne peut pas être écrasé).
   - Les réglages ne sont demandés qu'une fois pendant l'ouverture.
   - (Les demandes de profil en double et la demande des modèles sont réglées dans connexion.js et chargerTout.)
   ===================================================================== */
var _htmlEnCours=null;
function chargerHtmlPages(){
  if(!REEL||!window.Pageo||typeof window.Pageo.htmlDesPages!=="function") return;
  if(_htmlEnCours) return _htmlEnCours;
  _htmlEnCours=window.Pageo.htmlDesPages().then(function(rows){
    var maj=false;
    (rows||[]).forEach(function(r){
      for(var i=0;i<PAGES.length;i++){ if(PAGES[i].id===r.id&&PAGES[i].html===undefined){ PAGES[i].html=r.html||""; maj=true; } }
    });
    /* Les miniatures et les vidéos des pages en code HTML se lisent dans leur code : on rafraîchit la galerie si elle est affichée */
    var gal=$("galerie-pages"); if(maj&&gal&&gal.innerHTML.length>0&&typeof galeriePages==="function"){ try{ galeriePages(); }catch(e){} }
  }).catch(function(){ /* pas grave : le code sera demandé au moment d'ouvrir la page */ }).then(function(){ _htmlEnCours=null; });
  return _htmlEnCours;
}
var _ctV52=chargerTout;
chargerTout=async function(){
  /* Les réglages sont demandés une seule fois pendant l'ouverture du compte (avant : une 2e demande, l'une après l'autre, pour le code secret) */
  var P=window.Pageo, ok, rgOrig=REEL&&P&&P.reglages, rgPromesse=null;
  if(typeof rgOrig==="function") P.reglages=function(){ if(!rgPromesse){ rgPromesse=rgOrig.apply(P,arguments); rgPromesse.catch(function(){}); } return rgPromesse; };
  try{ ok=await _ctV52.apply(this,arguments); }
  finally{ if(typeof rgOrig==="function") P.reglages=rgOrig; }
  if(ok) chargerHtmlPages();
  return ok;
};
/* Ouvrir une page en code HTML : on s'assure d'avoir son code avant d'ouvrir l'éditeur */
var _modifV52=modifierPage;
modifierPage=function(p){
  if(p&&p.mode==="html"&&p.html===undefined&&REEL&&window.Pageo&&typeof window.Pageo.htmlDePage==="function"){
    var moi=this, args=arguments;
    toast("Ouverture de ta page…");
    window.Pageo.htmlDePage(p.id).then(function(h){ p.html=h; _modifV52.apply(moi,args); }).catch(function(err){ toast(msgErreur(err)); });
    return;
  }
  return _modifV52.apply(this,arguments);
};

/* =====================================================================
   VERSION 53 — Bouton WhatsApp avec formulaire
   - Le client remplit un petit formulaire → c'est ENREGISTRÉ dans Pagéo → puis WhatsApp (ou le groupe) s'ouvre.
   - Le vendeur coche les infos demandées (même seulement le numéro).
   - Les boutons déjà publiés ne changent pas tout seuls : on active l'option dans leurs réglages.
   - Les nouveaux blocs prennent le numéro DU VENDEUR (avant : un numéro d'exemple).
   ===================================================================== */
DEFS.bouton.ch.splice(2,0,
  ["form","Avant WhatsApp, demander les infos du client ?","choix:oui=📝 Oui, avec un petit formulaire (conseillé)|non=Non, ouvrir WhatsApp directement"],
  ["formType","Ce bouton sert à","choix:commande=🛒 Recevoir des commandes|inscrit=👥 Inscrire ou garder un contact"],
  ["champs","Infos demandées","formcfg"],
  ["formTitre","Titre du formulaire","texte"],
  ["produitsTxt","Produits proposés, un par ligne (si « Produit » est affiché)","zone"],
  ["formBouton","Texte du bouton d’envoi","texte"],
  ["redirection","Lien du groupe après l’inscription (vide = ton WhatsApp)","texte"],
  ["merci","Message de remerciement","zone"]);
var CH_BOUTON_FORM=["formType","champs","formTitre","produitsTxt","formBouton","redirection","merci"];
/* Le numéro du vendeur, toujours avec l’indicatif de son pays (sinon WhatsApp ne s’ouvre pas) */
function numeroVendeur(){ var t=String(USER.recep||USER.tel||"").trim(), n=t.replace(/\D/g,""), i=pays(USER.pays)[1], c=i.replace(/\D/g,""); if(!n) return ""; if(/^(\+|00)/.test(t)) return "+"+n.replace(/^00/,""); return n.indexOf(c)===0&&n.length>10?"+"+n:i+" "+n; }
function reglerBoutonForm(b,type){ var ins=type==="inscrit"; b.c.form="oui"; b.c.formType=ins?"inscrit":"commande"; b.c.champs=b.c.champs||champsSimples();
  b.c.formTitre=b.c.formTitre||(ins?"Inscris-toi en 10 secondes":"Passe ta commande"); b.c.formBouton=b.c.formBouton||(ins?"✅ Je valide":"✅ Je commande");
  b.c.merci=b.c.merci||(ins?"C’est noté, merci !":"Merci ! Le vendeur t’appelle très vite pour confirmer ta commande."); b.c.produitsTxt=b.c.produitsTxt||""; b.c.redirection=b.c.redirection||""; }
if(REEL) ["commande","bouton","entete"].forEach(function(t){ if(DEFS[t]&&DEFS[t].c.numero) DEFS[t].c.numero=""; });
var _nbV53=nouveauBloc;
nouveauBloc=function(t){ var b=_nbV53.apply(this,arguments);
  if(REEL&&b.c&&"numero" in b.c&&!b.c.numero) b.c.numero=numeroVendeur();
  if(t==="bouton") reglerBoutonForm(b,ED.type==="vente"?"commande":"inscrit");
  return b; };

var _rbtV53=RENDUS.bouton;
RENDUS.bouton=function(b,T,bt){ var c=b.c; if((c.action||"whatsapp")!=="whatsapp"||c.form!=="oui") return _rbtV53.apply(this,arguments);
  return '<div class="cib"><a class="bt" href="#" role="button" data-waform style="'+(bt||("background:"+(b.s.accent||"#22C55E")+";color:#fff"))+'">'+esc(c.texte)+'</a></div>'; };

function ouvrirBoutonForm(bt){ var b=blocDe(bt); if(!b) return; var ap=bt.closest("#apercu"), s=Object.assign({},b.s,{texteBtn:b.s.texteBtn||"#fff"});
  var form=formCommande({id:b.id+"-wf",t:"bouton",c:{titre:b.c.formTitre||"",champs:b.c.champs||champsSimples(),produitsTxt:b.c.produitsTxt||"",zonesTxt:"",bouton:b.c.formBouton||"✅ Je valide"},s:s});
  /* Pays non demandé : le client peut quand même choisir l'indicatif devant son numéro (sinon un numéro d'un autre pays serait mal enregistré) */
  if(!(b.c.champs&&b.c.champs.pays||[0])[0]) form=form.replace(/<input name="indic"[^>]*>/,'<select name="pays" class="wf-indic" aria-label="Indicatif du pays">'+PAYS.map(function(p){ return '<option value="'+p[2]+'"'+(p[2]===PAYS_VISITEUR[2]?" selected":"")+'>'+drapeau(p[2])+" "+p[1]+'</option>'; }).join("")+'</select>');
  var h='<div class="fen-fond" data-fen><div class="fen-boite" role="dialog" aria-modal="true" style="background:#fff;color:#15112E"><button type="button" class="fen-x" data-fen-fermer aria-label="Fermer">✕</button>'+form+'<p class="wf-note">🔒 Tes infos sont envoyées au vendeur.</p></div></div>';
  if(ap){ var r=bt.closest("[data-b]"), v=r.querySelector("[data-fen]"); if(v){ v.remove(); return; } r.insertAdjacentHTML("beforeend",h); return; }
  /* La fenêtre est posée à la racine de la page (le bouton flottant la couperait) ; data-b la relie à son bloc */
  var pg=bt.closest(".pg")||document.body, z=pg.querySelector(".wf-hote"); if(z) z.remove();
  z=document.createElement("div"); z.className="pb wf-hote"; z.dataset.b=b.id; z.innerHTML=h; pg.appendChild(z); document.body.style.overflow="hidden";
  setTimeout(function(){ var i=z.querySelector("input:not([readonly])"); if(i) i.focus(); },150); }
document.addEventListener("click",function(e){ var w=e.target.closest&&e.target.closest("[data-waform]"); if(!w) return; e.preventDefault(); e.stopPropagation(); ouvrirBoutonForm(w); },true);
document.addEventListener("submit",function(e){ if(e.target.closest&&e.target.closest("#apercu")){ e.preventDefault(); toast("Sur la vraie page : la personne est enregistrée, puis WhatsApp s’ouvre."); } },true);

/* Éditeur : seulement les réglages utiles à l'action choisie */
var _rregV53=rendreReglages;
rendreReglages=function(){ var b=blocSel(); if(b&&b.t==="bouton"&&(b.c.action||"whatsapp")==="whatsapp"){ if(!b.c.form) b.c.form="non"; if(b.c.form==="oui"&&!b.c.champs) reglerBoutonForm(b,b.c.formType||(ED.type==="vente"?"commande":"inscrit")); }
  _rregV53.apply(this,arguments); if(!b||b.t!=="bouton") return;
  var R=petit()?$("reglages-mobile"):$("reglages"); if(!R) return; var wa=(b.c.action||"whatsapp")==="whatsapp", f=wa&&b.c.form==="oui", ins=b.c.formType==="inscrit";
  function voir(k,oui){ var x=k==="champs"?R.querySelector(".cfg-champs"):R.querySelector("#c-"+k), c=x&&x.closest(".champ"); if(c) c.style.display=oui?"":"none"; }
  voir("form",wa); CH_BOUTON_FORM.forEach(function(k){ voir(k,f&&(k!=="redirection"||ins)&&(k!=="produitsTxt"||!!(b.c.champs&&b.c.champs.produit||[0])[0])); });
  voir("numero",wa||b.c.action==="appel"); voir("message",wa); voir("lien",b.c.action==="lien"); voir("onglet",b.c.action==="lien"); voir("apres",b.c.action==="formulaire"); };
document.addEventListener("change",function(e){ var id=e.target&&e.target.id; if(id!=="c-form"&&id!=="c-formType"&&id!=="c-action") return; setTimeout(function(){ var b=blocSel(); if(!b||b.t!=="bouton") return;
  if(id==="c-form"&&b.c.form==="oui") reglerBoutonForm(b,b.c.formType||(ED.type==="vente"?"commande":"inscrit"));
  if(id==="c-formType"){ ["formTitre","formBouton","merci"].forEach(function(k){ b.c[k]=""; }); reglerBoutonForm(b,b.c.formType); }
  rendreApercu(); rendreReglages(); },30); });

/* =====================================================================
   VERSION 54 — La boutique en ligne
   - Vendeur : écran « Ma boutique » (produits, photos, stock, livraison par ville, lien à partager).
   - Client : catégories, recherche, panier à plusieurs articles, commande, suivi.
   - Les commandes arrivent dans « Commandes », comme celles des pages (relances et notifications comprises).
   - Prix, livraison et stock : toujours vérifiés par la base (SQL n° 23), jamais par le téléphone du client.
   ===================================================================== */
/* Connu partout, mais absent des listes « créer une page » */
Object.defineProperty(TYPES,"boutique",{value:{nom:"Boutique",court:"Boutique",ic:"🛍️",coul:"#E8F8EE"},enumerable:false});

/* ---------- Outils communs ---------- */
function bqCouleur(c){ return /^#[0-9a-f]{6}$/i.test(c||"")?c:"#4F2BD9"; }
function bqTexteSur(c){ var n=parseInt(bqCouleur(c).slice(1),16); return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150?"#15112E":"#FFFFFF"; }
function bqImage(u){ return /^https:\/\//i.test(u||"")?String(u):""; }
function bqEntier(t){ var n=String(t==null?"":t).replace(/[^\d]/g,"").slice(0,9); return n===""?null:+n; }
var BQ_ANIMS={non:"Aucune",pouls:"Il grossit doucement",saute:"Il saute",secoue:"Il se secoue",reflet:"Un reflet le traverse"}, BQ_FORMES={doux:"14px",rond:"999px",carre:"4px"}, BQ_FONDS={blanc:"#FFFFFF",creme:"#FFFBF2",rose:"#FFF6F8",vert:"#F4FBF6",bleu:"#F4F8FE"};
/* Vidéo : YouTube, Vimeo, Drive, Facebook, TikTok, ou un fichier (stockage Pagéo, .mp4…). Rien n'est chargé avant que le client touche ▶ */
function bqVideoType(u){ u=String(u||"").trim(); if(!/^https:\/\//i.test(u)) return ""; var m;
  if(m=u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/i)) return "yt:"+m[1];
  if(/vimeo\.com\/(?:video\/)?\d+|drive\.google\.com\/(?:file\/d\/|open\?id=)[\w-]{20,}|facebook\.com\/|fb\.watch\/|tiktok\.com\/.*video\/\d+/i.test(u)) return "cadre";
  if(/\.(mp4|webm|mov|m4v|ogv)([?#]|$)/i.test(u)) return "fichier"; return "lien"; }
/* Vidéo du stockage Pagéo : la qualité qui convient à la connexion (sans version préparée, c'est la vidéo d'origine) */
function vidQ(u){ if(!/\/media\/[0-9a-f]{64}\.(mp4|webm)$/.test(u||"")) return u; var c=navigator.connection||{}, d=c.downlink||3; return u+"?q="+(c.saveData||/2g/.test(c.effectiveType||"")||d<1.2?360:d<3?480:720); }
function bqVideo(u,titre){ var t=bqVideoType(u); if(!t) return "";
  if(t==="lien") return '<a class="bq-wa" target="_blank" rel="noopener" href="'+esc(u)+'">▶ '+esc(titre||"Voir la vidéo")+'</a>';
  if(t==="fichier") return '<video class="bq-vid" src="'+esc(vidQ(u))+'#t=0.1" controls playsinline preload="metadata"></video>';
  return '<button type="button" class="bq-vid" data-bq-video="'+esc(u)+'" aria-label="'+esc(titre||"Voir la vidéo")+'">'+(t.indexOf("yt:")===0?'<img src="https://i.ytimg.com/vi/'+t.slice(3)+'/hqdefault.jpg" alt="" loading="lazy">':'')+'<i>▶</i></button>'; }
function bqFormats(p){ return (Array.isArray(p.formats)?p.formats:[]).filter(function(x){ return x&&x.n&&+x.p>0; }).map(function(x){ return {n:String(x.n),p:+x.p,u:Math.max(1,+x.u||1)}; }); }
function bqEtoiles(n){ n=Math.round(+n||0); return '<span class="bq-et" role="img" aria-label="'+n+' étoiles sur 5">'+"★★★★★".slice(0,n)+'<i>'+"★★★★★".slice(n)+'</i></span>'; }
function bqReglages(contenu){ var b=(contenu&&contenu.boutique)||{}; return {desc:String(b.desc||""),entete:b.entete==="cheval"?"cheval":"dessus",badges:(Array.isArray(b.badges)?b.badges:[]).map(function(x){ return String(x||"").trim().slice(0,40); }).filter(Boolean).slice(0,5),apropos:String(b.apropos||"").slice(0,30000),banniere:bqImage(b.banniere),adresse:String(b.adresse||""),horaires:String(b.horaires||""),logo:bqImage(b.logo),couleur:bqCouleur(b.couleur),monnaie:String(b.monnaie||"FCFA").slice(0,8),numero:String(b.numero||""),whatsapp:b.whatsapp!=="non",
  annonce:String(b.annonce||""),boutonCoul:/^#[0-9a-f]{6}$/i.test(b.boutonCoul||"")?b.boutonCoul:bqCouleur(b.couleur),boutonTxt:String(b.boutonTxt||""),boutonAnim:BQ_ANIMS[b.boutonAnim]?b.boutonAnim:"non",forme:BQ_FORMES[b.forme]?b.forme:"doux",fond:BQ_FONDS[b.fond]?b.fond:"blanc",video:bqImage(b.video),
  temoins:(Array.isArray(b.temoins)?b.temoins:[]).filter(function(x){ return x&&(x.t||x.m); }).slice(0,20),faq:(Array.isArray(b.faq)?b.faq:[]).filter(function(x){ return x&&x.q&&x.r; }).slice(0,20),retours:String(b.retours||""),fb:bqImage(b.fb),ig:bqImage(b.ig),tt:bqImage(b.tt),
  minimum:/^\d{1,9}$/.test(b.minimum)?String(b.minimum):"",gratuitDes:/^\d{1,9}$/.test(b.gratuitDes)?String(b.gratuitDes):"",chAdresse:b.chAdresse==="non"||b.chAdresse==="obl"?b.chAdresse:"oui",chMessage:b.chMessage==="non"?"non":"oui",
  zones:(Array.isArray(b.zones)?b.zones:[]).filter(function(z){ return z&&z.v&&/^\d{1,9}$/.test(z.f); }),autres:/^\d{1,9}$/.test(b.autres)?String(b.autres):"",merci:String(b.merci||"")}; }
/* Frais pour une ville : un nombre, ou null = « à confirmer avec le vendeur » (même règle que la base) */
function bqFrais(r,ville){ var v=String(ville||"").trim().toLowerCase(), z=r.zones.filter(function(x){ return String(x.v).trim().toLowerCase()===v; })[0]; return z?+z.f:r.autres!==""?+r.autres:null; }
/* Descriptions mises en forme : nettoyées à chaque affichage. Un ancien texte simple reste un texte simple. */
function bqRiche(h){ return /<(p|div|h[2-4]|span|b|strong|i|em|u|br|ul|ol|li|font|mark|a)\b[^<>]*>/i.test(h||""); }
function bqHtml(h){ h=String(h||""); return bqRiche(h)?nettoyerRiche(h):esc(h).replace(/\n/g,"<br>"); }
function bqTexte(h){ h=String(h||""); if(!bqRiche(h)) return h.trim(); var t=document.createElement("template"); t.innerHTML=h.replace(/<br[^>]*>|<\/(p|div|h[2-4]|li)>/gi,"\n"); return t.content.textContent.replace(/\u00a0/g," ").replace(/\n{3,}/g,"\n\n").trim(); }
/* Les polices décoratives ne sont téléchargées que si un texte s'en sert */
var _bqPol=0; function bqPolices(h){ if(_bqPol||!/font-family/i.test(h||"")) return; _bqPol=1; var l=document.createElement("link"); l.rel="stylesheet"; l.href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Montserrat:wght@600;800&family=Pacifico&family=Playfair+Display:wght@700&family=Poppins:wght@500;700&family=Roboto+Slab:wght@600&display=swap"; document.head.appendChild(l); }
var BQ_BADGES=["🚚 Livraison gratuite","💵 Paiement à la livraison","⚡ Livraison rapide","✅ Qualité garantie"];
function bqPromo(p){ return p.prixBarre>p.prix?Math.round((p.prixBarre-p.prix)/p.prixBarre*100):0; }

/* =====================================================================
   CÔTÉ VENDEUR
   ===================================================================== */
var BQ={produits:null,onglet:"produits",erreur:""};
function maBoutique(){ return PAGES.filter(function(p){ return p.type==="boutique"&&!p.supprimee; })[0]||null; }
function bqErreur(e){ var m=String((e&&(e.message||e))||""), c=(e&&e.code)||"";
  if(/codes_promo_proprietaire_code_key/.test(m)) return "Tu as déjà ce code."; if(/^PGRST20[245]$/.test(c)||c==="42P01"||/pages_type_check|schema cache|relation .*produits/i.test(m)) return "Cette partie n’est pas encore activée. "+(USER.admin?"Exécute le fichier A-COLLER-DANS-SUPABASE.sql dans Supabase.":"Réessaie un peu plus tard.");
  if(/pages_une_boutique/.test(m)) return "Tu as déjà une boutique. Recharge la page.";
  return msgErreur(e); }
async function bqCharger(){
  try{ BQ.produits=lignesOuErreurBq(await window.Pageo.sb.from("produits").select("*").eq("proprietaire",USER.id).order("cree_le",{ascending:false})); BQ.erreur=""; }
  catch(e){ console.warn("Produits non chargés",e); BQ.erreur=bqErreur(e); }
  if(location.hash==="#boutique"&&!BQ.fiche&&BQ.onglet==="produits") bqRendre();
}
function lignesOuErreurBq(r){ if(r.error) throw r.error; return r.data||[]; }
function ecranBoutique(){ bqRendre(); if(maBoutique()) bqCharger(); }

function bqRendre(){
  var z=$("bq-zone"), p=maBoutique(); if(!z) return; BQ.fiche=null; $("bq-ap").hidden=!p; $("bq-voir").hidden=!p||(BQ.onglet!=="produits"&&BQ.onglet!=="reglages"); if(!p) $("s-boutique").classList.remove("bq-montre");
  if(document.documentElement.classList.contains("pages-absentes")){ z.innerHTML='<div class="carte bqv-vide"><p class="aide">Chargement de ta boutique…</p></div>'; return; }
  if(!p){ z.innerHTML='<div class="carte bqv-depart"><div class="bqv-ic">🛍️</div><h2>Ouvre ta boutique en ligne</h2><p class="aide">Tous tes produits sous un seul lien. Le client met plusieurs articles dans son panier, donne son numéro, et paie à la livraison.</p>'+
    '<form id="bq-ouvrir"><div class="champ"><label for="bq-nom">Nom de ta boutique</label><input id="bq-nom" maxlength="60" required placeholder="Ex. Awa Beauté"></div><button class="btn btn-grad">Ouvrir ma boutique</button></form><p class="aide">Elle ne compte pas dans tes '+LIMITE_GRATUIT+' pages gratuites.</p></div>'; return; }
  var lien=lienPage(p.slug), r=bqReglages(p.contenu), ferme=p.brouillon||p.suspendue;
  z.innerHTML='<div class="carte bqv-tete"><div class="bqv-logo" style="background:'+r.couleur+';color:'+bqTexteSur(r.couleur)+'">'+(r.logo?'<img src="'+esc(r.logo)+'" alt="">':esc(p.titre.slice(0,1).toUpperCase()))+'</div><div class="bqv-nom"><b>'+esc(p.titre)+'</b><span class="puce '+(p.suspendue?"p-er":ferme?"p-al":"p-ok")+'">'+(p.suspendue?"Suspendue":ferme?"Fermée":"En ligne")+'</span><span class="aide bqv-lien">'+esc(lien.replace(/^https?:\/\//,""))+'</span></div>'+
    '<div class="bqv-actions"><button class="btn btn-pri btn-pe" data-bq-copier="'+esc(lien)+'">Copier le lien</button><a class="btn btn-ver btn-pe" target="_blank" rel="noopener" href="'+esc(waPartage(lien,p.titre))+'">Partager</a>'+(ferme?"":'<a class="btn btn-sec btn-pe" target="_blank" rel="noopener" href="'+esc(lien)+'">Voir</a>')+'</div></div>'+
    '<div class="onglets bqv-ong">'+[["produits","Produits"+(BQ.produits?" ("+BQ.produits.length+")":"")],["reglages","Réglages"],["codes","Codes promo"],["avis","Avis"],["clients","Clients"]].map(function(o){ return '<button data-bq-ong="'+o[0]+'" aria-pressed="'+(o[0]===BQ.onglet)+'">'+o[1]+'</button>'; }).join("")+'</div><div id="bq-corps"></div>';
  ({produits:bqProduits,reglages:bqFormReglages,codes:bqCodes,avis:bqAvis,clients:bqClients}[BQ.onglet]||bqProduits)(p,r); bqApercu();
}
function bqProduits(p,r){
  var z=$("bq-corps"), l=BQ.produits;
  if(!l){ z.innerHTML=BQ.erreur?'<div class="alerte err">'+esc(BQ.erreur)+'</div><button class="btn btn-sec" data-bq-recharger>🔄 Réessayer</button>':'<p class="aide">Chargement de tes produits…</p>'; return; }
  var imp=bqAImporter();
  z.innerHTML=(BQ.erreur?'<div class="alerte err">'+esc(BQ.erreur)+'</div>':'')+'<div class="bqv-barre"><button class="btn btn-grad" data-bq-prod="">+ Ajouter un produit</button>'+(imp.length?'<button class="btn btn-sec" data-bq-import>Reprendre les articles de mes pages ('+imp.length+')</button>':'')+'</div>'+
    (l.length?'<div class="bqv-liste">'+l.map(function(x){ var im=bqImage((x.images||[])[0]);
      return '<div class="carte bqv-prod'+(x.actif?"":" cachee")+'"><button class="bqv-ouvrir" data-bq-prod="'+x.id+'"><span class="bqv-ph">'+(im?'<img src="'+esc(im)+'" alt="" loading="lazy">':"🛍️")+'</span><span class="bqv-txt"><b>'+esc(x.nom)+'</b><span>'+(bqFormats(x).length?"Dès ":"")+prixAff(x.prix,r.monnaie)+(x.vedette?" · ⭐ À la une":"")+'</span><small class="'+(x.stock===0?"bqv-rupt":"")+'">'+(x.stock==null?"Stock non limité":x.stock===0?"Épuisé":x.stock+" en stock")+(x.actif?"":" · caché")+(x.categorie?" · "+esc(x.categorie):"")+'</small></span></button>'+
        '<button class="btn btn-sec btn-pe" data-bq-copier="'+esc(lienPage(p.slug)+"?produit="+x.id)+'" title="Copier le lien de ce produit" aria-label="Copier le lien de '+esc(x.nom)+'">🔗 Lien</button></div>'; }).join("")+'</div>'
    :'<div class="carte bqv-vide"><b>Aucun produit pour le moment</b><p class="aide">Ajoute ton premier produit : une photo, un nom et un prix suffisent.</p></div>');
}

/* ---------- Fiche d'un produit ---------- */
function bqFicheProduit(x){
  var n=!x||!x.id; x=x||{nom:"",prix:"",prix_barre:"",description:"",categorie:"",options:"",images:[],stock:null,actif:true,video:"",utilisation:"",formats:[]}; BQ.fiche={id:x.id||null,images:(x.images||[]).slice(),stock:x.stock,enCours:0};
  var cats=[]; (BQ.produits||[]).forEach(function(q){ if(q.categorie&&cats.indexOf(q.categorie)<0) cats.push(q.categorie); }); var v=function(k){ return x[k]==null?"":esc(String(x[k])); };
  $("bq-corps").innerHTML=('<form id="bq-fiche" class="carte"><button type="button" class="btn-lien" data-bq-retour style="margin-bottom:12px">← Mes produits</button><h2 style="font-size:20px;margin:0 0 12px">'+(n?"Ajouter un produit":"Modifier le produit")+'</h2><div class="ed-art-ph" id="bq-photos"></div>'+
    '<div class="champ"><label for="bp-nom">Nom du produit</label><input id="bp-nom" maxlength="120" required value="'+v("nom")+'"></div>'+
    '<div class="r2"><div class="champ"><label for="bp-prix">Prix</label><input id="bp-prix" inputmode="numeric" required placeholder="5000" value="'+v("prix")+'"></div><div class="champ"><label for="bp-barre">Ancien prix (promo)</label><input id="bp-barre" inputmode="numeric" placeholder="Facultatif" value="'+v("prix_barre")+'"></div></div>'+
    '<div class="r2"><div class="champ"><label for="bp-stock">Quantité en stock</label><input id="bp-stock" inputmode="numeric" placeholder="Vide = sans limite" value="'+v("stock")+'"></div><div class="champ"><label for="bp-cat">Catégorie</label><input id="bp-cat" maxlength="60" list="bp-cats" placeholder="Ex. Savons" value="'+v("categorie")+'"><datalist id="bp-cats">'+cats.map(function(c){ return '<option value="'+esc(c)+'">'; }).join("")+'</datalist></div></div>'+
    ''+bqEditeur("bp-desc","Description",x.description,"Écris ici. Sélectionne un mot pour le mettre en gros, en couleur, ou changer sa police.")+
    bqChampVideo("bp-video","Vidéo du produit",x.video)+
    '<div class="champ"><label for="bp-usage">Comment l’utiliser</label><textarea id="bp-usage" maxlength="3000" rows="3" placeholder="Facultatif. Ex. Applique le soir, laisse 10 minutes, puis rince.">'+v("utilisation")+'</textarea></div>'+
    '<div class="champ"><label>Formats et lots, avec leur prix</label><p class="aide">Facultatif. Exemple : « Lot de 3 » à 13 000. « Unités » est le nombre retiré du stock.</p><div id="bp-formats">'+bqFormats(x).map(bqLigneFormat).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-bq-fo>+ Ajouter un format</button></div>'+
    '<div class="champ"><label for="bp-opt">Choix sans changement de prix, un par ligne</label><textarea id="bp-opt" maxlength="1000" rows="2" placeholder="Taille : S, M, L&#10;Couleur : Noir, Blanc">'+v("options")+'</textarea></div>'+
    '<label class="case"><input type="checkbox" id="bp-actif"'+(x.actif?" checked":"")+'> Visible dans la boutique</label><label class="case"><input type="checkbox" id="bp-vedette"'+(x.vedette?" checked":"")+'> ⭐ Mettre à la une (en premier)</label><div class="alerte err" id="bp-err" role="alert" hidden></div>'+
    '<div class="bqv-pied"><button class="btn btn-pri" id="bp-ok">'+(n?"Ajouter":"Enregistrer")+'</button>'+(n?"":'<button type="button" class="btn-lien" data-bq-double="'+x.id+'">Dupliquer</button><button type="button" class="btn-lien bqv-sup" data-bq-sup="'+x.id+'">Supprimer</button>')+'</div></form>');
  bqPhotos(); $("bq-corps").scrollIntoView({block:"start"}); bqApercu();
}
function bqPhotos(){ var f=BQ.fiche, z=$("bq-photos"); if(!z) return;
  z.innerHTML=f.images.map(function(u,i){ return '<span class="ed-ph"><img src="'+esc(bqImage(u))+'" alt="Photo '+(i+1)+'"><button type="button" data-bq-ph-sup="'+i+'" aria-label="Retirer la photo '+(i+1)+'">✕</button></span>'; }).join("")+(f.enCours?'<span class="ed-ph-ajout">Envoi…</span>':f.images.length<8?'<label class="ed-ph-ajout">＋ Photo<input type="file" accept="image/*" multiple id="bq-ph" hidden></label>':'');
  if($("bp-ok")) $("bp-ok").disabled=!!f.enCours; bqApercu(); }
function bqLireFichier(f){ return new Promise(function(ok,non){ var r=new FileReader(); r.onload=function(){ ok(r.result); }; r.onerror=non; r.readAsDataURL(f); }); }
async function bqEnvoyer(dataUrl,maxi){ return window.Pageo.televerserDataUrl(await compresser(dataUrl,maxi||1200)); }
function bqMsg(id,t){ var e=$(id); if(!e) return toast(t); e.textContent=t; e.hidden=!t; if(t) e.scrollIntoView({block:"nearest"}); }
async function bqSauverProduit(){
  var f=BQ.fiche, prix=bqEntier($("bp-prix").value), barre=bqEntier($("bp-barre").value), stock=bqEntier($("bp-stock").value), nom=$("bp-nom").value.trim();
  if(!nom) return bqMsg("bp-err","Écris le nom du produit.");
  var fo=bqLireFormats(); if(fo.erreur) return bqMsg("bp-err",fo.erreur);
  if(fo.l.length) prix=Math.min.apply(null,fo.l.map(function(x){ return x.p; })); /* le prix affiché : le moins cher des formats */
  if(!prix) return bqMsg("bp-err","Écris le prix en chiffres. Exemple : 5000");
  if($("bp-video").value.trim()&&!bqVideoType($("bp-video").value)) return bqMsg("bp-err","Le lien de la vidéo doit commencer par https://");
  if(bqLireRiche("bp-desc").length>20000) return bqMsg("bp-err","La description est trop longue.");
  if(barre&&barre<=prix) return bqMsg("bp-err","L’ancien prix doit être plus grand que le prix actuel.");
  var o={nom:nom,prix:prix,prix_barre:barre||null,description:bqLireRiche("bp-desc"),categorie:$("bp-cat").value.trim(),options:$("bp-opt").value.trim(),images:f.images,actif:$("bp-actif").checked,video:$("bp-video").value.trim(),utilisation:$("bp-usage").value.trim(),formats:fo.l,vedette:$("bp-vedette").checked};
  /* Le stock n'est envoyé que si le vendeur l'a changé : une commande arrivée pendant ce temps n'est pas effacée */
  if(!f.id||stock!==(f.stock==null?null:+f.stock)) o.stock=stock==null?null:Math.min(stock,1000000);
  $("bp-ok").disabled=true;
  try{ var t=window.Pageo.sb.from("produits"); lignesOuErreurBq(await (f.id?t.update(o).eq("id",f.id).select("id"):t.insert(o).select("id"))); BQ.fiche=null; toast(f.id?"Produit enregistré ✅":"Produit ajouté ✅"); await bqCharger(); bqImagePartage(); }
  catch(e){ bqMsg("bp-err",bqErreur(e)); if($("bp-ok")) $("bp-ok").disabled=false; }
}

function bqLigneFormat(x){ return '<div class="bqv-z bqv-f"><input data-f="n" aria-label="Nom du format" placeholder="Ex. Lot de 3" maxlength="60" value="'+esc(x.n||"")+'"><input data-f="p" aria-label="Prix du format" inputmode="numeric" placeholder="Prix" value="'+esc(x.p==null?"":String(x.p))+'"><input data-f="u" aria-label="Unités retirées du stock" inputmode="numeric" placeholder="Unités" value="'+esc(String(x.u||1))+'"><button type="button" class="btn-lien" data-bq-z-sup aria-label="Retirer ce format">✕</button></div>'; }
function bqLireFormats(){ var l=[], vus={}, er=""; [].forEach.call(document.querySelectorAll("#bp-formats .bqv-f"),function(d){ var g=function(k){ return d.querySelector('[data-f="'+k+'"]').value; }, n=g("n").trim(), p=bqEntier(g("p")), u=bqEntier(g("u"))||1; if(!n&&p==null) return;
    if(!n||!p) er=er||"Pour chaque format, écris le nom et le prix."; else if(vus[n]) er=er||"Le format « "+n+" » est écrit deux fois."; else if(u>999) er=er||"Unités : 999 au maximum."; else { vus[n]=1; l.push({n:n,p:p,u:u}); } });
  if(l.length>12) er="12 formats au maximum."; return {l:l,erreur:er}; }
function bqChampVideo(id,lab,val){ return '<div class="champ"><label for="'+id+'">'+lab+'</label><div class="bqv-media"><input id="'+id+'" type="url" maxlength="500" placeholder="Colle un lien : YouTube, TikTok, Facebook…" value="'+esc(val||"")+'"><button type="button" class="btn btn-sec btn-pe" data-st-choisir="'+id+'" data-st-type="video">📁 Mon stockage</button></div></div>'; }

/* ---------- Texte mis en forme : taille, police, couleur ---------- */
function bqEditeur(id,lab,val,aide){ var bt=function(c,a,t,ti){ return '<button type="button" data-rc="'+c+'"'+(a?' data-ra="'+a+'"':'')+' title="'+ti+'" aria-label="'+ti+'">'+t+'</button>'; };
  return '<div class="champ large"><label>'+lab+'</label><div class="rc-barre" role="toolbar" aria-label="Mise en forme">'+bt("formatBlock","h2","Titre","Grand titre")+bt("formatBlock","p","Texte","Texte normal")+'<select data-rcs aria-label="Taille"><option value="">Taille</option><option value="2">Petit</option><option value="3">Normal</option><option value="5">Grand</option><option value="6">Très grand</option><option value="7">Énorme</option></select>'+
    '<select data-bq-pol aria-label="Police"><option value="">Police</option>'+POLICES.slice(1).map(function(p){ return '<option value="'+esc(p[0])+'">'+esc(p[1])+'</option>'; }).join("")+'</select><span class="rc-sep"></span>'+bt("bold","","<b>G</b>","Gras")+bt("italic","","<i>I</i>","Italique")+bt("underline","","<u>S</u>","Souligné")+
    '<label class="rc-coul" title="Couleur du texte">🎨<input type="color" data-rcc="foreColor" value="#E11D48" aria-label="Couleur du texte"></label><label class="rc-coul" title="Surligner">🖍<input type="color" data-rcc="hiliteColor" value="#FDE68A" aria-label="Surligner"></label>'+bt("insertUnorderedList","","• Liste","Liste")+bt("justifyLeft","","⬅","À gauche")+bt("justifyCenter","","⬌","Centrer")+bt("removeFormat","","⌫","Enlever la mise en forme")+
    '</div><div class="rc-zone riche" id="'+id+'" contenteditable="true" data-riche="1" role="textbox" aria-multiline="true" aria-label="'+lab+'">'+bqHtml(val)+'</div>'+(aide?'<small class="aide">'+aide+'</small>':'')+'</div>'; }
function bqLireRiche(id){ var z=$(id); if(!z) return ""; if(!z.textContent.trim()) return ""; var h=nettoyerRiche(z.innerHTML).trim(); return bqRiche(h)?h:z.textContent.trim(); }
var _srV57=sauverRiche; sauverRiche=function(z){ if(z.closest("#bq-fiche,#bq-reg")) return bqApercu(); return _srV57.apply(this,arguments); };
/* La sélection se perd quand on ouvre une liste ou les couleurs : on la garde */
var _bqSel=null; document.addEventListener("selectionchange",function(){ var s=getSelection(); if(!s.rangeCount) return; var n=s.anchorNode, z=n&&(n.nodeType===1?n:n.parentNode); z=z&&z.closest&&z.closest("#bq-fiche [data-riche],#bq-reg [data-riche]"); if(z) _bqSel={z:z,r:s.getRangeAt(0).cloneRange()}; });
document.addEventListener("change",function(e){ var t=e.target; if(!t.matches||!t.matches("#bq-corps [data-rcs],#bq-corps [data-rcc],#bq-corps [data-bq-pol]")) return; var z=t.closest(".champ").querySelector("[data-riche]"); z.focus(); if(_bqSel&&_bqSel.z===z){ var s=getSelection(); s.removeAllRanges(); s.addRange(_bqSel.r); }
  if(t.matches("[data-bq-pol]")&&t.value){ e.stopImmediatePropagation(); document.execCommand("styleWithCSS",false,true); document.execCommand("fontName",false,t.value); document.execCommand("styleWithCSS",false,false); t.value=""; bqApercu(); } },true);

/* ---------- Réglages ---------- */
function bqLigneZone(z){ return '<div class="bqv-z"><input data-z="v" aria-label="Ville" placeholder="Ville" maxlength="80" value="'+esc(z.v||"")+'"><input data-z="f" aria-label="Frais de livraison" inputmode="numeric" placeholder="Frais (0 = gratuit)" value="'+esc(z.f==null?"":String(z.f))+'"><button type="button" class="btn-lien" data-bq-z-sup aria-label="Retirer cette ville">✕</button></div>'; }
function bqFormReglages(p,r){
  BQ.logo=r.logo; BQ.banniere=r.banniere;
  var sel=function(id,v,l){ return '<select id="'+id+'">'+l.map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===v?" selected":"")+'>'+o[1]+'</option>'; }).join("")+'</select>'; };
  var bloc=function(k,t,h){ return '<details class="carte bqv-d"'+((BQ.ouverts||{apparence:1})[k]?" open":"")+' data-bq-d="'+k+'"><summary>'+t+'</summary><div>'+h+'</div></details>'; };
  var champ=function(id,l,v,plus){ return '<div class="champ"><label for="'+id+'">'+l+'</label><input id="'+id+'" value="'+esc(v)+'" '+(plus||"")+'></div>'; };
  $("bq-corps").innerHTML='<form id="bq-reg" novalidate>'+
    bloc("apparence","🎨 Nom, couleurs et boutons",'<div class="ed-art-ph" id="bq-logo-z"></div><div class="ed-art-ph" id="bq-ban-z"></div>'+champ("br-nom","Nom",p.titre,'maxlength="60"')+champ("br-desc","Phrase de présentation",r.desc,'maxlength="160" placeholder="Ex. Savons et huiles naturels, livrés chez toi"')+'<div class="champ"><label for="br-entete">Le logo et le nom</label>'+sel("br-entete",r.entete,[["dessus","Sur l’image de couverture"],["cheval","Logo à moitié sur l’image, nom en dessous"]])+'</div><label class="bqv-lab">Petits messages près du nom</label><div class="bqv-bad" id="br-badges">'+BQ_BADGES.map(function(b){ return '<label><input type="checkbox" value="'+esc(b)+'"'+(r.badges.indexOf(b)>=0?" checked":"")+'> '+b+'</label>'; }).join("")+'</div>'+champ("br-badge","Ton propre message",r.badges.filter(function(b){ return BQ_BADGES.indexOf(b)<0; })[0]||"",'maxlength="40" placeholder="Facultatif. Ex. 🎁 Cadeau dès 2 articles"')+bqEditeur("br-apropos","Présentation de la boutique",r.apropos,"Facultatif. Elle s’affiche sous le nom, avec tes tailles, tes polices et tes couleurs.")+champ("br-annonce","Bandeau d’annonce en haut",r.annonce,'maxlength="120" placeholder="Facultatif. Ex. -10 % avec le code NOEL"')+
      '<div class="r2">'+champ("br-coul","Couleur principale",r.couleur,'type="color"')+champ("br-bcoul","Couleur des boutons",r.boutonCoul,'type="color"')+'</div><div class="r2"><div class="champ"><label for="br-forme">Forme des boutons</label>'+sel("br-forme",r.forme,[["doux","Coins doux"],["rond","Arrondis"],["carre","Droits"]])+'</div><div class="champ"><label for="br-fond">Fond de la boutique</label>'+sel("br-fond",r.fond,[["blanc","Blanc"],["creme","Crème"],["rose","Rose clair"],["vert","Vert clair"],["bleu","Bleu clair"]])+'</div></div>'+
      '<div class="r2">'+champ("br-btxt","Texte du bouton d’achat",r.boutonTxt,'maxlength="30" list="br-btl" placeholder="Commander maintenant"')+champ("br-mon","Monnaie",r.monnaie,'maxlength="8"')+'</div><datalist id="br-btl"><option value="Commander maintenant"><option value="Commander sur WhatsApp"><option value="Écrire sur WhatsApp"><option value="Je le veux"><option value="Acheter"></datalist><div class="champ"><label for="br-anim">Animation du bouton</label>'+sel("br-anim",r.boutonAnim,Object.keys(BQ_ANIMS).map(function(k){ return [k,BQ_ANIMS[k]]; }))+'<small class="aide">Le bouton ouvre toujours le formulaire : la commande arrive dans Pagéo, puis sur ton WhatsApp.</small></div>')+
    bloc("livraison","🚚 Livraison et commande",'<p class="aide">Le bon tarif s’ajoute tout seul au total du client.</p><div id="br-zones">'+(r.zones.length?r.zones:[{}]).map(bqLigneZone).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-bq-z>+ Ajouter une ville</button><div style="height:14px"></div>'+
      champ("br-autres","Tarif des autres villes",r.autres,'inputmode="numeric" placeholder="Vide = « à confirmer avec le vendeur »"')+'<div class="r2">'+champ("br-gratuit","Livraison offerte à partir de",r.gratuitDes,'inputmode="numeric" placeholder="Facultatif"')+champ("br-mini","Commande minimum",r.minimum,'inputmode="numeric" placeholder="Facultatif"')+'</div>')+
    bloc("formulaire","📝 Ce que le client remplit",'<p class="aide">Nom et prénom, numéro WhatsApp et ville sont toujours demandés.</p><div class="r2"><div class="champ"><label for="br-chadr">Quartier ou repère</label>'+sel("br-chadr",r.chAdresse,[["oui","Facultatif"],["obl","Obligatoire"],["non","Ne pas demander"]])+'</div><div class="champ"><label for="br-chmsg">Message du client</label>'+sel("br-chmsg",r.chMessage,[["oui","Facultatif"],["non","Ne pas demander"]])+'</div></div>'+
      champ("br-num","Ton numéro WhatsApp",r.numero,'type="tel"')+'<label class="case"><input type="checkbox" id="br-wa"'+(r.whatsapp?" checked":"")+'> Proposer au client d’envoyer aussi sa commande sur WhatsApp</label>'+champ("br-merci","Message après la commande",r.merci,'maxlength="200" placeholder="Le vendeur t’appelle très vite pour confirmer."'))+
    bloc("temoins","🎬 Vidéo et témoignages",bqChampVideo("br-video","Vidéo de présentation",r.video)+'<label class="bqv-lab">Témoignages de tes clients</label><p class="aide">Un texte, une photo ou une vidéo. Mets seulement de vrais témoignages, avec l’accord du client.</p><div id="br-temoins">'+r.temoins.map(bqLigneTemoin).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-bq-te>+ Ajouter un témoignage</button>')+
    bloc("infos","📍 Adresse, questions et réseaux",champ("br-adr","Adresse ou quartier",r.adresse,'maxlength="160" placeholder="Facultatif. Ex. Ouagadougou, Patte d’Oie"')+champ("br-hor","Horaires",r.horaires,'maxlength="120" placeholder="Facultatif. Ex. Lundi à samedi, 8 h à 19 h"')+
      '<div class="champ"><label for="br-retours">Échanges et retours</label><textarea id="br-retours" rows="2" maxlength="600" placeholder="Ex. Échange possible sous 3 jours si le produit est abîmé.">'+esc(r.retours)+'</textarea></div><label class="bqv-lab">Questions fréquentes</label><div id="br-faq">'+r.faq.map(bqLigneFaq).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-bq-fq>+ Ajouter une question</button><div style="height:14px"></div>'+
      champ("br-fb","Page Facebook",r.fb,'type="url" placeholder="https://facebook.com/…"')+champ("br-ig","Instagram",r.ig,'type="url" placeholder="https://instagram.com/…"')+champ("br-tt","TikTok",r.tt,'type="url" placeholder="https://tiktok.com/@…"'))+
    '<div class="carte">'+(p.suspendue?"":'<label class="case"><input type="checkbox" id="br-ouverte"'+(p.brouillon?"":" checked")+'> Boutique ouverte (visible par les clients)</label>')+'<div class="alerte err" id="br-err" role="alert" hidden></div><button class="btn btn-pri" id="br-ok">Enregistrer</button></div></form><div class="bqv-fin"><button type="button" class="btn-lien bqv-sup" data-bq-fermer-tout>🗑 Supprimer ma boutique</button></div>';
  bqLogo();
}
function bqLigneTemoin(x){ var id="te"+Math.random().toString(36).slice(2,8); return '<div class="bqv-te"><div class="bqv-media"><input data-t="n" aria-label="Nom du client" maxlength="60" placeholder="Nom et ville. Ex. Awa, Bobo" value="'+esc(x.n||"")+'"><button type="button" class="btn-lien" data-bq-te-sup aria-label="Retirer ce témoignage">✕</button></div><textarea data-t="t" aria-label="Témoignage" rows="2" maxlength="600" placeholder="Ce que dit le client">'+esc(x.t||"")+'</textarea><div class="bqv-media"><input data-t="m" id="'+id+'" type="url" aria-label="Photo ou vidéo" maxlength="500" placeholder="Lien photo ou vidéo (facultatif)" value="'+esc(x.m||"")+'"><button type="button" class="btn btn-sec btn-pe" data-st-choisir="'+id+'" data-st-type="photo-video">📁 Mon stockage</button></div></div>'; }
function bqLigneFaq(x){ return '<div class="bqv-te"><div class="bqv-media"><input data-q="q" aria-label="Question" maxlength="160" placeholder="Ex. Combien de temps pour la livraison ?" value="'+esc(x.q||"")+'"><button type="button" class="btn-lien" data-bq-te-sup aria-label="Retirer cette question">✕</button></div><textarea data-q="r" aria-label="Réponse" rows="2" maxlength="600" placeholder="Ta réponse">'+esc(x.r||"")+'</textarea></div>'; }
function bqLireListe(zone,att,cles){ return [].map.call(document.querySelectorAll(zone+" .bqv-te"),function(d){ var o={}; cles.forEach(function(k){ o[k]=d.querySelector("["+att+'="'+k+'"]').value.trim(); }); return o; }); }
function bqLogo(){ var z=$("bq-logo-z"); if(z) z.innerHTML=BQ.logo?'<span class="ed-ph"><img src="'+esc(BQ.logo)+'" alt="Logo"><button type="button" data-bq-logo-sup aria-label="Retirer le logo">✕</button></span>':'<label class="ed-ph-ajout">＋ Logo<input type="file" accept="image/*" id="bq-logo-f" hidden></label>';
  z=$("bq-ban-z"); if(z) z.innerHTML=BQ.banniere?'<span class="ed-ph bqv-ban"><img src="'+esc(BQ.banniere)+'" alt="Bannière"><button type="button" data-bq-ban-sup aria-label="Retirer la bannière">✕</button></span>':'<label class="ed-ph-ajout bqv-ban">＋ Image de couverture<input type="file" accept="image/*" id="bq-ban-f" hidden></label>'; bqApercu(); }
function bqContenu(p,r,image){ var c=Object.assign({},p.contenu||{}); c.boutique=r; c.partage=Object.assign({},c.partage||{},{titre:"",image:image}); c.badge={masquer:USER.badge===false}; return c; }
function bqPremiereImage(){ var im=""; (BQ.produits||[]).some(function(x){ return x.actif&&(im=bqImage((x.images||[])[0])); }); return im; }
/* L'image montrée sur WhatsApp et Facebook : le logo, sinon la photo d'un produit */
function bqImagePartage(){ var p=maBoutique(); if(!p) return; var r=bqReglages(p.contenu), im=r.logo||bqPremiereImage(); if(im===(((p.contenu||{}).partage||{}).image||"")) return;
  var c=bqContenu(p,r,im); window.Pageo.sb.from("pages").update({contenu:c}).eq("id",p.id).then(function(x){ if(!x.error) p.contenu=c; }); }
function bqLireReglages(zones){ var a=bqEntier($("br-autres").value); return {desc:$("br-desc").value.trim(),entete:$("br-entete").value,badges:[].map.call(document.querySelectorAll("#br-badges input:checked"),function(x){ return x.value; }).concat($("br-badge").value.trim()||[]),apropos:bqLireRiche("br-apropos"),logo:BQ.logo||"",banniere:BQ.banniere||"",adresse:$("br-adr").value.trim(),horaires:$("br-hor").value.trim(),couleur:bqCouleur($("br-coul").value),monnaie:$("br-mon").value.trim()||"FCFA",numero:$("br-num").value.trim(),whatsapp:$("br-wa").checked?"oui":"non",zones:zones,autres:a==null?"":String(a),merci:$("br-merci").value.trim(),
  annonce:$("br-annonce").value.trim(),boutonCoul:bqCouleur($("br-bcoul").value),boutonTxt:$("br-btxt").value.trim(),boutonAnim:$("br-anim").value,forme:$("br-forme").value,fond:$("br-fond").value,video:$("br-video").value.trim(),temoins:bqLireListe("#br-temoins","data-t",["n","t","m"]).filter(function(x){ return x.t||x.m; }),faq:bqLireListe("#br-faq","data-q",["q","r"]).filter(function(x){ return x.q&&x.r; }),retours:$("br-retours").value.trim(),
  fb:$("br-fb").value.trim(),ig:$("br-ig").value.trim(),tt:$("br-tt").value.trim(),minimum:String(bqEntier($("br-mini").value)||""),gratuitDes:String(bqEntier($("br-gratuit").value)||""),chAdresse:$("br-chadr").value,chMessage:$("br-chmsg").value}; }
async function bqSauverReglages(){
  var p=maBoutique(), nom=$("br-nom").value.trim(), zones=[], vus={}, souci=""; if(!nom) return bqMsg("br-err","Écris le nom de ta boutique.");
  [].forEach.call(document.querySelectorAll("#br-zones .bqv-z"),function(l){ var v=l.querySelector('[data-z="v"]').value.trim(), f=bqEntier(l.querySelector('[data-z="f"]').value), k=v.toLowerCase(); if(!v&&f==null) return;
    if(!v||f==null) souci="Pour chaque ville, écris le nom et les frais (0 si c’est gratuit)."; else if(vus[k]) souci="« "+v+" » est écrite deux fois."; else { vus[k]=1; zones.push({v:v,f:String(f)}); } });
  if(souci) return bqMsg("br-err",souci);
  var num=$("br-num").value.trim(); if($("br-wa").checked&&num.replace(/\D/g,"").length<8) return bqMsg("br-err","Écris ton numéro WhatsApp avec l’indicatif du pays.");
  if($("br-badges").querySelector("input").checked&&(zones.some(function(z){ return +z.f>0; })||bqEntier($("br-autres").value)>0)) return bqMsg("br-err","Tu affiches « Livraison gratuite », mais des villes ont des frais. Mets les frais à 0 ou décoche ce message.");
  if(bqLireRiche("br-apropos").length>30000) return bqMsg("br-err","La présentation est trop longue.");
  var r=bqLireReglages(zones), faux=[r.video,r.fb,r.ig,r.tt].concat(r.temoins.map(function(x){ return x.m; })).filter(function(u){ return u&&!/^https:\/\/\S+$/i.test(u); })[0];
  if(faux) return bqMsg("br-err","Ce lien doit commencer par https:// : "+faux.slice(0,60));
  var c=bqContenu(p,r,r.logo||bqPremiereImage()), o={titre:nom,contenu:c}, ouv=$("br-ouverte"); if(ouv) o.statut=ouv.checked?"en_ligne":"brouillon";
  bqMsg("br-err",""); $("br-ok").disabled=true;
  try{ lignesOuErreurBq(await window.Pageo.sb.from("pages").update(o).eq("id",p.id).select("id")); p.titre=nom; p.contenu=c; if(ouv) p.brouillon=!ouv.checked; toast("Boutique enregistrée ✅"); bqRendre(); }
  catch(e){ bqMsg("br-err",bqErreur(e)); $("br-ok").disabled=false; }
}

/* ---------- Reprendre les articles déjà écrits dans les pages ---------- */
function bqAImporter(){ var pris={}, l=[]; (BQ.produits||[]).forEach(function(x){ pris[x.nom.trim().toLowerCase()]=1; });
  PAGES.forEach(function(p){ if(p.supprimee) return; (((p.contenu||{}).blocs)||[]).forEach(function(b){ if(b.t!=="catalogue") return; ((b.c||{}).articles||[]).forEach(function(a){ var n=String((a&&a.nom)||"").trim(), k=n.toLowerCase(); if(!n||pris[k]||/^article \d+$/.test(k)||!prixDe(a.prix)) return; pris[k]=1; l.push(a); }); }); }); return l; }
async function bqImporter(bt){ var l=bqAImporter(), n=0; bt.disabled=true;
  try{ for(var i=0;i<l.length;i++){ bt.textContent="Copie… "+(i+1)+" / "+l.length; var a=l[i], im=[], src=photosArticle(a).slice(0,8), pb=prixDe(a.prixBarre), px=prixDe(a.prix);
      for(var j=0;j<src.length;j++) im.push(/^data:image/.test(src[j])?await bqEnvoyer(src[j]):src[j]);
      lignesOuErreurBq(await window.Pageo.sb.from("produits").insert({nom:String(a.nom).trim().slice(0,120),prix:px,prix_barre:pb>px?pb:null,description:String(a.desc||"").slice(0,4000),options:String(a.options||"").slice(0,1000),images:im.filter(bqImage)}).select("id")); n++; }
    toast(n+" produit"+(n>1?"s":"")+" ajouté"+(n>1?"s":"")+" ✅"); }
  catch(e){ toast((n?n+" ajouté(s), puis : ":"")+bqErreur(e)); }
  await bqCharger(); bqImagePartage(); }

/* ---------- Supprimer la boutique : toujours possible ---------- */
function bqSupprimer(){ var p=maBoutique(), n=(BQ.produits||[]).length; if(!p) return;
  ouvrirModale('<h2 style="font-size:20px;margin:0 0 8px">Supprimer « '+esc(p.titre)+' » ?</h2><p class="aide">• Le lien de ta boutique ne marchera plus.<br>• Tes commandes et tes clients sont gardés.<br>• Tu pourras ouvrir une nouvelle boutique quand tu veux, avec un nouveau lien.<br>• Pour une simple pause, décoche plutôt « Boutique ouverte ».</p><label class="case" style="margin:12px 0"><input type="checkbox" id="bqs-prod"> Supprimer aussi mes produits'+(n?" ("+n+")":"")+'</label><p class="aide">Sans cocher, tes produits reviennent dans ta prochaine boutique.</p><div class="alerte err" id="bqs-err" role="alert" hidden></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px"><button type="button" class="btn btn-sec" data-bqs-non>Garder ma boutique</button><button type="button" class="btn btn-pri" id="bqs-oui" style="background:#DC2626">Oui, supprimer</button></div>');
  document.querySelector("[data-bqs-non]").onclick=fermerModale; }
async function bqSupprimerOui(b){ var p=maBoutique(), aussi=$("bqs-prod").checked; if(!p) return fermerModale(); b.disabled=true; b.textContent="Suppression…";
  try{ var r=await window.Pageo.sb.rpc("supprimer_page",{p_id:p.id}); if(r.error) throw r.error; p.supprimee=true; p.supprimeLe=new Date();
    var reste=""; if(aussi){ var x=await window.Pageo.sb.from("produits").delete().eq("proprietaire",USER.id).select("id"); if(x.error) reste=" Les produits n’ont pas pu être supprimés."; }
    BQ.produits=null; BQ.onglet="produits"; BQ.ouverts=null; BQ.apPret=false; if($("bq-tel")) $("bq-tel").innerHTML=""; fermerModale(); toast("Boutique supprimée."+reste); ecranBoutique(); chargerTout(); }
  catch(e){ b.disabled=false; b.textContent="Oui, supprimer"; bqMsg("bqs-err",bqErreur(e)); } }

/* ---------- Actions du vendeur ---------- */
document.addEventListener("submit",async function(e){ var id=e.target.id; if(["bq-ouvrir","bq-fiche","bq-reg"].indexOf(id)<0) return; e.preventDefault();
  if(id==="bq-fiche") return bqSauverProduit(); if(id==="bq-reg") return bqSauverReglages();
  var nom=$("bq-nom").value.trim(), bt=e.target.querySelector("button"); if(!nom) return; bt.disabled=true;
  var slug="boutique", k=2; while(PAGES.some(function(p){ return p.slug===slug; })) slug="boutique-"+(k++);
  try{ var r={desc:"",logo:"",couleur:"#4F2BD9",monnaie:"FCFA",numero:numeroVendeur(),whatsapp:numeroVendeur()?"oui":"non",zones:[],autres:"",merci:""}; Object.assign(r,bqModele()); if(r.couleur) r.boutonCoul=r.couleur;
    lignesOuErreurBq(await window.Pageo.sb.from("pages").insert({proprietaire:USER.id,titre:nom,type:"boutique",slug:slug,mode:"visuel",contenu:bqContenu({},r,"")}).select("id")); BQ.produits=null; BQ.onglet="produits"; toast("🎉 Ta boutique est ouverte. Ajoute tes produits !"); await chargerTout(); ecranBoutique(); }
  catch(err){ toast(bqErreur(err)); if(document.body.contains(bt)) bt.disabled=false; } });
document.addEventListener("click",async function(e){ var t=e.target, b; if(!t.closest) return;
  if(b=t.closest("[data-bq-copier]")) return copierTexte(b.dataset.bqCopier);
  if(b=t.closest("[data-bq-ong]")){ BQ.onglet=b.dataset.bqOng; return bqRendre(); }
  if(t.closest("[data-bq-fo]")){ $("bp-formats").insertAdjacentHTML("beforeend",bqLigneFormat({})); return $("bp-formats").lastChild.querySelector("input").focus(); }
  if(t.closest("[data-bq-te]")){ $("br-temoins").insertAdjacentHTML("beforeend",bqLigneTemoin({})); return $("br-temoins").lastChild.querySelector("input").focus(); }
  if(t.closest("[data-bq-fq]")){ $("br-faq").insertAdjacentHTML("beforeend",bqLigneFaq({})); return $("br-faq").lastChild.querySelector("input").focus(); }
  if(b=t.closest("[data-bq-te-sup]")){ b.closest(".bqv-te").remove(); return bqApercu(); }
  if(b=t.closest("[data-bq-double]")){ var mo=(BQ.produits||[]).filter(function(x){ return x.id===b.dataset.bqDouble; })[0]; if(mo) bqFicheProduit(Object.assign({},mo,{id:null,nom:(mo.nom+" (copie)").slice(0,120)})); return; }
  if(t.closest("[data-bq-recharger]")){ BQ.erreur=""; bqRendre(); return bqCharger(); }
  if(b=t.closest("[data-bq-import]")) return bqImporter(b);
  if(b=t.closest("[data-bq-prod]")) return bqFicheProduit((BQ.produits||[]).filter(function(x){ return x.id===b.dataset.bqProd; })[0]);
  if(b=t.closest("[data-bq-ph-sup]")){ BQ.fiche.images.splice(+b.dataset.bqPhSup,1); return bqPhotos(); }
  if(t.closest("[data-bq-logo-sup]")){ BQ.logo=""; return bqLogo(); }
  if(t.closest("[data-bq-ban-sup]")){ BQ.banniere=""; return bqLogo(); }
  if(t.closest("[data-bq-retour]")){ BQ.fiche=null; return bqRendre(); }
  if(t.closest("[data-bq-ap-oui]")){ $("s-boutique").classList.add("bq-montre"); bqApercu(); return window.scrollTo(0,0); }
  if(t.closest("[data-bq-ap-non]")) return $("s-boutique").classList.remove("bq-montre");
  if(t.closest("[data-bq-z]")){ $("br-zones").insertAdjacentHTML("beforeend",bqLigneZone({})); return $("br-zones").lastChild.querySelector("input").focus(); }
  if(b=t.closest("[data-bq-z-sup]")) return b.parentNode.remove();
  if(t.closest("[data-bq-fermer-tout]")) return bqSupprimer();
  if(b=t.closest("#bqs-oui")) return bqSupprimerOui(b);
  if(b=t.closest("[data-bq-sup]")){ if(!confirm("Supprimer ce produit ? Les commandes déjà reçues restent.")) return; b.disabled=true;
    try{ lignesOuErreurBq(await window.Pageo.sb.from("produits").delete().eq("id",b.dataset.bqSup).select("id")); BQ.fiche=null; toast("Produit supprimé"); bqCharger(); }catch(err){ b.disabled=false; bqMsg("bp-err",bqErreur(err)); } return; }
});
document.addEventListener("change",async function(e){ var t=e.target, fs=[].slice.call(t.files||[]); if(!fs.length||(t.id!=="bq-ph"&&t.id!=="bq-logo-f"&&t.id!=="bq-ban-f")) return;
  if(t.id!=="bq-ph"){ var lb=t.parentNode, ban=t.id==="bq-ban-f"; lb.firstChild.textContent="Envoi…"; try{ var ad=await bqEnvoyer(await bqLireFichier(fs[0]),ban?1400:500); if(ban) BQ.banniere=ad; else BQ.logo=ad; }catch(err){ toast(bqErreur(err)); } return bqLogo(); }
  var f=BQ.fiche; fs=fs.slice(0,8-f.images.length); f.enCours=1; bqPhotos();
  for(var i=0;i<fs.length;i++){ try{ f.images.push(await bqEnvoyer(await bqLireFichier(fs[i]))); }catch(err){ bqMsg("bp-err","Une photo n’est pas passée. "+bqErreur(err)); } }
  f.enCours=0; if(BQ.fiche===f) bqPhotos(); });

/* ---------- Aperçu en direct : la VRAIE boutique, dans un petit téléphone, avec ce que le vendeur est en train d'écrire ---------- */
var _bqMin=null;
function bqApercu(){ clearTimeout(_bqMin); _bqMin=setTimeout(bqEnvoyerApercu,180); }
function bqEnvoyerApercu(){
  var p=maBoutique(), z=$("bq-tel"); if(!p||!z||location.hash!=="#boutique") return;
  var f=z.querySelector("iframe");
  if(!f){ if(!z.getClientRects().length) return; /* téléphone : chargé seulement quand on l'ouvre */ z.innerHTML='<iframe title="Aperçu de ma boutique" src="'+location.pathname+'#apercu-boutique"></iframe>'; return; }
  if(!BQ.apPret) return;
  var titre=p.titre, r=bqReglages(p.contenu), l=(BQ.produits||[]).filter(function(x){ return x.actif; }), ouvrir=null; r.whatsapp=r.whatsapp?"oui":"non";
  if($("bq-reg")){ var zs=[]; [].forEach.call(document.querySelectorAll("#br-zones .bqv-z"),function(x){ var v=x.querySelector('[data-z="v"]').value.trim(), n=bqEntier(x.querySelector('[data-z="f"]').value); if(v&&n!=null) zs.push({v:v,f:String(n)}); }); r=bqLireReglages(zs); titre=$("br-nom").value.trim()||titre; }
  if(BQ.fiche&&$("bq-fiche")){ var id=BQ.fiche.id||"nouveau", st=bqEntier($("bp-stock").value), d={id:id,nom:$("bp-nom").value.trim()||"Nom du produit",prix:bqEntier($("bp-prix").value)||0,prix_barre:bqEntier($("bp-barre").value),description:bqLireRiche("bp-desc"),categorie:$("bp-cat").value.trim(),options:$("bp-opt").value.trim(),images:BQ.fiche.images,stock:st,video:$("bp-video").value.trim(),utilisation:$("bp-usage").value.trim(),formats:bqLireFormats().l,vedette:$("bp-vedette").checked}; if(d.formats.length) d.prix=Math.min.apply(null,d.formats.map(function(x){ return x.p; })); var i=-1; l.forEach(function(x,k){ if(x.id===id) i=k; }); if(i<0) l=[d].concat(l); else { l=l.slice(); l[i]=d; } ouvrir=id; }
  l=l.filter(function(x){ return x.vedette; }).concat(l.filter(function(x){ return !x.vedette; })); /* « à la une » d'abord, comme dans la vraie boutique */
  f.contentWindow.postMessage({pageo:"apercu",titre:titre,contenu:{boutique:r,badge:{masquer:USER.badge===false}},ouvrir:ouvrir,produits:l.map(function(x){ return {id:x.id,nom:x.nom,prix:x.prix,prixBarre:x.prix_barre,desc:x.description,cat:x.categorie,options:x.options,images:x.images,reste:x.stock,video:x.video,usage:x.utilisation,formats:x.formats,vedette:x.vedette}; })},location.origin);
}
window.addEventListener("message",function(e){ var f=document.querySelector("#bq-tel iframe"); if(e.origin!==location.origin||!f||e.source!==f.contentWindow||!e.data||e.data.pageo!=="apercu-pret") return; BQ.apPret=true; bqEnvoyerApercu(); });
["input","change"].forEach(function(ev){ document.addEventListener(ev,function(e){ if(e.target.closest&&e.target.closest("#bq-fiche,#bq-reg")) bqApercu(); }); });
document.addEventListener("toggle",function(e){ var k=e.target.dataset&&e.target.dataset.bqD; if(k){ BQ.ouverts=BQ.ouverts||{apparence:1}; BQ.ouverts[k]=e.target.open?1:0; } },true);
document.addEventListener("click",function(e){ if(e.target.closest&&e.target.closest("[data-bq-z-sup]")) bqApercu(); });
window.addEventListener("resize",bqApercu);
/* Dans le petit téléphone : on attend les données du vendeur, rien n'est lu ni envoyé à la base */
var APERCU_BOUTIQUE=REEL&&location.hash==="#apercu-boutique"&&window.parent!==window;
function demarrerApercu(){ clearTimeout(minH); document.documentElement.classList.add("pg-mode","pg-pret"); var vue=null;
  window.addEventListener("message",async function(e){ var d=e.data; if(e.origin!==location.origin||e.source!==window.parent||!d||d.pageo!=="apercu") return;
    var page={id:"apercu",titre:d.titre,type:"boutique",contenu:d.contenu,premium:true}; if(vue) vue.maj(page,d.produits,d.ouvrir); else { vue=await afficherBoutique(page,window.Pageo,{produits:d.produits,apercu:true}); vue.maj(page,d.produits,d.ouvrir); } });
  window.parent.postMessage({pageo:"apercu-pret"},location.origin); }

/* « Modifier » une boutique ouvre son écran ; elle ne se duplique pas et ne compte pas dans les pages gratuites */
var _modifV54=modifierPage; modifierPage=function(p){ if(p&&p.type==="boutique"){ BQ.onglet="produits"; location.hash="#boutique"; return; } return _modifV54.apply(this,arguments); };
var _dtV54=detail; detail=function(i){ var r=_dtV54.apply(this,arguments), b=$("d-dupliquer"); if(b&&PAGES[i]&&PAGES[i].type==="boutique") b.style.display="none"; return r; };
var _lpV54=listePages; listePages=function(){ var r=_lpV54.apply(this,arguments); [].forEach.call(document.querySelectorAll("#tb-pages [data-dupliquer]"),function(b){ var p=PAGES[+b.dataset.dupliquer]; if(p&&p.type==="boutique") b.remove(); }); return r; };
var _paV54=pagesActives; pagesActives=function(){ return _paV54.apply(this,arguments).filter(function(p){ return p.type!=="boutique"; }); };

/* Détail d'une commande de la boutique */
var _fcV54=ficheCommande;
ficheCommande=function(i){ var r=_fcV54.apply(this,arguments), c=CONTACTS[i], dl=document.querySelector("#modale-c .fiche"); if(!c||!dl||!Array.isArray(c.articles)) return r;
  dl.insertAdjacentHTML("beforebegin",'<div class="bqv-cmd"><b>N° '+esc(c.reference)+'</b>'+c.articles.map(function(a){ var im=bqImage(a.img); return '<div class="bqv-cl">'+(im?'<img src="'+esc(im)+'" alt="">':'<span>🛍️</span>')+'<div><b>'+esc(a.nom)+'</b>'+(a.o?'<small>'+esc(a.o)+'</small>':'')+'<small>'+(+a.q||1)+' × '+prixAff(a.prix,c.devise)+'</small></div><b>'+prixAff(a.prix*a.q,c.devise)+'</b></div>'; }).join("")+
    '<div class="bqv-ct"><span>Livraison</span><span>'+(c.livraison==null?"À confirmer":c.livraison?prixAff(c.livraison,c.devise):"Gratuite")+'</span></div>'+(+c.remise?'<div class="bqv-ct"><span>Code '+esc(c.codePromo)+'</span><span>− '+prixAff(c.remise,c.devise)+'</span></div>':'')+'<div class="bqv-ct"><b>Total</b><b>'+prixAff(c.montant,c.devise)+'</b></div>'+(c.zone||c.adresse?'<p>📍 '+esc([c.zone,c.adresse].filter(Boolean).join(" · "))+'</p>':'')+(c.message?'<p>💬 '+esc(c.message)+'</p>':'')+'</div>');
  return r; };

/* « Créer » : la boutique est proposée à côté des pages */
var _etV55=ecranTypes; ecranTypes=function(){ var r=_etV55.apply(this,arguments); $("types").insertAdjacentHTML("beforebegin",$("bq-carte-creer")?"":'<a href="#boutique" class="carte bqv-creer" id="bq-carte-creer"><span>🛍️</span><div><b>Ma boutique</b><small>Tous tes produits sous un seul lien, avec panier.</small></div><i>→</i></a>'); return r; };

/* =====================================================================
   CÔTÉ CLIENT
   ===================================================================== */
async function afficherBoutique(page,P,opt){
  opt=opt||{}; var AP=!!opt.apercu;
  var R=bqReglages(page.contenu), L=[], parId={}, panier=[], cat="", q="", tri="", CP=null, AV=null, vue=null, APR=false, cleP="pg-panier-"+page.id, cleS="pg-suivi-"+page.id;
  var v=document.createElement("div"); v.id="v-public"; v.className="bq"; 
  function numWa(){ var n=R.numero.replace(/\D/g,""); return n.length>=8?n:""; }
  function waQuestion(t){ return "https://wa.me/"+numWa()+"?text="+encodeURIComponent(t); }
  function tete(){ [["--bq",R.couleur],["--bqt",bqTexteSur(R.couleur)],["--bqb",R.boutonCoul],["--bqbt",bqTexteSur(R.boutonCoul)],["--bqr",BQ_FORMES[R.forme]],["--bqf",BQ_FONDS[R.fond]]].forEach(function(x){ v.style.setProperty(x[0],x[1]); });
    $("bq-tete").innerHTML=(R.annonce?'<p class="bq-ann">'+esc(R.annonce)+'</p>':'')+'<div class="bq-h'+(R.banniere?" bq-img bq-"+R.entete:"")+'">'+(R.banniere?'<img class="bq-ban" src="'+esc(R.banniere)+'" alt="">':'')+'<div class="bq-tete"><div class="bq-l">'+(R.logo?'<img src="'+esc(R.logo)+'" alt="">':'<span>'+esc(page.titre.slice(0,1).toUpperCase())+'</span>')+'</div><div><h1>'+esc(page.titre)+'</h1>'+(R.desc?'<p>'+esc(R.desc)+'</p>':'')+(R.badges.length?'<div class="bq-bad">'+R.badges.map(function(b){ return '<span>'+esc(b)+'</span>'; }).join("")+'</div>':'')+'</div></div></div>'+(R.apropos?'<section class="bq-apr"><div class="riche" id="bq-apr">'+bqHtml(R.apropos)+'</div><button type="button" class="bq-lien" data-suite hidden>Lire la suite</button></section>':'');
    var ap=$("bq-apr"); if(ap){ bqPolices(R.apropos); ap.classList.toggle("tout",APR); if(!APR) requestAnimationFrame(function(){ if(ap.scrollHeight>ap.clientHeight+30) ap.nextSibling.hidden=false; else ap.classList.add("tout"); }); }
    $("bq-plus").innerHTML=(R.video?'<section><h2>En vidéo</h2>'+bqVideo(R.video)+'</section>':'')+(R.temoins.length?'<section><h2>Ils ont acheté</h2><div class="bq-tems">'+R.temoins.map(function(x){ var ph=bqImage(x.m)&&bqVideoType(x.m)==="lien"&&/\.(jpe?g|png|webp|gif)([?#]|$)/i.test(x.m); return '<div class="bq-tem">'+(ph?'<img src="'+esc(x.m)+'" alt="" loading="lazy">':x.m?bqVideo(x.m,"Voir le témoignage"):'')+(x.t?'<p>« '+esc(x.t)+' »</p>':'')+(x.n?'<b>'+esc(x.n)+'</b>':'')+'</div>'; }).join("")+'</div></section>':'')+
      (R.faq.length||R.retours?'<section><h2>Questions fréquentes</h2>'+R.faq.map(function(x){ return '<details><summary>'+esc(x.q)+'</summary><p>'+esc(x.r).replace(/\n/g,"<br>")+'</p></details>'; }).join("")+(R.retours?'<details><summary>Échanges et retours</summary><p>'+esc(R.retours).replace(/\n/g,"<br>")+'</p></details>':'')+'</section>':'');
    $("bq-infos").innerHTML='<p>💵 Tu paies à la livraison</p>'+(R.gratuitDes?'<p>🎁 Livraison offerte dès '+prixAff(+R.gratuitDes,R.monnaie)+'</p>':'')+(R.minimum?'<p>🧺 Commande minimum : '+prixAff(+R.minimum,R.monnaie)+'</p>':'')+(R.zones.length?'<p>🚚 Livraison : '+R.zones.slice(0,6).map(function(z){ return esc(z.v); }).join(", ")+(R.zones.length>6||R.autres!==""?" et d’autres villes":"")+'</p>':'')+(R.adresse?'<p>📍 '+esc(R.adresse)+'</p>':'')+(R.horaires?'<p>🕐 '+esc(R.horaires)+'</p>':'')+(numWa()?'<a class="bq-wa" target="_blank" rel="noopener" data-bq-wa href="'+esc(waQuestion("Bonjour, j’ai une question sur votre boutique « "+page.titre+" »."))+'">💬 Écrire au vendeur sur WhatsApp</a>':'')+(R.fb||R.ig||R.tt?'<p class="bq-res">'+[["fb","Facebook"],["ig","Instagram"],["tt","TikTok"]].map(function(x){ return R[x[0]]?'<a target="_blank" rel="noopener" href="'+esc(R[x[0]])+'">'+x[1]+'</a>':''; }).join("")+'</p>':''); }
  v.innerHTML='<header id="bq-tete"></header>'+
    '<div class="bq-outils"><input type="search" id="bq-q" placeholder="Chercher un produit" aria-label="Chercher un produit"><div class="bq-cats" id="bq-cats"></div><select id="bq-tri" aria-label="Trier les produits"><option value="">Trier : conseillés</option><option value="p">Prix croissant</option><option value="d">Prix décroissant</option><option value="r">Promotions d’abord</option></select></div><main id="bq-grille" class="bq-grille"><p class="bq-info">Chargement des produits…</p></main>'+
    '<div id="bq-plus" class="bq-plus"></div><section id="bq-infos" class="bq-infos"></section><p class="bq-bas"><button type="button" data-suivre>📦 Suivre ma commande</button></p>'+badgePageo((page.contenu||{}).badge,false,(PUBLIC||{}).code)+(!AP&&montrerSouci(page)?'<p class="pub-pied"><a href="#" id="pub-signaler">Un souci avec cette page ? Dis-le-nous</a></p>':'')+
    '<button type="button" class="bq-barre" id="bq-barre" data-panier hidden></button><div class="bq-fond" id="bq-fond" hidden><div class="bq-fen" id="bq-fen" role="dialog" aria-modal="true" aria-label="Boutique" tabindex="-1"></div></div>';
  document.body.appendChild(v);
  var fond=$("bq-fond"), fen=$("bq-fen"), prix=function(n){ return prixAff(n,R.monnaie); }; tete();
  if($("pub-signaler")) $("pub-signaler").onclick=function(e){ e.preventDefault(); fenetreSouci(page); };

  /* ----- Produits ----- */
  function ranger(l){ L=(l||[]).map(function(p){ p.prix=+p.prix; p.prixBarre=+p.prixBarre||0; p.images=(p.images||[]).map(bqImage).filter(Boolean); p.fo=bqFormats(p); return p; }); parId={}; L.forEach(function(p){ parId[p.id]=p; }); ajuster(); }
  async function charger(){
    if(AP) return true;
    if(opt.produits){ ranger(opt.produits); opt.produits=null; return true; } /* reçus avec la page */
    for(var i=0;i<3;i++){ try{ var r=await avecDelai(P.sb.rpc("produits_boutique",{p_page:page.id}),12000); if(r.error) throw r.error; ranger(r.data); return true; }catch(e){ console.warn(e); await new Promise(function(z){ setTimeout(z,800*(i+1)); }); } }
    return false; }
  function garder(){ if(AP) return; try{ localStorage.setItem(cleP,JSON.stringify(panier)); }catch(e){} }
  function dansPanier(id,sauf){ return panier.reduce(function(n,l){ return n+(l.id===id&&l!==sauf?l.q*unites(l):0); },0); }
  /* Format ou lot choisi : son prix et son nombre d'unités */
  function format(p,f){ return p.fo.filter(function(x){ return x.n===f; })[0]||null; }
  function unites(l){ var x=format(parId[l.id],l.f); return x?x.u:1; }
  function prixL(l){ var p=parId[l.id], x=format(p,l.f); return x?x.p:p.prix; }
  function detailL(l){ return [l.f,l.o].filter(Boolean).join(" · "); }
  function maxi(p,l,f){ var x=format(p,l?l.f:f); return Math.max(0,Math.min(99,p.reste==null?99:Math.floor((p.reste-dansPanier(p.id,l))/(x?x.u:1)))); }
  /* Panier gardé sur le téléphone : on retire ce qui n'existe plus, on baisse ce qui dépasse le stock */
  function ajuster(){ var bouge=false; panier=panier.filter(function(l){ if(!l||!parId[l.id]||!(l.q>0)||(parId[l.id].fo.length?!format(parId[l.id],l.f):l.f)){ bouge=true; return false; } return true; }); panier.forEach(function(l){ var m=maxi(parId[l.id],l); if(l.q>m){ l.q=m; bouge=true; } }); panier=panier.filter(function(l){ return l.q>0; }); if(bouge) garder(); return bouge; }
  function sous(){ return panier.reduce(function(n,l){ return n+prixL(l)*l.q; },0); }
  function remise(){ return CP?Math.min(CP.remise,sous()):0; }
  function frais(vi){ var f=bqFrais(R,vi); return f&&R.gratuitDes!==""&&sous()-remise()>=+R.gratuitDes?0:f; }
  function nbArt(){ return panier.reduce(function(n,l){ return n+l.q; },0); }
  function photo(p){ return p.images[0]?'<img src="'+esc(p.images[0])+'" alt="" loading="lazy">':'<span class="bq-sans">🛍️</span>'; }
  function lignePrix(p){ return '<span class="bq-prix">'+(p.fo.length>1?'<small>Dès</small>':'')+'<b>'+prix(p.prix)+'</b>'+(bqPromo(p)?'<s>'+prix(p.prixBarre)+'</s>':'')+'</span>'; }
  function grille(){
    var cs=[]; L.forEach(function(p){ if(p.cat&&cs.indexOf(p.cat)<0) cs.push(p.cat); });
    $("bq-cats").innerHTML=cs.length>1?[""].concat(cs).map(function(c){ return '<button type="button" data-cat="'+esc(c)+'" aria-pressed="'+(c===cat)+'">'+esc(c||"Tout")+'</button>'; }).join(""):""; $("bq-q").hidden=L.length<7; $("bq-tri").hidden=L.length<5;
    var n=function(t){ return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""); }, l=L.filter(function(p){ return (!cat||p.cat===cat)&&(!q||n(p.nom+" "+p.cat).indexOf(n(q))>=0); });
    if(tri) l=l.slice().sort(function(a,b){ return tri==="p"?a.prix-b.prix:tri==="d"?b.prix-a.prix:bqPromo(b)-bqPromo(a); });
    $("bq-grille").innerHTML=l.length?l.map(function(p){ var pr=bqPromo(p); return '<button type="button" class="bq-carte'+(p.reste===0?" fini":"")+'" data-produit="'+esc(p.id)+'"><span class="bq-ph">'+photo(p)+(p.reste===0?'<em>Épuisé</em>':pr?'<em class="pr">-'+pr+' %</em>':p.vedette?'<em class="ve">⭐ À la une</em>':'')+'</span><span class="bq-n">'+esc(p.nom)+'</span>'+(p.nbAvis?'<span class="bq-nt">'+bqEtoiles(p.note)+' ('+p.nbAvis+')</span>':'')+lignePrix(p)+'</button>'; }).join(""):'<p class="bq-info">'+(L.length?"Aucun produit trouvé.":"Les produits arrivent bientôt.")+'</p>';
    barre(); }
  function barre(){ var n=nbArt(), b=$("bq-barre"); b.hidden=!n; b.innerHTML=n?'<span>Voir mon panier ('+n+')</span><b>'+prix(sous())+'</b>':""; v.classList.toggle("bq-plein",!!n); }

  /* ----- Fenêtres (le bouton « retour » du téléphone les ferme) ----- */
  function ouvrir(h,nom){ if(!vue&&!AP) history.pushState({bq:1},""); vue=nom; fen.innerHTML='<button type="button" class="bq-x" data-fermer aria-label="Fermer">✕</button>'+h; fond.hidden=false; document.body.style.overflow="hidden"; fen.scrollTop=0; if(!AP) fen.focus({preventScroll:true}); }
  function cacher(){ vue=null; fond.hidden=true; fen.innerHTML=""; document.body.style.overflow=""; }
  function fermer(){ if(!vue) return; cacher(); if(!AP&&history.state&&history.state.bq) history.back(); }
  window.addEventListener("popstate",function(){ if(vue) cacher(); });
  document.addEventListener("keydown",function(e){ if(e.key==="Escape") fermer(); });
  fond.addEventListener("click",function(e){ if(e.target===fond) fermer(); });

  var F=null;
  function ficheP(id){ var p=parId[id]; if(!p) return; var os=lignesOptions(p.options), f0=p.fo.length===1?p.fo[0].n:"", m=p.fo.length?Math.max.apply(null,p.fo.map(function(x){ return maxi(p,null,x.n); })):maxi(p); F={p:p,os:os,ch:os.map(function(){ return ""; }),q:1,f:f0};
    ouvrir((p.images.length?'<div class="bq-gal">'+p.images.map(function(u,i){ return '<img src="'+esc(u)+'" alt="'+esc(p.nom)+(p.images.length>1?", photo "+(i+1):"")+'">'; }).join("")+'</div>':'')+'<h2>'+esc(p.nom)+'</h2>'+(p.nbAvis?'<p class="bq-nt">'+bqEtoiles(p.note)+' '+(+p.note).toLocaleString("fr-FR")+' · '+p.nbAvis+' avis</p>':'')+'<div id="bq-px">'+lignePrix(p)+'</div>'+(p.reste>0&&p.reste<=5?'<p class="bq-peu">Plus que '+p.reste+' en stock</p>':'')+(p.desc?'<div class="bq-desc riche">'+bqHtml(p.desc)+'</div>':'')+
      (p.fo.length?'<div class="bq-opt bq-fos"><b>Choisis ton format</b><div>'+p.fo.map(function(x){ return '<button type="button" data-format="'+esc(x.n)+'" aria-pressed="'+(x.n===f0)+'"'+(maxi(p,null,x.n)<1?" disabled":"")+'><span>'+esc(x.n)+'</span><b>'+prix(x.p)+'</b></button>'; }).join("")+'</div></div>':'')+
      os.map(function(o,k){ return '<div class="bq-opt"><b>'+esc(o[0])+'</b><div>'+o[1].map(function(x){ return '<button type="button" data-choix="'+k+'" aria-pressed="false">'+esc(x)+'</button>'; }).join("")+'</div></div>'; }).join("")+
      '<p class="bq-err" id="bq-err" role="alert"></p>'+(p.reste===0?'<button class="bq-bt" disabled>Épuisé</button>':m<1?'<button class="bq-bt" type="button" data-panier>Tout le stock est déjà dans ton panier</button>':'<div class="bq-achat"><div class="bq-qte"><button type="button" data-q="-1" aria-label="Moins">−</button><b id="bq-qv">1</b><button type="button" data-q="1" aria-label="Plus">+</button></div><button type="button" class="bq-bt sec" data-ajouter>Ajouter au panier</button></div><button type="button" class="bq-bt'+(R.boutonAnim!=="non"?" an-"+R.boutonAnim:"")+'" data-acheter>'+esc(R.boutonTxt||"Commander maintenant")+'</button>')+(numWa()?'<a class="bq-wa" target="_blank" rel="noopener" data-bq-wa href="'+esc(waQuestion("Bonjour, j’ai une question sur « "+p.nom+" » ("+prix(p.prix)+")."))+'">💬 Poser une question</a>':'')+(AP?'':'<button type="button" class="bq-lien" data-partager>↗ Partager ce produit</button>')+(p.video?'<h3 class="bq-aussi">En vidéo</h3>'+bqVideo(p.video,"Voir la vidéo de "+p.nom):'')+(p.usage?'<h3 class="bq-aussi">Comment l’utiliser</h3><p class="bq-desc">'+esc(p.usage).replace(/\n/g,"<br>")+'</p>':'')+'<div id="bq-avis"></div>'+aussi(p),"produit"); bqPolices(p.desc); if(p.nbAvis) lesAvis(p); }
  async function lesAvis(p){ if(!AV){ try{ var r=await avecDelai(P.sb.rpc("avis_boutique",{p_page:page.id}),12000); if(r.error) return; AV=r.data||[]; }catch(e){ return; } } var z=$("bq-avis"), l=AV.filter(function(a){ return a.produit===p.id; }); if(!z||!F||F.p!==p||!l.length) return;
    z.innerHTML='<h3 class="bq-aussi">Avis des clients</h3>'+l.slice(0,20).map(function(a){ return '<div class="bq-av"><b>'+esc(a.nom)+'</b> '+bqEtoiles(a.note)+'<small>Achat vérifié</small>'+(a.texte?'<p>'+esc(a.texte)+'</p>':'')+'</div>'; }).join(""); }
  /* D'autres produits : la même catégorie d'abord */
  function aussi(p){ var l=L.filter(function(x){ return x.id!==p.id&&x.reste!==0; }).sort(function(a,b){ return (b.cat===p.cat)-(a.cat===p.cat); }).slice(0,4); return l.length?'<h3 class="bq-aussi">Tu aimeras aussi</h3><div class="bq-rang">'+l.map(function(x){ return '<button type="button" class="bq-carte" data-produit="'+esc(x.id)+'"><span class="bq-ph">'+photo(x)+'</span><span class="bq-n">'+esc(x.nom)+'</span>'+lignePrix(x)+'</button>'; }).join("")+'</div>':""; }
  function manque(){ if(R.minimum!==""&&sous()<+R.minimum) return '<p class="bq-peu">Commande minimum : '+prix(+R.minimum)+'. Il manque '+prix(+R.minimum-sous())+'.</p>'; if(R.gratuitDes!==""&&sous()<+R.gratuitDes) return '<p class="bq-peu ok">Encore '+prix(+R.gratuitDes-sous())+' et la livraison est offerte.</p>'; return ""; }
  function voirPanier(){ if(!panier.length) return ouvrir('<h2>Mon panier</h2><p class="bq-info">Ton panier est vide.</p>',"panier");
    ouvrir('<h2>Mon panier</h2>'+panier.map(function(l,i){ var p=parId[l.id]; return '<div class="bq-lg"><span class="bq-mi">'+photo(p)+'</span><div><b>'+esc(p.nom)+'</b>'+(detailL(l)?'<small>'+esc(detailL(l))+'</small>':'')+'<span>'+prix(prixL(l)*l.q)+'</span></div><div class="bq-qte pt"><button type="button" data-lg="'+i+':-1" aria-label="'+(l.q>1?"Moins":"Retirer")+'">'+(l.q>1?"−":"🗑")+'</button><b>'+l.q+'</b><button type="button" data-lg="'+i+':1" aria-label="Plus"'+(l.q>=maxi(p,l)?" disabled":"")+'>+</button></div></div>'; }).join("")+
      '<div class="bq-tot"><b>Sous-total</b><b>'+prix(sous())+'</b></div>'+manque()+'<button type="button" class="bq-bt" data-commander-bq'+(R.minimum!==""&&sous()<+R.minimum?" disabled":"")+'>Commander</button><button type="button" class="bq-lien" data-fermer>Continuer mes achats</button>',"panier"); }

  /* ----- Commande ----- */
  function caisse(msg){ var ps=PAYS_VISITEUR, s={}; try{ s=JSON.parse(localStorage.getItem("pg-client")||"{}"); }catch(e){} var pz=pays(s.pays||ps[2]);
    ouvrir('<h2>Ma commande</h2><p class="bq-err" id="bq-err" role="alert">'+esc(msg||"")+'</p><form id="bq-form" novalidate><label>Nom et prénom<input name="nom" autocomplete="name" maxlength="120" value="'+esc(s.nom||"")+'"></label><label>Pays<select name="pays">'+optionsPays(pz[2])+'</select></label>'+
      '<label>Ton numéro WhatsApp<span class="bq-tel"><i id="bq-ind">'+esc(pz[1])+'</i><input name="tel" type="tel" inputmode="tel" autocomplete="tel-national" value="'+esc(s.tel||"")+'"></span></label>'+
      (R.zones.length?'<label>Ville de livraison<select name="villeS"><option value="">Choisis ta ville</option>'+R.zones.map(function(z){ return '<option value="'+esc(z.v)+'"'+(s.ville===z.v?" selected":"")+'>'+esc(z.v)+' · '+(+z.f?prix(+z.f):"gratuit")+'</option>'; }).join("")+'<option value="*">Autre ville</option></select></label><label id="bq-av" hidden>Écris ta ville<input name="ville" maxlength="120"></label>':'<label>Ville de livraison<input name="ville" maxlength="120" value="'+esc(s.ville||"")+'"></label>')+
      (R.chAdresse==="non"?'':'<label>Quartier ou point de repère'+(R.chAdresse==="obl"?'':' (facultatif)')+'<input name="adresse" maxlength="200" value="'+esc(s.adresse||"")+'"></label>')+(R.chMessage==="non"?'':'<label>Message (facultatif)<input name="message" maxlength="500"></label>')+
      '<details class="bq-code"'+(CP?" open":"")+'><summary>J’ai un code promo</summary><div class="bq-tel"><input id="bq-code" aria-label="Code promo" maxlength="20" autocapitalize="characters" autocomplete="off" value="'+esc(CP?CP.code:"")+'"><button type="button" class="bq-bt sec" data-code>Appliquer</button></div><p id="bq-code-m" role="status"></p></details><div id="bq-recap"></div><button class="bq-bt" id="bq-valider">Valider ma commande</button><p class="bq-note">Tu paies à la livraison.</p></form>',"caisse"); recap(); }
  function villeDe(f){ return (f.villeS&&f.villeS.value!=="*"?f.villeS.value:f.ville.value).trim(); }
  function recap(){ var f=$("bq-form"); if(!f) return; if(f.villeS) $("bq-av").hidden=f.villeS.value!=="*"; var vi=villeDe(f), fr=vi?frais(vi):undefined;
    $("bq-recap").innerHTML='<div class="bq-tot l"><span>Articles ('+nbArt()+')</span><span>'+prix(sous())+'</span></div>'+(CP?'<div class="bq-tot l"><span>Code '+esc(CP.code)+'</span><span>− '+prix(remise())+'</span></div>':'')+'<div class="bq-tot l"><span>Livraison</span><span>'+(fr===undefined?"Selon ta ville":fr===null?"À confirmer":fr?prix(fr):"Gratuite")+'</span></div><div class="bq-tot"><b>Total'+(fr==null?" sans livraison":"")+'</b><b>'+prix(sous()-remise()+(fr||0))+'</b></div>'; }
  var CODE_ER={CODE_EPUISE:"Ce code a déjà été utilisé le nombre de fois prévu.",CODE_INVALIDE:"Ce code n’existe pas ou n’est plus valable."};
  function codeErreur(m){ var x=/CODE_MINIMUM:(\d+)/.exec(m); return x?"Ce code marche à partir de "+prix(+x[1])+" d’achat.":/CODE_EPUISE/.test(m)?CODE_ER.CODE_EPUISE:/CODE_INVALIDE/.test(m)?CODE_ER.CODE_INVALIDE:"Internet est faible, réessaie."; }
  async function appliquerCode(bt){ var c=$("bq-code").value.trim().toUpperCase(), z=$("bq-code-m"); if(!c){ CP=null; z.textContent=""; return recap(); } if(AP){ z.textContent="C’est un aperçu : les codes marchent dans ta vraie boutique."; return; }
    bt.disabled=true; z.textContent="Vérification…"; var r; try{ r=await avecDelai(P.sb.rpc("verifier_code",{p_page:page.id,p_code:c,p_sous:sous()}),12000); }catch(e){ r={error:e}; } bt.disabled=false; if(!document.body.contains(z)) return;
    if(r.error){ CP=null; z.className="bq-err"; z.textContent=codeErreur(String(r.error.message||"")); } else { CP={code:r.data.code,remise:+r.data.remise}; z.className="bq-peu ok"; z.textContent="Code accepté ✅"; } recap(); }
  async function valider(f){
    if(AP){ $("bq-err").textContent="C’est un aperçu : la commande n’est pas envoyée."; fen.scrollTop=0; return; }
    var pz=pays(f.pays.value), num=f.tel.value.replace(/\D/g,""), ind=pz[1].replace(/\D/g,""), vi=villeDe(f), err=function(t,c){ $("bq-err").textContent=t; if(c) c.focus(); fen.scrollTop=0; };
    if(num.indexOf("00"+ind)===0) num=num.slice(2+ind.length); else if(num.indexOf(ind)===0&&num.length>=ind.length+8) num=num.slice(ind.length);
    if(f.nom.value.trim().length<2) return err("Écris ton nom et ton prénom.",f.nom);
    if(num.length<7||(ind+num).length>15) return err("Vérifie ton numéro : le vendeur t’appelle dessus.",f.tel);
    if(!vi) return err("Indique ta ville pour la livraison.",f.villeS&&f.villeS.value!=="*"?f.villeS:f.ville);
    if(R.chAdresse==="obl"&&!f.adresse.value.trim()) return err("Écris ton quartier ou un point de repère.",f.adresse);
    if($("bq-code").value.trim()&&!CP) return err("Touche « Appliquer » pour ton code promo, ou efface-le.",$("bq-code"));
    var d={nom:f.nom.value.trim(),telephone:pz[1]+" "+num,pays:pz[2],ville:vi,adresse:f.adresse?f.adresse.value.trim():"",message:f.message?f.message.value.trim():"",code:CP?CP.code:"",attendu:sous()-remise()+(frais(vi)||0),lignes:panier.map(function(l){ return {id:l.id,q:l.q,o:l.o||"",f:l.f||""}; })};
    /* Une clé par commande : si Internet coupe et que le client réessaie, la base reconnaît le même envoi */
    var emp=JSON.stringify([d.lignes,d.telephone,d.ville,d.nom,d.adresse,d.message,d.code]), env=null; try{ env=JSON.parse(localStorage.getItem(cleP+"-envoi")||"null"); }catch(e){} env=env||F2; if(!env||env.e!==emp) env={e:emp,c:uuid()}; F2=env; try{ localStorage.setItem(cleP+"-envoi",JSON.stringify(env)); localStorage.setItem("pg-client",JSON.stringify({nom:d.nom,tel:num,pays:pz[2],ville:vi,adresse:d.adresse})); }catch(e){} d.cle=env.c;
    var bt=$("bq-valider"); bt.disabled=true; bt.textContent="Envoi de ta commande…"; $("bq-err").textContent=""; P.compter(page.id,"clics");
    var r=null; for(var i=0;i<2;i++){ try{ r=await avecDelai(P.sb.rpc("commander_boutique",{p_page:page.id,p:d}),20000); }catch(e){ r={error:e}; } if(!r.error||r.error.code&&/^[P0-9]/.test(r.error.code)) break; }
    if(r.error) return echec(r.error);
    var lignesTxt=panier.map(function(l){ return "• "+parId[l.id].nom+(detailL(l)?" ("+detailL(l)+")":"")+" × "+l.q; }).join("\n"), ref=r.data.reference, tot=+r.data.total, liv=r.data.livraison, rem=+r.data.remise||0, codeU=d.code;
    try{ if(window.pageoPixel) window.pageoPixel("Purchase",{montant:tot,devise:R.monnaie,produit:page.titre}); }catch(e){}
    panier=[]; CP=null; F2=null; garder(); try{ localStorage.removeItem(cleP+"-envoi"); localStorage.setItem(cleS,JSON.stringify({r:ref,t:d.telephone})); }catch(e){} charger().then(grille); barre();
    var numV=R.numero.replace(/\D/g,""), wa=R.whatsapp&&numV.length>=8&&!/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||""), txt="Bonjour, je viens de commander sur « "+page.titre+" » (n° "+ref+") :\n"+lignesTxt+(rem?"\n• Code "+codeU+" : − "+prix(rem):"")+"\n• Livraison : "+(liv==null?"à confirmer":prix(+liv))+"\n• Total : "+prix(tot)+"\n• Nom : "+d.nom+"\n• Téléphone : "+d.telephone+"\n• Ville : "+d.ville+(d.adresse?" ("+d.adresse+")":"");
    ouvrir('<div class="bq-ok"><div>✅</div><h2>Commande enregistrée</h2><p>Numéro <b>'+esc(ref)+'</b><br>Total : <b>'+prix(tot)+'</b>'+(liv==null?" + livraison à confirmer":"")+'</p><p>'+esc(R.merci||"Le vendeur t’appelle très vite pour confirmer.")+'</p>'+(wa?'<a class="bq-bt wa" target="_blank" rel="noopener" href="https://wa.me/'+numV+'?text='+encodeURIComponent(txt)+'">Envoyer aussi sur WhatsApp</a>':'')+'<button type="button" class="bq-lien" data-fermer>Retour à la boutique</button></div>',"ok"); }
  var F2=null;
  function uuid(){ if(window.crypto&&crypto.randomUUID) return crypto.randomUUID(); var a=crypto.getRandomValues(new Uint8Array(16)); a[6]=a[6]&15|64; a[8]=a[8]&63|128; return [].map.call(a,function(x){ return (x+256).toString(16).slice(1); }).join("").replace(/(.{8})(.{4})(.{4})(.{4})/,"$1-$2-$3-$4-"); }
  async function echec(e){ var m=String(e.message||e), s=/STOCK:(\d+):(.*)/.exec(m), t;
    if(/CODE_/.test(m)){ CP=null; return caisse(codeErreur(m)); }
    if(s||/PRODUIT_RETIRE|PRIX_CHANGE|MINIMUM/.test(m)){ if(CP) CP=null; t=/MINIMUM/.test(m)?"Le vendeur a fixé une commande minimum.":s?(+s[1]?"Il ne reste que "+s[1]+" « "+s[2]+" ». ":"« "+s[2]+" » vient d’être épuisé. ")+"Ton panier est corrigé.":/PRIX/.test(m)?"Un prix ou les frais de livraison viennent de changer. Vérifie le nouveau total.":"Un article n’est plus en vente. Ton panier est corrigé.";
      try{ var np=await P.pagePublique(PUBLIC.code,PUBLIC.slug); if(np&&np.contenu){ R=bqReglages(np.contenu); tete(); } }catch(x){} await charger(); grille(); if(panier.length) caisse(t); else { voirPanier(); fen.querySelector(".bq-info").textContent=t; } return; }
    t=/LIMITE_MOIS|PAGE_INTROUVABLE/.test(m)?"Les commandes sont fermées pour le moment. Contacte le vendeur"+(R.numero?" au "+R.numero:"")+".":/TROP_DE_COMMANDES/.test(m)?"Tu as déjà passé plusieurs commandes. Attends quelques minutes.":/NUMERO_INVALIDE/.test(m)?"Vérifie ton numéro de téléphone.":"Internet est faible, ta commande n’est pas confirmée. Touche encore « Valider » : elle ne sera pas comptée deux fois.";
    var bt=$("bq-valider"); if(bt){ bt.disabled=false; bt.textContent="Valider ma commande"; $("bq-err").textContent=t; fen.scrollTop=0; } }

  /* ----- Suivi ----- */
  function suivi(){ var s={}; try{ s=JSON.parse(localStorage.getItem(cleS)||"{}"); }catch(e){} ouvrir('<h2>Suivre ma commande</h2><form id="bq-suivi"><label>Numéro de commande<input name="r" required autocapitalize="characters" autocomplete="off" value="'+esc(s.r||"")+'"></label><label>Ton téléphone<input name="t" type="tel" required value="'+esc(s.t||"")+'"></label><button class="bq-bt">Voir</button></form><div id="bq-res" role="status"></div>',"suivi"); }
  async function chercher(f){ if(AP){ $("bq-res").textContent="C’est un aperçu : le suivi marche dans ta vraie boutique."; return; } var z=$("bq-res"), r; z.textContent="Recherche…"; try{ r=await avecDelai(P.sb.rpc("suivre_commande",{p_page:page.id,p_reference:f.r.value,p_telephone:f.t.value}),12000); }catch(e){ r={error:e}; } if(!document.body.contains(z)) return;
    if(r.error){ z.innerHTML='<p class="bq-err">Internet est faible, réessaie.</p>'; return; } var c=r.data; if(!c){ z.innerHTML='<p class="bq-err">Aucune commande avec ce numéro et ce téléphone.</p>'; return; }
    var e={non_confirmee:["🕐","Commande reçue","Le vendeur va t’appeler pour confirmer."],confirmee:["📦","Commande confirmée","Le vendeur prépare ta livraison."],livree:["✅","Commande livrée","Merci pour ta confiance."],annulee:["✖️","Commande annulée","Contacte le vendeur si c’est une erreur."]}[c.statut]||["","",""];
    z.innerHTML='<div class="bq-ok"><div>'+e[0]+'</div><h3>'+e[1]+'</h3><p>'+e[2]+'</p><p>'+(c.articles||[]).map(function(a){ return esc(a.nom)+(a.o?" ("+esc(a.o)+")":"")+" × "+(+a.q); }).join("<br>")+'</p><b>'+prixAff(c.total,c.devise)+'</b></div>'+(c.statut==="livree"?donnerAvis(c):''); SU={r:f.r.value,t:f.t.value}; }
  var SU=null;
  function donnerAvis(c){ var vus={}, l=(c.articles||[]).filter(function(a){ if(!a.id||!a.existe||a.avis||vus[a.id]) return false; vus[a.id]=1; return true; }); return l.map(function(a){ return '<form class="bq-noter" data-id="'+esc(a.id)+'"><b>Ton avis sur « '+esc(a.nom)+' »</b><div class="bq-et5">'+[1,2,3,4,5].map(function(n){ return '<button type="button" data-note="'+n+'" aria-label="'+n+' sur 5">★</button>'; }).join("")+'</div><input name="texte" maxlength="600" placeholder="Écris quelques mots (facultatif)" aria-label="Ton avis"><button class="bq-bt sec">Envoyer mon avis</button><p class="bq-err"></p></form>'; }).join(""); }
  async function envoyerAvis(f){ var n=+f.dataset.n, er=f.querySelector(".bq-err"), bt=f.querySelector(".bq-bt"); if(!n){ er.textContent="Touche les étoiles pour noter."; return; } bt.disabled=true; er.textContent=""; var r; try{ r=await avecDelai(P.sb.rpc("laisser_avis",{p_page:page.id,p_reference:SU.r,p_telephone:SU.t,p_produit:f.dataset.id,p_note:n,p_texte:f.texte.value}),12000); }catch(e){ r={error:e}; } if(r.error){ bt.disabled=false; er.textContent="L’avis n’est pas parti, réessaie."; } else f.innerHTML='<b>Merci pour ton avis 🙏</b>'; }

  /* ----- Touchers ----- */
  v.addEventListener("click",function(e){ var t=e.target, b;
    if(b=t.closest("[data-bq-wa]")){ if(AP) e.preventDefault(); else if(unJour("pageo-wa-"+page.id)) P.compter(page.id,"wa"); return; }
    if(b=t.closest("[data-bq-video]")){ b.outerHTML='<div class="bq-vid">'+lecteurVideo(b.dataset.bqVideo).replace(/(embed\/[\w-]{11}\?)/,"$1autoplay=1&")+'</div>'; return; }
    if(b=t.closest("[data-code]")) return appliquerCode(b);
    if(b=t.closest("[data-note]")){ var fo=b.closest("form"); fo.dataset.n=b.dataset.note; [].forEach.call(b.parentNode.children,function(x){ x.classList.toggle("on",+x.dataset.note<=+b.dataset.note); }); return; }
    if(b=t.closest("[data-format]")){ F.f=b.dataset.format; F.q=1; $("bq-qv").textContent=1; [].forEach.call(b.parentNode.children,function(x){ x.setAttribute("aria-pressed",x===b); }); $("bq-err").textContent=""; $("bq-px").innerHTML='<span class="bq-prix"><b>'+prix(format(F.p,F.f).p)+'</b></span>'; return; }
    if(t.closest("[data-partager]")){ var lk=location.origin+location.pathname+"?produit="+F.p.id, tx=F.p.nom+" · "+prix(F.p.prix); if(navigator.share) navigator.share({title:F.p.nom,text:tx,url:lk}).catch(function(){}); else window.open("https://wa.me/?text="+encodeURIComponent(tx+"\n"+lk),"_blank","noopener"); return; }
    if(b=t.closest("[data-suite]")){ APR=true; b.hidden=true; return $("bq-apr").classList.add("tout"); }
    if(t.closest("[data-fermer]")) return fermer();
    if(b=t.closest("[data-cat]")){ cat=b.dataset.cat; return grille(); }
    if(b=t.closest("[data-produit]")) return ficheP(b.dataset.produit);
    if(t.closest("[data-panier]")) return voirPanier();
    if(t.closest("[data-suivre]")) return suivi();
    if(t.closest("[data-commander-bq]")) return caisse();
    if(t.closest("[data-recommencer]")) return demarrer();
    if(b=t.closest("[data-choix]")){ F.ch[+b.dataset.choix]=b.textContent; [].forEach.call(b.parentNode.children,function(x){ x.setAttribute("aria-pressed",x===b); }); $("bq-err").textContent=""; return; }
    if(b=t.closest("[data-q]")){ F.q=Math.max(1,Math.min(maxi(F.p,null,F.f),F.q+(+b.dataset.q))); $("bq-qv").textContent=F.q; return; }
    if(t.closest("[data-ajouter],[data-acheter]")){ var direct=!!t.closest("[data-acheter]"), k=F.ch.indexOf(""); if(F.p.fo.length&&!F.f){ $("bq-err").textContent="Choisis ton format."; $("bq-err").scrollIntoView({block:"center"}); return; } if(k>=0){ $("bq-err").textContent="Choisis : "+F.os[k][0]; return; }
      var o=F.os.map(function(x,i){ return x[0]+" : "+F.ch[i]; }).join(", ").slice(0,80), l=panier.filter(function(x){ return x.id===F.p.id&&x.o===o&&(x.f||"")===F.f; })[0]; if(l) l.q+=F.q; else panier.push({id:F.p.id,o:o,q:F.q,f:F.f}); CP=null; garder(); barre(); return direct&&!(R.minimum!==""&&sous()<+R.minimum)?caisse():voirPanier(); }
    if(b=t.closest("[data-lg]")){ var z=b.dataset.lg.split(":"), li=panier[+z[0]]; li.q+=+z[1]; if(li.q<1) panier.splice(+z[0],1); CP=null; garder(); barre(); return voirPanier(); } });
  v.addEventListener("submit",function(e){ e.preventDefault(); if(e.target.id==="bq-form") valider(e.target); else if(e.target.id==="bq-suivi") chercher(e.target); else if(e.target.classList.contains("bq-noter")) envoyerAvis(e.target); });
  v.addEventListener("change",function(e){ if(e.target.id==="bq-tri"){ tri=e.target.value; return grille(); } if(e.target.name==="pays") $("bq-ind").textContent=pays(e.target.value)[1]; recap(); });
  v.addEventListener("input",function(e){ if(e.target.id==="bq-q"){ q=e.target.value.trim(); grille(); } else if(e.target.name==="ville") recap(); else if(e.target.id==="bq-code"&&CP){ CP=null; $("bq-code-m").textContent=""; recap(); } });

  async function demarrer(){ $("bq-grille").innerHTML='<p class="bq-info">Chargement des produits…</p>'; if(!await charger()){ $("bq-grille").innerHTML='<div class="bq-info">Internet est faible, les produits ne s’affichent pas.<br><button type="button" class="bq-bt" data-recommencer>Réessayer</button></div>'; return; } grille(); var d=new URLSearchParams(location.search).get("produit"); if(d&&parId[d]) ficheP(d); }
  if(!AP) try{ var g=JSON.parse(localStorage.getItem(cleP)||"[]"); panier=Array.isArray(g)?g:[]; }catch(e){}
  demarrer();
  /* Aperçu : on remplace les données sans tout redessiner (la fiche reste ouverte au même endroit) */
  return {maj:function(p,l,id){ page=p; R=bqReglages(p.contenu); ranger(l); tete(); grille(); var y=fen.scrollTop; if(id&&parId[id]){ ficheP(id); fen.scrollTop=y; } else if(vue==="produit") cacher(); }};
}

/* =====================================================================
   VERSION 56 — Mes ventes (tableau de bord), codes promo, avis, clients, reçu de commande
   Tout est calculé avec les vraies commandes : une commande annulée ne compte jamais dans les ventes.
   ===================================================================== */
var VENTES_J=30;
try{ VENTES_J=+localStorage.getItem("pageo-ventes-j")||30; }catch(e){}
var ETATS_V=[["Non confirmée","À confirmer","🕐","#F2A600"],["Confirmée","Confirmées","📦","#257DE0"],["Livrée","Livrées","✅","#008A17"]];
function vMinuit(d){ d=new Date(d); d.setHours(0,0,0,0); return d; }
function vJours(d,n){ d=new Date(d); d.setDate(d.getDate()+n); return d; }
/* La monnaie la plus utilisée ; les autres ne sont jamais additionnées avec */
function vDevise(l){ var n={}, m="FCFA", x=0; l.forEach(function(c){ var d=c.devise||"FCFA"; n[d]=(n[d]||0)+1; if(n[d]>x){ x=n[d]; m=d; } }); return m; }
function vCourt(n){ return n>=1e6?(Math.round(n/1e5)/10).toLocaleString("fr-FR")+" M":n>=10000?nb(n/1000)+" k":nb(n); }
function vTotal(l){ return l.reduce(function(s,c){ return s+(+c.montant||0); },0); }
function vCalcul(jours,page){
  var fin=vJours(vMinuit(new Date()),1), deb=vJours(fin,-jours), avant=vJours(deb,-jours);
  var tout=CONTACTS.filter(function(c){ return c.type==="Commande"&&(!page||c.page===page||c.pageId&&c.pageId===page.id); }), dev=vDevise(tout);
  var entre=function(a,b){ return tout.filter(function(c){ var t=new Date(c.cree); return t>=a&&t<b; }); };
  var per=entre(deb,fin), autres={}; per.forEach(function(c){ if((c.devise||"FCFA")!==dev&&c.statut!=="Annulée"&&+c.montant) autres[c.devise]=(autres[c.devise]||0)+ +c.montant; });
  var bonnes=per.filter(function(c){ return c.statut!=="Annulée"; }), l=bonnes.filter(function(c){ return (c.devise||"FCFA")===dev; }), av=entre(avant,deb).filter(function(c){ return c.statut!=="Annulée"&&(c.devise||"FCFA")===dev; });
  /* une barre par jour, par semaine ou par mois */
  var b=[], d; if(jours<=30) for(d=deb;d<fin;d=vJours(d,1)) b.push({a:d,z:vJours(d,1),t:d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}),c:jours<=7?d.toLocaleDateString("fr-FR",{weekday:"short"}):d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"})});
  else if(jours<=91) for(d=deb;d<fin;d=vJours(d,7)){ var z=vJours(d,7); if(z>fin) z=fin; b.push({a:d,z:z,t:"Du "+dCourte(d)+" au "+dCourte(vJours(z,-1)),c:dCourte(d)}); }
  else { d=new Date(fin.getFullYear(),fin.getMonth()-11,1); for(var i=0;i<12;i++){ var s=new Date(d.getFullYear(),d.getMonth()+1,1); b.push({a:d,z:s,t:d.toLocaleDateString("fr-FR",{month:"long",year:"numeric"}),c:d.toLocaleDateString("fr-FR",{month:"short"})}); d=s; }
    deb=b[0].a; }
  if(jours>91){ per=entre(deb,fin); bonnes=per.filter(function(c){ return c.statut!=="Annulée"; }); l=bonnes.filter(function(c){ return (c.devise||"FCFA")===dev; }); av=[]; }
  b.forEach(function(x){ var m=l.filter(function(c){ var t=new Date(c.cree); return t>=x.a&&t<x.z; }); x.v=vTotal(m); x.n=m.length; });
  /* visites de la même période */
  var vis=0, ps=page?[page]:PAGES.filter(function(p){ return !p.supprimee; }); ps.forEach(function(p){ var s=p.s&&p.s.visites; if(s) JOURS.forEach(function(j,k){ if(j>=deb&&j<fin) vis+=+s[k]||0; }); });
  var pr={}; l.forEach(function(c){ var arts=Array.isArray(c.articles)&&c.articles.length?c.articles.map(function(a){ return [a.nom,(+a.prix||0)*(+a.q||1),+a.q||1]; }):[[c.produit||(c.page&&c.page.titre)||"Produit",+c.montant||0,+c.qte||1]]; arts.forEach(function(a){ var k=String(a[0]).trim()||"Produit"; pr[k]=pr[k]||{n:k,v:0,q:0}; pr[k].v+=a[1]; pr[k].q+=a[2]; }); });
  var liv=l.filter(function(c){ return c.statut==="Livrée"; }), ann=per.filter(function(c){ return c.statut==="Annulée"; }).length, finies=per.filter(function(c){ return c.statut==="Livrée"||c.statut==="Annulée"; }).length, avec=l.filter(function(c){ return +c.montant>0; });
  return {dev:dev,total:vTotal(l),avant:vTotal(av),aAvant:av.length>0,encaisse:vTotal(liv),nb:bonnes.length,panier:avec.length?vTotal(avec)/avec.length:0,annulees:ann,taux:finies?Math.round((finies-ann)/finies*100):null,vis:vis,conv:vis?bonnes.length/vis*100:null,barres:b,autres:autres,
    etats:ETATS_V.map(function(e){ var m=l.filter(function(c){ return c.statut===e[0]; }); return {k:e[0],nom:e[1],ic:e[2],c:e[3],v:vTotal(m),n:m.length}; }),produits:Object.keys(pr).map(function(k){ return pr[k]; }).sort(function(a,b){ return b.v-a.v||b.q-a.q; }).slice(0,5)};
}
/* Graduations rondes : 0, 50 000, 100 000… */
function vHaut(m){ if(m<=0) return 1; var p=Math.pow(10,Math.floor(Math.log10(m/2))), k=m/2/p; return 2*p*(k<=1?1:k<=2?2:k<=2.5?2.5:k<=5?5:10); }
function vGraphe(b,dev){
  var m=vHaut(Math.max.apply(null,b.map(function(x){ return x.v; }))), pas=Math.max(1,Math.ceil(b.length/6)), der=b.length-1;
  return '<div class="ve-g"><div class="ve-ax" aria-hidden="true"><span>'+vCourt(m)+'</span><span>'+vCourt(m/2)+'</span><span>0</span></div><div class="ve-pl"><div class="ve-bs" role="img" aria-label="Ventes de la période, barre par barre. Le détail est dans le tableau plus bas.">'+
    b.map(function(x,i){ return '<button type="button" tabindex="-1" class="ve-b" data-ve="'+i+'"><i style="height:'+(x.v?Math.max(1.5,x.v/m*100):0)+'%"></i></button>'; }).join("")+'</div><div class="ve-x" aria-hidden="true">'+b.map(function(x,i){ return '<span>'+((der-i)%pas===0?esc(x.c):"")+'</span>'; }).join("")+'</div><div class="ve-bulle" hidden></div></div></div>';
}
function panneauVentes(z,page){
  if(!z) return; var v=vCalcul(VENTES_J,page), dev=v.dev, pr=function(n){ return prixAff(n,dev); }, ec=v.aAvant&&v.avant?Math.round((v.total-v.avant)/v.avant*100):null, nomP={7:"7 derniers jours",30:"30 derniers jours",90:"90 derniers jours",365:"12 derniers mois"}[VENTES_J];
  z._v=v; var tot=v.etats.reduce(function(s,e){ return s+e.v; },0), pm=v.produits.length?Math.max.apply(null,v.produits.map(function(p){ return p.v; })):0;
  z.innerHTML='<div class="ve"><div class="ve-h"><h2>'+(page?"Ventes de cette page":"Mes ventes")+'</h2><div class="ve-per" role="group" aria-label="Période">'+[[7,"7 j"],[30,"30 j"],[90,"90 j"],[365,"12 mois"]].map(function(p){ return '<button type="button" data-ve-j="'+p[0]+'" aria-pressed="'+(p[0]===VENTES_J)+'">'+p[1]+'</button>'; }).join("")+'</div></div>'+
    '<div class="ve-t"><div class="ve-ca"><span>Chiffre d’affaires</span><strong>'+pr(v.total)+'</strong><p>'+(ec===null?nomP:'<em class="'+(ec>0?"h":ec<0?"b":"")+'">'+(ec>0?"↑ +":ec<0?"↓ ":"")+ec+' %</em> par rapport aux '+VENTES_J+' jours d’avant')+'</p>'+Object.keys(v.autres).map(function(k){ return '<p>+ '+prixAff(v.autres[k],k)+'</p>'; }).join("")+'</div>'+
      '<div class="ve-en"><span>💵 Déjà encaissé (livré)</span><b>'+pr(v.encaisse)+'</b><small>'+(v.total?Math.round(v.encaisse/v.total*100)+" % du chiffre d’affaires":"Aucune livraison pour le moment")+'</small></div></div>'+
    '<div class="ve-k">'+[["Commandes",nb(v.nb),v.annulees?v.annulees+" annulée"+(v.annulees>1?"s":"")+" en plus":"aucune annulée"],["Panier moyen",v.panier?pr(v.panier):"—","par commande"],["Commandes livrées",v.taux===null?"—":v.taux+" %",v.taux===null?"après tes premières livraisons":"des commandes terminées"],["Visiteurs qui commandent",v.conv===null?"—":(Math.round(v.conv*10)/10).toLocaleString("fr-FR")+" %",nb(v.vis)+" visite"+(v.vis>1?"s":"")]].map(function(k){ return '<div><span>'+k[0]+'</span><b>'+k[1]+'</b><small>'+k[2]+'</small></div>'; }).join("")+'</div>'+
    (v.nb?'<div class="ve-c">'+vGraphe(v.barres,dev)+'</div><div class="ve-2"><div><h3>Où en sont tes commandes</h3>'+(tot?'<div class="ve-seg" role="img" aria-label="'+esc(v.etats.map(function(e){ return e.nom+" : "+pr(e.v); }).join(", "))+'">'+v.etats.filter(function(e){ return e.v; }).map(function(e){ return '<i style="flex:'+e.v+' 1 0;background:'+e.c+'"></i>'; }).join("")+'</div>':'')+
        v.etats.map(function(e){ return '<a href="#commandes" class="ve-e" data-ve-etat="'+e.k+'"><i style="background:'+e.c+'"></i><span>'+e.ic+" "+e.nom+' <small>'+e.n+'</small></span><b>'+pr(e.v)+'</b></a>'; }).join("")+'</div>'+
      '<div><h3>Ce qui se vend le mieux</h3>'+v.produits.map(function(p){ return '<div class="ve-p"><span>'+esc(p.n)+' <small>'+nb(p.q)+' vendu'+(p.q>1?"s":"")+'</small></span><b>'+pr(p.v)+'</b><i><u style="width:'+(pm?p.v/pm*100:0)+'%"></u></i></div>'; }).join("")+'</div></div>'+
      '<details class="ve-tab"><summary>Voir les chiffres en tableau</summary><div class="tz"><table class="table"><thead><tr><th>Période</th><th>Commandes</th><th>Ventes</th></tr></thead><tbody>'+v.barres.slice().reverse().filter(function(x){ return x.n; }).map(function(x){ return '<tr><td>'+esc(x.t)+'</td><td>'+x.n+'</td><td>'+pr(x.v)+'</td></tr>'; }).join("")+'</tbody></table></div></details>'
      :'<div class="ve-vide"><b>Pas encore de vente sur cette période</b><p>Partage le lien de ta boutique ou de tes pages : chaque commande s’affichera ici.</p></div>')+'</div>';
}
function rendreVentes(){ if(location.hash==="#tableau"||location.hash==="") panneauVentes($("ventes-tb")); else if(location.hash==="#detail"&&PAGES[pageCourante]&&PAGES[pageCourante].type!=="inscription") panneauVentes($("ventes-d"),PAGES[pageCourante]); }
var _tbV56=tableau; tableau=function(){ var r=_tbV56.apply(this,arguments); panneauVentes($("ventes-tb")); return r; };
var _dtV56=detail; detail=function(i){ var r=_dtV56.apply(this,arguments), s=$("s-detail"), z=$("ventes-d"), p=PAGES[i]; if(!z){ z=document.createElement("div"); z.id="ventes-d"; var ch=$("d-chiffres")||s.querySelector(".chiffres"); if(ch) ch.parentNode.insertBefore(z,ch); else s.appendChild(z); } z.innerHTML=""; if(p&&p.type!=="inscription") panneauVentes(z,p); return r; };
document.addEventListener("click",function(e){ if(!e.target.closest) return; var b=e.target.closest("[data-ve-j]"); if(b){ VENTES_J=+b.dataset.veJ; try{ localStorage.setItem("pageo-ventes-j",VENTES_J); }catch(x){} return rendreVentes(); }
  b=e.target.closest("[data-ve-etat]"); if(b){ filtreCmd=b.dataset.veEtat; if(typeof PERIODE_CMD!=="undefined") PERIODE_CMD="tout"; } });
/* Bulle : montant et nombre de commandes de la barre touchée */
function vBulle(e){ var b=e.target.closest&&e.target.closest("[data-ve]"); [].forEach.call(document.querySelectorAll(".ve-bulle"),function(x){ if(!b||!x.parentNode.contains(b)) x.hidden=true; }); [].forEach.call(document.querySelectorAll(".ve-b.on"),function(x){ x.classList.remove("on"); }); if(!b) return;
  var pl=b.closest(".ve-pl"), z=pl.querySelector(".ve-bulle"), x=b.closest(".ve").parentNode._v, t=x.barres[+b.dataset.ve]; b.classList.add("on"); z.innerHTML='<b>'+prixAff(t.v,x.dev)+'</b><span>'+esc(t.t)+'</span><span>'+t.n+' commande'+(t.n>1?"s":"")+'</span>'; z.hidden=false;
  var g=b.offsetLeft+b.offsetWidth/2, l=z.offsetWidth; z.style.left=Math.max(0,Math.min(pl.offsetWidth-l,g-l/2))+"px"; }
document.addEventListener("pointerover",vBulle); document.addEventListener("pointerdown",vBulle);

/* ---------- Écran Commandes : le nombre ET l'argent de chaque étape ---------- */
var _cmdV56=commandes; commandes=function(){ var r=_cmdV56.apply(this,arguments), z=$("cmd-chiffres"); if(!z) return r;
  var per=CONTACTS.filter(typeof dansPeriode==="function"?dansPeriode:function(){ return true; }), cmd=per.filter(function(c){ return c.type==="Commande"; }), dev=vDevise(cmd), ins=per.length-cmd.length;
  z.className="ve-cmd"; z.innerHTML=[["","Total des ventes","💰",cmd.filter(function(c){ return c.statut!=="Annulée"; })]].concat(ETATS_V.map(function(e){ return [e[0],e[1],e[2],cmd.filter(function(c){ return c.statut===e[0]; }),e[3]]; })).map(function(x,i){ return '<div'+(i?' style="--c:'+x[4]+'"':' class="t"')+'><span>'+x[2]+" "+x[1]+'</span><b>'+prixAff(vTotal(x[3].filter(function(c){ return (c.devise||"FCFA")===dev; })),dev)+'</b><small>'+x[3].length+' commande'+(x[3].length>1?"s":"")+'</small></div>'; }).join("")+(ins?'<div style="--c:#6A4CE2"><span>👥 Inscrits</span><b>'+nb(ins)+'</b><small>sur la période</small></div>':'');
  return r; };

/* ---------- Reçu de commande : à imprimer, à garder en PDF ou à envoyer ---------- */
function recuHTML(c){ var p=PAGES.filter(function(x){ return x.id===c.pageId; })[0]||c.page||{}, b=p.type==="boutique"?bqReglages(p.contenu):{}, l=Array.isArray(c.articles)&&c.articles.length?c.articles:[{nom:c.produit||p.titre||"Commande",q:+c.qte||1,prix:(+c.montant||0)/(+c.qte||1),o:""}], st=l.reduce(function(s,a){ return s+a.prix*a.q; },0), P=function(n){ return prixAff(n,c.devise); };
  return '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Reçu '+esc(c.reference||String(c.id||"").slice(0,8).toUpperCase())+'</title><style>body{font:15px/1.5 system-ui,sans-serif;color:#15112E;max-width:640px;margin:24px auto;padding:0 16px}h1{font-size:22px;margin:0}header{display:flex;justify-content:space-between;gap:16px;border-bottom:2px solid '+bqCouleur(b.couleur)+';padding-bottom:14px}header img{height:54px;border-radius:10px}table{width:100%;border-collapse:collapse;margin:18px 0}td,th{padding:9px 4px;border-bottom:1px solid #ddd;text-align:left}td:last-child,th:last-child{text-align:right;white-space:nowrap}.g{font-size:18px;font-weight:700}small{color:#555}</style></head><body><header><div>'+(b.logo?'<img src="'+esc(b.logo)+'" alt=""><br>':'')+'<h1>'+esc(p.type==="boutique"?p.titre:(USER.prenom+" "+USER.nom).trim())+'</h1><small>'+esc([b.adresse,b.numero||USER.recep||USER.tel].filter(Boolean).join(" · "))+'</small></div><div style="text-align:right"><b>Reçu de commande</b><br>N° '+esc(c.reference||String(c.id||"").slice(0,8).toUpperCase())+'<br><small>'+new Date(c.cree).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"})+'</small></div></header><p><b>'+esc(c.nom)+'</b><br>'+esc(c.tel)+'<br>'+esc([c.ville,c.zone,c.adresse].filter(Boolean).join(", "))+'</p><table><tr><th>Article</th><th>Quantité</th><th>Montant</th></tr>'+
    l.map(function(a){ return '<tr><td>'+esc(a.nom)+(a.o?'<br><small>'+esc(a.o)+'</small>':'')+'</td><td>'+(+a.q||1)+' × '+P(a.prix)+'</td><td>'+P(a.prix*a.q)+'</td></tr>'; }).join("")+(+c.remise?'<tr><td colspan="2">Code '+esc(c.codePromo)+'</td><td>− '+P(c.remise)+'</td></tr>':'')+(c.articles?'<tr><td colspan="2">Livraison</td><td>'+(c.livraison==null?"À confirmer":c.livraison?P(c.livraison):"Gratuite")+'</td></tr>':'')+'<tr class="g"><td colspan="2">Total</td><td>'+P(+c.montant||st)+'</td></tr></table><p>Statut : <b>'+esc(c.statut||"")+'</b>. Paiement à la livraison.</p></body></html>'; }
function imprimerRecu(c){ var f=$("recu-f"); if(f) f.remove(); f=document.createElement("iframe"); f.id="recu-f"; f.style.cssText="position:fixed;left:-9999px;width:800px;height:900px"; f.srcdoc=recuHTML(c); f.onload=function(){ setTimeout(function(){ f.contentWindow.focus(); f.contentWindow.print(); },250); }; document.body.appendChild(f); }
var _fcV56=ficheCommande; ficheCommande=function(i){ var r=_fcV56.apply(this,arguments), c=CONTACTS[i], dl=document.querySelector("#modale-c .fiche"); if(c&&dl&&c.type==="Commande") dl.insertAdjacentHTML("afterend",'<button type="button" class="btn btn-sec btn-pe" data-recu="'+i+'">🧾 Reçu (imprimer ou PDF)</button>'); return r; };
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-recu]"); if(b&&CONTACTS[+b.dataset.recu]) imprimerRecu(CONTACTS[+b.dataset.recu]); });

/* =====================================================================
   BOUTIQUE : codes promo, avis, clients
   ===================================================================== */
async function bqLireTable(z,table,rendu){ z.innerHTML='<p class="aide">Chargement…</p>'; try{ var l=lignesOuErreurBq(await window.Pageo.sb.from(table).select("*").eq("proprietaire",USER.id).order("cree_le",{ascending:false})); if(document.body.contains(z)&&z.dataset.t===table) rendu(l); }catch(e){ if(document.body.contains(z)&&z.dataset.t===table) z.innerHTML='<div class="alerte err">'+esc(bqErreur(e))+'</div><button class="btn btn-sec" data-bq-ong="'+BQ.onglet+'">🔄 Réessayer</button>'; } }
function bqCodes(p,r){
  $("bq-corps").innerHTML='<form id="bq-code-f" class="carte" novalidate><h3>Créer un code promo</h3><p class="aide">Le client l’écrit au moment de commander. La réduction se calcule toute seule.</p><div class="r2"><div class="champ"><label for="cp-code">Code</label><input id="cp-code" maxlength="20" autocapitalize="characters" placeholder="NOEL"></div><div class="champ"><label for="cp-type">Réduction</label><div class="bqv-media"><input id="cp-val" inputmode="numeric" placeholder="10" aria-label="Valeur"><select id="cp-type" aria-label="Type"><option value="pourcent">%</option><option value="montant">'+esc(r.monnaie)+'</option></select></div></div></div>'+
    '<div class="r2"><div class="champ"><label for="cp-min">À partir de (achat)</label><input id="cp-min" inputmode="numeric" placeholder="Facultatif"></div><div class="champ"><label for="cp-lim">Nombre d’utilisations</label><input id="cp-lim" inputmode="numeric" placeholder="Vide = sans limite"></div></div><div class="champ"><label for="cp-exp">Dernier jour</label><input id="cp-exp" type="date"></div><div class="alerte err" id="cp-err" role="alert" hidden></div><button class="btn btn-pri">Créer le code</button></form><div id="bq-liste" data-t="codes_promo"></div>';
  bqLireTable($("bq-liste"),"codes_promo",function(l){ $("bq-liste").innerHTML=l.length?l.map(function(k){ var fini=k.expire_le&&k.expire_le<iso(new Date()), plein=k.limite&&k.utilise>=k.limite; return '<div class="carte bqv-ligne"><div><b class="bqv-cd">'+esc(k.code)+'</b> <span class="puce '+(!k.actif||fini||plein?"p-al":"p-ok")+'">'+(fini?"Terminé":plein?"Épuisé":k.actif?"Actif":"En pause")+'</span><small>− '+(k.type==="pourcent"?nb(k.valeur)+" %":prixAff(k.valeur,r.monnaie))+(+k.minimum?" dès "+prixAff(k.minimum,r.monnaie):"")+" · utilisé "+k.utilise+(k.limite?" / "+k.limite:"")+" fois"+(k.expire_le?" · jusqu’au "+dCourte(new Date(k.expire_le+"T12:00")):"")+'</small></div><button class="btn btn-sec btn-pe" data-cp-on="'+k.id+'" data-v="'+(k.actif?"":"1")+'">'+(k.actif?"Mettre en pause":"Activer")+'</button><button class="btn-lien bqv-sup" data-cp-sup="'+k.id+'">Supprimer</button></div>'; }).join(""):'<p class="aide" style="padding:8px 4px">Aucun code pour le moment.</p>'; });
}
function bqAvis(){
  $("bq-corps").innerHTML='<div class="carte"><h3>Avis de tes clients</h3><p class="aide">Un client peut noter un produit seulement après sa livraison, dans « Suivre ma commande ». Tu choisis de l’afficher ou non, mais tu ne peux pas changer sa note.</p></div><div id="bq-liste" data-t="avis"></div>';
  var nom={}; (BQ.produits||[]).forEach(function(x){ nom[x.id]=x.nom; });
  bqLireTable($("bq-liste"),"avis",function(l){ $("bq-liste").innerHTML=l.length?l.map(function(a){ return '<div class="carte bqv-ligne"><div><b>'+esc(a.nom)+'</b> '+bqEtoiles(a.note)+'<small>'+esc(nom[a.produit_id]||"Produit")+" · "+dCourte(new Date(a.cree_le))+'</small>'+(a.texte?'<p>'+esc(a.texte)+'</p>':'')+'</div><button class="btn '+(a.visible?"btn-sec":"btn-pri")+' btn-pe" data-av-on="'+a.id+'" data-v="'+(a.visible?"":"1")+'">'+(a.visible?"Cacher":"Afficher")+'</button><button class="btn-lien bqv-sup" data-av-sup="'+a.id+'">Supprimer</button></div>'; }).join(""):'<div class="carte bqv-vide"><b>Aucun avis pour le moment</b><p class="aide">Quand une commande passe à « Livrée », invite le client à la suivre et à donner son avis.</p></div>'; });
}
function bqClients(p,r){ var m={}, dev=vDevise(CONTACTS.filter(function(c){ return c.type==="Commande"; }));
  CONTACTS.forEach(function(c){ if(c.type!=="Commande"||c.statut==="Annulée") return; var k=String(c.tel||"").replace(/\D/g,"").slice(-8); if(k.length<6) return; var x=m[k]=m[k]||{nom:c.nom,tel:c.tel,ville:c.ville,n:0,v:0,le:c.cree}; x.n++; if((c.devise||"FCFA")===dev) x.v+=+c.montant||0; if(c.cree>x.le){ x.le=c.cree; x.nom=c.nom; x.ville=c.ville||x.ville; } });
  var l=Object.keys(m).map(function(k){ return m[k]; }).sort(function(a,b){ return b.v-a.v; }), fid=l.filter(function(x){ return x.n>1; }).length;
  $("bq-corps").innerHTML=l.length?'<div class="ve-cmd"><div class="t"><span>👥 Clients</span><b>'+nb(l.length)+'</b><small>boutique et pages</small></div><div style="--c:#008A17"><span>🔁 Ont racheté</span><b>'+nb(fid)+'</b><small>'+Math.round(fid/l.length*100)+' % des clients</small></div></div>'+l.slice(0,200).map(function(x){ return '<div class="carte bqv-ligne"><div><b>'+esc(x.nom)+'</b>'+(x.n>1?' <span class="puce p-ok">Fidèle</span>':'')+'<small>'+esc([x.ville,x.tel].filter(Boolean).join(" · "))+'</small><small>'+x.n+' commande'+(x.n>1?"s":"")+' · '+prixAff(x.v,dev)+'</small></div><a class="btn btn-ver btn-pe" target="_blank" rel="noopener" href="https://wa.me/'+String(x.tel).replace(/\D/g,"")+'">WhatsApp</a></div>'; }).join("")
    :'<div class="carte bqv-vide"><b>Tes clients apparaîtront ici</b><p class="aide">Après leur première commande, avec le total de leurs achats.</p></div>'; }
document.addEventListener("submit",async function(e){ if(e.target.id!=="bq-code-f") return; e.preventDefault(); var c=$("cp-code").value.trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g,""), v=bqEntier($("cp-val").value), t=$("cp-type").value, er=function(x){ bqMsg("cp-err",x); };
  if(!/^[A-Z0-9]{3,20}$/.test(c)) return er("Le code : 3 à 20 lettres ou chiffres, sans espace."); if(!v) return er("Écris la réduction en chiffres."); if(t==="pourcent"&&v>100) return er("Le pourcentage ne peut pas dépasser 100.");
  var bt=e.target.querySelector("button.btn-pri"); bt.disabled=true; try{ lignesOuErreurBq(await window.Pageo.sb.from("codes_promo").insert({code:c,type:t,valeur:v,minimum:bqEntier($("cp-min").value)||0,limite:bqEntier($("cp-lim").value)||null,expire_le:$("cp-exp").value||null})); toast("Code "+c+" créé ✅"); bqRendre(); }catch(x){ er(bqErreur(x)); bt.disabled=false; } });
document.addEventListener("click",async function(e){ if(!e.target.closest) return; var b=e.target.closest("[data-cp-on],[data-av-on],[data-cp-sup],[data-av-sup]"); if(!b) return; var d=b.dataset, t=d.cpOn||d.cpSup?"codes_promo":"avis", id=d.cpOn||d.cpSup||d.avOn||d.avSup, q=window.Pageo.sb.from(t);
  if((d.cpSup||d.avSup)&&!confirm(d.cpSup?"Supprimer ce code promo ?":"Supprimer cet avis ?")) return; b.disabled=true;
  try{ lignesOuErreurBq(await (d.cpSup||d.avSup?q.delete().eq("id",id):q.update(t==="avis"?{visible:!!d.v}:{actif:!!d.v}).eq("id",id))); bqRendre(); }catch(x){ b.disabled=false; toast(bqErreur(x)); } });

/* =====================================================================
   VERSION 56 — Mon stockage : photos, vidéos, factures, voix
   Envoi par morceaux de 5 Mo vers Cloudflare R2 (functions/api/stockage.js). Chaque fichier a un lien à coller partout.
   ===================================================================== */
var ST={l:null,m:null,pret:null,erreur:"",cat:"",envois:[],choix:null};
var ST_CATS={temoignage:"💬 Témoignages",produit:"🛍️ Produits",facture:"🧾 Factures",voix:"🎙️ Voix",autre:"📁 Autres"};
var ST_TYPES="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/3gpp,video/webm,audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,audio/aac,audio/wav,application/pdf";
function stLien(f){ return location.origin+"/media/"+f.cle; }
function stTaille(n){ return n>=1073741824?(n/1073741824).toLocaleString("fr-FR",{maximumFractionDigits:1})+" Go":n>=1048576?(n/1048576).toLocaleString("fr-FR",{maximumFractionDigits:1})+" Mo":Math.max(1,Math.round(n/1024))+" Ko"; }
function stGenre(t){ return /^image/.test(t)?"photo":/^video/.test(t)?"video":/^audio/.test(t)?"voix":"pdf"; }
function stErreur(e){ var m=String(e&&(e.message||e)||"");
  if(/STOCKAGE_PLEIN/.test(m)) return "Il n’y a plus assez de place. Supprime des fichiers, ou ajoute de la place dans « Mon stockage »."; if(/FICHIER_TROP_GROS/.test(m)) return "Ce fichier est trop gros. Maximum : "+(ST.m?stTaille(ST.m.fichier):"200 Mo")+".";
  if(/TYPE_REFUSE/.test(m)) return "Ce type de fichier n’est pas accepté. Choisis une photo, une vidéo, un son ou un PDF."; if(/STOCKAGE_PAS_ACTIVE/.test(m)) return "Le stockage n’est pas encore activé."; if(/CONNEXION/.test(m)) return "Reconnecte-toi, puis réessaie."; if(/RESEAU/.test(m)) return "Internet a coupé. Touche « Reprendre » : l’envoi continue où il s’est arrêté.";
  if(/ANNULE/.test(m)) return ""; return bqErreur(e); }
async function stCharger(){
  try{ var sb=window.Pageo.sb, x=await Promise.all([sb.from("fichiers").select("*").eq("proprietaire",USER.id).eq("statut","pret").order("cree_le",{ascending:false}),sb.rpc("mon_stockage"),fetch("/api/stockage").then(function(r){ return r.json(); }).catch(function(){ return null; })]);
    ST.l=lignesOuErreurBq(x[0]); ST.q=ST.l.filter(function(f){ return f.parent; }); ST.l=ST.l.filter(function(f){ return !f.parent; }); if(x[1].error) throw x[1].error; ST.m=x[1].data; ST.pret=x[2]?!!x[2].pret:false; ST.erreur=""; }
  catch(e){ ST.erreur=stErreur(e); }
  stRendre(); if(ST.choix) stModale(); }
function ecranStockage(){ stRendre(); stCharger(); }
function stJauge(){ if(!ST.m) return ""; var p=Math.min(100,ST.m.utilise/ST.m.maxi*100); return '<div class="st-j"><div><b>'+stTaille(ST.m.utilise||0).replace("1 Ko",ST.m.utilise?"1 Ko":"0 Mo")+'</b> utilisés sur '+stTaille(ST.m.maxi)+(stPacks().length?' · <button type="button" class="btn-lien" data-st-plus>Ajouter de la place</button>':USER.plan==="premium"?"":' · <a href="#abonnement">Plus de place avec Premium</a>')+'</div><i role="meter" aria-label="Place utilisée" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(p)+'"><u style="width:'+p+'%;'+(p>90?"background:#BE185D":p>75?"background:#B45309":"")+'"></u></i></div>'; }
function stPacks(){ var l=[]; try{ l=JSON.parse(REGLAGES.packsSt||"[]"); }catch(e){} return (Array.isArray(l)?l:[]).filter(function(p){ return p&&+p.go>0&&/^https:\/\//i.test(p.lien||""); }); }
function stVente(){ var pk=stPacks(), ac=(ST.m&&ST.m.achats)||[]; if(!pk.length&&!ac.length) return ""; return '<div id="st-vente"><h2 class="st-h">Ajouter de la place</h2>'+(ac.length?'<div class="carte">'+ac.map(function(a){ return '<div class="bqv-ligne"><div><b>+ '+stTaille(a.mo*1048576)+'</b><small>'+esc(a.motif||"")+'</small></div><span class="aide">'+(a.fin?"Jusqu’au "+dateFr(new Date(a.fin).getTime()):"Sans date de fin")+'</span></div>'; }).join("")+'</div>':'')+
  (pk.length?'<div class="rob-pk">'+pk.map(function(p){ return '<div class="carte"><b>'+esc(p.nom||"Place en plus")+'</b><strong>'+nb(p.go)+' Go</strong><span class="aide">'+(+p.jours?"pendant "+nb(p.jours)+" jours":"sans date de fin")+'</span><p>'+(+p.prix?prixAff(+p.prix,"FCFA"):"")+'</p><a class="btn btn-grad" target="_blank" rel="noopener" href="'+esc(p.lien)+'">Acheter</a></div>'; }).join("")+'</div><p class="aide">Paie avec le même e-mail que ton compte Pagéo ('+esc(USER.email)+') : la place s’ajoute toute seule. À la fin, tes fichiers restent, mais tu ne peux plus en ajouter tant que tu dépasses.</p>':'')+'</div>'; }
function stBouton(){ return ST.pret===false?'<div class="alerte warn">Le stockage n’est pas encore activé.'+(USER.admin?' Suis l’étape « Stockage » du guide : crée le compartiment R2 et la liaison <b>FICHIERS</b> dans Cloudflare.':' En attendant, colle un lien YouTube, TikTok ou Facebook dans ta boutique.')+'</div>':'<label class="btn btn-grad st-aj">+ Ajouter des fichiers<input type="file" multiple hidden data-st-f accept="'+ST_TYPES+'"></label>'; }
function stEnvois(){ return ST.envois.map(function(e){ return '<div class="carte st-e"><div><b>'+esc(e.nom)+'</b><small>'+(e.erreur?esc(e.erreur):e.conv?esc(e.etat):e.pc<100?"Envoi… "+Math.floor(e.pc)+" %"+(e.f.size>20971520?" · "+stTaille(e.f.size*e.pc/100)+" sur "+stTaille(e.f.size)+". Garde cette page ouverte.":""):"Vérification…")+'</small><i><u style="width:'+e.pc+'%"></u></i></div>'+(e.erreur?'<button type="button" class="btn btn-pri btn-pe" data-st-rep="'+e.k+'">Reprendre</button>':'')+'<button type="button" class="btn-lien" data-st-ann="'+e.k+'">Annuler</button></div>'; }).join(""); }
function stApercu(f){ var g=stGenre(f.type), u=esc(stLien(f)); return g==="photo"?'<img src="'+u+'" alt="" loading="lazy">':g==="video"?'<video src="'+u+'#t=0.1" preload="metadata" muted playsinline></video><i>▶</i>':'<span>'+(g==="voix"?"🎙️":"🧾")+'</span>'; }
function stRendre(){ var z=$("st-zone"); if(!z||location.hash!=="#stockage") return; if(ST.erreur&&!ST.l){ z.innerHTML='<div class="alerte err">'+esc(ST.erreur)+'</div><button class="btn btn-sec" data-st-re>🔄 Réessayer</button>'; return; } if(!ST.l){ z.innerHTML='<p class="aide">Chargement de tes fichiers…</p>'; return; }
  var l=ST.l.filter(function(f){ return !ST.cat||f.categorie===ST.cat; });
  z.innerHTML='<div class="carte">'+stJauge()+stBouton()+'<p class="aide">Photos, vidéos, sons et PDF, jusqu’à '+stTaille(ST.m.fichier)+' par fichier. Toute personne qui a le lien peut ouvrir le fichier : n’y mets pas de document secret.</p><label class="case"><input type="checkbox" id="st-auto"'+(stAuto()?" checked":"")+'> Préparer aussi mes vidéos en 360p, 480p et 720p, pour les connexions faibles</label></div><div id="st-envois">'+stEnvois()+'</div><div class="onglets bqv-ong">'+[["","Tout"]].concat(Object.keys(ST_CATS).map(function(k){ return [k,ST_CATS[k]]; })).map(function(o){ return '<button data-st-cat="'+o[0]+'" aria-pressed="'+(o[0]===ST.cat)+'">'+o[1]+'</button>'; }).join("")+'</div>'+
    (l.length?'<div class="st-l">'+l.map(function(f){ return '<div class="carte st-f"><a class="st-v" href="'+esc(stLien(f))+'" target="_blank" rel="noopener" aria-label="Ouvrir '+esc(f.nom)+'">'+stApercu(f)+'</a><b title="'+esc(f.nom)+'">'+esc(f.nom)+'</b><small>'+stTaille(f.taille)+" · "+dCourte(new Date(f.cree_le))+'</small><select data-st-range="'+f.id+'" aria-label="Dossier">'+Object.keys(ST_CATS).map(function(k){ return '<option value="'+k+'"'+(k===f.categorie?" selected":"")+'>'+ST_CATS[k]+'</option>'; }).join("")+'</select><label class="case st-r"><input type="checkbox" data-st-robot="'+f.id+'"'+(f.robot?" checked":"")+'> 🤖 L’agent peut l’envoyer</label><div><button class="btn btn-pri btn-pe" data-bq-copier="'+esc(stLien(f))+'">Copier le lien</button>'+(stGenre(f.type)==="video"?'<button class="btn btn-sec btn-pe" data-bq-copier="'+esc(stLecteur(f))+'" title="À ouvrir ou à intégrer dans ta formation : la qualité s’adapte à Internet">Lien du lecteur</button>'+(stQual(f).length?'<span class="st-qs">'+stQual(f).join("p · ")+'p</span>':'<button class="btn-lien" data-st-q="'+f.id+'">Créer les qualités</button>'):'')+'<button class="btn-lien bqv-sup" data-st-sup="'+f.id+'" aria-label="Supprimer '+esc(f.nom)+'">🗑</button></div></div>'; }).join("")+'</div>':'<div class="carte bqv-vide"><b>Aucun fichier ici</b><p class="aide">Ajoute une vidéo de témoignage : tu pourras la mettre dans ta boutique en un toucher.</p></div>')+stVente(); }
function stAuto(){ return lsG("pageo-qualites")!=="non"; }
function stMajEnvois(){ ["st-envois","st-envois-m"].forEach(function(i){ var z=$(i); if(z) z.innerHTML=stEnvois(); }); }

/* ---------- Envoi ---------- */
async function stJeton(){ var s=(await window.Pageo.sb.auth.getSession()).data.session; if(!s) throw new Error("CONNEXION"); return "Bearer "+s.access_token; }
async function stApi(q,o){ o=o||{}; o.headers=Object.assign({authorization:await stJeton()},o.headers||{}); var r; try{ r=await fetch("/api/stockage"+q,o); }catch(e){ throw new Error("RESEAU"); } var j=await r.json().catch(function(){ return {}; }); if(!r.ok||j.erreur) throw new Error(j.erreur||(r.status>=500?"RESEAU":"SERVEUR")); return j; }
function stMorceau(q,b,jeton,e,vu){ return new Promise(function(ok,non){ var x=new XMLHttpRequest(); e.x=x; x.open("PUT","/api/stockage"+q); x.setRequestHeader("authorization",jeton); x.timeout=180000; x.upload.onprogress=function(p){ vu(p.loaded); }; x.onload=function(){ var j={}; try{ j=JSON.parse(x.responseText); }catch(_){} if(x.status===200&&j.etag) ok(j); else non(new Error(x.status===401?"CONNEXION":j.erreur||"RESEAU")); }; x.onerror=x.ontimeout=function(){ non(new Error("RESEAU")); }; x.onabort=function(){ non(new Error("ANNULE")); }; x.send(b); }); }
/* Gros fichiers : l'avancement est gardé sur l'appareil. Page fermée par erreur → on rechoisit la même vidéo et l'envoi continue. */
function stSuivi(){ var o={}; try{ o=JSON.parse(localStorage.getItem("pageo-envois-"+USER.id)||"{}"); }catch(x){} Object.keys(o).forEach(function(k){ if(Date.now()-o[k].t>72e6) delete o[k]; }); return o; }
function stSigne(e){ return e.f.size>20971520&&e.f.name?[e.f.name,e.f.size,e.f.lastModified].join("|"):""; }
function stNoter(e,fini){ var s=stSigne(e); if(!s) return; var o=stSuivi(); if(fini) delete o[s]; else o[s]={d:e.d,p:e.parts,t:o[s]?o[s].t:Date.now()}; try{ localStorage.setItem("pageo-envois-"+USER.id,JSON.stringify(o)); }catch(x){} }
/* L'écran ne se met pas en veille pendant un envoi */
var _stEcran=null; async function stVeille(){ var actif=ST.envois.some(function(x){ return !x.erreur; }); try{ if(actif&&!_stEcran&&navigator.wakeLock&&!document.hidden){ _stEcran=await navigator.wakeLock.request("screen"); _stEcran.addEventListener("release",function(){ _stEcran=null; }); } else if(!actif&&_stEcran) await _stEcran.release(); }catch(x){} }
document.addEventListener("visibilitychange",stVeille);
function stRelancer(){ ST.envois.forEach(function(x){ if(x.reseau&&x.erreur&&!x.fin) stEnvoyer(x); }); }
window.addEventListener("online",stRelancer); setInterval(function(){ if(navigator.onLine!==false) stRelancer(); },20000);
async function stEnvoyer(e){
  e.reseau=false; if(!e.d){ var gs=stSuivi()[stSigne(e)]; if(gs){ e.d=gs.d; e.parts=gs.p; e.repris=true; } }
  e.erreur=""; stMajEnvois(); stVeille(); var dernier=0;
  try{
    if(!e.d){ e.d=await stApi("?action=debut",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(Object.assign({nom:e.nom,type:e.type,taille:e.f.size,categorie:e.cat},e.plus||{}))}); e.parts=[]; }
    var n=Math.ceil(e.f.size/e.d.part);
    while(e.parts.length<n){ var i=e.parts.length+1, b=e.f.slice((i-1)*e.d.part,i*e.d.part), r=null;
      for(var k=0;!r;k++){ if(e.fin) throw new Error("ANNULE"); try{ r=await stMorceau("?action=part&id="+e.d.id+"&envoi="+encodeURIComponent(e.d.envoi)+"&n="+i,b,await stJeton(),e,function(o){ e.pc=Math.min(99.9,((i-1)*e.d.part+o)/e.f.size*100); if(Date.now()-dernier>250){ dernier=Date.now(); stMajEnvois(); } }); }catch(x){ if(/ANNULE|INTROUVABLE|MORCEAU/.test(x.message)||k>=4) throw x; await new Promise(function(z){ setTimeout(z,1000*(k+1)); }); } }
      e.parts.push(r); e.repris=false; stNoter(e); }
    e.pc=100; stMajEnvois(); var fi=await stApi("?action=fin&id="+e.d.id,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({envoi:e.d.envoi,parts:e.parts})});
    stNoter(e,true); ST.envois=ST.envois.filter(function(x){ return x!==e; }); stVeille(); if(e.plus){ stMajEnvois(); return fi; } toast("Fichier ajouté ✅"); await stCharger(); if(/^video/.test(e.type)&&stAuto()) ST.file=(ST.file||Promise.resolve()).then(function(){ return stQualites(e.d.id,fi.cle,e.nom,e.f); }); return fi;
  }catch(x){ if(e.fin) return; stVeille();
    if(e.repris&&/INTROUVABLE|MORCEAU|SERVEUR/.test(x.message)){ stNoter(e,true); e.d=null; e.repris=false; return stEnvoyer(e); } /* ancien envoi trop vieux : on recommence */
    if(/INCOMPLET|INTROUVABLE/.test(x.message)){ stNoter(e,true); e.d=null; }
    e.reseau=/RESEAU/.test(x.message); e.erreur=stErreur(x)||"L’envoi s’est arrêté."; if(/PLEIN|TROP_GROS|TYPE_REFUSE|PAS_ACTIVE/.test(x.message)) e.d=null; stMajEnvois(); }
}
/* Certaines vidéos d'iPhone (format HEVC) ne se lisent pas sur beaucoup de téléphones Android : on prévient */
async function stHevc(f){ if(!/^video/.test(f.type)) return false; try{ var t=await new Blob([f.slice(0,2097152),f.slice(Math.max(0,f.size-2097152))]).arrayBuffer(); return /hvc1|hev1/.test(new TextDecoder("latin1").decode(t)); }catch(e){ return false; } }
async function stAjouter(fs){ for(var i=0;i<fs.length;i++){ var f=fs[i], nom=f.name.replace(/\.[^.]+$/,"").slice(0,120), g=stGenre(f.type), ty={"audio/x-m4a":"audio/mp4","audio/mp3":"audio/mpeg","audio/x-wav":"audio/wav"}[f.type]||f.type;
    if(await stHevc(f)) toast("⚠️ Vidéo iPhone « haute efficacité » : certains Android ne la liront pas. Dans Réglages → Appareil photo → Formats, choisis « Le plus compatible ».");
    if(/^image\/(jpeg|png|webp)$/.test(ty)&&f.size>400000) try{ var b=await (await fetch(await compresser(await bqLireFichier(f),1600))).blob(); if(b.size<f.size&&ST_TYPES.indexOf(b.type)>=0){ f=b; ty=b.type; } }catch(x){}
    var e={k:Date.now()+"-"+i,f:f,nom:nom,type:ty,cat:ST.cat||(g==="voix"?"voix":g==="pdf"?"facture":ST.choix?"temoignage":"autre"),pc:0}; ST.envois.push(e); await stEnvoyer(e); } }
window.addEventListener("beforeunload",function(e){ if(ST.envois.some(function(x){ return !x.erreur; })){ e.preventDefault(); e.returnValue=""; } });

/* ---------- Choisir un fichier depuis la boutique ou l’agent ---------- */
function stModale(){ var c=ST.choix, l=(ST.l||[]).filter(function(f){ var g=stGenre(f.type); return c.type==="video"?g==="video":c.type==="photo-video"?g==="video"||g==="photo":true; });
  ouvrirModale('<h2 style="font-size:20px">Mon stockage</h2>'+(ST.erreur?'<div class="alerte err">'+esc(ST.erreur)+'</div>':!ST.l?'<p class="aide">Chargement…</p>':stBouton()+'<div id="st-envois-m">'+stEnvois()+'</div>'+(l.length?'<div class="st-l pt">'+l.map(function(f){ return '<button type="button" class="st-f" data-st-prendre="'+esc(stLien(f))+'"><span class="st-v">'+stApercu(f)+'</span><b>'+esc(f.nom)+'</b></button>'; }).join("")+'</div>':'<p class="aide">Aucun fichier pour le moment. Ajoute-le depuis ton téléphone.</p>'))); }
document.addEventListener("click",async function(e){ var t=e.target, b; if(!t.closest) return;
  if(b=t.closest("[data-st-choisir]")){ ST.choix={id:b.dataset.stChoisir,type:b.dataset.stType}; stModale(); return stCharger(); }
  if(b=t.closest("[data-st-prendre]")){ var c=$(ST.choix&&ST.choix.id); ST.choix=null; fermerModale(); if(c){ c.value=b.dataset.stPrendre; c.dispatchEvent(new Event("input",{bubbles:true})); } return; }
  if(b=t.closest("[data-st-cat]")){ ST.cat=b.dataset.stCat; return stRendre(); }
  if(t.closest("[data-st-plus]")){ if($("st-vente")) $("st-vente").scrollIntoView({behavior:"smooth"}); else location.hash="#stockage"; return; }
  if(t.closest("[data-st-re]")){ ST.erreur=""; ST.l=null; stRendre(); return stCharger(); }
  if(b=t.closest("[data-st-rep]")){ var x=ST.envois.filter(function(v){ return v.k===b.dataset.stRep; })[0]; if(x&&x.erreur) stEnvoyer(x); return; }
  if(b=t.closest("[data-st-ann]")){ var y=ST.envois.filter(function(v){ return v.k===b.dataset.stAnn; })[0]; if(!y) return; y.fin=true; if(y.stop) y.stop(); stNoter(y,true); if(y.x) y.x.abort(); ST.envois=ST.envois.filter(function(v){ return v!==y; }); stMajEnvois(); if(y.d) stApi("?id="+y.d.id,{method:"DELETE"}).then(stCharger,function(){}); return; }
  if(b=t.closest("[data-st-sup]")){ if(!confirm("Supprimer ce fichier ? Il disparaîtra aussi des endroits où tu l’as mis.")) return; b.disabled=true; try{ await stApi("?id="+b.dataset.stSup,{method:"DELETE"}); toast("Fichier supprimé"); await stCharger(); }catch(er){ b.disabled=false; toast(stErreur(er)); } }
});
document.addEventListener("change",async function(e){ var t=e.target; if(t.id==="st-auto") return lsS("pageo-qualites",t.checked?null:"non"); if(t.matches&&t.matches("[data-st-f]")){ var fs=[].slice.call(t.files||[]); t.value=""; return stAjouter(fs); }
  if(t.dataset&&t.dataset.stRobot){ var oui=t.checked, z=await window.Pageo.sb.from("fichiers").update({robot:oui}).eq("id",t.dataset.stRobot); if(z.error){ t.checked=!oui; return toast(stErreur(z.error)); } (ST.l||[]).forEach(function(f){ if(f.id===t.dataset.stRobot) f.robot=oui; }); return toast(oui?"L’agent peut l’envoyer ✅":"L’agent ne l’enverra plus"); }
  if(t.dataset&&t.dataset.stRange){ var r=await window.Pageo.sb.from("fichiers").update({categorie:t.value}).eq("id",t.dataset.stRange); if(r.error) toast(stErreur(r.error)); else { ST.l.forEach(function(f){ if(f.id===t.dataset.stRange) f.categorie=t.value; }); toast("Rangé ✅"); } } });

/* =====================================================================
   VERSION 56 — Agent Pagéo WhatsApp (réglages, messages automatiques, essai) et crédits
   Le vendeur prépare tout ici et choisit ce que l’agent a le droit d'utiliser. L'onglet « Essayer » parle avec la vraie
   intelligence artificielle dès que la clé est dans Cloudflare (functions/api/robot.js). L'envoi sur WhatsApp demande le compte
   Meta de Pagéo : tant qu'il n'est pas branché, l'écran le dit clairement et rien n'est envoyé.
   ===================================================================== */
var ROB={r:null,ong:"whatsapp",ia:null,erreur:"",solde:null,mvt:[],chat:[],sale:false};
var ROB_TONS={chaleureux:"Chaleureux et proche",pro:"Sérieux et professionnel",court:"Court et direct"};
var ROB_AUTO=[
  ["inscrit","👋","Nouvel inscrit","Dès qu’une personne s’inscrit sur une de tes pages.","Bonjour {prenom} 👋 Merci pour ton inscription ! Pour commencer, touche ce lien et rejoins le groupe : {lien}"],
  ["rappel","🔔","Rappel : pas encore dans le groupe","Le lendemain de l’inscription, si la personne n’a pas rejoint le groupe.","Bonjour {prenom}, ta place t’attend toujours dans le groupe. Touche ce lien pour entrer : {lien}"],
  ["commande","🛒","Nouvelle commande","Dès qu’une commande arrive dans ta boutique ou sur une page.","Bonjour {prenom}, nous avons bien reçu ta commande : {produit}. Total : {total}. Peux-tu confirmer ta ville et ton heure de livraison ?"],
  ["relance","⏰","Commande pas confirmée","Le lendemain de la commande, si elle est toujours à confirmer.","Bonjour {prenom}, ta commande {produit} t’attend encore. Veux-tu la confirmer pour la livraison ?"],
  ["livree","⭐","Commande livrée","Quand tu passes la commande à « Livrée ».","Merci {prenom} 🙏 Es-tu content(e) de {produit} ? Donne ton avis ici : {lien}"]];
function robDefaut(){ var a={}; ROB_AUTO.forEach(function(x){ a[x[0]]={on:"oui",txt:x[4],lien:"",f:""}; }); return {nom:"",ton:"chaleureux",activite:"",regles:"",humain:"",heures:"toujours",numero:"",boutique:"oui",pages:"oui",stockage:"oui",questions:[],auto:a}; }
function robLire(x){ var d=robDefaut(); x=x&&typeof x==="object"?x:{}; Object.keys(d).forEach(function(k){ if(k==="auto") ROB_AUTO.forEach(function(a){ Object.assign(d.auto[a[0]],(x.auto||{})[a[0]]||{}); }); else if(k==="questions") d.questions=Array.isArray(x.questions)?x.questions:[]; else if(x[k]!=null) d[k]=x[k]; }); return d; }
async function robCharger(){
  try{ var sb=window.Pageo.sb, x=await Promise.all([sb.from("robots").select("reglages").eq("proprietaire",USER.id).maybeSingle(),sb.rpc("mes_credits"),sb.from("credits_mouvements").select("*").eq("profil_id",USER.id).order("cree_le",{ascending:false}).limit(50)]);
    x.forEach(function(r){ if(r.error) throw r.error; }); if(!ROB.sale){ ROB.neuf=!x[0].data; ROB.r=robLire(x[0].data&&x[0].data.reglages); if(ROB.neuf) ROB.r.humain=numeroVendeur()||""; } ROB.solde=+x[1].data||0; ROB.mvt=x[2].data||[]; ROB.erreur=""; }
  catch(e){ ROB.erreur=bqErreur(e); }
  if(ROB.ia===null){ ROB.ia=false; fetch("/api/robot").then(function(r){ return r.json(); }).then(function(x){ ROB.ia=!!x.pret; if(!ROB.sale) robRendre(); }).catch(function(){}); }
  if(!ST.l) stCharger().then(function(){ if(!ROB.sale) robRendre(); });
  if(!ROB.sale) robRendre(); if(maBoutique()&&!BQ.produits) bqCharger(); }
function ecranRobot(){ if(!ROB.sale) robRendre(); robCharger(); }
function robPrets(){ var r=ROB.r||{}; return [[robNumOk(r.numero)&&!ROB.neuf,"Ton numéro WhatsApp"],[!!(r.nom&&r.activite)&&!ROB.neuf,"Ses réglages","reglages"],[(r.questions||[]).length>0||!!(BQ.produits||[]).length,"Tes produits ou tes réponses","reglages"],[ROB.solde>0,"Des crédits","credits"],[!!AG.c,"WhatsApp relié",""]]; }
function robNumOk(n){ return String(n||"").replace(/\D/g,"").length>=10; }
function robRendre(){ var z=$("rob-zone"); if(!z||location.hash!=="#robot") return; if(!ROB.r){ z.innerHTML=ROB.erreur?'<div class="alerte err">'+esc(ROB.erreur)+'</div><button class="btn btn-sec" data-rob-re>🔄 Réessayer</button>':'<p class="aide">Chargement de ton agent…</p>'; return; }
  z.innerHTML='<div class="carte rob-t"><div class="rob-ic">🤖</div><div><b>'+esc(ROB.r.nom||"Ton agent")+'</b> '+(AG.c?AG.c.actif?'<span class="puce p-ok">En marche</span><p class="aide">Il répond à tes clients sur '+esc(AG.c.numero)+'.</p>':'<span class="puce p-al">En pause</span><p class="aide">Il lit les messages mais ne répond pas.</p>':'<span class="puce p-al">En préparation</span><p class="aide">Il n’est pas encore relié à WhatsApp : il n’envoie rien à tes clients pour le moment. Prépare-le et essaie-le ici.</p>')+'<div class="rob-p">'+robPrets().map(function(p){ return '<span class="'+(p[0]?"ok":"")+'">'+(p[0]?"✅":"⬜")+" "+p[1]+'</span>'; }).join("")+'</div></div></div>'+
    '<div class="onglets bqv-ong">'+[["whatsapp","WhatsApp et accès"],["reglages","Réglages"],["conversations","Conversations"],["auto","Messages automatiques"],["essai","Essayer"],["credits","Crédits"+(ROB.solde!=null?" ("+nb(ROB.solde)+")":"")]].map(function(o){ return '<button data-rob-ong="'+o[0]+'" aria-pressed="'+(o[0]===ROB.ong)+'">'+o[1]+'</button>'; }).join("")+'</div><div id="rob-corps"></div>';
  ({conversations:agConv,whatsapp:robWa,reglages:robReglages,auto:robAuto,essai:robEssai,credits:robCredits})[ROB.ong](); }
var ROB_OK='<div class="alerte err" id="rob-err" role="alert" hidden></div><button class="btn btn-pri" id="rob-ok">Enregistrer</button>';
function robSel(id,v,o){ return '<select id="'+id+'">'+Object.keys(o).map(function(k){ return '<option value="'+k+'"'+(k===v?" selected":"")+'>'+o[k]+'</option>'; }).join("")+'</select>'; }
function robLigneQ(x){ var id="rq"+Math.random().toString(36).slice(2,8); return '<div class="bqv-te"><div class="bqv-media"><input data-r="q" aria-label="Question du client" maxlength="200" placeholder="Ex. Est-ce que ça marche pour les cheveux secs ?" value="'+esc(x.q||"")+'"><button type="button" class="btn-lien" data-rob-q-sup aria-label="Retirer cette question">✕</button></div><textarea data-r="r" aria-label="Réponse de l’agent" rows="2" maxlength="1500" placeholder="Ce que l’agent doit répondre">'+esc(x.r||"")+'</textarea><div class="bqv-media"><input id="'+id+'" data-r="f" type="url" aria-label="Fichier à envoyer" maxlength="500" placeholder="Photo, vidéo ou voix à envoyer (facultatif)" value="'+esc(x.f||"")+'"><button type="button" class="btn btn-sec btn-pe" data-st-choisir="'+id+'" data-st-type="tout">📁 Mon stockage</button></div></div>'; }
function robReglages(){ var r=ROB.r; $("rob-corps").innerHTML='<form id="rob-f" novalidate><div class="carte"><h3>Qui est ton agent ?</h3><div class="r2"><div class="champ"><label for="rb-nom">Son nom</label><input id="rb-nom" maxlength="40" placeholder="Ex. Awa, conseillère" value="'+esc(r.nom)+'"></div><div class="champ"><label for="rb-ton">Sa façon de parler</label>'+robSel("rb-ton",r.ton,ROB_TONS)+'</div></div>'+
    '<div class="champ"><label for="rb-act">Présente ton activité</label><textarea id="rb-act" rows="3" maxlength="3000" placeholder="Ex. Je vends des savons et huiles naturels à Ouagadougou. Livraison en 24 h, paiement à la livraison.">'+esc(r.activite)+'</textarea></div>'+
    '<div class="champ"><label for="rb-reg">Ses règles</label><textarea id="rb-reg" rows="3" maxlength="3000" placeholder="Ex. Ne donne jamais de conseil médical. Ne promets pas de réduction.">'+esc(r.regles)+'</textarea></div>'+
    '<div class="r2"><div class="champ"><label for="rb-hum">S’il ne sait pas, il prévient ce numéro</label><input id="rb-hum" type="tel" value="'+esc(r.humain)+'"></div><div class="champ"><label for="rb-heu">Quand répond-il ?</label>'+robSel("rb-heu",r.heures,{toujours:"Jour et nuit",nuit:"Seulement la nuit (20 h à 8 h)",jour:"Seulement le jour (8 h à 20 h)"})+'</div></div>'+
    '</div>'+
    '<div class="carte"><h3>Questions que tes clients posent souvent</h3><p class="aide">L’agent répond avec TES mots. Plus tu en écris, mieux il répond.</p><div id="rb-q">'+(r.questions.length?r.questions:[{}]).map(robLigneQ).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-rob-q>+ Ajouter une question</button></div>'+ROB_OK+'</form>'; }
function robWa(){ var r=ROB.r, p=maBoutique(), np=(BQ.produits||[]).filter(function(x){ return x.actif; }).length, pg=PAGES.filter(function(x){ return !x.supprimee&&!x.brouillon&&x.type!=="boutique"; }).length, fi=(ST.l||[]), fo=fi.filter(function(f){ return f.robot; }).length;
  var ac=function(k,ic,t,s){ return '<label class="rob-ac"><input type="checkbox" id="rw-'+k+'"'+(r[k]!=="non"?" checked":"")+'><span>'+ic+'</span><div><b>'+t+'</b><small>'+s+'</small></div></label>'; };
  $("rob-corps").innerHTML='<form id="rob-f" novalidate><div class="carte"><h3>Ton numéro WhatsApp</h3><div class="champ"><label for="rw-num">Le numéro sur lequel l’agent répondra</label><input id="rw-num" type="tel" autocomplete="tel" placeholder="+226 70 11 22 33" value="'+esc(r.numero||(ROB.neuf?numeroVendeur():"")||"")+'"></div><p class="aide">Choisis de préférence un numéro réservé à l’agent. Un numéro relié ne marche plus dans l’application du téléphone, sauf si Meta a activé la « coexistence » : tu lis et réponds alors dans l’onglet « Conversations ».</p>'+
    '<div id="ag-wa"></div></div>'+
    '<div class="carte"><h3>Ce que l’agent a le droit d’utiliser</h3><p class="aide">Il ne lit que ce que tu coches.</p>'+
    ac("boutique","🛍️","Ma boutique",p?nb(np)+" produit"+(np>1?"s":"")+" : noms, photos, prix, stock et livraison":"Tu n’as pas encore de boutique")+ac("pages","📄","Mes pages",nb(pg)+" page"+(pg>1?"s":"")+" en ligne : il explique et envoie le lien")+ac("stockage","📁","Mon stockage",(ST.l?nb(fo)+" fichier"+(fo>1?"s":"")+" autorisé"+(fo>1?"s":"")+" sur "+nb(fi.length):"Témoignages, vidéos, voix, factures")+". Coche les fichiers juste en dessous.")+
    (fi.length?'<div class="rob-fi">'+fi.slice(0,60).map(function(f){ return '<label><span class="st-v">'+stApercu(f)+'</span><b>'+esc(f.nom)+'</b><span class="rob-ok"><input type="checkbox" data-st-robot="'+f.id+'"'+(f.robot?" checked":"")+'> Autorisé</span></label>'; }).join("")+'</div><p class="aide">Donne un nom clair à chaque fichier (« Témoignage Awa, savon noir ») : c’est ce nom que l’agent lit pour choisir.</p>':'<p class="aide"><a href="#stockage">Ajouter des témoignages dans mon stockage</a></p>')+'</div>'+ROB_OK+'</form>'; agBloc(); }
function robAuto(){ var r=ROB.r; $("rob-corps").innerHTML='<form id="rob-f" novalidate><p class="aide" style="margin-bottom:10px">L’agent remplace {prenom}, {produit}, {total} et {lien} tout seul. Il envoie le lien du groupe ; la personne le touche elle-même pour entrer.</p>'+ROB_AUTO.map(function(a){ var x=r.auto[a[0]], k=a[0]; return '<div class="carte rob-a" data-a="'+k+'"><label class="case"><input type="checkbox" data-k="on"'+(x.on==="oui"?" checked":"")+'> <b>'+a[1]+" "+a[2]+'</b></label><p class="aide">'+a[3]+'</p><div class="champ"><textarea data-k="txt" aria-label="Message" rows="3" maxlength="1000">'+esc(x.txt)+'</textarea></div>'+
      '<div class="r2"><div class="champ"><label for="ra-l-'+k+'">Lien ({lien})</label><input id="ra-l-'+k+'" data-k="lien" type="url" maxlength="500" placeholder="'+(k==="inscrit"?"https://chat.whatsapp.com/…":k==="livree"?"Vide = ta boutique":"Facultatif")+'" value="'+esc(x.lien)+'"></div><div class="champ"><label for="ra-f-'+k+'">Fichier à joindre</label><div class="bqv-media"><input id="ra-f-'+k+'" data-k="f" type="url" maxlength="500" placeholder="Facultatif" value="'+esc(x.f)+'"><button type="button" class="btn btn-sec btn-pe" data-st-choisir="ra-f-'+k+'" data-st-type="tout">📁</button></div></div></div><div class="rob-b" aria-label="Aperçu du message"></div></div>'; }).join("")+
    '<div class="alerte info"><b>La règle de WhatsApp :</b> quand un client t’a écrit, l’agent peut lui répondre librement pendant 24 h. Pour écrire en premier (nouvelle inscription, commande, rappel), WhatsApp exige un message accepté d’avance par Meta. Pagéo fera accepter ces modèles pour toi.</div>'+ROB_OK+'</form>'; robBulles(); }
function robTexte(k,x){ var p=maBoutique(), l=x.lien||(k==="livree"&&p?lienPage(p.slug):""); return String(x.txt||"").replace(/\{prenom\}/g,"Awa").replace(/\{produit\}/g,((BQ.produits||[])[0]||{}).nom||"Savon noir × 2").replace(/\{total\}/g,"5 000 FCFA").replace(/\{lien\}/g,l||"(ajoute ton lien)"); }
function robBulles(){ var a=robLireAuto(); [].forEach.call(document.querySelectorAll("#rob-corps .rob-a"),function(d){ var x=a[d.dataset.a]; d.classList.toggle("off",x.on!=="oui"); d.querySelector(".rob-b").innerHTML='<div class="wa-b moi">'+(x.f?robFichier(x.f):"")+esc(robTexte(d.dataset.a,x)).replace(/\n/g,"<br>")+'</div>'; }); }
function robFichier(u){ if(!/^https:\/\//i.test(u)) return ""; return /\.(jpe?g|png|webp|gif)([?#]|$)/i.test(u)?'<img src="'+esc(u)+'" alt="">':/\.(mp3|m4a|ogg|aac|wav)([?#]|$)/i.test(u)?'<audio src="'+esc(u)+'" controls preload="none"></audio>':/\.(mp4|webm|mov)([?#]|$)/i.test(u)?'<video src="'+esc(u)+'#t=0.1" controls playsinline preload="metadata"></video>':'<a href="'+esc(u)+'" target="_blank" rel="noopener">📎 Ouvrir le fichier</a>'; }
function robLireAuto(){ var a={}; [].forEach.call(document.querySelectorAll("#rob-corps .rob-a"),function(d){ var g=function(k){ return d.querySelector('[data-k="'+k+'"]'); }; a[d.dataset.a]={on:g("on").checked?"oui":"non",txt:g("txt").value.trim(),lien:g("lien").value.trim(),f:g("f").value.trim()}; }); return a; }
async function robSauver(){ var r=JSON.parse(JSON.stringify(ROB.r)), er="";
  if($("rb-nom")){ Object.assign(r,{nom:$("rb-nom").value.trim(),ton:$("rb-ton").value,activite:$("rb-act").value.trim(),regles:$("rb-reg").value.trim(),humain:$("rb-hum").value.trim(),heures:$("rb-heu").value}); r.questions=bqLireListe("#rb-q","data-r",["q","r","f"]).filter(function(x){ return x.q||x.r; }); if(r.questions.some(function(x){ return !x.q||!x.r&&!x.f; })) er="Pour chaque question, écris aussi la réponse."; if(!r.nom) er="Donne un nom à ton agent."; }
  else if($("rw-num")){ r.numero=$("rw-num").value.trim(); ["boutique","pages","stockage"].forEach(function(k){ r[k]=$("rw-"+k).checked?"oui":"non"; }); if(!robNumOk(r.numero)) er="Écris ton numéro WhatsApp avec l’indicatif du pays. Exemple : +226 70 11 22 33"; }
  else { r.auto=robLireAuto(); ROB_AUTO.forEach(function(a){ var x=r.auto[a[0]]; if(x.on==="oui"&&!x.txt) er="Écris le message « "+a[2]+" », ou décoche-le."; if(x.on==="oui"&&/\{lien\}/.test(x.txt)&&!x.lien&&a[0]!=="livree"&&!(a[0]==="rappel"&&r.auto.inscrit.lien)) er="Le message « "+a[2]+" » contient {lien} : colle le lien juste en dessous."; }); }
  var li=[].concat(r.questions.map(function(x){ return x.f; }),ROB_AUTO.map(function(a){ return r.auto[a[0]].lien; }),ROB_AUTO.map(function(a){ return r.auto[a[0]].f; })).filter(function(u){ return u&&!/^https:\/\/\S+$/i.test(u); })[0]; if(li) er="Ce lien doit commencer par https:// : "+li.slice(0,60);
  if(er) return bqMsg("rob-err",er); $("rob-ok").disabled=true;
  try{ var x=await window.Pageo.sb.from("robots").upsert({proprietaire:USER.id,reglages:r,maj_le:new Date().toISOString()}); if(x.error) throw x.error; ROB.r=r; ROB.neuf=false; ROB.sale=false; toast("Agent enregistré ✅"); robRendre(); }catch(e){ bqMsg("rob-err",bqErreur(e)); if($("rob-ok")) $("rob-ok").disabled=false; } }

/* ---------- Essai : réponses simples avec les questions et la boutique du vendeur (pas encore d'intelligence artificielle) ---------- */
function robMots(t){ return String(t||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(function(m){ return m.length>2&&!/^(les|des|une|est|que|qui|pour|avec|dans|sur|vous|votre|vos|mon|mes|ton|tes|son|ses|ces|cette|pas|plus|bonjour|bonsoir|salut|svp|merci|comment|quel|quelle|est|sont|avez|ont|peut|puis|veux|voudrais|faire|fait)$/.test(m); }).map(function(m){ return m.replace(/(s|x)$/,""); }); }
function robRepond(q){ var r=ROB.r, m=robMots(q), p=maBoutique(), R=p?bqReglages(p.contenu):null, bo=r.boutique!=="non"&&p, n=String(q).toLowerCase(), best=null, sc=0;
  r.questions.forEach(function(x){ var k=robMots(x.q), c=k.filter(function(w){ return m.indexOf(w)>=0; }).length/(k.length||1); if(c>sc){ sc=c; best=x; } });
  if(best&&sc>=0.5) return {t:best.r,f:best.f};
  if(r.stockage!=="non"&&/temoign|témoign|preuve|avis|resultat|résultat/.test(n)){ var tf=(ST.l||[]).filter(function(f){ return f.robot&&f.categorie==="temoignage"; })[0]; if(tf) return {t:"Voici ce qu’en dit une de nos clientes ou un de nos clients :",f:stLien(tf)}; }
  if(bo){ var pr=null, sp=0; (BQ.produits||[]).filter(function(x){ return x.actif; }).forEach(function(x){ var k=robMots(x.nom), c=k.filter(function(w){ return m.indexOf(w)>=0; }).length/(k.length||1); if(c>sp){ sp=c; pr=x; } });
    if(pr&&sp>=0.5){ var fo=bqFormats(pr); return {t:pr.nom+" : "+(fo.length?fo.map(function(f){ return f.n+" à "+prixAff(f.p,R.monnaie); }).join(", "):prixAff(pr.prix,R.monnaie))+". "+(pr.stock===0?"Il est épuisé pour le moment.":"Il est disponible. Tu peux commander ici : "+lienPage(p.slug)+"?produit="+pr.id),f:bqImage((pr.images||[])[0])}; }
    if(/livr|frais|transport/.test(n)&&(R.zones.length||R.autres!=="")) return {t:"Livraison : "+R.zones.map(function(z){ return z.v+" "+(+z.f?prixAff(+z.f,R.monnaie):"gratuite"); }).concat(R.autres!==""?["autres villes "+(+R.autres?prixAff(+R.autres,R.monnaie):"gratuite")]:[]).join(", ")+". Tu paies à la livraison."};
    if(/pay|regl/.test(n)) return {t:"Tu paies à la livraison, quand tu reçois ta commande."};
    if(/produit|prix|catalogue|boutique|command|achet|vend|article/.test(n)) return {t:"Voici notre boutique, avec tous les produits et les prix : "+lienPage(p.slug)}; }
  if(/bonjour|bonsoir|salut|hello|bjr|^cc|coucou/.test(n)) return {t:"Bonjour 👋 Je suis "+(r.nom||"l’agent")+". Comment puis-je t’aider ?"};
  if(/merci/.test(n)) return {t:"Avec plaisir 🙏"};
  return {t:"Je préfère vérifier avec l’équipe. Quelqu’un te répond très vite.",x:1}; }
function robEssai(){ if(!ROB.chat.length) ROB.chat=[{r:1,t:"Bonjour 👋 Je suis "+(ROB.r.nom||"ton agent")+". Pose-moi une question, comme un client."}];
  $("rob-corps").innerHTML=''+(ROB.ia?'<div class="alerte info">Tu parles avec ton vrai agent : il comprend les questions libres. Chaque réponse utilise 1 crédit. Il lit tes réglages <b>enregistrés</b>.'+(ROB.solde>0?"":" <b>Tu n’as plus de crédits :</b> il répond avec le mode simple.")+'</div>':'<div class="alerte info">Mode simple : l’agent cherche des mots dans tes questions et ta boutique. Aucun crédit n’est utilisé.'+(USER.admin?" Pour activer l’intelligence artificielle, ajoute la clé ANTHROPIC_API_KEY dans Cloudflare.":"")+'</div>')+'<div class="wa"><div class="wa-h"><span>🤖</span><b>'+esc(ROB.r.nom||"Ton agent")+'</b></div><div class="wa-c" id="wa-c" aria-live="polite">'+ROB.chat.map(function(m){ return '<div class="wa-b '+(m.r?"":"moi")+'">'+(m.f?[].concat(m.f).map(robFichier).join(""):"")+esc(m.t||"").replace(/\n/g,"<br>").replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>')+(m.x?'<small>Il ne sait pas : il préviendra '+esc(ROB.r.humain||"ton numéro")+'. <button type="button" class="btn-lien" data-rob-apprendre="'+esc(m.q)+'">Lui apprendre la réponse</button></small>':'')+'</div>'; }).join("")+'</div><form id="wa-f"><input id="wa-q" maxlength="300" autocomplete="off" placeholder="Écris comme un client…" aria-label="Message"><button class="btn btn-ver" aria-label="Envoyer">➤</button></form></div>'; var c=$("wa-c"); c.scrollTop=c.scrollHeight; }

/* ---------- Crédits ---------- */
function robPacks(){ var l=[]; try{ l=JSON.parse(REGLAGES.packs||"[]"); }catch(e){} return (Array.isArray(l)?l:[]).filter(function(p){ return p&&+p.credits>0&&/^https:\/\//i.test(p.lien||""); }); }
function robCredits(){ var pk=robPacks(); $("rob-corps").innerHTML='<div class="carte rob-c"><span>Mes crédits</span><strong>'+nb(ROB.solde||0)+'</strong><p class="aide">Chaque réponse ou message envoyé par l’agent utilisera des crédits. À zéro, l’agent se met en pause et tu es prévenu. Tes pages, ta boutique et tes commandes continuent.</p></div>'+
    '<h3 style="margin:18px 0 10px">Acheter des crédits</h3>'+(pk.length?'<div class="rob-pk">'+pk.map(function(p){ return '<div class="carte"><b>'+esc(p.nom||"Pack")+'</b><strong>'+nb(p.credits)+'</strong><span class="aide">crédits</span><p>'+(+p.prix?prixAff(+p.prix,"FCFA"):"")+'</p><a class="btn btn-grad" target="_blank" rel="noopener" href="'+esc(p.lien)+'">Acheter</a></div>'; }).join("")+'</div><p class="aide">Paie avec le même e-mail que ton compte Pagéo ('+esc(USER.email)+') : les crédits arrivent tout seuls.</p>':'<div class="carte bqv-vide"><b>Les packs arrivent avec le lancement de l’agent</b><p class="aide">Tu n’as rien à payer pour préparer ton agent.</p></div>')+
    '<h3 style="margin:18px 0 10px">Historique</h3><div class="carte">'+(ROB.mvt.length?ROB.mvt.map(function(m){ return '<div class="bqv-ligne"><div><b>'+esc(m.motif||"Crédits")+'</b><small>'+new Date(m.cree_le).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+'</small></div><b>'+(m.nombre>0?"+":"− ")+nb(Math.abs(m.nombre))+'</b></div>'; }).join(""):'<p class="aide">Aucun mouvement pour le moment.</p>')+'</div>'; }

/* Une question de l'essai : la vraie intelligence artificielle si elle est branchée et s'il reste des crédits, sinon le mode simple */
async function robDemander(q){ var simple=function(){ var r=robRepond(q); return {r:1,t:r.t,f:r.f,x:r.x,q:q}; }, rep=null; ROB.chat.push({t:q});
  if(ROB.ia&&ROB.solde>0){ ROB.occupe=true; ROB.chat.push({r:1,t:"…"}); robEssai();
    try{ var h=ROB.chat.slice(0,-1).filter(function(m){ return m.t; }).slice(-20).map(function(m){ return {r:m.r?1:0,t:m.t}; }), x=await avecDelai(fetch("/api/robot",{method:"POST",headers:{authorization:await stJeton(),"content-type":"application/json"},body:JSON.stringify({messages:h})}),60000), j=await x.json();
      if(j.erreur) throw new Error(j.erreur); if(j.solde!=null) ROB.solde=+j.solde; rep={r:1,t:j.texte,f:j.fichiers,x:j.humain,q:q}; }
    catch(e){ if(/CREDITS/.test(e.message)) ROB.solde=0; rep=simple(); toast(/CREDITS/.test(e.message)?"Tu n’as plus de crédits : réponse du mode simple.":"L’agent n’a pas pu répondre. Voici le mode simple, sans crédit utilisé."); }
    ROB.chat.pop(); ROB.occupe=false; }
  ROB.chat.push(rep||simple()); ROB.chat=ROB.chat.slice(-60); if(ROB.ong==="essai"&&location.hash==="#robot"){ robRendre(); $("wa-q").focus({preventScroll:true}); } }
document.addEventListener("submit",function(e){ if(e.target.id==="rob-f"){ e.preventDefault(); robSauver(); }
  if(e.target.id==="wa-f"){ e.preventDefault(); var q=$("wa-q").value.trim(); if(q&&!ROB.occupe) robDemander(q); } });
["input","change"].forEach(function(v){ document.addEventListener(v,function(e){ if(!e.target.closest||!e.target.closest("#rob-f")) return; ROB.sale=true; if(e.target.closest(".rob-a")) robBulles(); }); });
document.addEventListener("click",function(e){ var t=e.target, b; if(!t.closest) return;
  if(b=t.closest("[data-rob-ong]")){ if(ROB.sale&&!confirm("Tu n’as pas enregistré. Quitter sans garder tes changements ?")) return; ROB.sale=false; ROB.ong=b.dataset.robOng; return robRendre(); }
  if(t.closest("[data-rob-re]")){ ROB.erreur=""; robRendre(); return robCharger(); }
  if(t.closest("[data-rob-q]")){ $("rb-q").insertAdjacentHTML("beforeend",robLigneQ({})); return $("rb-q").lastChild.querySelector("input").focus(); }
  if(b=t.closest("[data-rob-q-sup]")){ ROB.sale=true; return b.closest(".bqv-te").remove(); }
  if(b=t.closest("[data-rob-apprendre]")){ ROB.ong="reglages"; robRendre(); $("rb-q").insertAdjacentHTML("beforeend",robLigneQ({q:b.dataset.robApprendre})); ROB.sale=true; return $("rb-q").lastChild.querySelector("textarea").focus(); } });

/* ---------- Administration : place de stockage, packs et crédits offerts ---------- */
var _adminV56=admin; admin=function(){ var r=_adminV56.apply(this,arguments); if(ongletAdmin!=="reglages"||$("rg-56")) return r; var g=$("r-ok"); if(!g) return r; var h=g.closest(".carte")||g.parentNode; h.insertAdjacentHTML("afterend",'<div class="carte" id="rg-56" style="margin-top:14px"></div>'); adminCredits(); return r; };
function adminCredits(){ var pk=[]; try{ pk=JSON.parse(REGLAGES.packs||"[]"); }catch(e){} while(pk.length<3) pk.push({}); var ps=[]; try{ ps=JSON.parse(REGLAGES.packsSt||"[]"); }catch(e){} while(ps.length<3) ps.push({});
  $("rg-56").innerHTML='<h3>Stockage et crédits de l’agent</h3><div class="r2"><div class="champ"><label for="rs-g">Stockage gratuit (Mo)</label><input id="rs-g" inputmode="numeric" value="'+REGLAGES.stGratuit+'"></div><div class="champ"><label for="rs-p">Stockage Premium (Mo)</label><input id="rs-p" inputmode="numeric" value="'+REGLAGES.stPremium+'"></div></div><div class="champ"><label for="rs-fm">Taille maximum d’un fichier (Mo)</label><input id="rs-fm" inputmode="numeric" value="'+(REGLAGES.fichierMax||200)+'"><small class="aide">Pour des vidéos de formation, écris 2048 : c’est 2 Go. Chaque vendeur reste limité par sa place.</small></div><label class="bqv-lab">Packs de crédits</label><p class="aide">Laisse vide tant que l’agent n’est pas lancé. « Produit Chariow » : l’identifiant exact du produit dans Chariow. Sans lui, un achat de crédits serait pris pour un abonnement Premium.</p><div id="rs-pk">'+pk.map(function(p){ var c=function(k,l,x){ return '<input data-pk="'+k+'" aria-label="'+l+'" placeholder="'+l+'" value="'+esc(p[k]==null?"":String(p[k]))+'" '+(x||"")+'>'; }; return '<div class="bqv-te rs-l">'+c("nom","Nom du pack")+c("credits","Crédits",'inputmode="numeric"')+c("prix","Prix FCFA",'inputmode="numeric"')+c("lien","Lien de paiement https://")+c("produit","Produit Chariow")+'</div>'; }).join("")+'</div><label class="bqv-lab">Packs de stockage</label><p class="aide">Exemple : 15 Go pendant 30 jours. « Jours » vide = sans date de fin. Même règle pour le produit Chariow.</p><div id="rs-ps">'+ps.map(function(p){ var c=function(k,l,x){ return '<input data-pk="'+k+'" aria-label="'+l+'" placeholder="'+l+'" value="'+esc(p[k]==null?"":String(p[k]))+'" '+(x||"")+'>'; }; return '<div class="bqv-te rs-l">'+c("nom","Nom du pack")+c("go","Place en Go",'inputmode="numeric"')+c("jours","Jours (vide = sans fin)",'inputmode="numeric"')+c("prix","Prix FCFA",'inputmode="numeric"')+c("lien","Lien de paiement https://")+c("produit","Produit Chariow")+'</div>'; }).join("")+'</div><p class="msg err" id="rs-err" role="alert"></p><button class="btn btn-pri" id="rs-ok">Enregistrer</button>'+
    '<h3 style="margin-top:22px">Offrir des crédits</h3><div class="r2"><div class="champ"><label for="rs-m">E-mail du vendeur</label><input id="rs-m" type="email"></div><div class="champ"><label for="rs-n">Nombre de crédits</label><input id="rs-n" inputmode="numeric"></div></div><button class="btn btn-sec" id="rs-of">Offrir</button><h3 style="margin-top:22px">Offrir de la place</h3><div class="r2"><div class="champ"><label for="rs-sm">E-mail du compte (le tien, ou un vendeur)</label><input id="rs-sm" type="email" value="'+esc(USER.email||"")+'"></div><div class="champ"><label for="rs-sg">Place en Go</label><input id="rs-sg" inputmode="numeric"></div></div><div class="champ"><label for="rs-sj">Pendant combien de jours (vide = sans fin)</label><input id="rs-sj" inputmode="numeric"></div><button class="btn btn-sec" id="rs-so">Offrir la place</button>'; }
document.addEventListener("click",async function(e){ var t=e.target; if(!t.closest) return;
  if(t.closest("#rs-ok")){ var er="", l=[].map.call(document.querySelectorAll("#rs-pk .rs-l"),function(d){ var o={}; [].forEach.call(d.querySelectorAll("[data-pk]"),function(i){ o[i.dataset.pk]=i.value.trim(); }); o.credits=bqEntier(o.credits)||0; o.prix=bqEntier(o.prix)||0; return o; }).filter(function(o){ return o.nom||o.credits||o.lien||o.produit; });
    if(l.some(function(o){ return !o.credits||!/^https:\/\//i.test(o.lien)||o.produit.length<4; })) er="Pour chaque pack : crédits, lien https:// et produit Chariow (4 caractères au moins)."; var ls=[].map.call(document.querySelectorAll("#rs-ps .rs-l"),function(d){ var o={}; [].forEach.call(d.querySelectorAll("[data-pk]"),function(i){ o[i.dataset.pk]=i.value.trim(); }); o.go=bqEntier(o.go)||0; o.prix=bqEntier(o.prix)||0; o.jours=String(bqEntier(o.jours)||""); return o; }).filter(function(o){ return o.nom||o.go||o.lien||o.produit; });
    if(ls.some(function(o){ return !o.go||o.go>5000||o.jours.length>4||!/^https:\/\//i.test(o.lien)||o.produit.length<4; })) er="Pour chaque pack de stockage : place en Go, lien https:// et produit Chariow (4 caractères au moins)."; var pv={}; l.concat(ls).forEach(function(o){ var k=o.produit.toLowerCase(); if(pv[k]) er="Le produit Chariow « "+o.produit+" » est écrit deux fois."; pv[k]=1; });
    $("rs-err").textContent=er; if(er) return; var g=bqEntier($("rs-g").value), p=bqEntier($("rs-p").value); if(!g||!p){ $("rs-err").textContent="Écris la place en Mo."; return; } var fm=bqEntier($("rs-fm").value); if(!fm||fm>5120){ $("rs-err").textContent="Taille maximum d’un fichier : entre 1 et 5120 Mo."; return; }
    var r=await window.Pageo.enregistrerReglages({stockage_gratuit_mo:g,stockage_premium_mo:p,fichier_max_mo:fm,packs_credits:JSON.stringify(l),packs_stockage:JSON.stringify(ls)}); if(r.error) return toast(msgErreur(r.error)); REGLAGES.stGratuit=g; REGLAGES.stPremium=p; REGLAGES.fichierMax=fm; REGLAGES.packs=JSON.stringify(l); REGLAGES.packsSt=JSON.stringify(ls); return toast("Enregistré ✅"); }
  if(t.closest("#rs-so")){ var go=bqEntier($("rs-sg").value), ma=$("rs-sm").value.trim(), jr=bqEntier($("rs-sj").value)||0; if(!go||!ma) return toast("Écris l’e-mail et la place en Go."); if(!confirm("Offrir "+go+" Go à "+ma+(jr?" pendant "+jr+" jours":"")+" ?")) return; var bs=$("rs-so"); bs.disabled=true; var xs=await window.Pageo.sb.rpc("admin_offrir_stockage",{p_email:ma,p_go:go,p_jours:jr}); bs.disabled=false; if(xs.error) return toast(/COMPTE_INTROUVABLE/.test(xs.error.message)?"Aucun compte avec cet e-mail.":bqErreur(xs.error)); $("rs-sg").value=""; return toast("Place offerte ✅"); }
  if(t.closest("#rs-of")){ var n=bqEntier($("rs-n").value), m=$("rs-m").value.trim(); if(!n||!m) return toast("Écris l’e-mail et le nombre de crédits."); if(!confirm("Offrir "+nb(n)+" crédits à "+m+" ?")) return; var b=$("rs-of"); b.disabled=true; var x=await window.Pageo.sb.rpc("admin_crediter",{p_email:m,p_nombre:n,p_motif:""}); b.disabled=false; if(x.error) return toast(/COMPTE_INTROUVABLE/.test(x.error.message)?"Aucun compte avec cet e-mail.":bqErreur(x.error)); $("rs-n").value=""; toast("Crédits offerts ✅ Nouveau solde : "+nb(x.data)); } });

/* =====================================================================
   VERSION 57 — L'espace s'ouvre tout de suite avec les dernières données gardées sur le téléphone,
   puis se met à jour tout seul. Ces données sont effacées à la déconnexion.
   ===================================================================== */
var INST_CLE="pageo-instantane-", INST_NOMS=["monProfil","reglages","lienPaiementPourMoi","mesPages","contacts","mesFilleuls","mesCommissions","stats"];
var FRAIS={ok:true,rate:false,p:null}, INST=null, INST_REC={}, _instMin=null, _instFin=false, _instFaux=false;
function instEffacer(sauf){ try{ Object.keys(localStorage).forEach(function(k){ if(k.indexOf(INST_CLE)===0&&k!==sauf) localStorage.removeItem(k); }); }catch(e){} }
function instLire(){ try{ var c=Object.keys(localStorage).filter(function(k){ return /^sb-.+-auth-token$/.test(k); })[0], s=c&&JSON.parse(localStorage.getItem(c)); if(!s||!s.refresh_token||!s.user) return null;
    var d=JSON.parse(localStorage.getItem(INST_CLE+s.user.id)||"null"); return d&&d.v===1&&Date.now()-d.le<14*864e5?{session:s,r:d.r,le:d.le}:null; }catch(e){ return null; } }
function instGarder(){ if(_instFin||!USER.id) return; var r=INST_REC; if(!r.monProfil||r.monProfil.id!==USER.id||!r.mesPages||!r.reglages) return;
  try{ var o={v:1,le:Date.now(),r:Object.assign({},r,{contacts:(r.contacts||[]).slice(0,299)})}, t=JSON.stringify(o);
    if(t.length>2500000){ o.r.mesPages=r.mesPages.map(function(p){ return Object.assign({},p,{contenu:p.contenu?{partage:(p.contenu.partage||{}).image&&p.contenu.partage.image.length<2000?p.contenu.partage:{}}:null}); }); t=JSON.stringify(o); } /* pages très lourdes : on garde la liste, pas leur contenu */
    if(t.length>2500000) return instEffacer(); instEffacer(INST_CLE+USER.id); localStorage.setItem(INST_CLE+USER.id,t); }catch(e){ instEffacer(); } }
if(REEL&&!PUBLIC&&!APERCU_BOUTIQUE){
  INST_NOMS.forEach(function(n){ var f=window.Pageo[n]; if(typeof f!=="function") return; window.Pageo[n]=function(){ var pr=f.apply(window.Pageo,arguments); Promise.resolve(pr).then(function(v){ INST_REC[n]=v; clearTimeout(_instMin); _instMin=setTimeout(instGarder,1200); },function(){}); return pr; }; });
  if(!/access_token|type=|error_|nouveau-mdp|recuperation|connexion|inscription/.test(location.hash)) INST=instLire();
  var _osV57=oublierSession; oublierSession=function(){ _instFin=true; clearTimeout(_instMin); instEffacer(); return _osV57.apply(this,arguments); };
  /* Pendant l'ouverture rapide, on n'attend pas Internet pour savoir que la session existe : elle est vérifiée juste après */
  var _lsV57=lireSession; lireSession=async function(){ return INST||_instFaux?{session:(INST||{}).session||_instFaux}:_lsV57.apply(this,arguments); };
  var _ctV57=chargerTout;
  chargerTout=async function(){
    if(!INST){ var ok=await _ctV57.apply(this,arguments); if(ok){ FRAIS.ok=true; FRAIS.rate=false; instBarre(); } return ok; }
    var d=INST, P=window.Pageo, vrai={}; _instFaux=d.session; INST=null;
    INST_NOMS.forEach(function(n){ vrai[n]=P[n]; P[n]=function(){ var v=d.r[n]; return v===undefined?Promise.resolve(n==="reglages"?{}:n==="lienPaiementPourMoi"?"":[]):Promise.resolve(JSON.parse(JSON.stringify(v))); }; });
    var ok2=false; try{ ok2=await _ctV57.apply(this,arguments); }catch(e){ console.warn("Ouverture rapide impossible",e); } finally{ INST_NOMS.forEach(function(n){ P[n]=vrai[n]; }); }
    if(!ok2){ _instFaux=false; instEffacer(); return _ctV57.apply(this,arguments); }
    FRAIS={ok:false,rate:false,le:d.le,p:null}; setTimeout(function(){ FRAIS.p=instActualiser(); },0); instBarre(); return true; };
  /* Ce qui modifie une page attend la dernière version : on ne travaille jamais sur une ancienne copie */
  var _mpV57=modifierPage; modifierPage=function(p){ if(FRAIS.ok||!p||!p.id) return _mpV57.apply(this,arguments); toast("Un instant, je prends la dernière version…"); instAttendre().then(function(ok){ if(!ok) return toast("Pas d’Internet : tu peux regarder tes données, mais pas les modifier."); var q=PAGES.filter(function(x){ return x.id===p.id; })[0]; if(q) _mpV57(q); }); };
  var _ebV57=ecranBoutique; ecranBoutique=function(){ if(FRAIS.ok||FRAIS.rate) return _ebV57.apply(this,arguments); if(!$("bq-corps")) $("bq-zone").innerHTML='<div class="carte bqv-vide"><p class="aide">Chargement de ta boutique…</p></div>'; instAttendre().then(function(){ if(location.hash==="#boutique"&&!$("bq-corps")) _ebV57(); }); };
  window.addEventListener("click",function(e){ if(FRAIS.ok||!e.isTrusted) return; var b=e.target.closest&&e.target.closest("[data-dupliquer],#d-dupliquer"); if(!b) return; e.preventDefault(); e.stopImmediatePropagation(); toast("Mise à jour en cours, réessaie dans quelques secondes."); },true);
  document.addEventListener("click",function(e){ if(e.target.closest&&e.target.closest("[data-inst-re]")){ FRAIS.rate=false; instBarre(); FRAIS.p=instActualiser(); } });
  window.addEventListener("online",function(){ if(FRAIS.rate){ FRAIS.rate=false; instBarre(); FRAIS.p=instActualiser(); } });
}
async function instAttendre(){ for(var i=0;i<400&&!FRAIS.ok&&!FRAIS.rate;i++) await new Promise(function(z){ setTimeout(z,100); }); return FRAIS.ok; }
function instBarre(){ var z=$("maj-fond"); if(FRAIS.ok){ if(z) z.remove(); return; } if(!z){ z=document.createElement("div"); z.id="maj-fond"; z.setAttribute("role","status"); document.body.appendChild(z); } z.className=FRAIS.rate?"rate":"";
  z.innerHTML=FRAIS.rate?'<span>📡 Internet est faible. Données du '+new Date(FRAIS.le).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+'.</span><button type="button" data-inst-re>Réessayer</button>':'<span>Mise à jour…</span>'; }
async function instActualiser(){
  try{ _instFaux=false; var lu=await _lsV57(); if(!lu.session){ if(lu.souci) throw lu.souci; oublierSession(); location.hash="#connexion"; location.reload(); return; }
    if(lu.session.user&&lu.session.user.id!==USER.id){ instEffacer(); location.reload(); return; }
    if(!await _ctV57()) throw new Error("Failed to fetch");
    FRAIS.ok=true; FRAIS.rate=false; instBarre(); majProfilHaut(); appliquerLiens(); appliquerPlan(); rendreNotifs(); reconstruireMenus(); if(typeof marquerNav==="function") marquerNav(); rafraichirEcran(); }
  catch(e){ console.warn("Mise à jour impossible",e); if(FRAIS.ok) return; FRAIS.rate=true; instBarre(); if(location.hash==="#boutique") ecranBoutique(); } }

/* =====================================================================
   VERSION 59 — Boutique prête en quelques secondes (IA ou code HTML), pages HTML allégées,
   vrai nom de domaine, qualités de vidéo, Agent Pagéo relié à WhatsApp
   ===================================================================== */
async function v59Api(chemin,o){ o=o||{}; var s=(await window.Pageo.sb.auth.getSession()).data.session; if(!s) throw new Error("CONNEXION"); o.headers=Object.assign({authorization:"Bearer "+s.access_token,"content-type":"application/json"},o.headers||{}); if(o.body&&typeof o.body!=="string") o.body=JSON.stringify(o.body);
  var r; try{ r=await fetch(chemin,o); }catch(e){ throw new Error("Failed to fetch"); } var j=await r.json().catch(function(){ return {}; }); if(!r.ok||j.erreur) throw Object.assign(new Error(j.erreur||"SERVEUR"),{detail:j.detail||""}); return j; }
function poidsTxt(n){ return n>=1048576?(n/1048576).toLocaleString("fr-FR",{maximumFractionDigits:1})+" Mo":Math.max(1,Math.round(n/1024))+" Ko"; }

/* =====================================================================
   1. Pages en code HTML : plus légères, sans changer leur apparence
   ===================================================================== */
function allegerHTML(h){
  var n=0; return String(h||"").split(/(<(script|style|pre|textarea)\b[\s\S]*?<\/\2\s*>)/i).reduce(function(l,x,i){
    if(i%3===2) return l; /* le nom de la balise, déjà compris dans le morceau */
    if(i%3===1){ if(/^<style/i.test(x)) x=x.replace(/\/\*[\s\S]*?\*\//g,"").replace(/[ \t]*\r?\n\s*/g,"\n").replace(/[ \t]{2,}/g," "); return l+x; }
    return l+x.replace(/<!--(?!\[if)[\s\S]*?-->/g,"").replace(/[ \t]*\r?\n\s*/g,"\n").replace(/[ \t]{2,}/g," ").replace(/<img\b(?![^>]*\bloading=)/gi,function(m){ return ++n>2?'<img loading="lazy" decoding="async"':m; }); },""); }
/* Le poids réel sur Internet : Cloudflare envoie le texte compressé */
async function poidsReel(h){ try{ return (await new Response(new Blob([h]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer()).byteLength; }catch(e){ return new Blob([h]).size; } }
var _majHTMLv59=majHTML; majHTML=function(){ _majHTMLv59.apply(this,arguments); clearTimeout(window._pdsT); window._pdsT=setTimeout(async function(){ var h=$("h-code").value; if(!h.trim()) return; var im=h.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+/g)||[], p=await poidsReel(allegerHTML(h.replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]+/g,"https://x"))); if($("h-code").value===h) $("h-poids").innerHTML="Ton fichier : "+poidsTxt(new Blob([h]).size)+" → page allégée : <b>"+poidsTxt(p)+"</b>"+(im.length?" (les photos s’ouvrent ensuite, une par une)":""); },500); };
$("h-code").addEventListener("input",function(){ majHTML(); });

/* =====================================================================
   2. Lire une boutique dans un code HTML
   ===================================================================== */
var IM_PRIX=/(?:(\d{1,3}(?:[\s.,\u00a0\u202f]\d{3})+|\d+)(?:[.,](\d{1,2}))?\s*(?:f\s?cfa|fcfa|cfa|xof|xaf|gnf|francs?|f(?![a-zà-ÿ])|€|eur(?:os?)?|\$|usd|₦|ngn|ghs|mad|dhs?|dt|ar)(?![a-zà-ÿ]))|(?:(?:€|\$|₦|fcfa|cfa|xof)\s*(\d{1,3}(?:[\s.,\u00a0\u202f]\d{3})+|\d+)(?:[.,](\d{1,2}))?)/i;
function imPrix(t){ var m=IM_PRIX.exec(String(t||"")); if(!m) return 0; return Math.round(+(String(m[1]||m[3]).replace(/[^\d]/g,"")+"."+(m[2]||m[4]||"0"))); }
function imTxt(e){ return e?String(e.textContent||"").replace(/[\s\u00a0]+/g," ").trim():""; }
function imImage(e){ if(!e) return ""; var l=[], v=function(u){ u=String(u||"").trim(); if(/^\/\//.test(u)) u="https:"+u; if(/^https:\/\//i.test(u)||/^data:image\/(png|jpe?g|webp|gif)/i.test(u)&&u.length>300) l.push(u); };
  [].forEach.call(e.tagName==="IMG"?[e]:e.querySelectorAll("img"),function(i){ if(/logo|icon|avatar|star|etoile/i.test((i.className||"")+" "+(i.alt||""))) return; ["data-src","data-lazy-src","data-original","src"].forEach(function(a){ v(i.getAttribute(a)); }); v(String(i.getAttribute("srcset")||i.getAttribute("data-srcset")||"").split(",").pop().trim().split(" ")[0]); });
  if(!l.length) [].forEach.call([e].concat([].slice.call(e.querySelectorAll("[style*=url]"))),function(x){ var m=/url\(\s*["']?([^"')]+)/i.exec(x.getAttribute("style")||""); if(m) v(m[1]); }); return l[0]||""; }
/* Le code est aussi exécuté dans une boîte fermée (sans accès à Pagéo) : beaucoup de boutiques écrivent leurs produits avec un programme */
function imExecuter(h){ return new Promise(function(ok){ var f=document.createElement("iframe"), fini=false, fin=function(x){ if(fini) return; fini=true; window.removeEventListener("message",lu); f.remove(); ok(x||""); };
  function lu(e){ if(e.source===f.contentWindow&&e.data&&typeof e.data.pgHtml==="string") fin(e.data.pgHtml.slice(0,8e6)); }
  window.addEventListener("message",lu); f.setAttribute("sandbox","allow-scripts"); f.setAttribute("aria-hidden","true"); f.style.cssText="position:fixed;left:-9999px;top:0;width:1200px;height:900px;border:0"; var s='<script>setTimeout(function(){parent.postMessage({pgHtml:document.documentElement.outerHTML},"*")},1600)</'+'script>', i=h.toLowerCase().lastIndexOf("</body>"); f.srcdoc=i>=0?h.slice(0,i)+s+h.slice(i):h+s; document.body.appendChild(f); setTimeout(fin,7000); }); }
function imLire(h){
  var d=new DOMParser().parseFromString(h,"text/html"), l=[], vus={}, R={nom:"",desc:"",couleur:"",logo:"",numero:"",faq:[],produits:l,formulaires:d.querySelectorAll("form").length};
  var bon=function(o){ o.nom=String(o.nom||"").replace(/\s+/g," ").trim().slice(0,120); var k=o.nom.toLowerCase(); if(o.nom.length<2||l.length>=200) return; if(vus[k]){ ["image","description","prix","barre","categorie"].forEach(function(c){ if(!vus[k][c]) vus[k][c]=o[c]; }); return; } vus[k]=o; l.push(o); };
  var meta=function(n){ var m=d.querySelector('meta[name="'+n+'"],meta[property="'+n+'"]'); return m?String(m.getAttribute("content")||"").trim():""; };
  /* a. Fiches écrites pour Google (Shopify, WooCommerce, YouCan…) */
  var marche=function(x,p){ if(!x||typeof x!=="object"||p>8) return; if(Array.isArray(x)) return x.forEach(function(y){ marche(y,p+1); }); var t=[].concat(x["@type"]||[]).join(" ");
    if(/\bProduct(Group)?\b/.test(t)&&x.name){ var o=[].concat(x.offers||(x.hasVariant&&[].concat(x.hasVariant)[0]||{}).offers||[])[0]||{}, im=[].concat(x.image||[])[0]; im=im&&im.url||im; bon({nom:x.name,prix:Math.round(+String(o.price||o.lowPrice||(o.priceSpecification||{}).price||0).replace(/\s/g,"").replace(",","."))||0,barre:0,description:imTxt(new DOMParser().parseFromString(String(x.description||""),"text/html").body).slice(0,1500),image:/^https:/i.test(im||"")?im:"",categorie:typeof x.category==="string"?x.category.split(/[>/]/).pop().trim().slice(0,60):""}); }
    if(/Question/.test(t)&&x.name&&x.acceptedAnswer) R.faq.push({q:imTxt({textContent:x.name}).slice(0,160),r:imTxt(new DOMParser().parseFromString(String([].concat(x.acceptedAnswer)[0].text||""),"text/html").body).slice(0,600)});
    Object.keys(x).forEach(function(k){ if(typeof x[k]==="object") marche(x[k],p+1); }); };
  [].forEach.call(d.querySelectorAll('script[type="application/ld+json"]'),function(s){ try{ marche(JSON.parse(s.textContent),0); }catch(e){} });
  /* La couleur et le numéro se lisent avant d'enlever les programmes */
  var css=[].map.call(d.querySelectorAll("style"),function(s){ return s.textContent; }).join("\n"), tc=meta("theme-color"), vc=/--[\w-]*(?:primary|principal|main|brand|accent|couleur)[\w-]*\s*:\s*(#[0-9a-f]{6}|#[0-9a-f]{3})\b/i.exec(css), hex=function(c){ return c&&c.length===4?"#"+c.slice(1).replace(/./g,"$&$&"):c; }, vif=function(c){ c=hex(c); if(!/^#[0-9a-f]{6}$/i.test(c||"")) return false; var n=parseInt(c.slice(1),16), a=[n>>16,n>>8&255,n&255]; return Math.max.apply(null,a)-Math.min.apply(null,a)>50; };
  R.couleur=vif(tc)?hex(tc):vc&&vif(vc[1])?hex(vc[1]):""; if(!R.couleur){ var nbc={}; (css.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)||[]).forEach(function(c){ if(vif(c)){ c=hex(c).toLowerCase(); nbc[c]=(nbc[c]||0)+1; } }); R.couleur=Object.keys(nbc).sort(function(a,b){ return nbc[b]-nbc[a]; })[0]||""; }
  var wa=/(?:wa\.me\/|phone=)\+?(\d{9,15})/i.exec(h); R.numero=wa?"+"+wa[1]:"";
  [].forEach.call(d.querySelectorAll("script,style,noscript,template,select,[aria-hidden=true] svg"),function(x){ x.remove(); });
  /* b. Sinon : autour de chaque prix, on cherche le nom et la photo */
  var TIT="h1,h2,h3,h4,h5,h6", NOM='[class*="title" i],[class*="titre" i],[class*="name" i],[class*="nom" i],strong,b', HORS=/livraison|total|panier|[ée]conom|frais|minimum|offert|gagne|r[ée]duction|commission/i;
  var prix=[].filter.call(d.body.querySelectorAll("*"),function(e){ var t=imTxt(e); return t.length&&t.length<70&&IM_PRIX.test(t)&&!HORS.test(t)&&!/^H[1-3]$/.test(e.tagName)&&![].some.call(e.children,function(c){ return IM_PRIX.test(imTxt(c)); }); });
  var cartes=[]; prix.forEach(function(p){ var c=p.parentElement, bonne=null; for(var i=0;c&&c!==d.body&&i<8;i++,c=c.parentElement){ var ht=[].filter.call(c.querySelectorAll(TIT),function(x){ return imTxt(x)&&!IM_PRIX.test(imTxt(x)); }).length; if(ht>1&&bonne) break; if(ht>2) break; if(ht||c.querySelector(NOM)&&!prix.some(function(q){ return q!==p&&c.contains(q)&&bonne&&!bonne.contains(q)&&!/^(DEL|S|STRIKE)$/.test(q.tagName); })) bonne=c; if(bonne&&imImage(bonne)) break; } if(bonne&&cartes.indexOf(bonne)<0) cartes.push(bonne); });
  cartes=cartes.filter(function(c){ return !cartes.some(function(x){ return x!==c&&c.contains(x); }); });
  cartes.forEach(function(c){ var pr=prix.filter(function(p){ return c.contains(p); }), v=pr.map(function(p){ return imPrix(imTxt(p)); }).filter(Boolean), propre=function(x){ var t=imTxt(x); return t.length>1&&t.length<120&&!IM_PRIX.test(t)&&!pr.some(function(p){ return p.contains(x); }); };
    var n=[].filter.call(c.querySelectorAll(TIT),propre)[0]||[].filter.call(c.querySelectorAll(NOM),propre)[0], im=c.querySelector("img[alt]"), nom=n?imTxt(n):im?im.alt:""; if(!nom||!v.length||HORS.test(nom)) return;
    var ba=pr.filter(function(p){ return p.closest("del,s,strike")||/old|ancien|barr|compare|was|before|avant/i.test(p.className||"")||/line-through/.test(p.getAttribute("style")||""); }).map(function(p){ return imPrix(imTxt(p)); })[0]||0, now=v.filter(function(x){ return x!==ba; }), px=now.length?Math.min.apply(null,now):v[0];
    var ds=[].map.call(c.querySelectorAll("p,li,[class*=desc i]"),imTxt).filter(function(t,i,a){ return t.length>12&&t!==nom&&!IM_PRIX.test(t)&&a.indexOf(t)===i; }), se=c.closest("section,[data-category]"), sh=se&&!cartes.some(function(x){ return x===se; })?[].filter.call(se.querySelectorAll("h2"),function(x){ return !cartes.some(function(y){ return y.contains(x); }); })[0]:null, cat=(c.getAttribute("data-category")||c.getAttribute("data-categorie")||(sh&&imTxt(sh))||"");
    bon({nom:nom,prix:px,barre:ba>px?ba:0,description:ds.join("\n").slice(0,1500),image:imImage(c),categorie:/nos produits|produits|boutique|catalogue|best|vedette/i.test(cat)||cat.length>40?"":cat}); });
  if(!R.faq.length) [].forEach.call(d.querySelectorAll("details"),function(x){ var s=x.querySelector("summary"), q=imTxt(s), r=imTxt(x).slice(imTxt(s).length).trim(); if(q&&r) R.faq.push({q:q.slice(0,160),r:r.slice(0,600)}); }); R.faq=R.faq.slice(0,20);
  var lg=d.querySelector('img[class*="logo" i],img[alt*="logo" i],[class*="logo" i] img,header img'), lt=d.querySelector('[class*="logo" i],[class*="brand" i],header a'); if(lg){ var u=lg.getAttribute("src")||""; if(/^(https:\/\/|data:image\/)/i.test(u)) R.logo=u; }
  R.nom=(meta("og:site_name")||(imTxt(lt).length>1&&imTxt(lt).length<40?imTxt(lt):"")||imTxt(d.querySelector("title")).split(/\s[-–—|:]\s/)[0]||imTxt(d.querySelector("h1"))).slice(0,60); R.desc=(meta("description")||meta("og:description")).slice(0,160); return R; }

/* =====================================================================
   3. Créer la boutique : par l'IA, avec un code HTML, ou soi-même
   ===================================================================== */
var IM={html:"",d:null,ia:null};
var BQ_MODELES={
  beaute:["💄","Beauté",{couleur:"#BE185D",fond:"rose",desc:"Des soins pour prendre soin de toi, livrés chez toi"}], mode:["👗","Mode",{couleur:"#111827",fond:"blanc",forme:"carre",desc:"Des vêtements et accessoires choisis avec soin"}],
  sante:["🌿","Bien-être",{couleur:"#15803D",fond:"vert",desc:"Des produits naturels pour ton bien-être"}], maison:["🏠","Maison",{couleur:"#B45309",fond:"creme",desc:"Tout pour rendre ta maison plus belle"}],
  tel:["📱","Électronique",{couleur:"#1D4ED8",fond:"bleu",desc:"Téléphones et accessoires, vérifiés avant l’envoi"}], repas:["🍲","Alimentation",{couleur:"#C2410C",fond:"creme",forme:"rond",desc:"Du bon, du frais, livré chez toi"}],
  reseau:["🤝","Marketing de réseau",{couleur:"#4F2BD9",fond:"blanc",desc:"Découvre les produits et rejoins l’équipe",boutonTxt:"Je commande"}], autre:["🛍️","Autre",{}] };
function imModeles(){ return '<label class="bqv-lab">Que vends-tu ?</label><div class="im-mod" role="radiogroup" aria-label="Que vends-tu ?">'+Object.keys(BQ_MODELES).map(function(k){ return '<label><input type="radio" name="bq-mod" value="'+k+'"'+(k==="autre"?" checked":"")+'><span>'+BQ_MODELES[k][0]+" "+BQ_MODELES[k][1]+'</span></label>'; }).join("")+'</div>'; }
function bqModele(){ var x=document.querySelector("[name=bq-mod]:checked"); return x?BQ_MODELES[x.value][2]:{}; }
var _bqRendreV59=bqRendre; bqRendre=function(){ var r=_bqRendreV59.apply(this,arguments), f=$("bq-ouvrir"); if(!f||$("im-choix")) return r;
  f.querySelector(".champ").insertAdjacentHTML("afterend",imModeles());
  f.insertAdjacentHTML("beforebegin",'<div class="im-choix" id="im-choix"><button type="button" data-im="ia"><i>✨</i><b>L’IA la prépare</b><small>Raconte ce que tu vends : textes, produits et couleurs sont prêts</small></button><button type="button" data-im="html"><i>📄</i><b>J’ai mon code HTML</b><small>Importe ton index.html : tes produits, photos et prix sont repris</small></button></div><p class="im-ou">ou fais-la toi-même</p>'); return r; };
var _bqProduitsV59=bqProduits; bqProduits=function(){ var r=_bqProduitsV59.apply(this,arguments), b=document.querySelector("#bq-corps .bqv-barre"); if(b&&!b.querySelector("[data-im]")) b.insertAdjacentHTML("beforeend",'<button class="btn btn-sec" data-im="ia">✨ Ajouter avec l’IA</button><button class="btn btn-sec" data-im="html">📄 Depuis un code HTML</button>'); return r; };
function imErreur(e){ var m=String(e&&e.message||e); return /CREDITS_INSUFFISANTS/.test(m)?"Il te faut 5 crédits. Ajoute des crédits dans « Agent Pagéo → Crédits ».":/ROBOT_PAS_ACTIVE/.test(m)?"L’intelligence artificielle n’est pas encore activée"+(USER.admin?" : ajoute la clé ANTHROPIC_API_KEY dans Cloudflare (étape 3 du guide).":". En attendant, importe ton code HTML ou fais ta boutique toi-même."):/^IA$/.test(m)?"L’IA n’a pas répondu. Tes crédits sont rendus. Réessaie dans une minute.":/^MESSAGE$/.test(m)?"Raconte un peu plus ce que tu vends.":bqErreur(e); }
function imOuvrir(q){ IM={html:"",d:null}; var neuf=!maBoutique();
  if(q==="ia") ouvrirModale('<h2 class="im-h">✨ '+(neuf?"L’IA prépare ta boutique":"Ajouter des produits avec l’IA")+'</h2><form id="im-ia">'+(neuf?'<div class="champ"><label for="im-nom">Nom de la boutique</label><input id="im-nom" maxlength="60" placeholder="Ex. Awa Beauté" value="'+esc(($("bq-nom")||{}).value||"")+'"></div>':"")+'<div class="champ"><label for="im-txt">Raconte ce que tu vends, avec les prix</label><textarea id="im-txt" rows="7" maxlength="6000" placeholder="Ex. Je vends des savons naturels à Ouagadougou. Savon noir 5000, il nettoie la peau. Huile de coco 3500. Livraison en 24 h à Ouaga, 1000 F."></textarea><small class="aide">Tu peux parler au lieu d’écrire : touche le micro de ton clavier. 5 crédits. Tu relis tout avant de publier.</small></div><div class="alerte err" id="im-err" role="alert" hidden></div><button class="btn btn-grad" style="width:100%">Préparer</button></form>');
  else ouvrirModale('<h2 class="im-h">📄 Importer un code HTML</h2><form id="im-html"><label class="im-dep">📁 <b>Choisir mon fichier index.html</b><span id="im-f-nom">ou colle ton code en dessous</span><input type="file" id="im-f" accept=".html,.htm,text/html"></label><div class="champ"><label for="im-code">Ton code HTML</label><textarea id="im-code" rows="5" class="im-code" placeholder="&lt;!DOCTYPE html&gt; …"></textarea></div><div class="alerte err" id="im-err" role="alert" hidden></div><button class="btn btn-grad" style="width:100%">Lire mes produits</button></form>'); }
function imRevoir(){ var d=IM.d, neuf=!maBoutique(), l=d.produits, sansPrix=l.filter(function(p){ return !p.prix; }).length;
  ouvrirModale('<h2 class="im-h">'+(l.length?l.length+" produit"+(l.length>1?"s":"")+" trouvé"+(l.length>1?"s":""):"Aucun produit trouvé")+'</h2>'+(l.length?'<p class="aide">Vérifie les noms et les prix. Décoche ce que tu ne veux pas.'+(sansPrix?" Un produit sans prix reste caché.":"")+'</p>':'<p class="aide">Je n’ai pas vu de prix à côté d’un nom de produit dans ce code. Tu peux garder la page telle quelle : ses formulaires enverront les commandes dans Pagéo.</p>')+'<form id="im-garder">'+
    (neuf&&l.length?'<div class="champ"><label for="im-nom">Nom de la boutique</label><input id="im-nom" maxlength="60" required value="'+esc(d.nom||"Ma boutique")+'"></div>':"")+(l.length?'<div class="im-l">'+l.map(function(p,i){ return '<div class="im-p"><input type="checkbox" data-i="'+i+'" checked aria-label="Garder '+esc(p.nom)+'"><span class="bqv-ph">'+(p.image?'<img src="'+esc(p.image)+'" alt="">':"🛍️")+'</span><div><input data-n aria-label="Nom" maxlength="120" value="'+esc(p.nom)+'"><input data-p aria-label="Prix" inputmode="numeric" placeholder="Prix" value="'+(p.prix||"")+'"></div></div>'; }).join("")+'</div>':"")+
    (!neuf&&l.length&&(d.desc||d.faq.length)?'<label class="case"><input type="checkbox" id="im-regl"> Reprendre aussi la présentation, la couleur et les questions</label>':"")+'<div class="alerte err" id="im-err" role="alert" hidden></div>'+(l.length?'<button class="btn btn-grad" style="width:100%" id="im-ok">'+(neuf?"Créer ma boutique":"Ajouter à ma boutique")+'</button>':"")+(IM.html?'<button type="button" class="btn btn-sec" data-im-page style="width:100%;margin-top:8px">Garder plutôt mon design exact, en page HTML</button>':"")+'</form>'); }
function imReglages(d){ var r={}; if(d.desc) r.desc=String(d.desc).slice(0,160); if(d.annonce) r.annonce=String(d.annonce).slice(0,120); if(d.apropos) r.apropos=String(d.apropos).split(/\n+/).filter(Boolean).map(function(t){ return "<p>"+esc(t)+"</p>"; }).join("").slice(0,20000); if(/^#[0-9a-f]{6}$/i.test(d.couleur||"")) r.couleur=r.boutonCoul=d.couleur; if(BQ_FONDS[d.fond]) r.fond=d.fond; if((d.faq||[]).length) r.faq=d.faq.slice(0,20); return r; }
async function imGarder(bt){ var d=IM.d, p=maBoutique(), T=window.Pageo.sb, l=[].map.call(document.querySelectorAll(".im-p"),function(x){ var c=x.querySelector("[data-i]"); return c.checked?Object.assign({},d.produits[+c.dataset.i],{nom:x.querySelector("[data-n]").value.trim(),prix:bqEntier(x.querySelector("[data-p]").value)||0}):null; }).filter(function(x){ return x&&x.nom; }); if(!l.length) return bqMsg("im-err","Coche au moins un produit.");
  var nom=$("im-nom")?$("im-nom").value.trim():"", regl=$("im-regl")&&$("im-regl").checked, n=0, rate=0; if(!p&&!nom) return bqMsg("im-err","Écris le nom de ta boutique."); bt.disabled=true; bqMsg("im-err","");
  try{
    if(!p){ var slug="boutique", k=2; while(PAGES.some(function(x){ return x.slug===slug; })) slug="boutique-"+(k++); var num=numeroVendeur()||d.numero||"", r=Object.assign({desc:"",logo:"",couleur:"#4F2BD9",monnaie:"FCFA",numero:num,whatsapp:num?"oui":"non",zones:[],autres:"",merci:""},imReglages(d)); if(d.logo) try{ r.logo=/^data:/.test(d.logo)?await bqEnvoyer(d.logo,400):d.logo; }catch(e){}
      lignesOuErreurBq(await T.from("pages").insert({proprietaire:USER.id,titre:nom,type:"boutique",slug:slug,mode:"visuel",contenu:bqContenu({},r,r.logo||"")}).select("id")); await chargerTout(); }
    else if(regl){ var c=bqContenu(p,Object.assign({},(p.contenu||{}).boutique||{},imReglages(d)),((p.contenu||{}).partage||{}).image||""); lignesOuErreurBq(await T.from("pages").update({contenu:c}).eq("id",p.id).select("id")); p.contenu=c; }
    var deja={}; lignesOuErreurBq(await T.from("produits").select("nom").eq("proprietaire",USER.id)).forEach(function(x){ deja[x.nom.trim().toLowerCase()]=1; }); var sauf=0;
    for(var i=l.length-1;i>=0;i--){ var x=l[i]; bt.textContent="Ajout… "+(l.length-i)+" / "+l.length; if(deja[x.nom.toLowerCase()]){ sauf++; continue; } var im=[]; if(x.image) try{ im=[/^data:/.test(x.image)?await bqEnvoyer(x.image):x.image].filter(bqImage); }catch(e){ rate++; }
      var de=String(x.description||"").trim(); lignesOuErreurBq(await T.from("produits").insert({nom:x.nom.slice(0,120),prix:x.prix,prix_barre:x.barre>x.prix&&x.prix?x.barre:null,description:de.slice(0,3900),utilisation:String(x.utilisation||"").slice(0,3000),categorie:String(x.categorie||"").slice(0,60),images:im,actif:x.prix>0}).select("id")); deja[x.nom.toLowerCase()]=1; n++; }
    fermerModale(); BQ.onglet="produits"; BQ.produits=null; if(location.hash!=="#boutique") location.hash="#boutique"; else ecranBoutique(); toast("🎉 "+n+" produit"+(n>1?"s":"")+" ajouté"+(n>1?"s":"")+(sauf?", "+sauf+" déjà là":"")+(rate?". "+rate+" photo(s) à remettre":"")+". Relis, puis partage ton lien !"); await bqCharger(); bqImagePartage(); }
  catch(e){ bt.disabled=false; bt.textContent="Réessayer"; bqMsg("im-err",(n?n+" produit(s) ajouté(s), puis : ":"")+imErreur(e)); } }
document.addEventListener("submit",async function(e){ var f=e.target; if(["im-ia","im-html","im-garder"].indexOf(f.id)<0) return; e.preventDefault(); var b=f.querySelector(".btn-grad"), t0=b.textContent; if(b.disabled) return;
  if(f.id==="im-garder") return imGarder(b);
  if(f.id==="im-html"){ IM.html=$("im-code").value; if(IM.html.trim().length<40) return bqMsg("im-err","Choisis ton fichier, ou colle ton code."); b.disabled=true; b.textContent="Lecture…"; var a=imLire(IM.html), x=await imExecuter(IM.html), z=x?imLire(x):a; IM.d=z.produits.length>=a.produits.length?z:a; if(!IM.d.desc) IM.d.desc=a.desc; if(document.body.contains(b)) imRevoir(); return; }
  var nom=$("im-nom")?$("im-nom").value.trim():(maBoutique()||{}).titre||"", tx=$("im-txt").value.trim(); if(tx.length<10) return bqMsg("im-err","Raconte un peu plus ce que tu vends."); b.disabled=true; b.textContent="L’IA écrit… environ 30 secondes"; bqMsg("im-err","");
  try{ var o=(await v59Api("/api/boutique",{method:"POST",body:{nom:nom,texte:tx}})).boutique; IM.html=""; IM.d=Object.assign({faq:[],produits:[]},o,{nom:nom||o.nom}); if(document.body.contains(b)) imRevoir(); }catch(er){ b.disabled=false; b.textContent=t0; bqMsg("im-err",imErreur(er)); } });
document.addEventListener("click",function(e){ var t=e.target, b; if(!t.closest) return; if(b=t.closest("[data-im]")) return imOuvrir(b.dataset.im);
  if(t.closest("[data-im-page]")){ var h=IM.html; fermerModale(); ED.idEdition=null; typeCree="vente"; HPARTAGE={titre:"",image:""}; delete $("h-titre").dataset.touche; $("h-titre").value=""; $("h-code").value=h; location.hash="#html"; majHTML(); } });
document.addEventListener("change",function(e){ if(e.target.id!=="im-f") return; var f=e.target.files[0]; if(!f) return; if(f.size>30e6) return bqMsg("im-err","Ce fichier est trop gros (30 Mo au maximum)."); f.text().then(function(t){ $("im-code").value=t; $("im-f-nom").textContent="✅ "+f.name+" · "+poidsTxt(f.size); }); });

/* =====================================================================
   4. Nom de domaine : l'état vient de Cloudflare, jamais inventé
   ===================================================================== */
var DM={pret:null,e:null,err:""};
function dmErreur(e){ var m=String(e&&e.message||e); return /^PREMIUM$/.test(m)?"Le nom de domaine fait partie de Premium.":/^ADRESSE$/.test(m)?"Écris une adresse complète, par exemple www.ma-marque.com ou boutique.ma-marque.com":/DEJA_PRIS/.test(m)?"Cette adresse est déjà reliée à un autre compte Pagéo.":/CLOUDFLARE/.test(m)?"Cloudflare a refusé : "+(e.detail||"réessaie plus tard"):/PAS_ACTIVE/.test(m)?"Les noms de domaine ne sont pas encore activés.":msgErreur(e); }
domaine=function(){ var z=document.querySelector("#s-domaine .deux"); if(!z) return; if(!$("dm-z")) z.innerHTML='<div class="carte"><h3>Ton adresse Pagéo</h3><p class="aide" style="margin:4px 0 10px">Gratuite et toujours active.</p><div class="lien-boite"><span id="adr-pageo"></span><button class="btn btn-sec btn-pe" data-copier-id="adr-pageo">Copier</button></div></div><div class="carte" id="dm-z"></div>';
  $("adr-pageo").textContent=location.host+"/"+USER.code.toLowerCase()+"/…"; dmRendre(); dmCharger(); };
async function dmCharger(v){ try{ if(DM.pret===null) DM.pret=!!(await (await fetch("/api/domaine")).json()).pret; if(DM.pret){ DM.e=await v59Api("/api/domaine"+(v?"?verifier=1":"")); } DM.err=""; }catch(e){ DM.err=dmErreur(e); } dmRendre(); }
function dmPages(v){ return '<div class="champ"><label for="dm-page">La page qui s’ouvre</label><select id="dm-page"><option value="">Ma boutique, sinon ma dernière page</option>'+PAGES.filter(function(p){ return !p.supprimee&&!p.brouillon; }).map(function(p){ return '<option value="'+esc(p.id)+'"'+(p.id===v?" selected":"")+'>'+esc(p.titre)+'</option>'; }).join("")+'</select></div>'; }
function dmRendre(){ var z=$("dm-z"), d=DM.e; if(!z) return; var h='<h3>Ton propre nom de domaine <span class="puce p-in">Premium</span></h3>'+(DM.err?'<div class="alerte err">'+esc(DM.err)+'</div>':"");
  if(DM.pret===null) h+='<p class="aide">Chargement…</p>'; else if(!DM.pret) h+='<div class="alerte warn">Pas encore activé.'+(USER.admin?" Suis l’étape « Noms de domaine » du guide : trois réglages dans Cloudflare.":" Ton adresse Pagéo marche déjà pour toutes tes pages.")+'</div>';
  else if(d&&d.domaine){ var s=d.domaine.split("."), n=s.slice(0,Math.max(1,s.length-(/\.(co|com|org|net|gouv|edu)\.[a-z]{2}$/.test(d.domaine)?3:2))).join(".");
    h+='<p class="dm-n"><b>'+esc(d.domaine)+'</b> <span class="puce '+(d.actif?"p-ok":"p-al")+'">'+(d.actif?"Connecté":"En attente")+'</span></p>'+(d.actif?'<a class="btn btn-sec btn-pe" target="_blank" rel="noopener" href="https://'+esc(d.domaine)+'">Ouvrir</a>':'<ol class="dm-e"><li>Ouvre le site où tu as acheté ton nom de domaine, rubrique <b>DNS</b>.</li><li>Ajoute cette ligne :</li></ol><div class="tz"><table class="dns"><tr><th>Type</th><th>Nom</th><th>Valeur</th></tr><tr><td><code>CNAME</code></td><td><code>'+esc(n)+'</code></td><td><code>'+esc(d.cible)+'</code></td></tr></table></div><p class="aide">Cela peut prendre de quelques minutes à 24 heures.</p><button class="btn btn-pri btn-pe" data-dm-v>Vérifier</button>')+dmPages(d.page)+'<div class="bqv-pied"><button class="btn btn-sec btn-pe" data-dm-p>Enregistrer la page</button><button class="btn-lien bqv-sup" data-dm-s>Retirer ce domaine</button></div>'; }
  else h+='<p class="aide">Tu as déjà un nom de domaine ? Tes clients verront ton adresse, pas celle de Pagéo. Un sous-domaine marche aussi : <b>boutique.ma-marque.com</b>. Sans rien devant, nous mettons <b>www</b>.</p><div class="champ"><label for="dm-d">Ton adresse</label><input id="dm-d" inputmode="url" autocapitalize="none" spellcheck="false" placeholder="www.ma-marque.com"></div>'+dmPages("")+'<button class="btn btn-grad" data-dm-ok>Connecter</button>'; z.innerHTML=h; }
document.addEventListener("click",async function(e){ var t=e.target, b; if(!t.closest||!(b=t.closest("[data-dm-ok],[data-dm-v],[data-dm-p],[data-dm-s]"))) return; var k=b.dataset, d;
  if("dmS" in k&&!confirm("Retirer ce nom de domaine ? Tes pages restent ouvertes sur ton adresse Pagéo.")) return;
  if("dmOk" in k){ d=$("dm-d").value.trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/.*$/,""); if(d.split(".").length===2) d="www."+d; } b.disabled=true;
  try{ if("dmV" in k){ await dmCharger(1); if(DM.e&&!DM.e.actif) toast("Pas encore relié. Vérifie la ligne DNS, puis réessaie plus tard."); return; } if("dmS" in k){ await v59Api("/api/domaine",{method:"DELETE"}); DM.e=null; } else DM.e=await v59Api("/api/domaine",{method:"POST",body:{domaine:d||DM.e.domaine,page:$("dm-page").value}}); DM.err=""; dmRendre(); toast("dmS" in k?"Domaine retiré":"Enregistré ✅"); }catch(er){ b.disabled=false; toast(dmErreur(er)); } });

/* =====================================================================
   5. Vidéos : 360, 480 et 720, préparées par le téléphone ou l'ordinateur du vendeur
   ===================================================================== */
var ST_Q=[[360,520e3],[480,950e3],[720,1900e3]];
function stLecteur(f){ return stLien(f)+"?lecteur=1"; }
function stQual(f){ return (ST.q||[]).filter(function(x){ return x.parent===f.id; }).map(function(x){ return x.qualite; }).sort(function(a,b){ return a-b; }); }
async function stQualites(id,cle,nom,source){
  var e={k:"q"+Date.now(),nom:nom,pc:0,conv:true,etat:"Préparation des qualités…",f:{size:0}}, M, I=null, fait=[]; ST.envois.push(e); stMajEnvois(); stVeille();
  try{
    if(!window.VideoEncoder) throw new Error("PAS_ICI"); M=await import("/outil-video.js");
    I=new M.Input({source:source?new M.BlobSource(source):new M.UrlSource("/media/"+cle),formats:M.ALL_FORMATS}); var v=await I.getPrimaryVideoTrack(); if(!v) throw new Error("PAS_ICI");
    var w=await v.getDisplayWidth(), h=await v.getDisplayHeight(), duree=await I.computeDuration(), court=Math.min(w,h), l=ST_Q.filter(function(q){ return q[0]<court; }); if(!l.length) l=[]; var deja=stQual({id:id});
    for(var i=0;i<l.length;i++){ if(e.fin) return; var q=l[i][0]; if(deja.indexOf(q)>=0) continue; var o={codec:"avc",bitrate:l[i][1]}; o[w<h?"width":"height"]=q; /* la forme de la vidéo ne change pas */
      /* Longue vidéo : écrite au fur et à mesure sur l'appareil, pour ne pas remplir la mémoire */
      var poche=null, cible; if(duree*l[i][1]/8>15e7&&navigator.storage&&navigator.storage.getDirectory) try{ var dos=await navigator.storage.getDirectory(); poche=await dos.getFileHandle("pageo-"+q+".mp4",{create:true}); cible=new M.StreamTarget(await poche.createWritable(),{chunked:true}); }catch(x){ poche=null; } if(!poche) cible=new M.BufferTarget();
      var O=new M.Output({format:new M.Mp4OutputFormat({fastStart:poche?false:"in-memory"}),target:cible}), C=await M.Conversion.init({input:I,output:O,video:o,showWarnings:false}); if(!C.isValid||C.discardedTracks.some(function(x){ return x.track.type==="audio"||x.track.type==="video"&&x.track===v; })) throw new Error("PAS_ICI");
      C.onProgress=function(p){ e.pc=p*100; e.etat="Préparation "+q+"p… "+Math.floor(p*100)+" %. Garde cette page ouverte."; if(Date.now()-(e.vu||0)>400){ e.vu=Date.now(); stMajEnvois(); } }; e.stop=function(){ C.cancel(); }; await C.execute(); if(e.fin) return; e.stop=null;
      var B=poche?await poche.getFile():new Blob([cible.buffer],{type:"video/mp4"}), s={k:Date.now()+"-q"+q,f:B,nom:nom+" ("+q+"p)",type:"video/mp4",cat:"autre",pc:0,plus:{parent:id,qualite:q}}; ST.envois.push(s); e.etat=q+"p prête, envoi…"; await stEnvoyer(s);
      while(ST.envois.indexOf(s)>=0&&!s.fin&&!e.fin){ if(s.erreur&&!s.reseau) throw new Error("PLEIN_Q"); await new Promise(function(z){ setTimeout(z,700); }); } if(poche) dos.removeEntry("pageo-"+q+".mp4").catch(function(){}); if(s.fin) return; fait.push(q+"p"); }
    if(fait.length) toast("Qualités prêtes : "+fait.join(", ")+" ✅"); else if(source===null) toast("Cette vidéo est déjà assez légère.");
  }catch(x){ if(e.fin) return; console.warn("Qualités",x); toast(x.message==="PLEIN_Q"?"La vidéo est en ligne. Une qualité n’a pas pu être ajoutée : vérifie ta place.":"La vidéo est en ligne. Cet appareil ne sait pas préparer les autres qualités : ouvre Pagéo dans Chrome sur un ordinateur, puis touche « Créer les qualités »."); }
  finally{ ST.envois=ST.envois.filter(function(x){ return x!==e; }); stMajEnvois(); stVeille(); if(I) try{ I.dispose(); }catch(x){} if(fait.length) stCharger(); } }
document.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("[data-st-q]"); if(!b) return; var f=(ST.l||[]).filter(function(x){ return x.id===b.dataset.stQ; })[0]; if(!f||ST.envois.some(function(x){ return x.conv; })) return toast("Une préparation est déjà en cours."); b.disabled=true; stQualites(f.id,f.cle,f.nom,null); });

/* =====================================================================
   6. Agent Pagéo : relié à WhatsApp, conversations en direct
   ===================================================================== */
var AG={c:null,pret:null,m:[],client:"",pauses:{},lu:false,t:0};
function agErreur(e){ var m=String(e&&e.message||e); return /^CHAMPS$/.test(m)?"Vérifie les trois cases : deux numéros et le jeton, sans espace.":/META_REFUSE/.test(m)?"Meta ne reconnaît pas ces informations. "+(e.detail||"Vérifie le jeton et les deux identifiants."):/META_ABONNEMENT/.test(m)?"Le jeton n’a pas la permission « whatsapp_business_management ». "+(e.detail||""):/NUMERO_PRIS/.test(m)?"Ce numéro est déjà relié à un autre compte.":/DELAI_24H/.test(m)?"Ce client n’a pas écrit depuis 24 h : WhatsApp interdit de lui répondre ici. Écris-lui depuis ton téléphone.":/META_ENVOI/.test(m)?"WhatsApp n’a pas accepté le message. Réessaie.":/PAS_ACTIVE/.test(m)?"WhatsApp n’est pas encore activé dans Cloudflare.":bqErreur(e); }
async function agCharger(){ try{ if(AG.pret===null) fetch("/api/whatsapp").then(function(r){ return r.json(); }).then(function(x){ AG.pret=!!x.pret; AG.manque=x.manque||[]; agBloc(); }).catch(function(){});
    var sb=window.Pageo.sb, x=await Promise.all([sb.from("whatsapp_comptes").select("proprietaire,phone_id,numero,nom,actif").eq("proprietaire",USER.id).maybeSingle(),sb.from("whatsapp_messages").select("id,client,nom,qui,texte,humain,cree_le").eq("proprietaire",USER.id).order("id",{ascending:false}).limit(400),sb.from("whatsapp_pauses").select("client").eq("proprietaire",USER.id)]);
    if(x[0].error||x[1].error) return; AG.c=x[0].data; var neuf=JSON.stringify(x[1].data)!==JSON.stringify(AG.m); AG.m=x[1].data||[]; AG.pauses={}; (x[2].data||[]).forEach(function(p){ AG.pauses[p.client]=1; }); var prem=!AG.lu; AG.lu=true; if(location.hash!=="#robot"||ROB.sale) return; if(ROB.ong==="conversations"){ if(neuf||prem) agConv(); } else if(prem&&ROB.r) robRendre(); else agBloc(); }catch(e){} }
var _robChargerV59=robCharger; robCharger=function(){ agCharger(); return _robChargerV59.apply(this,arguments); };
setInterval(function(){ if(location.hash==="#robot"&&ROB.ong==="conversations"&&!document.hidden&&REEL&&USER.id) agCharger(); },8000);
function agBloc(){ var z=$("ag-wa"); if(!z||z.contains(document.activeElement)) return; var c=AG.c;
  if(c){ z.innerHTML='<div class="alerte '+(c.actif?"ok":"warn")+'"><b>'+esc(c.numero||c.nom||"Ton numéro")+'</b> est relié. '+(c.actif?"L’agent répond à tes clients.":"L’agent est en pause.")+'</div><div class="bqv-pied"><button type="button" class="btn btn-sec" data-ag="'+(c.actif?"pause":"reprendre")+'">'+(c.actif?"Mettre en pause":"Remettre en marche")+'</button><button type="button" class="btn-lien bqv-sup" data-ag="delier">Délier</button></div>'; return; }
  if(!USER.admin){ z.innerHTML='<div class="alerte info">La liaison avec WhatsApp ouvre bientôt pour les vendeurs. Prépare ton agent et essaie-le : tout sera prêt.</div>'; return; }
  if(!AG.pret){ z.innerHTML='<div class="alerte warn">Il reste des réglages à ajouter dans Cloudflare'+(AG.manque&&AG.manque.length?" : <b>"+AG.manque.map(esc).join(", ")+"</b>":"")+'. Suis l’étape « Agent sur WhatsApp » du guide.</div>'; return; }
  z.innerHTML='<p class="aide">Copie ces trois informations depuis ton application Meta (guide, étape « Agent sur WhatsApp »).</p><div class="champ"><label for="ag-p">Identifiant du numéro de téléphone</label><input id="ag-p" inputmode="numeric" autocomplete="off"></div><div class="champ"><label for="ag-w">Identifiant du compte WhatsApp Business</label><input id="ag-w" inputmode="numeric" autocomplete="off"></div><div class="champ"><label for="ag-j">Jeton permanent</label><input id="ag-j" type="password" autocomplete="off"></div><button type="button" class="btn btn-ver" data-ag="relier">Relier mon WhatsApp</button>'; }
function agConv(){ var z=$("rob-corps"), l=[], m={}; if(!z) return; var ta=$("ag-txt"), garde=ta&&ta.value; AG.m.forEach(function(x){ if(!m[x.client]){ m[x.client]={c:x.client,nom:"",d:x,l:[]}; l.push(m[x.client]); } m[x.client].l.push(x); if(!m[x.client].nom) m[x.client].nom=x.nom; });
  if(!l.length){ z.innerHTML='<div class="carte bqv-vide"><b>Aucune conversation</b><p class="aide">'+(AG.c?"Dès qu’un client écrit à ton numéro, la discussion s’affiche ici.":"Relie d’abord ton WhatsApp, dans le premier onglet.")+'</p></div>'; return; }
  var a=m[AG.client]; z.innerHTML='<div class="ag'+(a?" ouvert":"")+'"><div class="ag-l">'+l.map(function(x){ var h=x.l.filter(function(y){ return y.qui!=="vendeur"; })[0]; return '<button type="button" data-ag-c="'+esc(x.c)+'" aria-pressed="'+(x.c===AG.client)+'"><b>'+esc(x.nom||"+"+x.c)+'</b>'+(h&&h.humain&&x.d.qui!=="vendeur"?'<span class="puce p-er">À toi</span>':AG.pauses[x.c]?'<span class="puce p-al">Toi</span>':"")+'<small>'+esc(x.d.texte.slice(0,60))+'</small></button>'; }).join("")+'</div>'+(a?'<div class="ag-f"><div class="ag-h"><button type="button" class="btn-lien" data-ag-c="">←</button><b>'+esc(a.nom||"+"+a.c)+'</b><button type="button" class="btn btn-sec btn-pe" data-ag="'+(AG.pauses[a.c]?"rendre":"prendre")+'">'+(AG.pauses[a.c]?"🤖 Rendre à l’agent":"✋ Je réponds moi-même")+'</button></div><div class="ag-m">'+a.l.slice().reverse().map(function(x){ return '<div class="wa-b'+(x.qui==="client"?"":" moi")+'">'+(x.qui==="client"?"":'<small>'+(x.qui==="agent"?"🤖 Agent":"✋ Toi")+'</small>')+esc(x.texte).replace(/\n/g,"<br>")+'</div>'; }).join("")+'</div><form id="ag-e"><textarea id="ag-txt" rows="2" maxlength="4000" aria-label="Ta réponse" placeholder="Ta réponse"></textarea><button class="btn btn-ver">Envoyer</button></form></div>':"")+'</div>';
  if(garde&&$("ag-txt")){ $("ag-txt").value=garde; $("ag-txt").focus(); } var f=document.querySelector(".ag-m"); if(f) f.scrollTop=f.scrollHeight; }
document.addEventListener("click",async function(e){ var t=e.target, b; if(!t.closest) return; if(b=t.closest("[data-ag-c]")){ AG.client=b.dataset.agC; if($("ag-txt")) $("ag-txt").value=""; return agConv(); } if(!(b=t.closest("[data-ag]"))) return; var k=b.dataset.ag, sb=window.Pageo.sb, r;
  if(k==="delier"&&!confirm("Délier ce numéro ? L’agent ne répondra plus.")) return; b.disabled=true;
  try{ if(k==="relier"){ r=await v59Api("/api/whatsapp?action=relier",{method:"POST",body:{phone_id:$("ag-p").value.trim(),waba_id:$("ag-w").value.trim(),jeton:$("ag-j").value.trim()}}); toast("WhatsApp relié ✅ "+(r.numero||"")); }
    else if(k==="pause"||k==="reprendre") await v59Api("/api/whatsapp?action=actif",{method:"POST",body:{actif:k==="reprendre"}}); else if(k==="delier") await v59Api("/api/whatsapp?action=delier",{method:"POST",body:{}});
    else { r=k==="prendre"?await sb.from("whatsapp_pauses").insert({proprietaire:USER.id,client:AG.client}):await sb.from("whatsapp_pauses").delete().eq("proprietaire",USER.id).eq("client",AG.client); if(r.error&&r.error.code!=="23505") throw r.error; if(k==="prendre") AG.pauses[AG.client]=1; else delete AG.pauses[AG.client]; return agConv(); }
    if(document.activeElement) document.activeElement.blur(); AG.lu=false; await agCharger(); }catch(er){ b.disabled=false; toast(agErreur(er)); } });
document.addEventListener("submit",async function(e){ if(e.target.id!=="ag-e") return; e.preventDefault(); var t=$("ag-txt"), b=e.target.querySelector("button"), v=t.value.trim(); if(!v||b.disabled) return; b.disabled=true; try{ await v59Api("/api/whatsapp?action=ecrire",{method:"POST",body:{client:AG.client,texte:v}}); t.value=""; await agCharger(); }catch(er){ toast(agErreur(er)); } b.disabled=false; });

/* ================= Démarrage ================= */
if(typeof PUBLIC!=="undefined"&&PUBLIC&&REEL){ var _prete=function(){ window.PAGEO_PRET=1; window.dispatchEvent(new Event("pageo-pret")); }; afficherPagePublique().then(_prete,_prete); }
else if(APERCU_BOUTIQUE) demarrerApercu();
else { majProfilHaut(); appliquerLiens(); appliquerPlan(); initPubs(); rendreNotifs(); var _ici=function(){ window.PAGEO_APP=1; window.dispatchEvent(new Event("pageo-app")); }; if(REEL) demarrerReel().then(_ici,_ici); else { route(); _ici(); } }
})();
