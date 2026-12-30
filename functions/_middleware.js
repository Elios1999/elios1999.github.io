// =====================================================================
//  PAGÉO — Image et titre de partage pour chaque page (Facebook, WhatsApp)
//
//  ✅ Sur Cloudflare Pages : ce fichier s'active tout seul.
//     Quand quelqu'un colle le lien d'une page (ex. /biensant/mon-astuce)
//     sur Facebook ou WhatsApp, il reçoit l'image et le titre de CETTE page.
//  💤 Sur GitHub Pages : ce fichier est ignoré, il ne gêne rien.
//
//  ⚙️ Si tu changes de projet Supabase, modifie seulement les 2 lignes ci-dessous
//     (les mêmes que dans index.html). Jamais la clé « service_role ».
//  © Pagéo. Tous droits réservés.
// =====================================================================

const SUPABASE_URL = "https://wurirnqjilzitkkwsfoo.supabase.co";
const SUPABASE_CLE_PUBLIQUE = "sb_publishable_ceiKUtWwppGRxLCYKsrKKw_sVsdy3CA";

const DESCRIPTIONS = {
  astuce: "Découvre cette astuce 👉 clique pour voir la vidéo.",
  vente: "Commande maintenant, livraison rapide 👉 clique pour voir.",
  boutique: "Choisis tes articles, paie à la livraison 👉 clique pour voir la boutique.",
  inscription: "Inscris-toi gratuitement 👉 clique pour rejoindre.",
};

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function appel(nom, corps) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${nom}`, {
    method: "POST",
    headers: { apikey: SUPABASE_CLE_PUBLIQUE, "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  if (!r.ok) return null;
  const t = await r.text();
  return t && t !== "null" ? JSON.parse(t) : null;
}

async function infosPartage(code, slug) {
  const corps = { p_code: code, p_slug: slug };
  // 1) Fonction légère (fichier SQL n° 7)
  try { const d = await appel("page_partage", corps); if (d) return d; } catch (e) {}
  // 2) Secours : la fonction habituelle des pages publiques
  try {
    const p = await appel("page_publique", corps);
    if (!p) return null;
    const pa = (p.contenu && p.contenu.partage) || {};
    return { titre: pa.titre || p.titre, image: pa.image || "", type: p.type };
  } catch (e) { return null; }
}


/* ---------- Pages en code HTML : envoyées directement, sans charger toute l'application ---------- */
const KIT = "(function(){\nvar TZ={\"Africa/Ouagadougou\":\"BF\",\"Africa/Abidjan\":\"CI\",\"Africa/Dakar\":\"SN\",\"Africa/Bamako\":\"ML\",\"Africa/Porto-Novo\":\"BJ\",\"Africa/Lome\":\"TG\",\"Africa/Douala\":\"CM\",\"Africa/Niamey\":\"NE\",\"Africa/Conakry\":\"GN\",\"Africa/Libreville\":\"GA\",\"Africa/Kinshasa\":\"CD\",\"Africa/Lubumbashi\":\"CD\",\"Africa/Brazzaville\":\"CG\",\"Africa/Casablanca\":\"MA\",\"Africa/Algiers\":\"DZ\",\"Africa/Tunis\":\"TN\",\"Africa/Lagos\":\"NG\",\"Africa/Accra\":\"GH\",\"Africa/Nairobi\":\"KE\",\"Africa/Kigali\":\"RW\",\"Africa/Bujumbura\":\"BI\",\"Africa/Ndjamena\":\"TD\",\"Africa/Bangui\":\"CF\",\"Africa/Nouakchott\":\"MR\",\"Africa/Johannesburg\":\"ZA\",\"Africa/Cairo\":\"EG\",\"Indian/Antananarivo\":\"MG\",\"Europe/Paris\":\"FR\",\"Europe/Brussels\":\"BE\",\"Europe/Zurich\":\"CH\",\"Europe/Luxembourg\":\"LU\",\"America/Montreal\":\"CA\",\"America/Toronto\":\"CA\",\"America/New_York\":\"US\",\"Europe/London\":\"GB\",\"Europe/Madrid\":\"ES\",\"Europe/Rome\":\"IT\",\"Europe/Berlin\":\"DE\"};\nvar INDICATIFS=\"AF93,AL355,DZ213,AD376,AO244,AG1,AR54,AM374,AU61,AT43,AZ994,BS1,BH973,BD880,BB1,BY375,BE32,BZ501,BJ229,BT975,BO591,BA387,BW267,BR55,BN673,BG359,BF226,BI257,KH855,CM237,CA1,CV238,CF236,TD235,CL56,CN86,CO57,KM269,CG242,CD243,CR506,CI225,HR385,CU53,CY357,CZ420,DK45,DJ253,DM1,DO1,EC593,EG20,SV503,GQ240,ER291,EE372,SZ268,ET251,FJ679,FI358,FR33,GA241,GM220,GE995,DE49,GH233,GR30,GD1,GT502,GN224,GW245,GY592,HT509,HN504,HK852,HU36,IS354,IN91,ID62,IR98,IQ964,IE353,IL972,IT39,JM1,JP81,JO962,KZ7,KE254,KI686,KW965,KG996,LA856,LV371,LB961,LS266,LR231,LY218,LI423,LT370,LU352,MO853,MG261,MW265,MY60,MV960,ML223,MT356,MH692,MR222,MU230,MX52,FM691,MD373,MC377,MN976,ME382,MA212,MZ258,MM95,NA264,NR674,NP977,NL31,NZ64,NI505,NE227,NG234,KP850,MK389,NO47,OM968,PK92,PW680,PS970,PA507,PG675,PY595,PE51,PH63,PL48,PT351,PR1,QA974,RE262,RO40,RU7,RW250,KN1,LC1,VC1,WS685,SM378,ST239,SA966,SN221,RS381,SC248,SL232,SG65,SK421,SI386,SB677,SO252,ZA27,KR82,SS211,ES34,LK94,SD249,SR597,SE46,CH41,SY963,TW886,TJ992,TZ255,TH66,TL670,TG228,TO676,TT1,TN216,TR90,TM993,TV688,UG256,UA380,AE971,GB44,US1,UY598,UZ998,VU678,VA39,VE58,VN84,YE967,ZM260,ZW263,GP590,MQ596,GF594,YT262,NC687,PF689,XK383,CW599,AW297,BM1,KY1,GL299,GI350,FO298\"\n;\nvar BADGE_TEXTE=\"Tu es e-commerçant, formateur ou entrepreneur web ? Crée ta page comme celle-ci avec Pagéo.\";\nvar REGLAGES={badgeTexte:\"\"};\nfunction esc(t){ return (t==null?\"\":String(t)).replace(/&/g,\"&amp;\").replace(/<\/g,\"&lt;\").replace(/>/g,\"&gt;\").replace(/\"/g,\"&quot;\").replace(/'/g,\"&#39;\"); }\nfunction badgeVisible(bd){ return !(bd&&bd.masquer); }\nfunction badgePageo(bd,premium,code,force){\n  bd=bd||{}; if(!force&&!badgeVisible(bd,premium)) return \"\";\n  var lien=location.origin+\"/?ref=\"+encodeURIComponent(String(code||\"\").toUpperCase()), t=(REGLAGES.badgeTexte||\"\").trim(), txt=t&&t.length<=60?t:\"Crée ta page comme celle-ci avec Pagéo\";\n  /* barre fine et discrète, qui s'accorde avec toutes les pages */\n  return '<style>.bdg-p{font-family:system-ui,-apple-system,sans-serif;display:flex;justify-content:center;margin:16px auto 8px;padding:0 10px}.bdg-p a{display:inline-flex;align-items:center;gap:8px;max-width:100%;padding:7px 8px 7px 14px;border-radius:999px;background:rgba(255,255,255,.92);border:1px solid rgba(21,17,46,.12);color:#15112E;box-shadow:0 4px 14px rgba(0,0,0,.12);text-decoration:none;font-size:12.5px;line-height:1.2;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.bdg-p .bdg-t{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bdg-p b{flex:none;background:linear-gradient(90deg,#5B2BE0,#F97316);color:#fff;font-weight:800;padding:5px 10px;border-radius:999px;font-size:12px}<\/style>'+\n    '<div class=\"bdg-p\"><a href=\"'+esc(lien)+'\" target=\"_blank\" rel=\"noopener\"><span class=\"bdg-t\">✨ '+esc(txt)+'<\/span><b>Essayer →<\/b><\/a><\/div>';\n}\nfunction unJour(cle){ try{ var k=\"pg1-\"+cle+\"-\"+new Date().toISOString().slice(0,10); if(localStorage.getItem(k)) return false; localStorage.setItem(k,\"1\"); }catch(e){} return true; }\nfunction suiviHTML(cfg){\n  /* Tout ce qui se passe sur la page HTML est envoyé à Pagéo */\n  function rpc(nom,corps){ try{ return fetch(cfg.url+\"/rest/v1/rpc/\"+nom,{method:\"POST\",keepalive:true,headers:{apikey:cfg.cle,\"Content-Type\":\"application/json\"},body:JSON.stringify(corps)}); }catch(x){ return Promise.reject(x); } }\n  function c(t){ rpc(\"compter\",{p_page:cfg.id,p_type:t}).catch(function(){}); }\n  function une(cle,t){ try{ var k=\"pg1-\"+cle+\"-\"+cfg.id+\"-\"+new Date().toISOString().slice(0,10); if(localStorage.getItem(k)) return false; localStorage.setItem(k,\"1\"); }catch(x){} c(t); return true; }\n  /* Clics, WhatsApp */\n  document.addEventListener(\"click\",function(e){\n    var a=e.target.closest&&e.target.closest(\"a,button,[role=button],input[type=submit],input[type=button]\"); if(!a||a.closest(\"#pageo-avis\")) return;\n    var href=a.getAttribute(\"href\")||\"\";\n    if(/wa\\.me|whatsapp|api\\.whatsapp/i.test(href)){ if(une(\"wa\",\"wa\")){ var mw=\"\"; try{ mw=decodeURIComponent((href.split(\"text=\")[1]||\"\").split(\"&\")[0].replace(/\\+/g,\" \")); }catch(x){} Promise.resolve({p_page:cfg.id,p_canal:\"whatsapp\",p_message:mw||\"Contact WhatsApp depuis la page\"}).catch(function(){}); } return; }\n    var tx=String(a.textContent||a.value||\"\").replace(/\\s+/g,\" \").trim();\n    if(cfg.type===\"inscription\"&&!a.closest(\"form\")&&/r[ée]serv|inscri|rejoin|ma place|particip|je veux/i.test(tx)){ try{ var ki=\"pg1-inscr-\"+cfg.id+\"-\"+new Date().toISOString().slice(0,10); if(!localStorage.getItem(ki)){ localStorage.setItem(ki,\"1\"); Promise.resolve({p_page:cfg.id,p_canal:\"clic\",p_message:\"A cliqué sur « \"+tx.slice(0,60)+\" »\"}).catch(function(){}); } }catch(x){} }\n    une(\"clic\",\"clics\");\n  },true);\n  /* Vidéos : fichiers vidéo et lecteurs YouTube, Vimeo, TikTok, Facebook */\n  document.addEventListener(\"play\",function(e){ if(e.target&&e.target.tagName===\"VIDEO\") une(\"vue\",\"vues\"); },true);\n  window.addEventListener(\"blur\",function(){ setTimeout(function(){ var f=document.activeElement; if(f&&f.tagName===\"IFRAME\"&&/youtube|youtu\\.be|vimeo|tiktok|dailymotion|facebook/i.test(f.src||\"\")) une(\"vue\",\"vues\"); },0); });\n  /* Formulaires : lus automatiquement, quels que soient les noms des champs */\n  function lire(f){\n    var d={nom:\"\",telephone:\"\",email:null,ville:null,zone:null,adresse:null,produit:null,quantite:null,message:null}, autres=[], prenom=\"\";\n    Array.prototype.forEach.call(f.elements,function(x){\n      var t=(x.type||\"\").toLowerCase(); if(!x.tagName||/^(submit|button|hidden|password|file|reset|image)$/.test(t)) return;\n      if((t===\"checkbox\"||t===\"radio\")&&!x.checked) return;\n      var v=String(x.value||\"\").trim(); if(!v) return;\n      var lab=\"\"; if(x.id){ var l=f.querySelector('label[for=\"'+x.id+'\"]'); if(l) lab=l.textContent; } if(!lab&&x.closest(\"label\")) lab=x.closest(\"label\").textContent;\n      var n=((x.name||\"\")+\" \"+(x.id||\"\")+\" \"+(x.getAttribute(\"placeholder\")||\"\")+\" \"+lab+\" \"+(x.getAttribute(\"autocomplete\")||\"\")).toLowerCase();\n      if(t===\"email\"||/mail/.test(n)) d.email=d.email||v.slice(0,160);\n      else if(t===\"tel\"||/t[ée]l|phone|whats|num[ée]ro|mobile|portable|contact/.test(n)) d.telephone=d.telephone||v.slice(0,30);\n      else if(/pr[ée]nom|first/.test(n)) prenom=prenom||v;\n      else if(/nom|name/.test(n)) d.nom=d.nom||v;\n      else if(/ville|city|localit/.test(n)) d.ville=d.ville||v;\n      else if(/quartier|zone|secteur/.test(n)) d.zone=d.zone||v;\n      else if(/adresse|address|livraison/.test(n)) d.adresse=d.adresse||v;\n      else if(/produit|product|article|pack|offre|formule|choix|mod[eè]le/.test(n)) d.produit=d.produit||v;\n      else if(/prix|price|total|montant|amount|somme/.test(n)&&/\\d/.test(v)) d.montant=d.montant||+v.replace(/[^\\d.,]/g,\"\").replace(/[.,](?=\\d{3}(\\D|$))/g,\"\").replace(\",\",\".\");\n      else if(/quantit|qty|qt[ée]|nombre/.test(n)&&+v>0) d.quantite=d.quantite||Math.round(+v);\n      else if(/message|commentaire|remarque|question|note|besoin/.test(n)) d.message=d.message||v;\n      else autres.push((lab||x.name||x.getAttribute(\"placeholder\")||\"Champ\").replace(/\\s+/g,\" \").trim().slice(0,40)+\" : \"+v);\n    });\n    if(prenom) d.nom=(prenom+\" \"+d.nom).trim();\n    if(!d.montant&&d.produit){ var mp=String(d.produit).match(/(\\d[\\d\\s.]{2,})\\s*(f\\s?cfa|fcfa|cfa|f\\b|xof|gnf|ngn|ghs|€|eur|\\$)/i); if(mp) d.montant=(+mp[1].replace(/[\\s.]/g,\"\"))*(d.quantite||1); }\n    if(autres.length) d.message=((d.message?d.message+\"\\n\":\"\")+autres.join(\"\\n\"));\n    if(d.message) d.message=d.message.slice(0,500);\n    return d;\n  }\n  document.addEventListener(\"submit\",function(e){\n    var f=e.target; if(!f||f.tagName!==\"FORM\") return; var d=lire(f);\n    /* le numéro tapé dans une case sans « name » (fréquent dans les codes HTML) */\n    var tin0=f.querySelector('input[type=\"tel\"], input[id*=\"tel\" i], input[id*=\"phone\" i], input[id*=\"numero\" i], input[id*=\"whatsapp\" i], input[name*=\"tel\" i], input[name*=\"phone\" i], input[name*=\"whatsapp\" i]');\n    if(!String(d.telephone||\"\").replace(/\\D/g,\"\")&&tin0&&tin0.type!==\"hidden\"&&tin0.value) d.telephone=tin0.value;\n    /* faux numéros : refusés par Pagéo, avec un message clair (les vrais numéros de tous les pays passent) */\n    var dg=String(d.telephone||\"\").replace(/\\D/g,\"\"), d8=dg.slice(-8), faux=dg.length>0&&(dg.length<6||/^(\\d)\\1+$/.test(d8)||\"01234567890123\".indexOf(d8)>=0||\"98765432109876\".indexOf(d8)>=0);\n    var pgErr=function(m){ var z=f.querySelector(\".pageo-err\"); if(!z){ z=document.createElement(\"p\"); z.className=\"pageo-err\"; z.setAttribute(\"style\",\"color:#E5484D;font:700 14px/1.4 system-ui,-apple-system,sans-serif;margin:6px 4px 0\"); var ap=tin0?(tin0.closest(\"div\")||tin0):f.lastElementChild; ap.parentNode.insertBefore(z,ap.nextSibling); } z.textContent=m; };\n    if(tin0&&tin0.type!==\"hidden\"&&(!dg||faux)){ e.preventDefault(); e.stopImmediatePropagation(); pgErr(!dg?\"📱 Entre ton numéro WhatsApp pour t’inscrire.\":\"📱 Ce numéro ne semble pas réel. Vérifie-le.\"); return; }\n    var zr=f.querySelector(\".pageo-err\"); if(zr) zr.remove();\n    f._pgValide=String(d.nom||\"\").trim().length>=2&&dg.length>=6;\n    if(f._pgPays){ d.pays=f._pgPays.code; var tt0=String(d.telephone||\"\").trim(); if(tt0&&!/^(\\+|00)/.test(tt0)) d.telephone=f._pgPays.indic+\" \"+tt0; }\n    else if(d.telephone&&!/^(\\+|00)/.test(String(d.telephone).trim())){ /* le vendeur a son propre choix du pays : on lit l'indicatif affiché à côté de la case (+226…) */\n      try{ var tin=f.querySelector('input[type=\"tel\"], input[name*=\"tel\" i], input[name*=\"phone\" i], input[name*=\"whatsapp\" i], input[name*=\"numero\" i]'), zt=tin&&tin.parentNode?(tin.parentNode.innerText||tin.parentNode.textContent||\"\"):\"\", mm=zt.match(/\\+\\s?(\\d{1,4})/);\n        if(mm){ d.telephone=\"+\"+mm[1]+\" \"+String(d.telephone).trim(); var hit=(typeof INDICATIFS!==\"undefined\"?INDICATIFS:\"\").split(\",\").filter(function(x){ return x.slice(2)===mm[1]; })[0]; if(hit) d.pays=hit.slice(0,2); } }catch(x){} }\n    if(d.nom.length<2&&d.telephone.replace(/\\D/g,\"\").length<6&&!d.email) return;\n    var type=cfg.type===\"vente\"?\"commande\":cfg.type===\"inscription\"?\"inscrit\":(d.produit||d.quantite?\"commande\":\"inscrit\"); if(type===\"commande\"&&d.telephone.replace(/\\D/g,\"\").length<8) return;\n    var cleD=\"pg1-env-\"+cfg.id+\"-\"+(d.telephone.replace(/\\D/g,\"\")||d.email||d.nom)+(type===\"commande\"?\"-\"+new Date().toISOString().slice(0,10):\"\"), deja=false; try{ deja=!!localStorage.getItem(cleD); localStorage.setItem(cleD,\"1\"); }catch(x){}\n    var envoi=deja?Promise.resolve(null):rpc(\"nouveau_contact2\",{p_page:cfg.id,p_type:type,p:d});\n    if(!deja){ try{ if(window.pageoPixel) window.pageoPixel(type===\"commande\"?\"Purchase\":\"Lead\",d); }catch(x){} }\n    f._pageoDeja=deja; f._pageoType=type; f._pageoTel=d.telephone;\n    f.setAttribute(\"data-pageo-envoye\",\"1\"); f._pageoEnvoi=envoi;\n  },true);\n  /* Après le code de la page : si personne ne gère l'envoi, Pagéo affiche le message de remerciement */\n  window.addEventListener(\"submit\",function(e){\n    var f=e.target; if(!f||f.getAttribute(\"data-pageo-envoye\")!==\"1\") return;\n    if(e.defaultPrevented){ /* le code de la page a refusé : si Pagéo juge le nom et le numéro corrects, on inscrit quand même la personne */\n      var errs=f.querySelectorAll(\".erreur,.error,.invalid,.is-invalid,[aria-invalid=true]\"); if(!(f._pgValide&&errs.length)) return;\n      [].forEach.call(errs,function(x){ x.classList.remove(\"erreur\",\"error\",\"invalid\",\"is-invalid\"); x.removeAttribute(\"aria-invalid\"); }); }\n    var act=(f.getAttribute(\"action\")||\"\").trim();\n    if(/^(https?:|mailto:)/i.test(act)&&act.indexOf(location.host)<0) return; /* formulaire vers un autre site : on le laisse partir */\n    e.preventDefault();\n    var bt=f.querySelector(\"[type=submit],button\"); if(bt){ bt.disabled=true; }\n    (f._pageoEnvoi||Promise.resolve()).then(function(){ var r=f.getAttribute(\"data-pageo-redirection\")||cfg.red; var dansFB2=/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||\"\"), appR=/chat\\.whatsapp|wa\\.me|t\\.me|telegram/i.test(r||\"\"), recontact=dansFB2&&appR&&f._pageoType!==\"commande\"; if(recontact) r=\"\";\n      var cmdH=f._pageoType===\"commande\", grp=/chat\\.whatsapp|t\\.me|telegram|facebook\\.com\\/groups/i.test(r||\"\"), e2=function(x){ return String(x||\"\").replace(/[&<>\"]/g,function(c){ return {\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\"}[c]; }); };\n      var tt=cmdH?\"Félicitations ! Ta commande a été enregistrée avec succès.\":(f._pageoDeja?\"Tu es déjà inscrit(e) !\":(recontact?\"Ton inscription est validée avec succès !\":\"Merci pour ton inscription !\")), ic=cmdH?\"🎉\":(f._pageoDeja?\"😊\":\"🎉\");\n      var st=cmdH?(\"📞 Le vendeur va te contacter\"+(f._pageoTel?\" au <b>\"+e2(f._pageoTel)+\"<\/b>\":\"\")+\" pour valider ta commande et organiser la livraison.\"):(recontact?\"📲 On va te contacter très vite sur WhatsApp\"+(f._pageoTel?\" au <b>\"+e2(f._pageoTel)+\"<\/b>\":\"\")+\" pour rejoindre le groupe.\":(f._pageoDeja?\"Pas besoin de recommencer, ton inscription est déjà enregistrée.\":\"Ton inscription est bien enregistrée.\"));\n      f.innerHTML='<div style=\"text-align:center;padding:22px 16px;font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#15112E;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.12);max-width:440px;margin:10px auto\"><div style=\"font-size:46px;line-height:1\">'+ic+'<\/div><p style=\"margin:10px 0 6px;font-size:20px;font-weight:800\">'+tt+'<\/p><p style=\"margin:0 0 '+(r?\"14px\":\"0\")+';font-size:15px;line-height:1.5;color:#475569\">'+st+'<\/p>'+\n        (r?'<p style=\"margin:0 0 10px;font-size:14px;color:#64748B\">'+(grp?\"On t’emmène vers le groupe…\":\"On t’emmène à la suite…\")+'<\/p><a href=\"'+e2(r)+'\" style=\"display:inline-block;padding:13px 22px;border-radius:12px;background:'+(grp?\"#22C55E\":\"#5B2BE0\")+';color:#fff;font-weight:800;text-decoration:none\">'+(grp?\"Rejoindre le groupe\":\"Continuer ➜\")+'<\/a>':\"\")+'<\/div>';\n      if(r) setTimeout(function(){ if(window.pageoOuvrirApp) window.pageoOuvrirApp(r); else location.href=r; },1800); },function(){ if(bt) bt.disabled=false; alert(\"Petit souci de connexion, réessaie.\"); });\n  });\n  /* Le bas de page Pagéo (J'aime, bandeau) se place TOUJOURS sous la page du vendeur, quelle que soit sa mise en page */\n  function piedPageo(){ var z=document.getElementById(\"pageo-pied\"); if(z) return z; z=document.createElement(\"div\"); z.id=\"pageo-pied\";\n    z.setAttribute(\"style\",\"display:block!important;position:relative;z-index:2;width:100%;clear:both;box-sizing:border-box;padding:10px 12px 22px;margin:0;float:none\");\n    (document.documentElement||document.body).appendChild(z);\n    var caler=function(){ try{ var b=document.body, d=Math.max(0,b.scrollHeight-b.clientHeight); z.style.marginTop=d?d+\"px\":\"0\"; }catch(e){} };\n    caler(); window.addEventListener(\"load\",caler); window.addEventListener(\"resize\",caler); setTimeout(caler,800); setTimeout(caler,2500);\n    return z; }\n  if(cfg.badge&&document.body){ var bz=document.createElement(\"div\"); bz.innerHTML=cfg.badge; piedPageo().appendChild(bz); }\n  /* Boutons J'aime (option) */\n  if(cfg.avis&&document.body){\n    var z=document.createElement(\"div\"); z.id=\"pageo-avis\";\n    z.style.cssText=\"font-family:system-ui,sans-serif;text-align:center;padding:16px 14px;margin:24px auto 12px;max-width:360px;background:#fff;color:#15112E;border-radius:18px;box-shadow:0 6px 20px rgba(0,0,0,.15)\";\n    var deja=false; try{ deja=!!localStorage.getItem(\"pageo-avis-\"+cfg.id); }catch(x){}\n    z.innerHTML='<p style=\"font-weight:700;margin:0 0 10px;font-size:16px\">Cette page t’a été utile ?<\/p><button type=\"button\" data-v=\"1\" style=\"font:600 15px system-ui;padding:10px 18px;border-radius:999px;border:1.5px solid #E2E8F0;background:#fff;cursor:pointer;margin:0 4px\">👍 J’aime<\/button><button type=\"button\" data-v=\"0\" style=\"font:600 15px system-ui;padding:10px 18px;border-radius:999px;border:1.5px solid #E2E8F0;background:#fff;cursor:pointer;margin:0 4px\">👎<\/button>'+(deja?'<p style=\"margin:10px 0 0;color:#64748B;font-size:13px\">Tu as déjà donné ton avis 👍<\/p>':'');\n    piedPageo().insertBefore(z,piedPageo().firstChild);\n    z.addEventListener(\"click\",function(e){ var b=e.target.closest(\"[data-v]\"); if(!b) return; var k=\"pageo-avis-\"+cfg.id; try{ if(localStorage.getItem(k)){ z.querySelector(\"p\").textContent=\"Tu as déjà donné ton avis 👍\"; return; } localStorage.setItem(k,\"1\"); }catch(x){} c(b.getAttribute(\"data-v\")===\"1\"?\"likes\":\"dislikes\"); b.style.borderColor=\"#22C55E\"; b.textContent=b.getAttribute(\"data-v\")===\"1\"?\"👍 Merci !\":\"👎 Merci pour ton avis\"; });\n  }\n}\nfunction codePixels(px){ if(!px) return \"\"; var h=\"\";\n  var fb=String(px.fb||\"\").replace(/\\D/g,\"\"), tt=String(px.tiktok||\"\").replace(/[^A-Za-z0-9]/g,\"\"), ga=String(px.ga||\"\").replace(/[^A-Za-z0-9-]/g,\"\");\n  if(fb) h+=\"<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','\"+fb+\"');fbq('track','PageView');<\\/script>\";\n  if(tt) h+=\"<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=['page','track','identify','instances','debug','on','off','once','ready','alias','group','enableCookie','disableCookie'];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var r='https://analytics.tiktok.com/i18n/pixel/events.js';ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=r;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var s=d.createElement('script');s.type='text/javascript';s.async=!0;s.src=r+'?sdkid='+e+'&lib='+t;var a=d.getElementsByTagName('script')[0];a.parentNode.insertBefore(s,a)};ttq.load('\"+tt+\"');ttq.page();}(window,document,'ttq');<\\/script>\";\n  if(ga) h+=\"<script async src=\\\"https://www.googletagmanager.com/gtag/js?id=\"+ga+\"\\\"><\\/script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','\"+ga+\"');<\\/script>\";\n  if(px.autre) h+=String(px.autre);\n  return h; }\nfunction pixelEvenement(ev,d){ d=d||{}; var v=+d.montant||0, cur=(d.devise&&/^[A-Z]{3}$/.test(d.devise))?d.devise:\"XOF\", o=v?{value:v,currency:cur}:{};\n  try{ if(window.fbq) fbq(\"track\",ev,o); }catch(e){}\n  try{ if(window.ttq) ttq.track(ev===\"Purchase\"?\"CompletePayment\":\"SubmitForm\",o); }catch(e){}\n  try{ if(window.gtag) gtag(\"event\",ev===\"Purchase\"?\"purchase\":\"generate_lead\",o); }catch(e){} }\nfunction rassurerFacebook(){\n  var fb=/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||\"\");\n  var appDe=function(h){ h=String(h||\"\"); return /wa\\.me|whatsapp/i.test(h)?\"WhatsApp\":/^tel:/i.test(h)?\"le téléphone\":/t\\.me\\/|telegram/i.test(h)?\"Telegram\":\"\"; };\n  /* Ouvre un lien ; depuis Facebook/Instagram vers une application : d'abord la carte, puis la personne confirme */\n  window.pageoOuvrirApp=function(url,suite){ var app=appDe(url); if(!fb||!app){ if(suite) suite(); else location.href=url; return; } carte(app,url,suite); };\n  function carte(app,url,suite){ var z=document.getElementById(\"fb-rassure\"); if(z) z.remove();\n    z=document.createElement(\"div\"); z.id=\"fb-rassure\"; z.setAttribute(\"role\",\"dialog\");\n    z.setAttribute(\"style\",\"position:fixed!important;inset:0!important;z-index:2147483647!important;background:rgba(10,8,25,.62)!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:18px!important;box-sizing:border-box!important;margin:0!important;font-family:system-ui,-apple-system,sans-serif!important\");\n    z.innerHTML='<div style=\"position:relative;width:100%;max-width:420px;box-sizing:border-box;background:#fff;color:#15112E;border-radius:24px;padding:26px 20px 20px;box-shadow:0 24px 60px rgba(0,0,0,.45);text-align:center;border-top:6px solid #22C55E\">'+\n      '<button type=\"button\" data-fr-x aria-label=\"Fermer\" style=\"position:absolute;right:10px;top:10px;width:36px;height:36px;border-radius:50%;border:0;background:#F1F5F9;color:#475569;font-size:16px;cursor:pointer\">✕<\/button>'+\n      '<div style=\"font-size:60px;line-height:1\">😊👍<\/div>'+\n      '<p style=\"margin:14px 0 8px;font-size:26px;font-weight:900;color:#15112E\">Pas de panique !<\/p>'+\n      '<p style=\"margin:0;font-size:18px;line-height:1.55;color:#334155\">Facebook va te demander la permission d’ouvrir <b>'+app+'<\/b>.<br>C’est tout à fait normal 🙂<\/p>'+\n      '<p style=\"margin:16px 0 0;display:inline-block;background:#DCFCE7;color:#166534;font-weight:800;font-size:17px;border-radius:999px;padding:9px 16px\">Ensuite, touche « Continuer » ✅<\/p>'+\n      '<button type=\"button\" data-fr-ok style=\"margin-top:20px;width:100%;border:0;border-radius:16px;padding:18px 14px;background:#22C55E;color:#fff;font:900 19px system-ui,-apple-system,sans-serif;cursor:pointer;box-shadow:0 10px 24px rgba(34,197,94,.4)\">J’ai compris, ouvrir '+app+'<\/button><\/div>';\n    (document.documentElement||document.body).appendChild(z);\n    z.querySelector(\"[data-fr-x]\").onclick=function(){ z.remove(); };\n    z.querySelector(\"[data-fr-ok]\").onclick=function(){ var b=this; b.textContent=\"Touche « Continuer » ✅\"; b.style.background=\"#DCFCE7\"; b.style.color=\"#166534\"; b.style.boxShadow=\"none\";\n      /* la carte reste affichée pendant la question de Facebook ; elle s'en va quand la personne revient */\n      var parti=false; var vis=function(){ if(document.hidden){ parti=true; } else if(parti){ var y=document.getElementById(\"fb-rassure\"); if(y) y.remove(); document.removeEventListener(\"visibilitychange\",vis); } };\n      document.addEventListener(\"visibilitychange\",vis);\n      if(suite) suite(); else location.href=url; };\n  }\n  if(!fb) return;\n  try{ var _wo=window.open; window.open=function(u){ if(appDe(u)&&/^(https?:|tel:)/i.test(String(u||\"\"))){ carte(appDe(u),String(u)); return null; } return _wo.apply(window,arguments); }; }catch(e){}\n  document.addEventListener(\"click\",function(e){ var t=e.target; if(!t.closest||t.closest(\"#fb-rassure\")) return;\n    var a=t.closest(\"a[href]\"), h=a?a.getAttribute(\"href\")||\"\":\"\", app=appDe(h);\n    if(app&&/^(https?:|tel:)/i.test(h)){ e.preventDefault(); e.stopImmediatePropagation(); carte(app,h); return; }\n    var w=t.closest(\"[data-wa]\"); if(w&&!w._frOk){ e.preventDefault(); e.stopImmediatePropagation(); carte(\"WhatsApp\",\"\",function(){ w._frOk=true; w.click(); setTimeout(function(){ w._frOk=false; },1500); }); }\n  },true);\n}\nfunction corrigerTailleTexte(){\n  if(!/FBAN|FBAV|FB_IAB|FBIOS|Instagram/i.test(navigator.userAgent||\"\")) return;\n  try{ var s=document.createElement(\"span\"); s.textContent=\"M\"; s.setAttribute(\"style\",\"position:absolute!important;visibility:hidden!important;font-size:100px!important;line-height:1!important;padding:0!important;margin:0!important;left:-9999px;top:0\");\n    (document.body||document.documentElement).appendChild(s);\n    var cs=parseFloat(getComputedStyle(s).fontSize)||100, f=cs/100; s.remove();\n    if(f>1.06&&f<2.5){ document.documentElement.style.zoom=String(Math.round(1000/f)/1000); document.documentElement.setAttribute(\"data-zoom-corrige\",String(f)); }\n  }catch(e){} }\nfunction paysTelephone(){\n  try{\n    var noms=null; try{ noms=new Intl.DisplayNames([\"fr\"],{type:\"region\"}); }catch(e){}\n    var dr=function(c){ return String.fromCodePoint.apply(null,c.split(\"\").map(function(x){ return 127397+x.charCodeAt(0); })); };\n    var prio=[\"BF\",\"CI\",\"SN\",\"ML\",\"BJ\",\"TG\",\"NE\",\"CM\",\"GN\",\"GA\",\"CG\",\"CD\",\"TD\",\"CF\",\"MR\",\"MA\",\"DZ\",\"TN\",\"FR\",\"BE\",\"CA\",\"CH\"];\n    var l=INDICATIFS.split(\",\").map(function(x){ var c=x.slice(0,2); var n=c; try{ n=noms?noms.of(c):c; }catch(e){} return {code:c,indic:\"+\"+x.slice(2),nom:n}; });\n    l.sort(function(a,b){ var ia=prio.indexOf(a.code), ib=prio.indexOf(b.code); if(ia>=0||ib>=0) return (ia<0?99:ia)-(ib<0?99:ib); return a.nom.localeCompare(b.nom,\"fr\"); });\n    var tz=\"\"; try{ tz=Intl.DateTimeFormat().resolvedOptions().timeZone||\"\"; }catch(e){}\n    var moi=TZ[tz]; if(!moi){ var r=((navigator.language||\"\").split(\"-\")[1]||\"\").toUpperCase(); moi=l.some(function(p){ return p.code===r; })?r:\"BF\"; }\n    var champs=document.querySelectorAll('form input[type=\"tel\"], form input[name*=\"tel\" i], form input[name*=\"phone\" i], form input[name*=\"whatsapp\" i], form input[name*=\"numero\" i], form input[placeholder*=\"numéro\" i], form input[placeholder*=\"téléphone\" i], form input[placeholder*=\"whatsapp\" i]');\n    [].forEach.call(champs,function(inp){\n      var f=inp.form; if(!f||f._pgPays||inp.type===\"hidden\") return;\n      /* le vendeur a déjà son propre choix du pays (liste, drapeau, indicatif +226…) : on ne touche à rien */\n      var txtF=(f.innerText||f.textContent||\"\")+\" \"+(inp.placeholder||\"\")+\" \"+(inp.value||\"\");\n      if(f.querySelector('select[name*=\"pays\" i], select[name*=\"country\" i], select[name*=\"indic\" i], [class*=\"pays\" i], [class*=\"country\" i], [class*=\"indic\" i], [class*=\"flag\" i], [class*=\"drapeau\" i], [class*=\"dial\" i], [id*=\"pays\" i], [id*=\"country\" i], [id*=\"indic\" i], [data-country], [data-pays]')) return;\n      if(/\\+\\s?\\d{1,4}\\b/.test(txtF)||/[\\u{1F1E6}-\\u{1F1FF}]{2}/u.test(txtF)) return;\n      var st=getComputedStyle(inp), cur=l.filter(function(p){ return p.code===moi; })[0]||l[0];\n      var sel=document.createElement(\"select\"); sel.setAttribute(\"aria-label\",\"Pays\");\n      sel.innerHTML=l.map(function(p){ return '<option value=\"'+p.code+'\"'+(p.code===cur.code?\" selected\":\"\")+'>'+dr(p.code)+\" \"+p.indic+\" · \"+p.nom+'<\/option>'; }).join(\"\");\n      sel.setAttribute(\"style\",\"flex:0 0 auto;width:auto;max-width:38%;box-sizing:border-box;margin:0;border:\"+st.border+\";border-radius:\"+st.borderRadius+\";background:\"+st.backgroundColor+\";color:\"+st.color+\";font-size:\"+st.fontSize+\";padding:0 6px;height:\"+inp.offsetHeight+\"px\");\n      var box=document.createElement(\"span\"); box.setAttribute(\"style\",\"display:flex;gap:6px;align-items:stretch;width:100%;box-sizing:border-box;margin:\"+st.margin);\n      inp.parentNode.insertBefore(box,inp); box.appendChild(sel); box.appendChild(inp); inp.style.flex=\"1 1 auto\"; inp.style.minWidth=\"0\"; inp.style.margin=\"0\";\n      var maj=function(){ var p=l.filter(function(x){ return x.code===sel.value; })[0]; f._pgPays={code:p.code,indic:p.indic}; };\n      sel.addEventListener(\"change\",maj); maj();\n      /* affichage court dans la case une fois choisi : drapeau + indicatif */\n      var court=function(){ [].forEach.call(sel.options,function(o){ var p=l.filter(function(x){ return x.code===o.value; })[0]; o.textContent=dr(p.code)+\" \"+p.indic; }); };\n      sel.addEventListener(\"focus\",function(){ [].forEach.call(sel.options,function(o){ var p=l.filter(function(x){ return x.code===o.value; })[0]; o.textContent=dr(p.code)+\" \"+p.indic+\" · \"+p.nom; }); });\n      sel.addEventListener(\"blur\",court); sel.addEventListener(\"change\",court); court();\n    });\n  }catch(e){}\n}\nfunction assouplirFormulaires(){\n  try{\n    [].forEach.call(document.querySelectorAll('form input[type=\"tel\"], form input[name*=\"tel\" i], form input[id*=\"tel\" i], form input[name*=\"phone\" i], form input[name*=\"whatsapp\" i], form input[id*=\"numero\" i]'),function(i){ if(i.type===\"hidden\") return; [\"pattern\",\"minlength\",\"maxlength\"].forEach(function(a){ i.removeAttribute(a); }); });\n    [].forEach.call(document.querySelectorAll('form input[type=\"email\"]'),function(i){ i.removeAttribute(\"required\"); if(i.placeholder&&!/facultatif/i.test(i.placeholder)) i.placeholder=i.placeholder+\" (facultatif)\"; });\n  }catch(e){}\n}\nwindow.pageoDemarrer=function(D){ var cfg=D.cfg; REGLAGES.badgeTexte=D.badgeTexte||\"\";\n  try{ var hp=codePixels(D.px); if(hp){ window.pageoPixel=pixelEvenement; document.head.appendChild(document.createRange().createContextualFragment(hp)); } }catch(e){}\n  try{ cfg.badge=badgeVisible(D.bd)?badgePageo(D.bd,false,D.code,true):\"\"; }catch(e){ cfg.badge=\"\"; }\n  if(unJour(\"pageo-vu-\"+cfg.id)){ var tz=\"\"; try{ tz=Intl.DateTimeFormat().resolvedOptions().timeZone||\"\"; }catch(e){}\n    var pc=TZ[tz]; if(!pc){ var r=((navigator.language||\"\").split(\"-\")[1]||\"\").slice(0,2); pc=/^[A-Za-z]{2}$/.test(r)?r.toUpperCase():\"BF\"; }\n    var rf=document.referrer, src=/facebook|fb\\./i.test(rf)?\"facebook\":/tiktok/i.test(rf)?\"tiktok\":/whatsapp|wa\\.me/i.test(rf)?\"whatsapp\":/instagram/i.test(rf)?\"instagram\":rf?\"autre\":\"direct\";\n    try{ fetch(cfg.url+\"/rest/v1/rpc/compter\",{method:\"POST\",keepalive:true,headers:{apikey:cfg.cle,\"Content-Type\":\"application/json\"},body:JSON.stringify({p_page:cfg.id,p_type:\"visites\",p_pays:pc,p_source:src})}); }catch(e){} }\n  try{ corrigerTailleTexte(); }catch(e){}\n  try{ assouplirFormulaires(); }catch(e){}\n  try{ paysTelephone(); }catch(e){}\n  try{ rassurerFacebook(); }catch(e){}\n  suiviHTML(cfg); };\n})();"; /* suivi des visites, clics, formulaires et badge (généré depuis l'application) */
async function reglagesPublics() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/reglages?select=cle,valeur&cle=in.(badge_texte,signalement)`, { headers: { apikey: SUPABASE_CLE_PUBLIQUE } });
    if (!r.ok) return null; return Object.fromEntries((await r.json()).map((l) => [l.cle, l.valeur]));
  } catch (e) { return null; }
}
/* Numéro réceptionniste : on répare les liens WhatsApp sans numéro ou avec un faux numéro (22600000000, VOTRE_NUMERO…) */
function remplirNumero(h, numero) {
  const n = String(numero || "").replace(/\D/g, ""); if (n.length < 8) return h;
  const faux = /^(?:0+|1234\d*|x+|X+|226?0{6,}|VOTRE_?NUMERO|TON_?NUMERO|NUMERO|PHONE|TELEPHONE|WHATSAPP)$/i;
  h = h.replace(/(https?:\/\/(?:api\.)?wa\.me\/)([^?"'\s<>]*)/gi, (m, d, num) => (!num || faux.test(num.replace(/[\s+]/g, "")) ? d + n : m));
  h = h.replace(/(https?:\/\/api\.whatsapp\.com\/send\/?\?(?:[^"'\s<>]*&)?phone=)([^&"'\s<>]*)/gi, (m, d, num) => (!num || faux.test(num.replace(/[\s+%2B]/gi, "")) ? d + n : m));
  h = h.replace(/((?:whatsapp|numero|num[eé]ro|phone|tel(?:ephone)?|receptionniste)\w*\s*[:=]\s*)(["'])(\s*|0+|x+|226?0{6,}|VOTRE_?NUMERO|TON_?NUMERO)\2/gi, (m, a, q) => a + q + n + q);
  return h;
}

function pageHTML(page, code, metaPartage, badgeTexte, pixels, numero) {
  let h = String(page.html || "");
  h = remplirNumero(h, numero);
  /* la fiche de partage de Pagéo remplace celle écrite dans le code (évite les doublons) */
  h = h.replace(/<meta[^>]+(?:property|name)=["'](?:og:|twitter:)[^>]*>/gi, "");
  const c = page.contenu || {};
  const donnees = { cfg: { url: SUPABASE_URL, cle: SUPABASE_CLE_PUBLIQUE, id: page.id, red: page.redirection || "", type: page.type, avis: !!c.avis, badge: "" },
                    bd: c.badge || null, code, badgeTexte, px: pixels || null };
  const json = JSON.stringify(donnees).replace(/</g, "\\u003c");
  const suivi = `<script>${KIT}\n;pageoDemarrer(${json});</script>`;
  const ib = h.toLowerCase().lastIndexOf("</body>");
  h = ib >= 0 ? h.slice(0, ib) + suivi + h.slice(ib) : h + suivi;
  /* téléphone : bonne largeur, et le texte ne grossit pas tout seul (navigateur de Facebook) */
  let tete = '<style>html{-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}img{max-width:100%;height:auto}video,iframe{max-width:100%}</style>' + metaPartage;
  if (!/name=["']viewport/i.test(h)) tete = '<meta name="viewport" content="width=device-width, initial-scale=1">' + tete;
  if (!/<meta[^>]+charset/i.test(h)) tete = '<meta charset="utf-8">' + tete;
  h = /<head[^>]*>/i.test(h) ? h.replace(/<head[^>]*>/i, (x) => x + tete) : tete + h;
  return new Response(h, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
}

/* Miniature trouvée automatiquement dans la page (image, produit, section, vidéo YouTube…) */
function imageDepuisPage(p) {
  try {
    const c = p.contenu || {}, j = JSON.stringify(c.blocs || []) + " " + (p.mode === "html" ? String(p.html || "") : "");
    const og = j.match(/property=\\?["']og:image\\?["'][^>]*content=\\?["']([^"'\\]+)/i); if (og && /^https?:/i.test(og[1])) return og[1];
    let m = j.match(/https?:\/\/[^"'\s\\)]+?\.(?:jpe?g|png|webp|gif)(?:\?[^"'\s\\)]*)?/i); if (m) return m[0];
    const st = (j.match(/https?:\/\/[^"'\s\\)]+\/storage\/v1\/object\/public\/[^"'\s\\)]+/gi) || []).filter((u) => !/\.(mp4|webm|mov|m4v|3gp)(\?|$)/i.test(u)); if (st.length) return st[0];
    m = j.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i); if (m) return `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`;
    if (/^https?:/i.test(c.imgFond || "")) return c.imgFond;
  } catch (e) {}
  return "";
}

/* ---------- Pages publiques sur une adresse séparée (sécurité) ----------
   Le code écrit par un vendeur ne doit jamais s'exécuter à l'adresse où les vendeurs se connectent.
   Variable Cloudflare PAGES_HOST = pages.monpageo.com  → activé.  Variable absente → comme avant.
   - monpageo.com/CODE/page        → envoie vers pages.monpageo.com/CODE/page (les anciens liens marchent toujours)
   - pages.monpageo.com, le reste  → renvoie vers monpageo.com (on ne se connecte jamais sur cette adresse) */
function hotePages(env) {
  const h = String((env && env.PAGES_HOST) || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/.test(h) || /^[a-z0-9-]+\.localhost(:\d+)?$/.test(h) ? h : "";
}
function aiguillage(url, seg, hote) {
  if (!hote) return null;
  /* Même règle que l'application (js5.js, PUBLIC) : /CODE/page ou ?p=CODE/page */
  const q = (url.searchParams.get("p") || "").split("/");
  const parLien = q.length === 2 && q[0] && q[1];
  const parChemin = seg.length === 2 && seg[0] !== "api" && seg[0] !== "media" && seg[0][0] !== "." && !/\.html?$/i.test(seg[1]);
  if (url.host !== hote) {
    if (!parLien && !parChemin) return null;
    const p = new URLSearchParams(url.search); p.delete("p"); const s = p.toString();
    const chemin = parLien ? "/" + encodeURIComponent(q[0]) + "/" + encodeURIComponent(q[1]) : "/" + seg.join("/");
    return url.protocol + "//" + hote + chemin + (s ? "?" + s : "");
  }
  const fichier = seg.length === 1 && /\.(js|css|png|jpe?g|webp|svg|ico|txt|webmanifest)$/i.test(seg[0]) && seg[0] !== "sw.js";
  return parChemin && !parLien || fichier ? null : url.protocol + "//" + hote.replace(/^[^.]+\./, "") + "/";
}

/* Écrit dans la page : charge l'application après le dessin. Si Internet coupe, la page reste affichée et on réessaie. */
const chargerSuite = `function(l){var n=0,i=0,cdn="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.js";
function suite(){if(i>=l.length)return;var s=document.createElement("script"),u=l[i];s.src=n%2&&u==="/supabase.js"?cdn:n?u+"?r="+n:u;s.onload=function(){n=0;i++;suite()};
s.onerror=function(){s.remove();n++;if(n===3&&!window.PAGEO_LEGER){document.documentElement.className="";document.body.innerHTML='<p style="font:600 17px system-ui;text-align:center;padding:90px 22px">Internet est faible, la page n’est pas complète.<br><br><button onclick="location.reload()" style="font:inherit;padding:13px 22px">Réessayer</button></p>';return}setTimeout(suite,Math.min(1500*n,10000))};document.body.appendChild(s)}
if(window.PAGEO_LEGER)requestAnimationFrame(function(){setTimeout(suite,0)});else suite();setTimeout(function(){if(!i&&!n&&!document.querySelector('script[src="'+l[0]+'"]'))suite()},1500)}`;

/* ---------- Nom de domaine d'un vendeur ----------
   www.sa-marque.com s'ouvre sur SA page. Sur cette adresse on ne voit que ses pages : jamais l'espace vendeur ni les pages d'un autre. */
const DOMAINES = new Map();
const aNous = (h) => /(^|\.)monpageo\.com$|\.pages\.dev$|^localhost$|\.localhost$|^[\d.]+$|^\[/.test(h);
async function domaine(h) {
  const v = DOMAINES.get(h); if (v && Date.now() - v.t < 60000) return v.d;
  const d = await appel("domaine_page", { p_domaine: h }); if (DOMAINES.size > 500) DOMAINES.clear(); DOMAINES.set(h, { t: Date.now(), d }); return d;
}

export async function onRequest(ctx) {
  const { next, env } = ctx; let request = ctx.request, retouche = "";
  const url = new URL(request.url);
  let perso = false;
  if (!aNous(url.hostname)) {
    perso = true; const s = url.pathname.split("/").filter(Boolean);
    if (s[0] !== "media" && !(s.length === 1 && /\.(js|css|png|jpe?g|webp|svg|ico|txt|webmanifest)$/i.test(s[0]) && s[0] !== "sw.js")) {
      const d = await domaine(url.hostname).catch(() => null), non = (t) => new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p style="font:600 18px system-ui;text-align:center;padding:90px 22px">${t}</p>`, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      if (!d || !d.slug || request.method !== "GET" || s[0] === "api") return non("Cette adresse n’est pas encore prête.");
      const slug = s.length === 0 ? encodeURIComponent(d.slug) : s.length === 1 ? s[0] : s.length === 2 && decodeURIComponent(s[0]).toLowerCase() === d.code ? s[1] : null;
      if (!slug) return non("Page introuvable.");
      const chemin = "/" + encodeURIComponent(d.code) + "/" + slug;
      if (url.pathname !== chemin) { url.pathname = chemin; retouche = `<script>history.replaceState(null,"",${JSON.stringify(chemin).replace(/</g, "\\u003c")}+location.search+location.hash)</script>`; }
    }
  }
  const seg = url.pathname.split("/").filter(Boolean);
  const hote = hotePages(env), ailleurs = perso ? null : aiguillage(url, seg, hote);
  if (ailleurs) return new Response(null, { status: 302, headers: { location: ailleurs, "cache-control": "no-store" } });

  // Style et programme : leur nom change à chaque version, le téléphone peut donc les garder
  if (request.method === "GET" && seg.length === 1 && (/^(app|style|leger)-[0-9a-f]{10}\.(js|css)$/.test(seg[0]) || seg[0] === "supabase.js")) {
    const rep = await next(); if (!rep.ok || (rep.headers.get("content-type") || "").includes("text/html")) return new Response("", { status: 404, headers: { "cache-control": "no-store" } });
    const f = new Response(rep.body, rep); f.headers.set("cache-control", seg[0] === "supabase.js" ? "public, max-age=604800" : "public, max-age=31536000, immutable"); return f;
  }

  // Accueil et liens de parrainage (/?ref=…) : l'image de Pagéo, prise sur la même adresse que le lien
  if (request.method === "GET" && seg.length === 0) {
    const rep = await next();
    if (!(rep.headers.get("content-type") || "").includes("text/html")) return rep;
    const img = url.origin + "/partage-pageo.jpg";
    const accueil = new Response(rep.body, rep);
    accueil.headers.set("content-security-policy", "frame-ancestors 'self'"); // l'espace vendeur ne peut pas être caché dans une autre page
    return new HTMLRewriter()
      .on("head", { element(e) { if (hote) e.append(`<meta name="pageo-pages" content="${esc(hote)}">`, { html: true }); } })
      .on('meta[property="og:image"]', { element(e) { e.setAttribute("content", img); } })
      .on('meta[name="twitter:image"]', { element(e) { e.setAttribute("content", img); } })
      .transform(accueil);
  }

  if (seg[0] === "api" || seg[0] === "media") return next(); // moteurs et fichiers du stockage

  // Seulement les adresses de pages : /CODE/nom-de-la-page
  if (request.method !== "GET" || seg.length !== 2 || /\.[a-z0-9]{2,5}$/i.test(seg[1])) return next();

  const code = decodeURIComponent(seg[0]), slug = decodeURIComponent(seg[1]);
  const [page, complete, reglages, pixels, numero] = await Promise.all([
    infosPartage(code, slug).catch(() => null),
    appel("page_publique", { p_code: code, p_slug: slug }).catch(() => null),
    reglagesPublics(),
    appel("pixels_page", { p_code: code }).catch(() => null),
    appel("numero_page", { p_code: code }).catch(() => null),
  ]);
  if (!page && !complete) return perso ? new Response("Page introuvable", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }) : next();
  const badgeTexte = (reglages && reglages.badge_texte) || "";
  const infos = page || { titre: complete.titre, image: "", type: complete.type };
  if (!/^https?:\/\//i.test(infos.image || "") && complete) infos.image = imageDepuisPage(complete); // page introuvable : comportement habituel

  const titre = infos.titre || "Pagéo";
  const desc = DESCRIPTIONS[infos.type] || DESCRIPTIONS.astuce;
  /* l'image de la page ; JAMAIS le logo de Pagéo pour un lien de page (sans image : titre + description seulement) */
  const image = /^https?:\/\//i.test(infos.image || "") ? infos.image : "";
  const lien = url.origin + url.pathname;

  const meta = retouche +
    `<meta name="description" content="${esc(desc)}">` +
    `<meta property="og:type" content="website">` +
    `<meta property="og:site_name" content="Pagéo">` +
    `<meta property="og:url" content="${esc(lien)}">` +
    `<meta property="og:title" content="${esc(titre)}">` +
    `<meta property="og:description" content="${esc(desc)}">` +
    (image ? `<meta property="og:image" content="${esc(image)}"><meta property="og:image:alt" content="${esc(titre)}">` : "") +
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">` +
    `<meta name="twitter:title" content="${esc(titre)}">` +
    (image ? `<meta name="twitter:image" content="${esc(image)}">` : "");

  // On sert le site normal (index.html), avec la bonne fiche de partage dans l'en-tête
  /* page en code HTML : on l'envoie directement (plus rapide, et sans déformation dans Facebook) */
  if (complete && complete.mode === "html" && !complete.bloquee && complete.html) {
    try { return pageHTML(complete, code, meta, badgeTexte, pixels, numero); } catch (e) {}
  }

  /* Le contenu part avec la page : le téléphone n'a plus à le redemander (un aller-retour Internet en moins) */
  let donnees = "";
  if (complete && complete.mode !== "html") {
    const produits = complete.type === "boutique" && !complete.bloquee ? await appel("produits_boutique", { p_page: complete.id }).catch(() => null) : null;
    donnees = `<script type="application/json" id="pageo-donnees">${JSON.stringify({ code, slug, page: complete, reglages, pixels, produits }).replace(/</g, "\\u003c")}</script>`;
  }
  /* Boutique : page légère. Fichier absent → le site normal, qui sait aussi l'afficher */
  let base = null;
  if (donnees && complete.type === "boutique" && !complete.bloquee) { base = await env.ASSETS.fetch(new URL("/boutique-legere", url)); if (base.status !== 200) base = null; }
  if (!base) base = await env.ASSETS.fetch(new URL("/", url));
  const reponse = new Response(base.body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
  });
  const visuelle = donnees && complete.type !== "boutique" && !complete.bloquee, suite = [];
  const page_ = new HTMLRewriter()
    .on("title", { element(e) { e.setInnerContent(titre); } })
    .on('meta[name="description"]', { element(e) { e.remove(); } })
    /* on retire la fiche de partage générale de Pagéo : la page garde SA miniature */
    .on('meta[property^="og:"]', { element(e) { e.remove(); } })
    .on('meta[name^="twitter:"]', { element(e) { e.remove(); } })
    .on('link[rel*="icon"]', { element(e) { e.remove(); } })   /* sinon WhatsApp prend l'icône de Pagéo */
    .on("head", { element(e) { e.append(meta + donnees, { html: true }); } });
  /* Page visuelle : le petit programme la dessine d'abord, seul sur la connexion ; l'application complète est demandée juste après */
  if (visuelle) page_
    .on("script[data-app]", { element(e) { const s = e.getAttribute("src"); if (s) suite.push(s); e.remove(); } })
    .on("body", { element(e) { e.onEndTag((fin) => { fin.before(`<script>(${chargerSuite})(${JSON.stringify(suite)})</script>`, { html: true }); }); } });
  return page_.transform(reponse);
}
