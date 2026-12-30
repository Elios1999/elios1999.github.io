(function(){
'use strict';
var LOGO=document.querySelector('[data-logo]').src;
document.querySelectorAll('[data-logo]').forEach(function(i){ i.src=LOGO; });
var INDICATIFS="AF93,AL355,DZ213,AD376,AO244,AG1,AR54,AM374,AU61,AT43,AZ994,BS1,BH973,BD880,BB1,BY375,BE32,BZ501,BJ229,BT975,BO591,BA387,BW267,BR55,BN673,BG359,BF226,BI257,KH855,CM237,CA1,CV238,CF236,TD235,CL56,CN86,CO57,KM269,CG242,CD243,CR506,CI225,HR385,CU53,CY357,CZ420,DK45,DJ253,DM1,DO1,EC593,EG20,SV503,GQ240,ER291,EE372,SZ268,ET251,FJ679,FI358,FR33,GA241,GM220,GE995,DE49,GH233,GR30,GD1,GT502,GN224,GW245,GY592,HT509,HN504,HK852,HU36,IS354,IN91,ID62,IR98,IQ964,IE353,IL972,IT39,JM1,JP81,JO962,KZ7,KE254,KI686,KW965,KG996,LA856,LV371,LB961,LS266,LR231,LY218,LI423,LT370,LU352,MO853,MG261,MW265,MY60,MV960,ML223,MT356,MH692,MR222,MU230,MX52,FM691,MD373,MC377,MN976,ME382,MA212,MZ258,MM95,NA264,NR674,NP977,NL31,NZ64,NI505,NE227,NG234,KP850,MK389,NO47,OM968,PK92,PW680,PS970,PA507,PG675,PY595,PE51,PH63,PL48,PT351,PR1,QA974,RE262,RO40,RU7,RW250,KN1,LC1,VC1,WS685,SM378,ST239,SA966,SN221,RS381,SC248,SL232,SG65,SK421,SI386,SB677,SO252,ZA27,KR82,SS211,ES34,LK94,SD249,SR597,SE46,CH41,SY963,TW886,TJ992,TZ255,TH66,TL670,TG228,TO676,TT1,TN216,TR90,TM993,TV688,UG256,UA380,AE971,GB44,US1,UY598,UZ998,VU678,VA39,VE58,VN84,YE967,ZM260,ZW263,GP590,MQ596,GF594,YT262,NC687,PF689,XK383,CW599,AW297,BM1,KY1,GL299,GI350,FO298"
;
function esc(t){ return (t==null?"":String(t)).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"); }
function nb(n){ return Math.round(n||0).toLocaleString("fr-FR").replace(/\u202f|\u00a0/g," "); }
document.querySelectorAll(".annee").forEach(function(e){ e.textContent=new Date().getFullYear(); });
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
function optionsPays(sel){ return PAYS.map(function(p){ return '<option value="'+p[2]+'"'+(p[2]===sel?" selected":"")+'>'+drapeau(p[2])+" "+esc(p[0])+" ("+p[1]+")</option>"; }).join(""); }
var USER={prenom:"Awa",nom:"Ndiaye",email:"awa.ndiaye@gmail.com",pays:"BF",tel:"70 11 22 33",recep:"+226 61 06 66 33",photo:"",code:"AWA",chariow:"https://chariow.com/affilie/awa-ndiaye",admin:true};
var REGLAGES={paiement:"",affilie:"",retrait:"",video:"",support:"",prix:5000,commission:30};
var VILLES={BF:"Ouagadougou",CI:"Abidjan",SN:"Dakar",ML:"Bamako",BJ:"Cotonou",TG:"Lomé",CM:"Douala",NE:"Niamey"};
var JOUR_MS=86400000, LIMITE_GRATUIT=3, DELAI_GRACE=5, RAPPEL=5;
if(!USER.plan){ USER.plan="premium"; USER.expire=Date.now()+22*JOUR_MS; }
var POLICES={"Plus Jakarta Sans":"Plus+Jakarta+Sans:wght@500;700;800","Poppins":"Poppins:wght@500;700;800","Montserrat":"Montserrat:wght@500;700;800","Playfair Display":"Playfair+Display:wght@600;800","Nunito":"Nunito:wght@600;800"}, chargees={"Plus Jakarta Sans":1};
function police(n){ if(!POLICES[n]||chargees[n]) return; chargees[n]=1; var l=document.createElement("link"); l.rel="stylesheet"; l.href="https://fonts.googleapis.com/css2?family="+POLICES[n]+"&display=swap"; document.head.appendChild(l); }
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
function petit(){ return innerWidth<1200; }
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
var CH_CMD=[["nom","Nom et prénom"],["tel","Numéro WhatsApp"],["email","E-mail"],["pays","Pays"],["ville","Ville"],["zone","Zone ou quartier"],["adresse","Adresse ou point de repère"],["produit","Produit"],["quantite","Quantité"],["message","Message"]];
function champsDefaut(){ return {nom:[1,1],tel:[1,1],email:[0,0],pays:[1,1],ville:[1,1],zone:[1,0],adresse:[0,0],produit:[1,1],quantite:[1,1],message:[0,0]}; }
DEFS.commande={nom:"Commande",ic:"🛒",
  ch:[["titre","Titre","texte"],["champs","Champs du formulaire","formcfg"],["produitsTxt","Produits proposés (un par ligne)","zone"],["zonesTxt","Mes zones de livraison (facultatif) — une ville par ligne : Ville : zone 1, zone 2","zone"],["destination","Où envoyer la commande ?","choixdest"],["numero","WhatsApp réceptionniste","texte"],["bouton","Texte du bouton","texte"],["merci","Message après la commande","zone"],["redirection","Lien de redirection après la commande (facultatif)","texte"]],
  c:{titre:"Commande ton pack",champs:champsDefaut(),produitsTxt:"Pack Confort digestif – 15 000 FCFA\nPack Équilibre – 20 000 FCFA",zonesTxt:"Ouagadougou : Ouaga 2000, Tampouy, Pissy, Dassasgho, Gounghin\nBobo-Dioulasso : Sarfalao, Belleville, Colma",destination:"whatsapp",numero:"+226 61 06 66 33",bouton:"Commander",merci:"Merci pour ta commande ! Nous t’appelons très vite pour la confirmer.",redirection:""},
  s:{fond:"#FFF7EE",accent:"#FF7A1A",arrondi:18,marge:12,bordEp:1,bordCoul:"#FFD2AE"}};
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
var _chOrig=ch;
ch=function(id,lab,type,val,b){
  if(type==="formcfg"){ var c=val||champsDefaut(); return '<div class="champ large"><label>'+lab+'</label><div class="cfg-champs">'+CH_CMD.map(function(x){ var v=c[x[0]]||[0,0]; return '<div class="cfg-l"><span>'+x[1]+'</span><label><input type="checkbox" data-cfg="'+x[0]+'" data-i="0"'+(v[0]?" checked":"")+'> Afficher</label><label><input type="checkbox" data-cfg="'+x[0]+'" data-i="1"'+(v[1]?" checked":"")+'> Obligatoire</label></div>'; }).join("")+'</div></div>'; }
  if(type==="choixdest") return '<div class="champ"><label for="'+id+'">'+lab+'</label><select id="'+id+'" data-c><option value="whatsapp"'+(val==="whatsapp"?" selected":"")+'>💬 Pagéo + bouton « Envoyer sur mon WhatsApp » pour le client</option><option value="pageo"'+(val==="pageo"?" selected":"")+'>📋 Seulement dans Pagéo (je recontacte moi-même le client)</option></select><p class="aide" style="margin:4px 0 0">Dans les deux cas, la commande est d’abord enregistrée dans Pagéo, avec le numéro du client.</p></div>';
  return _chOrig(id,lab,type,val,b);
};
var REEL=!!(window.Pageo&&window.Pageo.sb);
var PUBLIC=(function(){
  var q=new URLSearchParams(location.search).get("p"), seg=location.pathname.split("/").filter(Boolean);
  if(q){ var x=q.split("/"); if(x.length===2) return {code:x[0],slug:x[1]}; }
  if(seg.length===2&&!/\.html?$/i.test(seg[1])) return {code:seg[0],slug:seg[1]};
  return null;
})();
function dessinerPage(page){ var c=page.contenu||{}, blocs=c.blocs||[], v=document.createElement("div"); v.id="v-public";
  v.innerHTML='<div class="pg" id="pg-public" style="background-color:'+(c.fond||"#fff")+';'+(c.imgFond?"background-image:url('"+c.imgFond+"');":"")+'display:grid;gap:'+(c.espace||0)+'px;align-content:start">'+blocs.map(rendreBloc).join("")+'</div>'+badgePageo(c.badge,false,PUBLIC.code)+(montrerSouci(page)?'<p class="pub-pied"><a href="#" id="pub-signaler">Un souci avec cette page ? Dis-le-nous</a></p>':'');
  document.body.appendChild(v); blocs.forEach(function(b){ police(b.s.police); }); }
window.RENDUS={};
function txtRiche(t){ return esc(t).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/(^|[^*])\*([^*\n]+)\*/g,"$1<i>$2</i>"); }
function avatarRond(src,nom,taille){ var t=taille||40; return '<span class="av-t" style="width:'+t+'px;height:'+t+'px">'+(src?'<img src="'+esc(src)+'" alt="">':esc(String(nom||"?").trim().slice(0,1).toUpperCase()))+'</span>'; }
DEFS.entete={nom:"En-tête",ic:"🔝",ch:[["logo","Logo (facultatif)","image"],["texte","Nom de ta boutique ou marque","texte"],["sous","Petite phrase (facultatif)","texte"],["droite","À droite de l’en-tête","choix:aucun=Rien|whatsapp=Bouton WhatsApp|commander=Bouton « Commander »|appel=Bouton « Appeler »"],["numero","Numéro (WhatsApp ou appel)","texte"],["libBouton","Texte du bouton","texte"]],
  c:{logo:"",texte:"Elios Santé",sous:"La santé d’abord",droite:"whatsapp",numero:"+226 61 06 66 33",libBouton:"Commander"},s:{fond:"#0B6B3A",texte:"#ffffff",align:"left",padding:10,pos:"haut",accent:"#22C55E"}};
RENDUS.entete=function(b){ var c=b.c,s=b.s, centre=s.align==="center";
  var marque='<div class="et-marque" style="justify-content:'+(centre?"center":"flex-start")+'">'+(c.logo?'<img class="et-logo" src="'+esc(c.logo)+'" alt="">':'')+'<div><div style="font-weight:800;font-size:1.15em;line-height:1.1">'+esc(c.texte)+'</div>'+(c.sous?'<div style="opacity:.8;font-size:.78em">'+esc(c.sous)+'</div>':'')+'</div></div>';
  var bt=c.droite==="whatsapp"?'<a class="et-bt" data-wa href="#" style="background:#22C55E;color:#fff">💬 WhatsApp</a>':c.droite==="commander"?'<a class="et-bt" data-aller-commande href="#" style="background:'+s.accent+';color:#fff">'+esc(c.libBouton||"Commander")+'</a>':c.droite==="appel"?'<a class="et-bt" href="tel:'+esc(String(c.numero).replace(/\s/g,""))+'" style="background:#fff;color:#15112E">📞 Appeler</a>':'';
  return '<div class="et" style="justify-content:'+(centre&&!bt?"center":"space-between")+'">'+marque+bt+'</div>'; };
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
DEFS.video={nom:"Vidéo",ic:"🎬",ch:[["lien","Lien YouTube ou TikTok","texte"],["titre","Titre (facultatif)","texte"],["format","Format de la vidéo","choix:16/9=Paysage 16:9|9/16=Vertical 9:16 (Shorts, TikTok)|1/1=Carré 1:1|4/5=Portrait 4:5"],["avis","Sous la vidéo","choix:non=Rien|oui=Boutons J’aime / Je n’aime pas"],["appel","Phrase sous la vidéo (facultatif)","texte"]],
  c:{lien:"",titre:"Regarde la préparation",format:"16/9",avis:"oui",appel:"Si cette astuce t’aide, clique sur J’aime ❤️"},s:{arrondi:16}};
RENDUS.video=function(b,T){ var c=b.c, id=ytId(c.lien), f=c.format||"16/9";
  return T(c.titre)+'<div class="vid cib" data-video style="aspect-ratio:'+f+';border-radius:'+b.s.arrondi+'px;max-width:'+(f==="9/16"?"340px":"100%")+';margin:0 auto">'+(id?'<img src="https://i.ytimg.com/vi/'+id+'/hqdefault.jpg" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.85">':'')+'<i style="position:relative">▶</i></div>'+
    (c.appel?'<p style="margin:10px 0 0;text-align:center;font-weight:700">'+esc(c.appel)+'</p>':'')+
    (c.avis==="oui"?'<div class="vid-avis"><button type="button" class="bt an-pouce" data-avis="1">👍 J’aime</button><button type="button" class="bt" data-avis="0">👎 Je n’aime pas</button></div>':''); };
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
DEFS.compte={nom:"Minuteur",ic:"⏰",ch:[["titre","Titre","texte"],["heures","Durée (heures) pour chaque visiteur","nombre"],["style","Style des chiffres","choix:cases=Cases|simple=Chiffres seuls"],["fin","Quand le temps est écoulé","texte"]],
  c:{titre:"L’offre se termine dans",heures:"24",style:"cases",fin:"⏳ L’offre est terminée"},s:{fond:"#15112E",texte:"#ffffff",align:"center",taille:16}};
RENDUS.compte=function(b,T){ var c=b.c; return T(c.titre,1.05)+'<div class="cpt2 cib '+(c.style==="simple"?"simple":"")+'" data-cpt="'+b.id+'" data-h="'+Math.max(1,+c.heures||24)+'" data-fin="'+esc(c.fin||"")+'"><div><b data-u="h">00</b><span>heures</span></div><div><b data-u="m">00</b><span>min</span></div><div><b data-u="s">00</b><span>sec</span></div></div>'; };
DEFS.preuve={nom:"Preuve sociale",ic:"🔔",ch:[["action","Message affiché","choix:inscrire=vient de s’inscrire|commander=vient de commander|personnalise=Message personnalisé"],["perso","Message personnalisé (si choisi)","texte"],["noms","Prénoms et villes (un par ligne : Prénom, Ville)","zone"],["intervalle","Une notification toutes les … secondes","nombre"]],
  c:{action:"commander",perso:"vient de rejoindre le groupe",noms:"Moussa, Ouagadougou\nAïcha, Abidjan\nFatou, Dakar\nIbrahim, Bobo-Dioulasso\nAwa, Koudougou\nKoffi, Lomé\nMariam, Bamako",intervalle:"6"},s:{padding:0,fond:"transparent",transparent:true}};
RENDUS.preuve=function(b){ var c=b.c, act=c.action==="inscrire"?"vient de s’inscrire":c.action==="commander"?"vient de commander":(c.perso||"");
  return '<div class="preuve" data-preuve="'+encodeURIComponent(JSON.stringify({act:act,noms:lignes(c.noms),i:Math.max(3,+c.intervalle||6)}))+'"><div class="preuve-bulle" hidden></div><span class="aide preuve-info">🔔 Preuve sociale : les notifications apparaissent en bas de la page</span></div>'; };
RENDUS.ingredients=function(b,T){ var c=b.c,s=b.s; return T(c.titre)+'<div class="ingr" style="justify-content:'+(s.align==="left"?"flex-start":s.align==="right"?"flex-end":"center")+'">'+c.items.map(function(x,i){ return '<div data-it="'+i+'"><span class="r">'+(x.image?'<img src="'+x.image+'" alt="" draggable="false">':(x.em||"🌿"))+'</span>'+esc(x.nom)+'</div>'; }).join("")+'</div>'; };
RENDUS.texte=function(b){ return '<p style="margin:0;white-space:pre-line">'+txtRiche(b.c.texte)+'</p>'; };
DEFS.texte.ch=[["texte","Texte (**gras**, *italique*)","zone"]];
var _chV9=ch;
ch=function(id,lab,type,val,b){
  if(type&&type.indexOf("choix:")===0){ var o=type.slice(6).split("|").map(function(x){ return x.split("="); }); return '<div class="champ"><label for="'+id+'">'+lab+'</label><select id="'+id+'" data-c>'+o.map(function(x){ return '<option value="'+esc(x[0])+'"'+(x[0]===val?" selected":"")+'>'+esc(x[1])+'</option>'; }).join("")+'</select></div>'; }
  if(type==="temoins") return '<div class="champ large"><label>'+lab+'</label><div class="tem-ed">'+(val||[]).map(function(x,i){ return '<div class="tem-ed-l"><div class="tem-ed-h"><select data-tm="'+i+'" data-k="type"><option value="texte"'+(x.type==="texte"?" selected":"")+'>💬 Message</option><option value="video"'+(x.type==="video"?" selected":"")+'>🎥 Vidéo</option><option value="audio"'+(x.type==="audio"?" selected":"")+'>🎙️ Audio</option></select><label class="rond" title="Photo de la personne">'+(x.photo?'<img src="'+x.photo+'" alt="">':"👤")+'<input type="file" accept="image/*" data-tm-photo="'+i+'" hidden></label><button type="button" data-tm-sup="'+i+'" aria-label="Retirer">✕</button></div><input type="text" data-tm="'+i+'" data-k="nom" value="'+esc(x.nom)+'" placeholder="Nom, ville">'+(x.type!=="texte"?'<div style="display:flex;gap:6px"><input type="text" data-tm="'+i+'" data-k="media" value="'+esc(String(x.media||"").indexOf("data:")===0?"(fichier importé)":x.media||"")+'" placeholder="'+(x.type==="video"?"Lien YouTube, Vimeo, Dailymotion ou fichier":"Fichier audio")+'" style="flex:1"><label class="btn btn-sec btn-pe" style="cursor:pointer">📁<input type="file" accept="'+(x.type==="video"?"video/*":"audio/*")+'" data-tm-media="'+i+'" hidden></label></div>':'')+'<textarea data-tm="'+i+'" data-k="texte" placeholder="Ce que la personne a dit" style="min-height:56px">'+esc(x.texte)+'</textarea><input type="text" data-tm="'+i+'" data-k="reponse" value="'+esc(x.reponse)+'" placeholder="Ta réponse (facultatif)"></div>'; }).join("")+'</div><button type="button" class="btn btn-sec btn-pe" data-tm-ajout>+ Ajouter un témoignage</button></div>';
  return _chV9(id,lab,type,val,b);
};
MODELES.forEach(function(m){
  if(m.id==="m1") m.blocs=["entete","hero","video","ingredients","etapes","produits","preuve","temoignages","bouton"];
  if(m.id==="m3") m.blocs=["entete","hero","produits","preuve","temoignages","commande","faq","pied"];
  if(m.id==="m4") m.blocs=["entete","hero","compte","commande","preuve","pied"];
  if(m.id==="m5") m.blocs=["entete","hero","video","texte","compte","inscription","preuve","temoignages"];
  if(m.id==="m6") m.blocs=["entete","hero","compte","inscription","preuve","pied"];
});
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
var _stV10=st;
st=function(s){ return _stV10(s); };
RENDUS.image=(function(base){ return function(b){ var h=base(b), s=b.s, o={aucune:"none",legere:"0 4px 14px rgba(0,0,0,.12)",forte:"0 14px 30px rgba(0,0,0,.25)"}[s.ombre||"aucune"]; return h.replace(/display:block/g,"display:block;border:"+(s.bordEp||0)+"px solid "+(s.bordCoul||"#E5E2F0")+";box-shadow:"+o); }; })(RENDUS.image);
var _rbV10=rendreBloc;
rendreBloc=function(b){ var h=_rbV10(b); if(b.t==="image"){ h=h.replace(/border:\d+px solid [^;]+;border-radius:\d+px;box-shadow:[^;]+;/,"border:0;border-radius:0;box-shadow:none;"); } return h; };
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
var _rbV11=rendreBloc;
rendreBloc=function(b){ var h=_rbV11(b); if(b.t==="video"||b.t==="image"){ h=h.replace(/border:\d+px solid [^;]+;border-radius:\d+px;box-shadow:[^;]+;/,"border:0;border-radius:0;box-shadow:none;"); } return h; };
ED.partage={titre:"",image:""};
if(REGLAGES.suppGratuit===undefined) REGLAGES.suppGratuit=true;
function choixBadgeMemo(){ try{ return localStorage.getItem("pageo-badge")==="non"; }catch(e){ return false; } }
ED.badge={masquer:choixBadgeMemo()};
function estFichierVideo(u){ return /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(String(u||"")); }
var _rvV15=RENDUS.video;
RENDUS.video=function(b,T){
  var c=b.c; if(!estFichierVideo(c.lien)) return _rvV15(b,T);
  var s=b.s, f=c.format||"16/9", s2=Object.assign({},s); if(!s.largeur) s2.largeur=f==="9/16"?70:100; var fx=fxMedia(s2,false);
  return T(c.titre)+'<div class="fx-w" style="'+fx.wrap+'"><div class="vid vid-f cib" data-vfichier="'+esc(c.lien)+'" style="aspect-ratio:'+f+';box-sizing:border-box;'+fx.media+'"><video src="'+esc(vidQ(c.lien))+'#t=0.5" preload="metadata" muted playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video><i style="position:relative">▶</i></div>'+fx.apres+'</div>'+
    (c.appel?'<p style="margin:10px 0 0;text-align:center;font-weight:700">'+esc(c.appel)+'</p>':'')+
    (c.avis==="oui"?'<div class="vid-avis"><button type="button" class="bt an-pouce" data-avis="1">👍 J’aime</button><button type="button" class="bt" data-avis="0">👎 Je n’aime pas</button></div>':'');
};
var _chV15=ch;
ch=function(id,lab,type,val,b){
  var h=_chV15(id,lab,type,val,b);
  if(b&&b.t==="video"&&id==="c-lien") h+='<div class="champ large"><label class="btn btn-sec btn-pe" style="cursor:pointer;width:fit-content">📁 Importer une vidéo (mp4, 50 Mo max)<input type="file" accept="video/mp4,video/webm,video/quicktime" data-import-video hidden></label><small class="aide">Ou colle un lien YouTube / TikTok au-dessus.</small></div>';
  return h;
};
DEFS.preuve.ch=[["action","Ce qui est montré","choix:auto=Inscriptions et commandes|inscrire=Seulement les inscriptions|commander=Seulement les commandes"]];
DEFS.preuve.c.action="auto";
RENDUS.preuve=function(b){
  var ac=/^(inscrire|commander)$/.test(b.c.action)?b.c.action:"auto";
  return '<div class="preuve" data-preuve2="'+ac+'"><div class="preuve-bulle" hidden></div><span class="aide preuve-info">🔔 Sur ta page en ligne : les <b>vraies</b> inscriptions et commandes (prénom + ville), sans jamais montrer le téléphone.</span></div>';
};
function badgeVisible(bd){ return !(bd&&bd.masquer); }
function badgePageo(bd,premium,code,force){
  bd=bd||{}; if(!force&&!badgeVisible(bd,premium)) return "";
  var lien=location.origin+"/?ref="+encodeURIComponent(String(code||"").toUpperCase()), t=(REGLAGES.badgeTexte||"").trim(), txt=t&&t.length<=60?t:"Crée ta page comme celle-ci avec Pagéo";
  /* barre fine et discrète, qui s'accorde avec toutes les pages */
  return '<style>.bdg-p{font-family:system-ui,-apple-system,sans-serif;display:flex;justify-content:center;margin:16px auto 8px;padding:0 10px}.bdg-p a{display:inline-flex;align-items:center;gap:8px;max-width:100%;padding:7px 8px 7px 14px;border-radius:999px;background:rgba(255,255,255,.92);border:1px solid rgba(21,17,46,.12);color:#15112E;box-shadow:0 4px 14px rgba(0,0,0,.12);text-decoration:none;font-size:12.5px;line-height:1.2;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}.bdg-p .bdg-t{opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bdg-p b{flex:none;background:linear-gradient(90deg,#5B2BE0,#F97316);color:#fff;font-weight:800;padding:5px 10px;border-radius:999px;font-size:12px}</style>'+
    '<div class="bdg-p"><a href="'+esc(lien)+'" target="_blank" rel="noopener"><span class="bdg-t">✨ '+esc(txt)+'</span><b>Essayer →</b></a></div>';
}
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
DEFS.entete.ch=DEFS.entete.ch.concat([["menu","Menu ☰ Service client (à droite)","menu-sc"],["numAppel","Numéro pour « Appeler » (si différent)","texte"]]);
DEFS.entete.c.menu={wa:false,tel:false,cmd:false};
DEFS.entete.c.numAppel="";
var _chMenuV15=ch;
ch=function(id,lab,type,val,b){
  if(type!=="menu-sc") return _chMenuV15(id,lab,type,val,b);
  var m=val||{}; function cs(k,t){ return '<label class="case-menu"><input type="checkbox" data-menu-sc="'+k+'" '+(m[k]?"checked":"")+'> '+t+'</label>'; }
  return '<div class="champ large"><label>'+lab+'</label><div class="cases-menu">'+cs("wa","💬 WhatsApp")+cs("tel","📞 Appeler")+cs("cmd","🛒 Commander")+'</div><small class="aide">Coche ce que tes clients verront en touchant ☰. Rien de coché = pas de menu.</small></div>';
};
var _reV15=RENDUS.entete;
RENDUS.entete=function(b,T,bt){
  var h=_reV15(b,T,bt), c=b.c, m=c.menu||{}; if(!m.wa&&!m.tel&&!m.cmd) return h;
  var tel=String(c.numAppel||c.numero||"").replace(/[^\d+]/g,"");
  var pan='<div class="et-panneau" hidden><b class="et-p-titre">Service client</b>'+(m.wa?'<a class="et-p-l" data-wa href="#">💬 WhatsApp</a>':'')+(m.tel&&tel?'<a class="et-p-l" data-appel href="tel:'+esc(tel)+'">📞 Appeler</a>':'')+(m.cmd?'<a class="et-p-l" data-aller-commande href="#">🛒 Commander</a>':'')+'</div>';
  var menu='<button type="button" class="et-menu" data-et-menu aria-label="Service client" aria-expanded="false" style="color:'+(b.s.texte||"#fff")+'"><i></i><i></i><i></i></button>'+pan;
  return h.slice(0,h.length-6)+menu+'</div>';
};
function prixDe(t){ var m=String(t||"").match(/(\d[\d\s.\u202f\u00a0]*\d|\d)\s*(f\s?cfa|fcfa|cfa|f\b|xof|gnf|ngn|ghs|€|eur|\$|frs?)?/gi); if(!m) return 0; var v=m[m.length-1].replace(/[^\d]/g,""); return +v||0; }
function devisePrix(t){ var m=String(t||"").match(/(f\s?cfa|fcfa|cfa|xof|gnf|ngn|ghs|€|eur|\$)/i); if(!m) return ""; var d=m[1].toUpperCase().replace(/\s/g,""); return d==="CFA"||d==="XOF"||d==="FCFA"?"FCFA":d==="€"?"EUR":d==="$"?"USD":d; }
function prixAff(v,dev){ return nb(Math.round(+v||0))+" "+(dev||"FCFA"); }
var ANIMS_BT=[["aucune","Aucune"],["pulse","Pulsation"],["coeur","Battement de cœur"],["rebond","Rebond"],["brille","Reflet qui passe"],["lueur","Lueur"],["secousse","Secousse"],["vague","Balancement"],["fleche","Flèche qui avance"],["degrade","Couleurs qui bougent"]];
function classeAnimBt(a){ return a&&a!=="aucune"?" bta-"+a:""; }
function champsSimples(){ var c=champsDefaut(); Object.keys(c).forEach(function(k){ c[k]=[0,0]; }); c.tel=[1,1]; c.nom=[1,0]; c.ville=[1,0]; return c; }
function articleVide(n){ return {nom:"Article "+n,prix:"10000",prixBarre:"",desc:"",options:"",images:[]}; }
DEFS.catalogue={nom:"Produits à vendre",ic:"🛍️",
  ch:[["titre","Titre (facultatif)","texte"],["mode","Affichage","choix:plusieurs=Plusieurs articles au choix|seul=Un seul produit"],["articles","Mes articles","articles"],
      ["disposition","Disposition des articles","choix:2=2 par ligne|1=1 par ligne|3=3 par ligne|defile=Défilement avec le doigt"],["tailleImg","Taille des images","choix:grande=Grande|moyenne=Moyenne|pleine=Toute la largeur"],["forme","Forme des images","choix:carre=Carrée|portrait=Portrait (idéal pour les habits)|paysage=Paysage"],
      ["monnaie","Monnaie","texte"],["livraison","Frais de livraison (0 = aucun)","nombre"],["boutonTxt","Texte du bouton","texte"],["animBt","Animation du bouton","choix:"+ANIMS_BT.map(function(a){ return a[0]+"="+a[1]; }).join("|")],
      ["champs","Infos demandées au client (✔ = affiché, * = obligatoire)","formcfg"],["destination","Où envoyer la commande ?","choixdest"],["numero","Ton numéro WhatsApp","texte"],["merci","Message après la commande","zone"]],
  c:{titre:"",mode:"plusieurs",articles:[articleVide(1),articleVide(2)],disposition:"2",tailleImg:"grande",forme:"carre",monnaie:"FCFA",livraison:"0",boutonTxt:"Commander",animBt:"pulse",champs:champsSimples(),destination:"whatsapp",numero:"",merci:"Merci ! Le vendeur t’appelle très vite pour confirmer ta commande.",bouton:"✅ Valider ma commande"},
  s:{fond:"#ffffff",texte:"#15112E",accent:"#FF7A1A",texteBtn:"#ffffff",arrondi:18,padding:14,marge:10,align:"left"}};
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
var _rbPubV16=rendreBloc;
rendreBloc=function(b){ if(window.PAGEO_PUBLIC){ window.PAGEO_BLOCS=window.PAGEO_BLOCS||{}; PAGEO_BLOCS[b.id]=b; } return _rbPubV16(b); };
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
DEFS.video.ch=DEFS.video.ch.concat([["vendre","🛒 Vendre avec cette vidéo","choix:non=Non|oui=Oui : nom, prix et commande sous la vidéo"],["vNom","Nom du produit","texte"],["vPrix","Prix (ex. 15000)","texte"],["vOptions","Choix pour le client (facultatif, ex. Taille : S, M, L)","zone"],["vCmd","Commande","choix:bouton=Un bouton « Commander »|formulaire=Le formulaire directement sous la vidéo"],["numero","Ton numéro WhatsApp (pour recevoir les commandes)","texte"],["champs","Infos demandées au client","formcfg"]]);
Object.assign(DEFS.video.c,{vendre:"non",vNom:"",vPrix:"",vOptions:"",vCmd:"bouton",numero:"",champs:champsSimples(),destination:"whatsapp",merci:"Merci ! Le vendeur t’appelle très vite pour confirmer ta commande.",boutonTxt:"🛒 Commander",animBt:"pulse",monnaie:"FCFA"});
var _rvV18=RENDUS.video;
RENDUS.video=function(b,T){
  var h=_rvV18(b,T), c=b.c; if(c.vendre!=="oui") return h; var a=articlesDe(b)[0], s=b.s, acc=s.accent||"#FF7A1A";
  if(!c.destination) c.destination="whatsapp"; if(!c.champs) c.champs=champsSimples();
  return h+'<div class="vid-vente"><div class="art-nom-l"><b class="art-nom">'+esc(a.nom)+'</b>'+(prixDe(a.prix)?prixBloc(a,c.monnaie||devisePrix(a.prix)||"FCFA",acc):'')+'</div>'+(c.vCmd==="formulaire"?'<div class="cmd-inline" data-cmd-inline="0"></div>':'<button type="button" class="bt bt-cmd'+classeAnimBt(c.animBt||"pulse")+'" data-commander="0" style="background:'+acc+';color:'+(s.texteBtn||"#fff")+'">'+esc(c.boutonTxt||"🛒 Commander")+'</button>')+'</div>';
};
DEFS.entete.ch=DEFS.entete.ch.concat([["produitLie","Produit commandé par le bouton « Commander »","produitlie"]]);
var _chV18=ch;
ch=function(id,lab,type,val,b){
  if(type!=="produitlie") return _chV18(id,lab,type,val,b);
  var opts=[['',"Automatique (Pagéo choisit, ou demande au client)"]]; ED.blocs.forEach(function(x){ articlesDe(x).forEach(function(a,i){ opts.push([x.id+":"+i,(x.t==="video"?"🎬 ":"🛍️ ")+a.nom]); }); });
  return '<div class="champ large"><label for="'+id+'">'+lab+'</label><select id="'+id+'">'+opts.map(function(o){ return '<option value="'+esc(o[0])+'"'+(o[0]===(val||"")?" selected":"")+'>'+esc(o[1])+'</option>'; }).join("")+'</select><small class="aide">Le client verra directement ce produit (photo, nom, prix) en touchant « Commander ».</small></div>';
};
if(USER.badge===undefined) USER.badge=true;
badgeVisible=function(){ return window.PAGEO_PUBLIC?PAGEO_PUBLIC.badge!==false:USER.badge!==false; };
function avecDelai(promesse,ms){ return Promise.race([promesse,new Promise(function(_,non){ setTimeout(function(){ non(new Error("DELAI_DEPASSE")); },ms); })]); }
if(REEL){ ["connecter","inscrire"].forEach(function(k){ var f=window.Pageo[k]; if(typeof f==="function") window.Pageo[k]=function(){ return avecDelai(f.apply(window.Pageo,arguments),45000); }; }); }
var SECU_CLES={actif:"pageo-actif",mdp:"pageo-mdp-date",email:"pageo-email",essais:"pageo-pin-essais",msg:"pageo-secu-msg"};
function lsG(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function lsS(k,v){ try{ if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){} }
function clePin(){ return "pageo-pin-"+(USER.id||"x"); }
function maintenant(){ return Date.now(); }
if(REEL){ ["connecter","inscrire"].forEach(function(k){ var f=window.Pageo[k]; if(typeof f!=="function") return;
  window.Pageo[k]=async function(){ var r=await f.apply(window.Pageo,arguments); if(k==="connecter"&&r&&r.user&&lsG("pageo-pin-oublie")===r.user.id) lsS("pageo-pin-oublie","ok:"+r.user.id); /* code oublié + bon mot de passe : il pourra en choisir un nouveau */
    lsS(SECU_CLES.mdp,String(maintenant())); lsS(SECU_CLES.actif,String(maintenant())); lsS(SECU_CLES.essais,null); return r; }; }); }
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
var _rbV22=rendreBloc;
rendreBloc=function(b){ var h=_rbV22(b); if(!b.s||!b.s.poids) return h; return h.replace(/^<div /,'<div data-poids="'+b.s.poids+'" '); };
if(DEFS.image&&!DEFS.image.ch.some(function(x){ return x[0]==="remplir"; })){ DEFS.image.ch=DEFS.image.ch.concat([["remplir","Si l’image n’a pas la forme choisie","choix:non=Image entière (jamais coupée)|oui=Remplir la forme (peut couper les bords)"]]); DEFS.image.c.remplir="non"; }
DEFS.section={nom:"Section",ic:"📦",ch:[["titre","Titre de la section (facultatif)","texte"],["image","Image de fond (facultatif)","image"],["voile","Assombrir l’image de fond","choix:0=Non|0.25=Un peu|0.45=Moyen|0.65=Beaucoup"]],
  c:{titre:"",image:"",voile:"0.25"},s:{fond:"#F5F3FF",texte:"#15112E",padding:18,arrondi:20,marge:10,ombre:"aucune",bordEp:0,align:"left"}};
DEFS.boutoncmd={nom:"Bouton Commander",ic:"🛒",ch:[["texte","Texte du bouton","texte"],["animBt","Animation du bouton","choix:"+ANIMS_BT.map(function(a){ return a[0]+"="+a[1]; }).join("|")],["sous","Petite phrase sous le bouton (facultatif)","texte"]],
  c:{texte:"🛒 Je commande maintenant",animBt:"pulse",sous:"Livraison rapide · Paiement à la livraison"},s:{fond:"transparent",transparent:true,accent:"#FF7A1A",texteBtn:"#ffffff",padding:8,align:"center"}};
RENDUS.section=function(b){ var c=b.c; return (c.titre?'<h2 class="sec-titre">'+esc(c.titre)+'</h2>':'')+'<div class="sec-contenu"></div>'; };
RENDUS.boutoncmd=function(b){ var c=b.c, s=b.s; return '<div class="bcmd"><button type="button" class="bt bt-cmd'+classeAnimBt(c.animBt)+'" data-cmd-auto style="background:'+s.accent+';color:'+s.texteBtn+'">'+esc(c.texte||"🛒 Commander")+'</button>'+(c.sous?'<small class="bcmd-sous">'+esc(c.sous)+'</small>':'')+'</div>'; };
var _rbV24=rendreBloc;
rendreBloc=function(b){ var h=_rbV24(b); if(b.t!=="section"||!b.c.image) return h; var v=+b.c.voile||0;
  return h.replace(/^(<div[^>]*?style=")([^"]*)"/,function(m,a,st){ return a+st+";background-image:linear-gradient(rgba(0,0,0,"+v+"),rgba(0,0,0,"+v+")),url('"+String(b.c.image).replace(/'/g,"%27")+"');background-size:cover;background-position:center\""; }); };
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
DEFS.bouton.c.action=DEFS.bouton.c.action||"whatsapp";
DEFS.bouton.c.onglet="nouveau";
RENDUS.bouton=function(b,T,bt){
  var c=b.c, a=c.action||"whatsapp", st=bt||("background:"+(b.s.accent||"#22C55E")+";color:#fff");
  if(a==="whatsapp") return '<div class="cib"><a class="bt" href="#" data-wa style="'+st+'">'+esc(c.texte)+'</a></div>'; /* identique à avant */
  var cl="bt"+(typeof classeAnimBt==="function"?classeAnimBt(c.animBt):"");
  if(a==="lien"){ var u=/^https?:\/\//i.test(c.lien||"")?c.lien:"#"; return '<div class="cib"><a class="'+cl+'" href="'+esc(u)+'" data-btlien'+(c.onglet==="meme"?'':' target="_blank" rel="noopener"')+' style="'+st+'">'+esc(c.texte||"Ouvrir")+'</a></div>'; }
  if(a==="appel"){ var n=String(c.numero||"").replace(/[^\d+]/g,""); return '<div class="cib"><a class="'+cl+'" href="tel:'+esc(n)+'" data-appel style="'+st+'">'+esc(c.texte||"📞 Appeler")+'</a></div>'; }
  if(a==="formulaire") return '<div class="cib"><button type="button" class="'+cl+'" data-btform style="'+st+'">'+esc(c.texte||"Je m’inscris")+'</button></div>';
  return '<div class="cib"><button type="button" class="'+cl+'" data-btbas style="'+st+'">'+esc(c.texte||"⬇️ En savoir plus")+'</button></div>';
};
var _lsSV29=lsS;
lsS=function(k,v){ _lsSV29(k,v); if(REEL&&USER.id&&k===clePin()&&v&&window.Pageo){ window.Pageo.sb.from("profils").update({pin_hash:v}).eq("id",USER.id).then(function(){},function(){}); } };
function montrerSouci(page){ var m=REGLAGES.signalement||"gratuit"; if(m==="aucun") return false; if(m==="tous") return true; return !(page&&page.premium); }
var _osV41=organiserSections;
organiserSections=function(conteneur,blocs){ var r=_osV41.apply(this,arguments);
  [].forEach.call(conteneur.querySelectorAll(".rangee"),function(rg){ var frs=[], tel=false;
    [].forEach.call(rg.children,function(ch){ var b=ch.dataset&&ch.dataset.b?blocs.filter(function(x){ return x.id===ch.dataset.b; })[0]:null; var s=(b&&b.s)||{}; frs.push((parseFloat(s.colFr)||1)+"fr"); if(s.colTel) tel=true; });
    rg.style.setProperty("--cols",frs.map(function(f){ return "minmax(0,"+f+")"; }).join(" ")); rg.classList.toggle("rangee-tel",tel); });
  return r; };
var _rbV42=rendreBloc;
rendreBloc=function(b){ var h=_rbV42.apply(this,arguments);
  if((b.t==="commande"||b.t==="inscription")&&b.c&&b.c.affichage==="fenetre"){ var i=h.indexOf('class="fen-boite"'); if(i>0){ var avant=h.slice(0,i), apres=h.slice(i);
      apres=apres.replace(/<h3 class="tt"[^>]*>([\s\S]*?)<\/h3>/,function(m0,txt){ var t=String(txt).replace(/<[^>]+>/g,"").toLowerCase(); return /command|inscri|réserv|reserv|je veux|achet/.test(t)?"":m0; }); h=avant+apres; } }
  return h; };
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
var _chV42=ch;
ch=function(id,lab,type,val,b){ if(type!=="couleur") return _chV42.apply(this,arguments);
  return '<div class="champ"><label for="'+id+'">'+lab+'</label><div style="display:flex;gap:8px;align-items:center"><input id="'+id+'" data-c type="color" value="'+esc(/^#[0-9a-f]{6}$/i.test(val||"")?val:"#ffffff")+'" style="width:56px;height:38px;padding:2px"><small class="aide">'+(val?"":"(couleur d’origine)")+'</small></div></div>'; };
var POLICES=[["","Police par défaut"],["Poppins","Poppins (moderne)"],["Montserrat","Montserrat (affiche)"],["Bebas Neue","Bebas Neue (TITRE)"],["Playfair Display","Playfair (élégante)"],["Pacifico","Pacifico (écrite)"],["Roboto Slab","Roboto Slab (sérieuse)"]];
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
var _rbV44=rendreBloc;
rendreBloc=function(b){ var h=_rbV44.apply(this,arguments), c=b&&b.c; if(!c) return h;
  Object.keys(c).forEach(function(k){ if(!/_html$/.test(k)) return; var cle=k.slice(0,-5), plain=c[cle]; if(!plain||!c[k]) return;
    var e=esc(plain), i=h.indexOf(">"+e+"<"); if(i<0) i=h.indexOf(">"+e.replace(/\n/g,"<br>")+"<"); if(i<0) return;
    h=h.slice(0,i+1)+nettoyerRiche(c[k])+h.slice(i+1+e.length); });
  return h; };
DEFS.hero.ch=DEFS.hero.ch.concat([["fondType","Arrière-plan de la bannière","choix:flou=Image floutée|couleur=Couleur unie|degrade=Dégradé"],["fondCoul","Couleur du fond","couleur"],["fondCoul2","2ᵉ couleur (dégradé)","couleur"]]);
var _rhV44=RENDUS.hero;
RENDUS.hero=function(b){ var h=_rhV44.apply(this,arguments), c=b.c, t=c.fondType||"flou"; if(t==="flou") return h;
  var c1=/^#[0-9a-f]{6}$/i.test(c.fondCoul||"")?c.fondCoul:"#0F172A", c2=/^#[0-9a-f]{6}$/i.test(c.fondCoul2||"")?c.fondCoul2:"#7C3AED";
  var fond=t==="couleur"?"background:"+c1:"background:linear-gradient(135deg,"+c1+","+c2+")";
  return h.replace(/<div class="hero-bg" style="[^"]*"><\/div>/,'<div class="hero-bg" style="'+fond+'"></div>').replace(/<div class="hero-voile" style="[^"]*"><\/div>/,""); };
var _osV46=organiserSections;
organiserSections=function(conteneur,blocs){ (blocs||[]).forEach(function(b){ if(b&&b.s){ b.s.cote=false; b.s.colTel=false; b.s.colFr=undefined; } }); return _osV46.apply(this,arguments); };
var _chV47=ch;
ch=function(id,lab,type,val,b){ var h=_chV47.apply(this,arguments); return h.replace('<button type="button" data-rf="plus"','<span class="rf-taille">Normal</span><button type="button" data-rf="plus"'); };
var _crV49=champRiche;
champRiche=function(k,type){ return !!window._rfOn&&_crV49(k,type); };
var _osV51=organiserSections;
organiserSections=function(conteneur,blocs){ var r=_osV51.apply(this,arguments);
  [].forEach.call(conteneur.querySelectorAll(".sec-membre[data-b]"),function(el){ var b=(blocs||[]).filter(function(x){ return x.id===el.dataset.b; })[0], s=b&&b.s||{};
    if(s.fond&&s.fond!=="transparent"){ el.style.setProperty("background",s.fond,"important"); el.style.setProperty("border-radius",(s.arrondi||14)+"px","important"); el.style.setProperty("padding",(s.padding||16)+"px","important"); } });
  return r; };
DEFS.bouton.ch.splice(2,0,
  ["form","Avant WhatsApp, demander les infos du client ?","choix:oui=📝 Oui, avec un petit formulaire (conseillé)|non=Non, ouvrir WhatsApp directement"],
  ["formType","Ce bouton sert à","choix:commande=🛒 Recevoir des commandes|inscrit=👥 Inscrire ou garder un contact"],
  ["champs","Infos demandées","formcfg"],
  ["formTitre","Titre du formulaire","texte"],
  ["produitsTxt","Produits proposés, un par ligne (si « Produit » est affiché)","zone"],
  ["formBouton","Texte du bouton d’envoi","texte"],
  ["redirection","Lien du groupe après l’inscription (vide = ton WhatsApp)","texte"],
  ["merci","Message de remerciement","zone"]);
if(REEL) ["commande","bouton","entete"].forEach(function(t){ if(DEFS[t]&&DEFS[t].c.numero) DEFS[t].c.numero=""; });
var _rbtV53=RENDUS.bouton;
RENDUS.bouton=function(b,T,bt){ var c=b.c; if((c.action||"whatsapp")!=="whatsapp"||c.form!=="oui") return _rbtV53.apply(this,arguments);
  return '<div class="cib"><a class="bt" href="#" role="button" data-waform style="'+(bt||("background:"+(b.s.accent||"#22C55E")+";color:#fff"))+'">'+esc(c.texte)+'</a></div>'; };
function vidQ(u){ if(!/\/media\/[0-9a-f]{64}\.(mp4|webm)$/.test(u||"")) return u; var c=navigator.connection||{}, d=c.downlink||3; return u+"?q="+(c.saveData||/2g/.test(c.effectiveType||"")||d<1.2?360:d<3?480:720); }
/* Première image d'une page visuelle : le contenu est déjà dans la page (#pageo-donnees), on la dessine tout de suite.
   L'application arrive ensuite et branche les boutons. Un clic fait avant est gardé, puis rejoué. */
var racineP = document.documentElement;
try {
  var zd = document.getElementById("pageo-donnees"), dp = zd && JSON.parse(zd.textContent), pp = dp && dp.page;
  if (pp && pp.mode !== "html" && pp.type !== "boutique" && !pp.bloquee && !document.getElementById("v-public")) {
    var rgl = dp.reglages || {}; REGLAGES.badgeTexte = rgl.badge_texte || ""; REGLAGES.signalement = rgl.signalement || "gratuit";
    window.PAGEO_PUBLIC = { id: pp.id, type: pp.type, code: dp.code, premium: !!pp.premium, badge: pp.badge !== false };
    dessinerPage(pp); organiserSections(document.getElementById("pg-public"), (pp.contenu || {}).blocs || []);
    window.PAGEO_LEGER = 1; racineP.classList.add("pg-pret");
    var attenteP = null, passeP = function (e) {
      if (window.PAGEO_PRET || !e.isTrusted) return; var t = e.target; if (!t.closest || !t.closest("#v-public")) return;
      if (e.type === "submit") { e.preventDefault(); e.stopImmediatePropagation(); attenteP = ["submit", t]; var b = t.querySelector("button"); if (b) b.style.opacity = ".6"; return; }
      if (t.closest("summary,label,input,select,textarea,video,audio")) return;
      var k = t.closest("a,button,.vid,[role=button]"); if (!k) return; if (k.tagName === "A" && /^(https?:|tel:|mailto:)/i.test(k.getAttribute("href") || "")) return;
      if (k.tagName === "BUTTON" && k.type === "submit" && k.form) return; /* le formulaire s'en occupe */
      e.preventDefault(); e.stopImmediatePropagation(); if (attenteP) attenteP[1].style.opacity = ""; attenteP = ["clic", t]; t.style.opacity = ".6"; };
    window.addEventListener("click", passeP, true); window.addEventListener("submit", passeP, true);
    window.addEventListener("pageo-pret", function () { window.removeEventListener("click", passeP, true); window.removeEventListener("submit", passeP, true);
      if (!attenteP) return; var a = attenteP; attenteP = null; if (a[0] === "submit") { var b = a[1].querySelector("button"); if (b) b.style.opacity = ""; a[1].requestSubmit(); } else { a[1].style.opacity = ""; a[1].click(); } });
  }
} catch (e) { var vp = document.getElementById("v-public"); if (vp) vp.remove(); window.PAGEO_LEGER = 0; window.PAGEO_BLOCS = undefined; racineP.classList.remove("pg-pret"); try { console.warn("Dessin rapide impossible", e); } catch (x) {} }

})();
